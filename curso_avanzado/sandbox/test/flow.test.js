'use strict';

/**
 * Flujo completo SIHCE contra el sandbox (también sirve como solución de referencia del curso):
 * federación -> id local -> SDM -> consentimiento (etapas 1-3, opt-out) -> publicación en dominio ->
 * registro documental -> consulta ITI-67 -> descarga ITI-68 -> auditoría.
 */

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { createApp } = require('../src/server');

let server;
let B; // origin
let F; // base FHIR

const DOMAIN = 'https://curso.sihce.ar/alumno-99';
const SLUG = 'alumno-99';
const HOSP = { system: `${DOMAIN}/Organization`, value: 'hosp-central' };
const OTHER_HOSP = { system: 'https://curso.sihce.ar/alumno-98/Organization', value: 'hosp-x' };
const MR = (value, system = DOMAIN) => ({ use: 'secondary', type: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/v2-0203', code: 'MR' }] }, system, value });
const NI = (value) => ({ use: 'official', type: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/v2-0203', code: 'NI' }] }, system: 'http://renaper.gob.ar/dni', value });

function patient(over = {}) {
  return {
    resourceType: 'Patient',
    meta: { profile: ['http://sihce.gob.ar/StructureDefinition/PatientXBA'] },
    identifier: [MR('HC-1001'), NI('99001001')],
    name: [{ use: 'official', text: 'YANINA GABRIELA PALUMBO', family: 'PALUMBO', given: ['YANINA', 'GABRIELA'] }],
    gender: 'female',
    birthDate: '1984-09-25',
    ...over,
  };
}

function consent(pid, provision) {
  return {
    resourceType: 'Consent',
    meta: { profile: ['http://sihce.gob.ar/StructureDefinition/ConsentSIHCE'] },
    status: 'active',
    scope: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/consentscope', code: 'patient-privacy' }] },
    category: [{ coding: [{ system: 'http://loinc.org', code: '59284-0', display: 'Consent Document' }] }],
    patient: { reference: `Patient/${pid}` },
    dateTime: '2026-12-01',
    provision,
  };
}

function hospitalProvision(org, level) {
  const p = {
    actor: [{
      role: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/v3-ParticipationType', code: 'IRCP' }] },
      reference: { type: 'Organization', identifier: org },
    }],
  };
  if (level) p.securityLabel = [{ system: 'http://sihce.gob.ar/CodeSystem/privacy-level', code: level }];
  return p;
}

async function call(method, url, { body, headers = {}, raw } = {}) {
  const h = { Accept: 'application/fhir+json', ...headers };
  let payload;
  if (raw) payload = raw;
  else if (body !== undefined) {
    payload = JSON.stringify(body);
    h['Content-Type'] = h['Content-Type'] || 'application/fhir+json';
  }
  const res = await fetch(url.startsWith('http') ? url : `${F}${url}`, { method, headers: h, body: payload });
  const ct = res.headers.get('content-type') || '';
  const data = /json/.test(ct) ? await res.json() : Buffer.from(await res.arrayBuffer());
  return { status: res.status, headers: res.headers, body: data };
}

const org = (o) => ({ 'X-SIHCE-Organization': `${o.system}|${o.value}`, 'X-Road-Client': 'DEV/GOB/99/Cons-ALUMNO99' });
const diag = (r) => (r.body.issue || []).map((i) => `${i.severity}: ${i.diagnostics}`).join('\n');

const st = {};

before(async () => {
  server = http.createServer(createApp());
  await new Promise((r) => server.listen(0, r));
  B = `http://localhost:${server.address().port}`;
  F = `${B}/fhir`;
});
after(() => server.close());

// ------------------------------------------------------------------ Persona
test('búsqueda exige identifier + gender', async () => {
  const r = await call('GET', '/Patient?identifier=http://renaper.gob.ar/dni|99001001');
  assert.equal(r.status, 400);
});

test('el ejemplo de la página de Operaciones (sin name.text) falla en strict y pasa en lenient', async () => {
  const p = patient({ identifier: [MR('HC-X'), NI('99001999')], name: [{ use: 'official', family: 'PALUMBO', given: ['YANINA'] }] });
  const strict = await call('POST', '/Patient/$validate', { body: p });
  assert.match(diag(strict), /name\[oficial\]\.text es obligatorio/);
  const r = await call('POST', '/Patient', { body: p, headers: { 'X-Sandbox-Validation-Mode': 'strict' } });
  assert.equal(r.status, 422);
  const r2 = await call('POST', '/Patient', { body: p, headers: { 'X-Sandbox-Validation-Mode': 'lenient' } });
  assert.equal(r2.status, 201, diag(r2));
  assert.match(r2.headers.get('x-sandbox-validation'), /warnings=1/);
});

test('federación: alta crea idPersonaGlobal; repetir es idempotente', async () => {
  const r = await call('POST', '/Patient', { body: patient() });
  assert.equal(r.status, 201, diag(r));
  assert.match(r.body.id, /^\d{9}$/);
  assert.equal(r.headers.get('location'), `${F}/Patient/${r.body.id}`);
  assert.equal(r.headers.get('x-sihce-federation'), 'created');
  st.pid = r.body.id;
  const again = await call('POST', '/Patient', { body: patient() });
  assert.equal(again.status, 200);
  assert.equal(again.body.id, st.pid);
  assert.equal(again.headers.get('x-sihce-federation'), 'already-federated');
});

test('federación desde otro dominio vincula a la misma persona', async () => {
  const other = 'https://curso.sihce.ar/alumno-98';
  const r = await call('POST', '/Patient', { body: patient({ identifier: [MR('LOC-77', other), NI('99001001')] }) });
  assert.equal(r.status, 200);
  assert.equal(r.body.id, st.pid);
  assert.deepEqual(r.body.identifier.map((i) => i.system).sort(), ['http://renaper.gob.ar/dni', other].sort());
  const s = await call('GET', '/Patient?identifier=http://renaper.gob.ar/dni|99001001&gender=female');
  assert.equal(s.body.total, 1);
  assert.equal(s.body.entry[0].resource.identifier.length, 3);
});

test('federación con fecha de nacimiento distinta -> 409', async () => {
  const r = await call('POST', '/Patient', { body: patient({ birthDate: '1984-09-26' }) });
  assert.equal(r.status, 409);
});

test('$patch-identifier cambia el id local del dominio', async () => {
  const r = await call('POST', '/Patient/$patch-identifier', {
    body: {
      resourceType: 'Parameters',
      parameter: [
        { name: 'old-identifier', valueIdentifier: { system: DOMAIN, value: 'HC-1001' } },
        { name: 'new-identifier', valueIdentifier: { system: DOMAIN, value: 'HC-2001' } },
        { name: 'patient', resource: { resourceType: 'Patient' } },
      ],
    },
  });
  assert.equal(r.status, 200, diag(r));
  assert.ok(r.body.identifier.some((i) => i.system === DOMAIN && i.value === 'HC-2001'));
  const s = await call('GET', `/Patient?identifier=${encodeURIComponent(`${DOMAIN}|HC-2001`)}&gender=female`);
  assert.equal(s.body.total, 1);
});

test('$update-sdm actualiza datos mínimos (no el DNI)', async () => {
  const p = patient({ identifier: [MR('HC-2001'), NI('99001001')], name: [{ use: 'official', text: 'YANINA G. PALUMBO', family: 'PALUMBO', given: ['YANINA', 'G.'] }] });
  const r = await call('POST', '/Patient/$update-sdm', { body: { resourceType: 'Parameters', parameter: [{ name: 'patient', resource: p }] } });
  assert.equal(r.status, 200, diag(r));
  assert.equal(r.body.name[0].text, 'YANINA G. PALUMBO');
  const bad = await call('POST', '/Patient/$update-sdm', { body: { resourceType: 'Parameters', parameter: [{ name: 'patient', resource: { ...p, identifier: [MR('HC-2001'), NI('11111111')] } }] } });
  assert.equal(bad.status, 422);
});

// ------------------------------------------------------------------ Documentos en el dominio
test('dominio publica PDF (nivel 1) y Composition (nivel 3)', async () => {
  const pdf = Buffer.from('%PDF-1.4\n% epicrisis de prueba\n%%EOF\n');
  const b = await call('POST', `${B}/dominio/${SLUG}/Binary`, { raw: pdf, headers: { 'Content-Type': 'application/pdf' } });
  assert.equal(b.status, 201, JSON.stringify(b.body));
  st.binUrl = b.headers.get('location');

  const cond = await call('POST', `${B}/dominio/${SLUG}/Condition`, {
    body: {
      resourceType: 'Condition',
      clinicalStatus: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/condition-clinical', code: 'active' }] },
      code: { coding: [{ system: 'http://hl7.org/fhir/sid/icd-10', code: 'J18.9' }] },
      subject: { reference: `Patient/${st.pid}` },
    },
  });
  assert.equal(cond.status, 201, diag(cond));
  const comp = await call('POST', `${B}/dominio/${SLUG}/Composition`, {
    body: {
      resourceType: 'Composition',
      status: 'final',
      type: { coding: [{ system: 'http://loinc.org', code: '18842-5' }] },
      subject: { reference: `Patient/${st.pid}` },
      date: '2026-12-05T10:00:00-03:00',
      author: [{ display: 'Hospital alumno 99' }],
      title: 'Epicrisis',
      section: [{ code: { coding: [{ system: 'http://loinc.org', code: '46241-6' }] }, text: { status: 'generated', div: '<div xmlns="http://www.w3.org/1999/xhtml">Neumonía</div>' }, entry: [{ reference: `Condition/${cond.body.id}` }] }],
    },
  });
  assert.equal(comp.status, 201, diag(comp));
  assert.equal(comp.headers.get('x-sandbox-epicrisis-level'), '3');
  st.compUrl = comp.headers.get('location');
});

function docRef(url, contentType, value, extra = {}) {
  return {
    resourceType: 'DocumentReference',
    meta: { profile: ['http://sihce.gob.ar/StructureDefinition/DocumentReferenceSIHCE'] },
    status: 'current',
    type: { coding: [{ system: 'http://loinc.org', code: '18842-5', display: 'Discharge summary' }] },
    subject: { reference: `Patient/${st.pid}` },
    identifier: [{ system: `${DOMAIN}/documento`, value }],
    date: '2026-12-05T10:00:00-03:00',
    custodian: { identifier: { system: DOMAIN, value: 'alumno-99' }, display: 'Hospital alumno 99' },
    content: [{ attachment: { url, contentType } }],
    ...extra,
  };
}

test('registro documental: validaciones y alta', async () => {
  const bad = await call('POST', '/DocumentReference', { body: docRef(st.binUrl, 'application/pdf', 'X', { type: { coding: [{ system: 'http://loinc.org', code: '11502-2' }] } }) });
  assert.equal(bad.status, 422);
  const r1 = await call('POST', '/DocumentReference', { body: docRef(st.binUrl, 'application/pdf', 'EP-1') });
  assert.equal(r1.status, 201, diag(r1));
  st.doc1 = r1.body.id;
  const r3 = await call('POST', '/DocumentReference', {
    body: docRef(st.compUrl, 'application/fhir+json', 'EP-3', { securityLabel: [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/v3-Confidentiality', code: 'R' }] }] }),
  });
  assert.equal(r3.status, 201, diag(r3));
  st.doc3 = r3.body.id;
  const dup = await call('POST', '/DocumentReference', { body: docRef(st.binUrl, 'application/pdf', 'EP-1') });
  assert.equal(dup.status, 409);
});

// ------------------------------------------------------------------ Consentimiento + ITI-67/68
const q = () => `/DocumentReference?patient.identifier=${encodeURIComponent(`http://sihce.gob.ar/persona|${st.pid}`)}&type=${encodeURIComponent('http://loinc.org|18842-5')}&status=current`;

test('sin Consent -> 403 en ITI-67 e ITI-68', async () => {
  assert.equal((await call('GET', q())).status, 403);
  assert.equal((await call('GET', `${B}/Proxy/Binary/${st.doc1}`)).status, 403);
});

test('Consent con category del ejemplo de Operaciones (consent-category#healthcare) no conforma', async () => {
  const c = consent(st.pid, { type: 'permit' });
  c.category = [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/consent-category', code: 'healthcare' }] }];
  const r = await call('POST', '/Consent', { body: c });
  assert.equal(r.status, 422);
});

test('etapa 1: opt-in general -> ve documentos normales con URL del Proxy', async () => {
  const r = await call('POST', '/Consent', { body: consent(st.pid, { type: 'permit' }) });
  assert.equal(r.status, 201, diag(r));
  st.consentId = r.body.id;
  const s = await call('GET', q());
  assert.equal(s.status, 200);
  assert.equal(s.headers.get('x-sihce-mcc'), 'permit; stage=1; level=normal');
  assert.equal(s.body.total, 1);
  assert.equal(s.body.entry[0].resource.content[0].attachment.url, `${B}/Proxy/Binary/${st.doc1}`);
  const d = await call('GET', `${B}/Proxy/Binary/${st.doc1}`, { headers: { Accept: 'application/pdf' } });
  assert.equal(d.status, 200);
  assert.match(d.body.toString(), /^%PDF/);
  assert.equal((await call('GET', `${B}/Proxy/Binary/${st.doc3}`)).status, 403);
});

test('etapa 2: autorización por hospital exige contexto del solicitante', async () => {
  const r = await call('PUT', `/Consent/${st.consentId}`, { body: { ...consent(st.pid, { type: 'permit', provision: [hospitalProvision(HOSP)] }), id: st.consentId } });
  assert.equal(r.status, 200, diag(r));
  assert.equal(r.body.meta.versionId, '2');
  assert.equal((await call('GET', q())).status, 403);
  assert.equal((await call('GET', q(), { headers: org(OTHER_HOSP) })).status, 403);
  const ok = await call('GET', q(), { headers: org(HOSP) });
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get('x-sihce-mcc'), 'permit; stage=2; level=normal');
});

test('el hospital también puede declararse con un JWT (claims sin verificar)', async () => {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const jwt = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ organization_domain: DOMAIN, organization_identifier: 'hosp-central', intent_reason: 'Tratamiento' })}.`;
  const r = await call('GET', q(), { headers: { Authorization: `Bearer ${jwt}` } });
  assert.equal(r.status, 200);
});

test('etapa 3: nivel confidential habilita el documento restringido (Composition)', async () => {
  const r = await call('PUT', `/Consent/${st.consentId}`, { body: consent(st.pid, { type: 'permit', provision: [hospitalProvision(HOSP, 'confidential')] }) });
  assert.equal(r.status, 200, diag(r));
  const s = await call('GET', q(), { headers: org(HOSP) });
  assert.equal(s.body.total, 2);
  const d = await call('GET', `${B}/Proxy/Binary/${st.doc3}`, { headers: { ...org(HOSP), Accept: 'application/fhir+json' } });
  assert.equal(d.status, 200);
  assert.equal(d.body.resourceType, 'Composition');
});

test('opt-out general anula todo; el historial conserva las versiones', async () => {
  const r = await call('PUT', `/Consent/${st.consentId}`, { body: consent(st.pid, { type: 'deny' }) });
  assert.equal(r.status, 200);
  assert.equal((await call('GET', q(), { headers: org(HOSP) })).status, 403);
  const h = await call('GET', `/Consent/${st.consentId}/_history`);
  assert.equal(h.body.total, 4);
  const ev = await call('GET', `/Consent/$evaluate?patient=Patient/${st.pid}`);
  assert.equal(ev.body.parameter[0].valueCode, 'deny');
});

test('auditoría: AuditEvent de consultas y descargas (éxitos y denegaciones)', async () => {
  const a = await call('GET', `/AuditEvent?patient=Patient/${st.pid}&subtype=ITI-68&_count=200`);
  assert.equal(a.status, 200);
  const outcomes = a.body.entry.map((e) => e.resource.outcome);
  assert.ok(outcomes.includes('0') && outcomes.includes('4'));
});

// ------------------------------------------------------------------ Varios
test('misma API bajo una ruta con forma X-Road', async () => {
  const r = await call('GET', `${B}/r1/DEV/GOB/005/PROV-SIHCE-QA/Patient/${st.pid}`);
  assert.equal(r.status, 200);
});

test('proxy no hace SSRF a direcciones internas', async () => {
  const r = await call('POST', '/DocumentReference', { body: docRef('http://169.254.169.254/computeMetadata/v1/', 'application/pdf', 'EP-SSRF') });
  assert.equal(r.status, 201);
  await call('PUT', `/Consent/${st.consentId}`, { body: consent(st.pid, { type: 'permit' }) });
  const d = await call('GET', `${B}/Proxy/Binary/${r.body.id}`);
  assert.equal(d.status, 502);
  assert.match(diag(d), /bloqueado/i);
});

test('$validate de Parameters requiere profile', async () => {
  const r = await call('POST', '/Parameters/$validate?profile=http://sihce.gob.ar/StructureDefinition/parametros-update-sdm-sihce', { body: { resourceType: 'Parameters', parameter: [] } });
  assert.equal(r.status, 200);
  assert.match(diag(r), /patient/);
});

test('labs: rechazos del registro documental (lab 5)', async () => {
  const cases = [
    docRef(st.binUrl, 'application/pdf', 'R1', { subject: { reference: 'Patient/HC-2001' } }),
    docRef(st.binUrl, 'application/pdf', 'R2', { content: [{ attachment: { url: st.binUrl, contentType: 'application/pdf', data: 'JVBERi0=' } }] }),
    docRef(`${B}/Proxy/Binary/x`, 'application/pdf', 'R3'),
    docRef(st.binUrl, 'application/pdf', 'R4', { date: '2026-12-05' }),
  ];
  for (const c of cases) {
    const r = await call('POST', '/DocumentReference', { body: c });
    assert.equal(r.status, 422, JSON.stringify(c.identifier));
  }
  assert.equal((await call('POST', '/Patient', { body: patient({ gender: 'mujer' }) })).status, 422);
});

test('labs: concurrencia optimista, entered-in-error y auditoría por agent', async () => {
  const cur = await call('GET', `/Consent/${st.consentId}`);
  const stale = await call('PUT', `/Consent/${st.consentId}`, { body: consent(st.pid, { type: 'permit' }), headers: { 'If-Match': 'W/"1"' } });
  assert.equal(stale.status, 412);
  const ok = await call('PUT', `/Consent/${st.consentId}`, { body: consent(st.pid, { type: 'permit' }), headers: { 'If-Match': cur.headers.get('etag') } });
  assert.equal(ok.status, 200);

  const doc = await call('GET', `/DocumentReference/${st.doc1}`);
  assert.equal(doc.status, 200);
  const orig = (await call('POST', '/DocumentReference', { body: docRef(st.binUrl, 'application/pdf', 'EP-ERR') })).body;
  const put = await call('PUT', `/DocumentReference/${orig.id}`, { body: { ...orig, status: 'entered-in-error' } });
  assert.equal(put.status, 200, diag(put));
  assert.equal((await call('GET', `${B}/Proxy/Binary/${orig.id}`)).status, 410);

  const a = await call('GET', '/AuditEvent?agent=DEV/GOB/99/Cons-ALUMNO99&_count=200');
  assert.equal(a.status, 200);
  assert.ok(a.body.total > 0);
});
