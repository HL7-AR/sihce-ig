'use strict';

/**
 * Consentimiento (Operaciones — Consentimiento)
 *  POST /Consent                                   registro (versión 1)
 *  PUT  /Consent/{id}                              nueva versión (opt-out, ampliación, nivel)
 *  GET  /Consent?patient.identifier=...&status=active
 *  GET  /Consent/{id} · /Consent/{id}/_history · /Consent/{id}/_history/{vid}
 *  GET  /Consent/$evaluate?patient.identifier=...  (propio del sandbox: decisión del MCC)
 */

const express = require('express');
const store = require('../store');
const audit = require('../audit');
const mcc = require('../mcc');
const { send, FhirError, searchBundle, historyBundle } = require('../fhir');
const { enforce, validationHeaders } = require('../validation');
const { validateConsentSIHCE } = require('../validation/consent');
const P = require('../patients');

const router = express.Router();

function patientIdOf(consent) {
  return String(consent.patient.reference).replace(/^Patient\//, '');
}

function requirePatient(id) {
  if (!store.has('Patient', id)) {
    throw new FhirError(422, 'business-rule', `Patient/${id} no existe en SIHCE: primero federar a la persona (POST /Patient) y usar el id devuelto (idPersonaGlobal)`);
  }
}

router.post('/Consent', (req, res) => {
  const issues = enforce(req, validateConsentSIHCE(req.body));
  const pid = patientIdOf(req.body);
  requirePatient(pid);
  const body = { ...req.body };
  delete body.id;
  const saved = store.create('Consent', body);
  const stage = (saved.provision.provision || []).length ? ((saved.provision.provision || []).some((p) => (p.securityLabel || []).length) ? 3 : 2) : 1;
  audit.record('consent-create', req, { success: true, patientId: pid, entity: [{ reference: `Consent/${saved.id}/_history/1` }], description: `Consent ${saved.provision.type} (etapa ${stage})` });
  send(res, 201, saved, {
    Location: `${req.fhirBase}/Consent/${saved.id}/_history/1`,
    ETag: 'W/"1"',
    ...validationHeaders(req, issues),
  });
});

router.put('/Consent/:id', (req, res) => {
  const current = store.get('Consent', req.params.id);
  if (!current) throw new FhirError(404, 'not-found', `Consent/${req.params.id} no existe (el sandbox no admite crear con PUT: usar POST)`);
  if (req.body && req.body.id && req.body.id !== req.params.id) {
    throw new FhirError(400, 'invalid', `El id del cuerpo (${req.body.id}) no coincide con el de la URL (${req.params.id})`);
  }
  const ifMatch = req.get('If-Match');
  if (ifMatch && ifMatch.replace(/^W\/"|"$/g, '') !== current.meta.versionId) {
    throw new FhirError(412, 'conflict', `If-Match ${ifMatch} no coincide con la versión vigente W/"${current.meta.versionId}"`);
  }
  const issues = enforce(req, validateConsentSIHCE(req.body));
  if (req.body.patient.reference !== current.patient.reference) {
    throw new FhirError(422, 'business-rule', 'No se puede cambiar el paciente de un Consent existente');
  }
  const saved = store.update('Consent', req.params.id, req.body);
  audit.record('consent-update', req, { success: true, patientId: patientIdOf(saved), entity: [{ reference: `Consent/${saved.id}/_history/${saved.meta.versionId}` }], description: `Consent ${saved.provision.type} (versión ${saved.meta.versionId})` });
  send(res, 200, saved, {
    Location: `${req.fhirBase}/Consent/${saved.id}/_history/${saved.meta.versionId}`,
    ETag: `W/"${saved.meta.versionId}"`,
    ...validationHeaders(req, issues),
  });
});

router.get(/^\/Consent\/\$evaluate$/, (req, res) => {
  const pid = P.resolveSearchPatient(req.query);
  if (!pid) throw new FhirError(404, 'not-found', 'Paciente no encontrado');
  const d = mcc.evaluate(pid, req.ctx);
  send(res, 200, {
    resourceType: 'Parameters',
    parameter: [
      { name: 'decision', valueCode: d.allow ? 'permit' : 'deny' },
      { name: 'reason', valueString: d.reason },
      ...(d.stage ? [{ name: 'stage', valueInteger: d.stage }] : []),
      ...(d.level ? [{ name: 'level', valueCode: d.level }] : []),
      ...(d.consent ? [{ name: 'consent', valueReference: { reference: `Consent/${d.consent.id}/_history/${d.consent.meta.versionId}` } }] : []),
      { name: 'organization', valueString: req.ctx.organization ? `${req.ctx.organization.system || ''}|${req.ctx.organization.value}` : '(no informada)' },
    ],
  });
});

router.get('/Consent', (req, res) => {
  const pid = P.resolveSearchPatient(req.query);
  let list = pid ? store.all('Consent').filter((c) => c.patient && c.patient.reference === `Patient/${pid}`) : [];
  if (req.query.status) {
    const st = String(req.query.status).split(',');
    list = list.filter((c) => st.includes(c.status));
  }
  list = list.slice().sort((a, b) => (a.meta.lastUpdated < b.meta.lastUpdated ? 1 : -1));
  send(res, 200, searchBundle(req.fhirBase, list, `${req.fhirBase}${req.originalUrl.replace(/^.*?\/Consent/, '/Consent')}`));
});

router.get('/Consent/:id/_history/:vid', (req, res) => {
  const v = store.getVersion('Consent', req.params.id, req.params.vid);
  if (!v) throw new FhirError(404, 'not-found', `Consent/${req.params.id}/_history/${req.params.vid} no existe`);
  send(res, 200, v, { ETag: `W/"${v.meta.versionId}"` });
});

router.get('/Consent/:id/_history', (req, res) => {
  const h = store.history('Consent', req.params.id);
  if (!h) throw new FhirError(404, 'not-found', `Consent/${req.params.id} no existe`);
  send(res, 200, historyBundle(req.fhirBase, h, `${req.fhirBase}/Consent/${req.params.id}/_history`));
});

router.get('/Consent/:id', (req, res) => {
  const c = store.get('Consent', req.params.id);
  if (!c) throw new FhirError(404, 'not-found', `Consent/${req.params.id} no existe`);
  send(res, 200, c, { ETag: `W/"${c.meta.versionId}"` });
});

module.exports = router;
