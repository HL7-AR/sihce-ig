'use strict';

const crypto = require('crypto');

const FHIR_JSON = 'application/fhir+json; charset=utf-8';

const SYS = {
  v2_0203: 'http://terminology.hl7.org/CodeSystem/v2-0203',
  renaperDni: 'http://renaper.gob.ar/dni',
  personaGlobal: 'http://sihce.gob.ar/persona',
  loinc: 'http://loinc.org',
  icd10: 'http://hl7.org/fhir/sid/icd-10',
  consentScope: 'http://terminology.hl7.org/CodeSystem/consentscope',
  participationType: 'http://terminology.hl7.org/CodeSystem/v3-ParticipationType',
  privacyLevel: 'http://sihce.gob.ar/CodeSystem/privacy-level',
  confidentiality: 'http://terminology.hl7.org/CodeSystem/v3-Confidentiality',
};

const PROFILE = {
  patient: 'http://sihce.gob.ar/StructureDefinition/PatientXBA',
  consent: 'http://sihce.gob.ar/StructureDefinition/ConsentSIHCE',
  docRef: 'http://sihce.gob.ar/StructureDefinition/DocumentReferenceSIHCE',
  composition: 'http://sihce.gob.ar/StructureDefinition/CompositionEpicrisisSIHCE',
  condition: 'http://sihce.gob.ar/StructureDefinition/ConditionEpicrisisSIHCE',
  patchParams: 'http://sihce.gob.ar/StructureDefinition/parametros-patch-identifier-sihce',
  sdmParams: 'http://sihce.gob.ar/StructureDefinition/parametros-update-sdm-sihce',
};

/** Error que se serializa como OperationOutcome. */
class FhirError extends Error {
  constructor(status, code, diagnostics, extra = {}) {
    super(diagnostics);
    this.status = status;
    this.code = code;
    this.issues = extra.issues;
    this.expression = extra.expression;
  }
}

function operationOutcome(issues) {
  return {
    resourceType: 'OperationOutcome',
    issue: issues.map((i) => {
      const out = { severity: i.severity || 'error', code: i.code || 'processing' };
      if (i.diagnostics) out.diagnostics = i.diagnostics;
      if (i.expression) out.expression = [].concat(i.expression);
      return out;
    }),
  };
}

function send(res, status, resource, headers = {}) {
  res.status(status);
  res.set('Content-Type', FHIR_JSON);
  for (const [k, v] of Object.entries(headers)) if (v !== undefined) res.set(k, v);
  res.send(JSON.stringify(resource, null, 2));
}

function sendError(res, err) {
  const issues = err.issues && err.issues.length
    ? err.issues
    : [{ severity: 'error', code: err.code || 'processing', diagnostics: err.message, expression: err.expression }];
  send(res, err.status || 500, operationOutcome(issues));
}

function searchBundle(baseUrl, resources, selfUrl) {
  return {
    resourceType: 'Bundle',
    id: crypto.randomUUID(),
    meta: { lastUpdated: new Date().toISOString() },
    type: 'searchset',
    total: resources.length,
    link: [{ relation: 'self', url: selfUrl }],
    entry: resources.map((r) => ({
      fullUrl: `${baseUrl}/${r.resourceType}/${r.id}`,
      resource: r,
      search: { mode: 'match' },
    })),
  };
}

function historyBundle(baseUrl, versions, selfUrl) {
  return {
    resourceType: 'Bundle',
    id: crypto.randomUUID(),
    type: 'history',
    total: versions.length,
    link: [{ relation: 'self', url: selfUrl }],
    entry: versions
      .slice()
      .reverse()
      .map((r) => ({
        fullUrl: `${baseUrl}/${r.resourceType}/${r.id}/_history/${r.meta.versionId}`,
        resource: r,
        request: { method: r.meta.versionId === '1' ? 'POST' : 'PUT', url: `${r.resourceType}/${r.id}` },
        response: { status: r.meta.versionId === '1' ? '201 Created' : '200 OK', lastModified: r.meta.lastUpdated },
      })),
  };
}

/** Token FHIR "system|value" -> {system, value}. "|value" o "value" -> system indefinido. */
function parseToken(token) {
  if (token === undefined || token === null) return null;
  const s = String(token);
  const idx = s.indexOf('|');
  if (idx === -1) return { system: undefined, value: s };
  return { system: s.slice(0, idx) || undefined, value: s.slice(idx + 1) };
}

function codings(cc) {
  return (cc && Array.isArray(cc.coding)) ? cc.coding : [];
}

function hasCoding(cc, system, code) {
  return codings(cc).some((c) => c.system === system && c.code === code);
}

function clone(o) {
  return JSON.parse(JSON.stringify(o));
}

/** id lógico FHIR: [A-Za-z0-9\-\.]{1,64} */
function isValidId(id) {
  return typeof id === 'string' && /^[A-Za-z0-9\-.]{1,64}$/.test(id);
}

function newOpaqueId(prefix) {
  return `${prefix}-${crypto.randomBytes(6).toString('hex')}`;
}

module.exports = {
  FHIR_JSON,
  SYS,
  PROFILE,
  FhirError,
  operationOutcome,
  send,
  sendError,
  searchBundle,
  historyBundle,
  parseToken,
  codings,
  hasCoding,
  clone,
  isValidId,
  newOpaqueId,
};
