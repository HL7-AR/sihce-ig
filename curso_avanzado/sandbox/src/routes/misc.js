'use strict';

/**
 * Rutas de soporte:
 *  GET  /metadata                               CapabilityStatement
 *  POST /{tipo}/$validate[?profile=...]          validación contra perfiles SIHCE (OperationOutcome)
 *  GET  /AuditEvent?patient=Patient/{id}&subtype=ITI-67&_count=
 *  GET  /StructureDefinition|ValueSet|CodeSystem|NamingSystem[/{id}]   artefactos de la guía
 */

const fs = require('fs');
const path = require('path');
const express = require('express');
const store = require('../store');
const { send, FhirError, searchBundle, operationOutcome, PROFILE } = require('../fhir');
const { modeFor, strip } = require('../validation');
const { validatePatientXBA } = require('../validation/patient');
const { validateConsentSIHCE } = require('../validation/consent');
const { validateDocumentReferenceSIHCE, validateCompositionEpicrisis, validateConditionEpicrisis } = require('../validation/documents');
const { validatePatchIdentifierParams, validateUpdateSdmParams } = require('../validation/parameters');

const router = express.Router();

// ---------------------------------------------------------------- artefactos de conformidad
const CONFORMANCE_TYPES = ['StructureDefinition', 'ValueSet', 'CodeSystem', 'NamingSystem'];
const conformance = new Map(CONFORMANCE_TYPES.map((t) => [t, new Map()]));
const confDir = path.join(__dirname, '..', '..', 'conformance');
if (fs.existsSync(confDir)) {
  for (const f of fs.readdirSync(confDir).filter((x) => x.endsWith('.json'))) {
    const r = JSON.parse(fs.readFileSync(path.join(confDir, f), 'utf8'));
    if (conformance.has(r.resourceType)) conformance.get(r.resourceType).set(r.id, r);
  }
}

CONFORMANCE_TYPES.forEach((type) => {
  router.get(`/${type}`, (req, res) => {
    let list = Array.from(conformance.get(type).values());
    if (req.query.url) list = list.filter((r) => r.url === req.query.url);
    if (req.query.name) list = list.filter((r) => String(r.name || '').toLowerCase().includes(String(req.query.name).toLowerCase()));
    send(res, 200, searchBundle(req.fhirBase, list, `${req.fhirBase}/${type}`));
  });
  router.get(`/${type}/:id`, (req, res) => {
    const r = conformance.get(type).get(req.params.id);
    if (!r) throw new FhirError(404, 'not-found', `${type}/${req.params.id} no existe`);
    send(res, 200, r);
  });
});

// ---------------------------------------------------------------- $validate
const VALIDATORS = {
  Patient: () => validatePatientXBA,
  Consent: () => validateConsentSIHCE,
  DocumentReference: () => validateDocumentReferenceSIHCE,
  Composition: () => validateCompositionEpicrisis,
  Condition: () => validateConditionEpicrisis,
  Parameters: (profile) => {
    if (/update-sdm/.test(profile || '')) return (r) => validateUpdateSdmParams(r).issues;
    if (/patch-identifier/.test(profile || '')) return (r) => validatePatchIdentifierParams(r).issues;
    return null;
  },
};

router.post(/^\/([A-Za-z]+)\/\$validate$/, (req, res) => {
  const type = req.params[0];
  let resource = req.body;
  // Forma estándar: Parameters con parameter "resource" (y opcional "profile")
  let profile = req.query.profile;
  if (type !== 'Parameters' && resource && resource.resourceType === 'Parameters') {
    const pr = (resource.parameter || []).find((p) => p.name === 'profile');
    if (pr) profile = pr.valueUri || pr.valueCanonical || profile;
    resource = ((resource.parameter || []).find((p) => p.name === 'resource') || {}).resource;
  }
  const factory = VALIDATORS[type];
  const validator = factory && factory(profile);
  if (!validator) {
    throw new FhirError(400, 'not-supported',
      `$validate no disponible para ${type}${type === 'Parameters' ? ' sin profile (indicar ?profile=' + PROFILE.patchParams + ' o ' + PROFILE.sdmParams + ')' : ''}. Tipos: ${Object.keys(VALIDATORS).join(', ')}`);
  }
  if (!resource || resource.resourceType !== type) throw new FhirError(400, 'invalid', `El cuerpo debe ser un ${type} (o Parameters con parameter "resource")`);
  const issues = validator(resource);
  const { rejected, issues: resolved } = issues.resolve(modeFor(req));
  const list = strip(resolved);
  if (!list.length) list.push({ severity: 'information', code: 'informational', diagnostics: `Sin observaciones: conforma ${issues.profileName}` });
  const oo = operationOutcome(list);
  send(res, 200, oo, { 'X-Sandbox-Validation': `profile=${issues.profileName}; mode=${modeFor(req)}; valid=${!rejected}` });
});

