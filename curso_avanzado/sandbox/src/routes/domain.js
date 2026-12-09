'use strict';

/**
 * Repositorio simulado del DOMINIO EMISOR (hospital custodio).
 *
 * En SIHCE el contenido clínico NO viaja al índice: queda en el dominio y se referencia por URL.
 * Para que los alumnos no necesiten publicar un servidor propio, cada uno dispone de un
 * repositorio en /dominio/{slug}/ donde aloja Binary (nivel 1), Composition (niveles 2-3) y
 * Condition (Motivo de internación, nivel 3). Esas URLs son las que se registran en
 * DocumentReference.content.attachment.url y las que el Proxy Central resuelve en ITI-68.
 *
 *  POST /dominio/{slug}/Binary          cuerpo: PDF/XML crudo (Content-Type) o recurso Binary JSON
 *  GET  /dominio/{slug}/Binary/{id}     bytes (o Binary JSON con Accept: application/fhir+json)
 *  POST /dominio/{slug}/Composition     CompositionEpicrisisSIHCE   (PUT /{id} para versionar)
 *  POST /dominio/{slug}/Condition       ConditionEpicrisisSIHCE
 *  GET  /dominio/{slug}                 índice del repositorio
 */

const express = require('express');
const config = require('../config');
const store = require('../store');
const { send, FhirError, isValidId } = require('../fhir');
const { enforce, validationHeaders } = require('../validation');
const { validateCompositionEpicrisis, validateConditionEpicrisis, epicrisisLevel, CONTENT_TYPES } = require('../validation/documents');

const router = express.Router({ mergeParams: true });
const SLUG = /^[a-z0-9][a-z0-9-]{2,39}$/;
const T = { Binary: 'Dominio.Binary', Composition: 'Dominio.Composition', Condition: 'Dominio.Condition' };

router.use((req, res, next) => {
  if (!SLUG.test(req.params.slug)) {
    return next(new FhirError(400, 'invalid', 'slug de dominio inválido: minúsculas, dígitos y guiones (3-40), p. ej. "alumno-07"'));
  }
  req.repoBase = `${req.origin}/dominio/${req.params.slug}`;
  return next();
});

const key = (slug, id) => `${slug}/${id}`;
const publicView = (r, slug) => ({ ...r, id: r.id.slice(slug.length + 1) });

function serveBinary(res, bin, accept) {
  if (/application\/fhir\+json/.test(accept || '')) return send(res, 200, bin);
  res.status(200).set('Content-Type', bin.contentType).send(Buffer.from(bin.data, 'base64'));
  return undefined;
}

// ---------------------------------------------------------------- Binary
router.post('/Binary', (req, res) => {
  let contentType;
  let data;
  if (req.body && req.body.resourceType) {
    if (req.body.resourceType !== 'Binary') throw new FhirError(400, 'invalid', 'Se esperaba un recurso Binary');
    contentType = req.body.contentType;
    data = req.body.data;
    if (typeof data !== 'string' || !data.length) throw new FhirError(422, 'required', 'Binary.data (base64) es obligatorio');
    if (Buffer.from(data, 'base64').length > config.maxBinaryBytes) throw new FhirError(413, 'too-costly', `El sandbox admite binarios de hasta ${config.maxBinaryBytes} bytes`);
  } else if (Buffer.isBuffer(req.body) && req.body.length) {
    contentType = (req.get('Content-Type') || '').split(';')[0].trim();
    if (contentType === 'text/xml') contentType = 'application/xml';
    data = req.body.toString('base64');
  } else {
    throw new FhirError(400, 'required', 'Cuerpo vacío: enviar el PDF/XML con su Content-Type o un recurso Binary JSON');
  }
  if (!['application/pdf', 'application/xml'].includes(contentType)) {
    throw new FhirError(415, 'not-supported', `Nivel 1 admite application/pdf o application/xml (recibido "${contentType}")`);
  }
  const saved = store.create(T.Binary, { resourceType: 'Binary', contentType, data }, key(req.params.slug, store.newId()));
  const v = publicView(saved, req.params.slug);
  const url = `${req.repoBase}/Binary/${v.id}`;
  send(res, 201, { ...v, data: undefined, size: Buffer.from(data, 'base64').length, url }, { Location: url });
});

router.get('/Binary/:id', (req, res) => {
  const bin = store.get(T.Binary, key(req.params.slug, req.params.id));
  if (!bin) throw new FhirError(404, 'not-found', 'Binary no encontrado en el repositorio del dominio');
  serveBinary(res, publicView(bin, req.params.slug), req.get('Accept'));
});

// ---------------------------------------------------------------- Composition / Condition
function makeCrud(type, validate, extraHeaders) {
  router.post(`/${type}`, (req, res) => {
    const issues = enforce(req, validate(req.body));
    const body = { ...req.body };
    delete body.id;
    const saved = publicView(store.create(T[type], body, key(req.params.slug, store.newId())), req.params.slug);
    const url = `${req.repoBase}/${type}/${saved.id}`;
    send(res, 201, saved, { Location: url, ...validationHeaders(req, issues), ...(extraHeaders ? extraHeaders(saved) : {}) });
  });
  router.put(`/${type}/:id`, (req, res) => {
    if (!isValidId(req.params.id) || !store.has(T[type], key(req.params.slug, req.params.id))) {
      throw new FhirError(404, 'not-found', `${type}/${req.params.id} no existe en el repositorio del dominio`);
    }
    const issues = enforce(req, validate(req.body));
    const saved = publicView(store.update(T[type], key(req.params.slug, req.params.id), req.body), req.params.slug);
    send(res, 200, saved, { ...validationHeaders(req, issues), ...(extraHeaders ? extraHeaders(saved) : {}) });
  });
  router.get(`/${type}/:id`, (req, res) => {
    const r = store.get(T[type], key(req.params.slug, req.params.id));
    if (!r) throw new FhirError(404, 'not-found', `${type}/${req.params.id} no existe en el repositorio del dominio`);
    send(res, 200, publicView(r, req.params.slug));
  });
}
makeCrud('Composition', validateCompositionEpicrisis, (c) => ({ 'X-Sandbox-Epicrisis-Level': String(epicrisisLevel(c)) }));
makeCrud('Condition', validateConditionEpicrisis);

router.get('/', (req, res) => {
  const prefix = `${req.params.slug}/`;
  const entries = [];
  for (const [type, st] of Object.entries(T)) {
    store.all(st).filter((r) => r.id.startsWith(prefix)).forEach((r) => {
      const id = r.id.slice(prefix.length);
      entries.push({ fullUrl: `${req.repoBase}/${type}/${id}`, resource: type === 'Binary' ? { resourceType: 'Binary', id, contentType: r.contentType, meta: r.meta } : publicView(r, req.params.slug) });
    });
  }
  send(res, 200, { resourceType: 'Bundle', type: 'collection', total: entries.length, entry: entries });
});

/** Lectura interna para el Proxy Central. */
function readInternal(slug, type, id) {
  if (!T[type] || !SLUG.test(slug)) return null;
  const r = store.get(T[type], key(slug, id));
  return r ? publicView(r, slug) : null;
}

module.exports = { router, readInternal, serveBinary, CONTENT_TYPES };
