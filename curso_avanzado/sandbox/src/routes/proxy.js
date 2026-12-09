'use strict';

/**
 * Proxy Central — descarga ITI-68
 *  GET /Proxy/Binary/{id}[?content=n]
 *
 * SIHCE Core: revalida el consentimiento (MCC), resuelve la URL real del custodio desde el índice
 * y hace proxy pass sincrónico (streaming, sin persistir). El solicitante nunca ve la URL real.
 */

const express = require('express');
const config = require('../config');
const store = require('../store');
const audit = require('../audit');
const mcc = require('../mcc');
const { send, FhirError } = require('../fhir');
const { safeGet } = require('../safefetch');
const { readInternal, serveBinary } = require('./domain');

const router = express.Router();

function internalTarget(urlString, req) {
  let u;
  try {
    u = new URL(urlString);
  } catch (e) {
    return null;
  }
  const hosts = new Set([req.get('host'), ...config.sandboxHosts]);
  if (config.publicBaseUrl) hosts.add(new URL(config.publicBaseUrl).host);
  if (!hosts.has(u.host)) return null;
  const m = /^\/dominio\/([^/]+)\/(Binary|Composition|Condition)\/([^/]+)$/.exec(u.pathname);
  return m ? { slug: m[1], type: m[2], id: m[3] } : null;
}

router.get('/Proxy/Binary/:id', async (req, res, next) => {
  try {
    const doc = store.get('DocumentReference', req.params.id);
    if (!doc) throw new FhirError(404, 'not-found', `Documento ${req.params.id} inexistente en el índice SIHCE`);
    const pid = String(doc.subject.reference).replace(/^Patient\//, '');
    const entity = [{ reference: `DocumentReference/${doc.id}` }];

    const decision = mcc.evaluate(pid, req.ctx);
    if (!mcc.canSee(decision, doc)) {
      const reason = decision.allow ? `Nivel de privacidad insuficiente (${decision.level}) para un documento confidential` : decision.reason;
      audit.record('doc-retrieve', req, { success: false, patientId: pid, entity, description: reason });
      throw new FhirError(403, 'forbidden', reason);
    }
    if (doc.status === 'entered-in-error') {
      audit.record('doc-retrieve', req, { success: false, patientId: pid, entity, description: 'Documento entered-in-error' });
      throw new FhirError(410, 'deleted', 'El documento fue marcado entered-in-error por el dominio emisor');
    }

    const idx = parseInt(req.query.content || '0', 10);
    const att = doc.content && doc.content[idx] && doc.content[idx].attachment;
    if (!att) throw new FhirError(404, 'not-found', `content[${idx}] inexistente`);
    res.set('X-SIHCE-MCC', `permit; stage=${decision.stage}; level=${decision.level}`);

    // 1) Custodio simulado dentro del sandbox (repositorio /dominio/{slug})
    const internal = internalTarget(att.url, req);
    if (internal) {
      const r = readInternal(internal.slug, internal.type, internal.id);
      if (!r) {
        audit.record('doc-retrieve', req, { success: false, patientId: pid, entity, description: `Custodio respondió 404 (${att.url})` });
        throw new FhirError(502, 'transient', 'El hospital custodio no encontró el contenido referenciado (404 en el dominio). Revisar la URL registrada.');
      }
      audit.record('doc-retrieve', req, { success: true, patientId: pid, entity, description: `${decision.reason}. Proxy pass a custodio simulado` });
      if (internal.type === 'Binary') return serveBinary(res, r, req.get('Accept'));
      return send(res, 200, r);
    }

    // 2) Custodio externo (URL pública del alumno), con protección SSRF
    if (!config.allowExternalFetch) {
      throw new FhirError(502, 'transient', 'El proxy pass a custodios externos está deshabilitado en este sandbox: alojar el contenido en /dominio/{slug}/');
    }
    let upstream;
    try {
      upstream = await safeGet(att.url, { accept: req.get('Accept') || att.contentType, timeoutMs: config.externalFetchTimeoutMs });
    } catch (e) {
      const status = e.code === 'TIMEOUT' ? 504 : 502;
      audit.record('doc-retrieve', req, { success: false, patientId: pid, entity, description: `Custodio no disponible: ${e.message}` });
      throw new FhirError(status, e.code === 'TIMEOUT' ? 'timeout' : 'transient', `Hospital custodio no disponible: ${e.message}`);
    }
    if (upstream.status < 200 || upstream.status >= 300) {
      upstream.stream.resume();
      audit.record('doc-retrieve', req, { success: false, patientId: pid, entity, description: `Custodio respondió HTTP ${upstream.status}` });
      throw new FhirError(502, 'transient', `El hospital custodio respondió HTTP ${upstream.status}`);
    }
    audit.record('doc-retrieve', req, { success: true, patientId: pid, entity, description: `${decision.reason}. Proxy pass a ${new URL(att.url).host}` });
    res.status(200).set('Content-Type', upstream.headers['content-type'] || att.contentType);
    upstream.stream.on('error', () => res.destroy());
    upstream.stream.pipe(res);
    return undefined;
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