// ---------------------------------------------------------------- AuditEvent (solo lectura)
router.get('/AuditEvent', (req, res) => {
  let list = store.all('AuditEvent');
  if (req.query.patient) {
    const ref = `Patient/${String(req.query.patient).replace(/^.*Patient\//, '')}`;
    list = list.filter((a) => (a.entity || []).some((e) => e.what && e.what.reference === ref));
  }
  if (req.query.entity) list = list.filter((a) => (a.entity || []).some((e) => e.what && String(e.what.reference).startsWith(String(req.query.entity))));
  if (req.query.subtype) list = list.filter((a) => (a.subtype || []).some((s) => s.code === String(req.query.subtype).split('|').pop()));
  if (req.query.outcome) list = list.filter((a) => a.outcome === req.query.outcome);
  if (req.query.agent) list = list.filter((a) => (a.agent || []).some((g) => g.who && (g.who.display === req.query.agent || (g.who.identifier && g.who.identifier.value === req.query.agent))));
  if (!req.query.patient && !req.query.entity && !req.query.agent) {
    throw new FhirError(400, 'required', 'Indicar patient=Patient/{id}, entity=... o agent=... (por ejemplo el X-Road-Client)');
  }
  const count = Math.min(parseInt(req.query._count || '50', 10) || 50, 200);
  list = list.slice().sort((a, b) => (a.recorded < b.recorded ? 1 : -1)).slice(0, count);
  send(res, 200, searchBundle(req.fhirBase, list, `${req.fhirBase}/AuditEvent?${new URLSearchParams(req.query)}`));
});

router.get('/AuditEvent/:id', (req, res) => {
  const a = store.get('AuditEvent', req.params.id);
  if (!a) throw new FhirError(404, 'not-found', `AuditEvent/${req.params.id} no existe`);
  send(res, 200, a);
});

// ---------------------------------------------------------------- CapabilityStatement
router.get('/metadata', (req, res) => {
  const sp = (name, type, doc) => ({ name, type, documentation: doc });
  send(res, 200, {
    resourceType: 'CapabilityStatement',
    status: 'active',
    date: new Date().toISOString().slice(0, 10),
    publisher: 'Curso avanzado SIHCE — sandbox',
    kind: 'instance',
    software: { name: 'sihce-sandbox', version: '1.0.0' },
    implementation: { description: 'Sandbox didáctico de la Guía de Implementación FHIR SIHCE. SIN AUTORIZACIÓN: usar solo datos sintéticos.', url: req.fhirBase },
    fhirVersion: '4.0.1',
    format: ['application/fhir+json'],
    implementationGuide: ['http://sihce.gob.ar/ImplementationGuide/SIHCE.fhir.core'],
    rest: [{
      mode: 'server',
      documentation: 'Contexto del solicitante simulado: X-Road-Client, X-SIHCE-Organization ({uri-dominio}/Organization|{id}) o Bearer JWT (sin verificar) con organization_domain y organization_identifier. Validación: X-Sandbox-Validation-Mode: strict|lenient.',
      resource: [
        {
          type: 'Patient',
          supportedProfile: [PROFILE.patient],
          interaction: [{ code: 'read' }, { code: 'search-type' }, { code: 'create' }, { code: 'history-instance' }],
          searchParam: [sp('identifier', 'token', 'Obligatorio junto con gender'), sp('gender', 'token', 'Obligatorio junto con identifier')],
          operation: [
            { name: 'patch-identifier', definition: 'http://sihce.gob.ar/OperationDefinition/patch-identifier', documentation: 'Parameters ' + PROFILE.patchParams },
            { name: 'update-sdm', definition: 'http://sihce.gob.ar/OperationDefinition/update-sdm', documentation: 'Parameters ' + PROFILE.sdmParams },
            { name: 'validate', definition: 'http://hl7.org/fhir/OperationDefinition/Resource-validate' },
          ],
        },
        {
          type: 'Consent',
          supportedProfile: [PROFILE.consent],
          versioning: 'versioned',
          interaction: [{ code: 'read' }, { code: 'vread' }, { code: 'update' }, { code: 'create' }, { code: 'search-type' }, { code: 'history-instance' }],
          searchParam: [sp('patient.identifier', 'token', 'p. ej. http://sihce.gob.ar/persona|{idPersonaGlobal}'), sp('patient', 'reference', ''), sp('status', 'token', '')],
          operation: [{ name: 'evaluate', definition: 'http://sihce.gob.ar/sandbox/OperationDefinition/consent-evaluate', documentation: 'Propio del sandbox: decisión del MCC para el solicitante' }],
        },
        {
          type: 'DocumentReference',
          supportedProfile: [PROFILE.docRef],
          interaction: [{ code: 'read' }, { code: 'update' }, { code: 'create' }, { code: 'search-type' }],
          searchParam: [sp('patient.identifier', 'token', 'Obligatorio (ITI-67)'), sp('patient', 'reference', ''), sp('type', 'token', ''), sp('date', 'date', ''), sp('status', 'token', '')],
          documentation: 'ITI-67 requiere Consent activo (MCC). Las URLs devueltas apuntan al Proxy Central: GET {base}/Proxy/Binary/{id} (ITI-68).',
        },
        {
          type: 'AuditEvent',
          interaction: [{ code: 'read' }, { code: 'search-type' }],
          searchParam: [sp('patient', 'reference', ''), sp('entity', 'reference', ''), sp('subtype', 'token', 'ITI-67 | ITI-68 | create | update'), sp('agent', 'string', 'X-Road-Client o id de organización'), sp('outcome', 'token', '0 | 4')],
        },
        ...['StructureDefinition', 'ValueSet', 'CodeSystem', 'NamingSystem'].map((type) => ({ type, interaction: [{ code: 'read' }, { code: 'search-type' }] })),
      ],
    }],
  });
});

module.exports = router;
