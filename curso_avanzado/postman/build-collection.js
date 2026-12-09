#!/usr/bin/env node
'use strict';

/**
 * Genera SIHCE-Sandbox.postman_collection.json (Postman v2.1).
 * Uso: node build-collection.js
 * Variables de colección: host, nn (número de alumno) y derivadas; los scripts de test guardan
 * pid, consentId, pdfUrl y docId para encadenar los pasos.
 */

const fs = require('fs');
const path = require('path');

const MR = (v) => ({ use: 'secondary', type: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/v2-0203', code: 'MR' }] }, system: '{{dominio}}', value: v });
const NI = { use: 'official', type: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/v2-0203', code: 'NI' }] }, system: 'http://renaper.gob.ar/dni', value: '{{dni}}' };
const patient = (mr, nameText = 'YANINA GABRIELA PALUMBO', given = ['YANINA', 'GABRIELA']) => ({
  resourceType: 'Patient',
  meta: { profile: ['http://sihce.gob.ar/StructureDefinition/PatientXBA'] },
  identifier: [MR(mr), NI],
  name: [{ use: 'official', text: nameText, family: 'PALUMBO', given }],
  gender: 'female',
  birthDate: '1984-09-25',
});
const consent = (provision, dateTime, withId) => ({
  resourceType: 'Consent',
  ...(withId ? { id: '{{consentId}}' } : {}),
  meta: { profile: ['http://sihce.gob.ar/StructureDefinition/ConsentSIHCE'] },
  status: 'active',
  scope: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/consentscope', code: 'patient-privacy' }] },
  category: [{ coding: [{ system: 'http://loinc.org', code: '59284-0', display: 'Consent Document' }] }],
  patient: { reference: 'Patient/{{pid}}' },
  dateTime,
  provision,
});
const hospital = (level) => ({
  actor: [{
    role: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/v3-ParticipationType', code: 'IRCP' }] },
    reference: { type: 'Organization', identifier: { system: '{{dominio}}/Organization', value: 'hosp-central' } },
  }],
  ...(level ? { securityLabel: [{ system: 'http://sihce.gob.ar/CodeSystem/privacy-level', code: level }] } : {}),
});
const docQuery = '{{base}}/DocumentReference?patient.identifier=http://sihce.gob.ar/persona|{{pid}}&type=http://loinc.org|18842-5&status=current';

const expectStatus = (code) => `pm.test('HTTP ${code}', () => pm.response.to.have.status(${code}));`;

function req(name, method, url, { body, headers = [], tests = [], description, rawFile } = {}) {
  const h = [{ key: 'Accept', value: 'application/fhir+json' }, { key: 'X-Road-Client', value: '{{xroad}}' }, ...headers];
  const item = { name, request: { method, header: h, url: { raw: url } } };
  if (description) item.request.description = description;
  if (body) {
    h.push({ key: 'Content-Type', value: 'application/fhir+json' });
    item.request.body = { mode: 'raw', raw: JSON.stringify(body, null, 2), options: { raw: { language: 'json' } } };
  }
  if (rawFile) {
    h.push({ key: 'Content-Type', value: 'application/pdf' });
    item.request.body = { mode: 'file', file: { src: rawFile } };
  }
  if (tests.length) item.event = [{ listen: 'test', script: { type: 'text/javascript', exec: tests } }];
  return item;
}

const orgHeader = [{ key: 'X-SIHCE-Organization', value: '{{dominio}}/Organization|hosp-central' }];

const folders = [
  {
    name: '1 · Persona / federación',
    item: [
      req('Buscar por DNI + sexo', 'GET', '{{base}}/Patient?identifier=http://renaper.gob.ar/dni|{{dni}}&gender=female', { tests: [expectStatus(200)] }),
      req('Validar Patient (PatientXBA)', 'POST', '{{base}}/Patient/$validate', { body: patient('HC-1001') }),
      req('Federar persona', 'POST', '{{base}}/Patient', {
        body: patient('HC-1001'),
        tests: [
          "pm.test('201 o 200', () => pm.expect(pm.response.code).to.be.oneOf([200, 201]));",
          "pm.collectionVariables.set('pid', pm.response.json().id);",
          "console.log('idPersonaGlobal', pm.response.json().id, pm.response.headers.get('X-SIHCE-Federation'));",
        ],
      }),
      req('$patch-identifier', 'POST', '{{base}}/Patient/$patch-identifier', {
        body: {
          resourceType: 'Parameters',
          parameter: [
            { name: 'old-identifier', valueIdentifier: { system: '{{dominio}}', value: 'HC-1001' } },
            { name: 'new-identifier', valueIdentifier: { system: '{{dominio}}', value: 'HC-2001' } },
            { name: 'patient', resource: { resourceType: 'Patient' } },
          ],
        },
        tests: [expectStatus(200)],
      }),
      req('$update-sdm', 'POST', '{{base}}/Patient/$update-sdm', {
        body: { resourceType: 'Parameters', parameter: [{ name: 'patient', resource: patient('HC-2001', 'YANINA G. PALUMBO', ['YANINA', 'G.']) }] },
        tests: [expectStatus(200)],
      }),
    ],
  },
  {
    name: '2 · Documento en el dominio + registro',
    item: [
      req('Publicar PDF en mi repositorio (nivel 1)', 'POST', '{{host}}/dominio/{{slug}}/Binary', {
        rawFile: 'epicrisis-ejemplo.pdf',
        description: 'Seleccionar el archivo sandbox/requests/epicrisis-ejemplo.pdf en la pestaña Body.',
        tests: [expectStatus(201), "pm.collectionVariables.set('pdfUrl', pm.response.headers.get('Location'));"],
      }),
      req('Registrar DocumentReference', 'POST', '{{base}}/DocumentReference', {
        body: {
          resourceType: 'DocumentReference',
          meta: { profile: ['http://sihce.gob.ar/StructureDefinition/DocumentReferenceSIHCE'] },
          status: 'current',
          type: { coding: [{ system: 'http://loinc.org', code: '18842-5', display: 'Discharge summary' }] },
          subject: { reference: 'Patient/{{pid}}' },
          identifier: [{ system: '{{dominio}}/documento', value: 'EP-2026-0001' }],
          date: '2026-12-05T10:00:00-03:00',
          custodian: { identifier: { system: '{{dominio}}', value: '{{slug}}' }, display: 'Hospital alumno {{nn}}' },
          content: [{ attachment: { url: '{{pdfUrl}}', contentType: 'application/pdf', title: 'Epicrisis EP-2026-0001' } }],
        },
        tests: [expectStatus(201), "pm.collectionVariables.set('docId', pm.response.json().id);"],
      }),
    ],
  },
  {
    name: '3 · Consentimiento y consulta',
    item: [
      req('ITI-67 sin consentimiento (403)', 'GET', docQuery, { tests: [expectStatus(403)] }),
      req('Consent etapa 1 (opt-in general)', 'POST', '{{base}}/Consent', {
        body: consent({ type: 'permit' }, '2026-12-05'),
        tests: [expectStatus(201), "pm.collectionVariables.set('consentId', pm.response.json().id);"],
      }),
      req('ITI-67 (200, URLs del Proxy)', 'GET', docQuery, {
        tests: [expectStatus(200), "pm.test('URL del Proxy Central', () => pm.expect(pm.response.json().entry[0].resource.content[0].attachment.url).to.include('/Proxy/Binary/'));"],
      }),
      req('ITI-68 descarga vía Proxy', 'GET', '{{host}}/Proxy/Binary/{{docId}}', { headers: [{ key: 'Accept', value: 'application/pdf' }], tests: [expectStatus(200)] }),
      req('Consent etapa 3 (hospital + confidential)', 'PUT', '{{base}}/Consent/{{consentId}}', { body: consent({ type: 'permit', provision: [hospital('confidential')] }, '2026-12-06', true), tests: [expectStatus(200)] }),
      req('ITI-67 sin hospital (403)', 'GET', docQuery, { tests: [expectStatus(403)] }),
      req('ITI-67 con hospital (200)', 'GET', docQuery, { headers: orgHeader, tests: [expectStatus(200)] }),
      req('MCC: $evaluate', 'GET', '{{base}}/Consent/$evaluate?patient=Patient/{{pid}}', { headers: orgHeader }),
      req('Consent opt-out general', 'PUT', '{{base}}/Consent/{{consentId}}', { body: consent({ type: 'deny' }, '2026-12-07', true), tests: [expectStatus(200)] }),
      req('Historial del Consent', 'GET', '{{base}}/Consent/{{consentId}}/_history'),
    ],
  },
  {
    name: '4 · Auditoría',
    item: [
      req('AuditEvent del paciente', 'GET', '{{base}}/AuditEvent?patient=Patient/{{pid}}&_count=20'),
      req('AuditEvent ITI-68 denegados', 'GET', '{{base}}/AuditEvent?patient=Patient/{{pid}}&subtype=ITI-68&outcome=4'),
    ],
  },
];

const collection = {
  info: {
    name: 'SIHCE Sandbox — Curso avanzado',
    description: 'Flujo completo de la Guía SIHCE contra el sandbox: federación, documento, consentimiento, ITI-67, ITI-68 y auditoría. Configurar host y nn (número de alumno) en las variables de la colección. Solo datos sintéticos.',
    schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
  },
  variable: [
    { key: 'host', value: 'https://sihce-sandbox-569660039899.southamerica-east1.run.app' },
    { key: 'nn', value: '07' },
    { key: 'base', value: '{{host}}/fhir' },
    { key: 'dominio', value: 'https://curso.sihce.ar/alumno-{{nn}}' },
    { key: 'slug', value: 'alumno-{{nn}}' },
    { key: 'dni', value: '90{{nn}}0001' },
    { key: 'xroad', value: 'DEV/GOB/12345/Cons-ALUMNO{{nn}}' },
    { key: 'pid', value: '' },
    { key: 'consentId', value: '' },
    { key: 'pdfUrl', value: '' },
    { key: 'docId', value: '' },
  ],
  item: folders,
};

const out = path.join(__dirname, 'SIHCE-Sandbox.postman_collection.json');
fs.writeFileSync(out, `${JSON.stringify(collection, null, 2)}\n`);
console.log(`Escrito ${out}`);
