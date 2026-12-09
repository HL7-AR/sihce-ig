'use strict';

const path = require('path');
const express = require('express');
const config = require('./config');
const store = require('./store');
const { FhirError, sendError, send } = require('./fhir');
const { contextMiddleware, requireXBA } = require('./context');
const { seed } = require('./seed');

const FHIR_TYPES = ['application/fhir+json', 'application/json', 'application/*+json'];

function rateLimiter() {
  const hits = new Map();
  setInterval(() => hits.clear(), 60 * 1000).unref();
  return (req, res, next) => {
    const k = req.ip;
    const n = (hits.get(k) || 0) + 1;
    hits.set(k, n);
    if (n > config.rateLimitPerMinute) {
      return next(new FhirError(429, 'throttled', `Límite de ${config.rateLimitPerMinute} solicitudes por minuto por IP en el sandbox`));
    }
    return next();
  };
}

function createApp() {
  const app = express();
  app.set('trust proxy', true);
  app.disable('x-powered-by');

  // Log estructurado (Cloud Logging lo interpreta como JSON). No se registran cuerpos.
  app.use((req, res, next) => {
    const t0 = Date.now();
    res.on('finish', () => {
      console.log(JSON.stringify({
        severity: res.statusCode >= 500 ? 'ERROR' : res.statusCode >= 400 ? 'WARNING' : 'INFO',
        httpRequest: { requestMethod: req.method, requestUrl: req.originalUrl, status: res.statusCode, latency: `${(Date.now() - t0) / 1000}s`, remoteIp: req.ip },
        xroadClient: req.get('X-Road-Client') || undefined,
      }));
    });
    next();
  });

  app.use((req, res, next) => {
    res.set('Access-Control-Allow-Origin', '*');
    res.set('Access-Control-Allow-Headers', 'Content-Type, Accept, Authorization, If-Match, Prefer, X-Road-Client, X-Real-Ip, X-SIHCE-Organization, X-SIHCE-Purpose, X-Sandbox-Validation-Mode, client_id, client_secret');
    res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, OPTIONS');
    res.set('Access-Control-Expose-Headers', 'Location, ETag, X-SIHCE-MCC, X-SIHCE-Federation, X-Sandbox-Validation, X-Sandbox-Epicrisis-Level');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    return next();
  });

  app.get('/health', (req, res) => res.json({ status: 'ok', storage: config.storage, resources: store.count() }));
  app.use(rateLimiter());

  app.use((req, res, next) => {
    req.origin = config.publicBaseUrl || `${req.protocol}://${req.get('host')}`;
    next();
  });

  // Cuerpos: FHIR JSON en general; en /dominio/*/Binary también binarios crudos (PDF/XML).
  app.use('/dominio/:slug/Binary', express.raw({ type: ['application/pdf', 'application/xml', 'text/xml', 'application/octet-stream'], limit: config.maxBinaryBytes }));
  app.use(express.json({ type: FHIR_TYPES, limit: config.maxJsonBytes }));
  app.use(contextMiddleware);

  // API FHIR SIHCE
  const fhir = express.Router({ mergeParams: true });
  fhir.use(requireXBA);
  fhir.use((req, res, next) => {
    req.fhirBase = `${req.origin}${req.baseUrl}`;
    if (['POST', 'PUT'].includes(req.method) && !req.is(FHIR_TYPES)) {
      return next(new FhirError(415, 'not-supported', 'Content-Type debe ser application/fhir+json'));
    }
    return next();
  });
  fhir.use(require('./routes/patient'));
  fhir.use(require('./routes/consent'));
  fhir.use(require('./routes/documents'));
  fhir.use(require('./routes/proxy'));
  fhir.use(require('./routes/misc'));

  app.use('/fhir', fhir);
  // Misma API bajo una ruta con forma X-Road, como el ambiente QA:
  //   /r1/{instancia}/{clase}/{miembro}/{subsistema}/Patient ...
  app.use('/r1/:instance/:memberClass/:memberCode/:subsystem', fhir);

  // Proxy Central en la raíz (como https://api.sihce.salud.buenosaires.gob.ar/Proxy/Binary/{id})
  app.use('/Proxy', requireXBA);
  app.use(require('./routes/proxy'));

  // Repositorio simulado del dominio emisor
  app.use('/dominio/:slug', require('./routes/domain').router);

  // Administración (docente)
  app.post('/admin/:action', async (req, res, next) => {
    try {
      if (!config.adminToken || req.get('X-Admin-Token') !== config.adminToken) throw new FhirError(403, 'forbidden', 'Operación de administración no habilitada o token inválido');
      if (req.params.action === 'reset') {
        await store.reset();
        return send(res, 200, { resourceType: 'OperationOutcome', issue: [{ severity: 'information', code: 'informational', diagnostics: 'Sandbox reiniciado' }] });
      }
      if (req.params.action === 'seed') return res.json(seed(req.origin));
      throw new FhirError(404, 'not-found', 'Acción desconocida (reset | seed)');
    } catch (e) {
      return next(e);
    }
  });

  app.use(express.static(path.join(__dirname, '..', 'public')));

  app.use((req, res, next) => next(new FhirError(404, 'not-found', `Ruta no soportada: ${req.method} ${req.path}. Ver ${req.origin}/fhir/metadata`)));

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err instanceof FhirError) return sendError(res, err);
    if (err.type === 'entity.parse.failed') return sendError(res, new FhirError(400, 'structure', `JSON inválido: ${err.message}`));
    if (err.type === 'entity.too.large') return sendError(res, new FhirError(413, 'too-costly', 'Cuerpo demasiado grande para el sandbox'));
    console.error(JSON.stringify({ severity: 'ERROR', msg: 'error no controlado', error: String(err && err.stack) }));
    return sendError(res, new FhirError(500, 'exception', 'Error interno del sandbox'));
  });
  return app;
}

async function main() {
  await store.init();
  const app = createApp();
  if (config.seed) {
    // Las URLs de los documentos demo apuntan al propio sandbox: en Cloud Run definir PUBLIC_BASE_URL
    // o sembrar con POST /admin/seed (usa el host de la request).
    if (process.env.K_SERVICE && !config.publicBaseUrl) {
      console.log(JSON.stringify({ severity: 'WARNING', msg: 'SEED ignorado: en Cloud Run definir PUBLIC_BASE_URL o usar POST /admin/seed' }));
    } else {
      const r = seed(config.publicBaseUrl || `http://localhost:${config.port}`);
      console.log(JSON.stringify({ msg: 'seed', ...r }));
    }
  }
  app.listen(config.port, () => console.log(JSON.stringify({ msg: `SIHCE sandbox escuchando en :${config.port}`, storage: config.storage, validation: config.validationMode })));
}

if (require.main === module) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}

module.exports = { createApp };
