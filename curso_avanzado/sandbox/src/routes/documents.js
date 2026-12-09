'use strict';

/**
 * Registro y consulta documental (Operaciones — Documentos)
 *  POST /DocumentReference          registro de metadatos (URL real en el dominio emisor)
 *  PUT  /DocumentReference/{id}     nueva versión (p. ej. status superseded / entered-in-error)
 *  GET  /DocumentReference?patient.identifier=...&type=&date=&status=     ITI-67 (MCC + URLs del Proxy)
 *  GET  /DocumentReference/{id}     lectura con MCC
 */

const express = require('express');
const store = require('../store');
const audit = require('../audit');
const mcc = require('../mcc');
const { send, FhirError, searchBundle, parseToken, clone, codings } = require('../fhir');
const { enforce, validationHeaders } = require('../validation');
const { validateDocumentReferenceSIHCE } = require('../validation/documents');
const P = require('../patients');

const router = express.Router();

function subjectId(doc) {
  return String(doc.subject.reference).replace(/^Patient\//, '');
}

/** Vista del índice: content.attachment.url apunta al Proxy Central, nunca al custodio. */
function proxied(doc, origin) {
  const out = clone(doc);
  (out.content || []).forEach((c, idx) => {
    if (c.attachment) c.attachment.url = `${origin}/Proxy/Binary/${doc.id}${idx ? `?content=${idx}` : ''}`;
  });
  return out;
}

function mccHeader(d) {
  return d.allow ? `permit; stage=${d.stage}; level=${d.level}` : 'deny';
}

function matchDate(docDate, expr) {
  const m = /^(eq|ne|gt|lt|ge|le|sa|eb)?(.+)$/.exec(expr);
  const op = m[1] || 'eq';
  const val = m[2];
  if (!docDate) return false;
  let a;
  let b;
  if (/T/.test(val)) {
    a = Date.parse(docDate);
    b = Date.parse(val);
    if (Number.isNaN(b)) throw new FhirError(400, 'value', `date inválido: ${expr}`);
  } else {
    if (!/^\d{4}(-\d{2}(-\d{2})?)?$/.test(val)) throw new FhirError(400, 'value', `date inválido: ${expr}`);
    a = docDate.slice(0, val.length);
    b = val;
  }
  switch (op) {
    case 'eq': return a === b;
    case 'ne': return a !== b;
    case 'gt': case 'sa': return a > b;
    case 'lt': case 'eb': return a < b;
    case 'ge': return a >= b;
    case 'le': return a <= b;
    default: return false;
  }
}

function assertUniqueIdentifier(doc, exceptId) {
  for (const idf of doc.identifier || []) {
    const dup = store.all('DocumentReference').find((d) => d.id !== exceptId
      && (d.identifier || []).some((i) => i.system === idf.system && i.value === idf.value));
    if (dup) {
      throw new FhirError(409, 'duplicate',
        `Ya existe un documento registrado con identifier ${idf.system}|${idf.value} (DocumentReference/${dup.id}). Para reemplazarlo: PUT con status superseded/entered-in-error y registrar el nuevo con otro identifier (relatesTo.replaces).`);
    }
  }
}

// ---------------------------------------------------------------- registro
router.post('/DocumentReference', (req, res) => {
  const issues = enforce(req, validateDocumentReferenceSIHCE(req.body));
  const pid = subjectId(req.body);
  if (!store.has('Patient', pid)) {
    throw new FhirError(422, 'business-rule', `subject Patient/${pid} no existe en SIHCE: federar primero y usar el idPersonaGlobal`);
  }
  assertUniqueIdentifier(req.body);
  const body = { ...req.body };
  delete body.id;
  const saved = store.create('DocumentReference', body);
  audit.record('doc-register', req, { success: true, patientId: pid, entity: [{ reference: `DocumentReference/${saved.id}` }], description: 'Registro de metadatos documentales' });
  send(res, 201, saved, {
    Location: `${req.fhirBase}/DocumentReference/${saved.id}/_history/1`,
    ETag: 'W/"1"',
    ...validationHeaders(req, issues),
  });
});

router.put('/DocumentReference/:id', (req, res) => {
  const current = store.get('DocumentReference', req.params.id);
  if (!current) throw new FhirError(404, 'not-found', `DocumentReference/${req.params.id} no existe`);
  if (req.body && req.body.id && req.body.id !== req.params.id) throw new FhirError(400, 'invalid', 'El id del cuerpo no coincide con el de la URL');
  const issues = enforce(req, validateDocumentReferenceSIHCE(req.body));
  if (req.body.subject.reference !== current.subject.reference) throw new FhirError(422, 'business-rule', 'No se puede cambiar el paciente de un documento indexado');
  assertUniqueIdentifier(req.body, current.id);
  const saved = store.update('DocumentReference', current.id, req.body);
  audit.record('doc-register', req, { success: true, patientId: subjectId(saved), entity: [{ reference: `DocumentReference/${saved.id}/_history/${saved.meta.versionId}` }], description: `Actualización de metadatos (status ${saved.status})` });
  send(res, 200, saved, { ETag: `W/"${saved.meta.versionId}"`, ...validationHeaders(req, issues) });
});

// ---------------------------------------------------------------- consulta ITI-67
router.get('/DocumentReference', (req, res) => {
  const pid = P.resolveSearchPatient(req.query);
  const self = `${req.fhirBase}/DocumentReference?${new URLSearchParams(req.query).toString()}`;
  if (!pid) return send(res, 200, searchBundle(req.fhirBase, [], self));

  const decision = mcc.evaluate(pid, req.ctx);
  if (!decision.allow) {
    audit.record('doc-query', req, { success: false, patientId: pid, description: decision.reason, query: self });
    throw new FhirError(403, 'forbidden', decision.reason);
  }

  let docs = store.all('DocumentReference').filter((d) => subjectId(d) === pid);
  if (req.query.type) {
    const t = parseToken(req.query.type);
    docs = docs.filter((d) => codings(d.type).some((c) => c.code === t.value && (!t.system || c.system === t.system)));
  }
  if (req.query.status) {
    const st = String(req.query.status).split(',');
    docs = docs.filter((d) => st.includes(d.status));
  }
  [].concat(req.query.date || []).forEach((expr) => {
    docs = docs.filter((d) => matchDate(d.date, String(expr)));
  });
  const visible = docs.filter((d) => mcc.canSee(decision, d));
  const hidden = docs.length - visible.length;
  visible.sort((a, b) => (a.date < b.date ? 1 : -1));

  audit.record('doc-query', req, {
    success: true,
    patientId: pid,
    description: `${decision.reason}. Devueltos ${visible.length}${hidden ? `, filtrados por nivel de privacidad ${hidden}` : ''}`,
    query: self,
  });
  return send(res, 200, searchBundle(req.fhirBase, visible.map((d) => proxied(d, req.origin)), self), {
    'X-SIHCE-MCC': mccHeader(decision),
  });
});

router.get('/DocumentReference/:id', (req, res) => {
  const doc = store.get('DocumentReference', req.params.id);
  if (!doc) throw new FhirError(404, 'not-found', `DocumentReference/${req.params.id} no existe`);
  const pid = subjectId(doc);
  const decision = mcc.evaluate(pid, req.ctx);
  if (!mcc.canSee(decision, doc)) {
    const reason = decision.allow ? `Nivel de privacidad insuficiente (${decision.level}) para un documento confidential` : decision.reason;
    audit.record('doc-query', req, { success: false, patientId: pid, entity: [{ reference: `DocumentReference/${doc.id}` }], description: reason });
    throw new FhirError(403, 'forbidden', reason);
  }
  audit.record('doc-query', req, { success: true, patientId: pid, entity: [{ reference: `DocumentReference/${doc.id}` }], description: decision.reason });
  send(res, 200, proxied(doc, req.origin), { 'X-SIHCE-MCC': mccHeader(decision), ETag: `W/"${doc.meta.versionId}"` });
});

module.exports = router;
