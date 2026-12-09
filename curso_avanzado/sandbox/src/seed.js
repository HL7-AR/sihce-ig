'use strict';

/**
 * Datos de demostración (sintéticos) para el docente: una persona federada por el dominio
 * "hospital-demo", con opt-in general y dos epicrisis (nivel 1 normal y nivel 3 confidential).
 * Ids fijos para poder referenciarlos en clase. Idempotente.
 */

const store = require('./store');
const { SYS, PROFILE } = require('./fhir');

const DEMO = {
  patientId: '900000001',
  domain: 'https://demo.curso-sihce.ar/hospital-demo',
  slug: 'hospital-demo',
};

// PDF mínimo válido de una página ("Epicrisis DEMO - datos sinteticos")
const PDF = Buffer.from(
  '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n'
  + '3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 144]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj\n'
  + '4 0 obj<</Length 66>>stream\nBT /F1 14 Tf 20 70 Td (Epicrisis DEMO - datos sinteticos) Tj ET\nendstream endobj\n'
  + '5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n',
);

function seed(origin) {
  if (store.has('Patient', DEMO.patientId)) return { created: false, ...DEMO };
  const ref = `Patient/${DEMO.patientId}`;
  store.create('Patient', {
    resourceType: 'Patient',
    meta: { profile: [PROFILE.patient] },
    identifier: [
      { use: 'secondary', type: { coding: [{ system: SYS.v2_0203, code: 'MR' }] }, system: DEMO.domain, value: 'HC-0001' },
      { use: 'official', type: { coding: [{ system: SYS.v2_0203, code: 'NI' }] }, system: SYS.renaperDni, value: '12345678' },
    ],
    active: true,
    name: [{ use: 'official', text: 'Carlos Pereira', family: 'Pereira', given: ['Carlos'] }],
    gender: 'male',
    birthDate: '1939-12-20',
  }, DEMO.patientId);

  store.create('Consent', {
    resourceType: 'Consent',
    meta: { profile: [PROFILE.consent] },
    status: 'active',
    scope: { coding: [{ system: SYS.consentScope, code: 'patient-privacy' }] },
    category: [{ coding: [{ system: SYS.loinc, code: '59284-0', display: 'Consent Document' }] }],
    patient: { reference: ref },
    dateTime: '2026-08-26',
    provision: { type: 'permit' },
  }, 'demo-consent');

  const binKey = `${DEMO.slug}/epicrisis-demo-pdf`;
  store.create('Dominio.Binary', { resourceType: 'Binary', contentType: 'application/pdf', data: PDF.toString('base64') }, binKey);

  store.create('Dominio.Condition', {
    resourceType: 'Condition',
    clinicalStatus: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/condition-clinical', code: 'active' }] },
    code: { coding: [{ system: SYS.icd10, code: 'J18.9', display: 'Pneumonia, unspecified' }] },
    subject: { reference: ref },
  }, `${DEMO.slug}/motivo-demo`);

  const div = (t) => ({ status: 'generated', div: `<div xmlns="http://www.w3.org/1999/xhtml"><p>${t}</p></div>` });
  store.create('Dominio.Composition', {
    resourceType: 'Composition',
    meta: { profile: [PROFILE.composition] },
    status: 'final',
    type: { coding: [{ system: SYS.loinc, code: '18842-5', display: 'Discharge Summary' }] },
    subject: { reference: ref },
    date: '2026-06-08T16:30:00-03:00',
    author: [{ display: 'Hospital DEMO' }],
    title: 'Epicrisis de hospitalización (nivel 3, DEMO)',
    section: [
      { title: 'Motivo de internación', code: { coding: [{ system: SYS.loinc, code: '46241-6' }] }, text: div('Neumonía adquirida en la comunidad.'), entry: [{ reference: 'Condition/motivo-demo' }] },
      { title: 'Diagnóstico de alta', code: { coding: [{ system: SYS.loinc, code: '78375-3' }] }, text: div('Neumonía adquirida en la comunidad, resuelta.') },
      { title: 'Medicación de alta', code: { coding: [{ system: SYS.loinc, code: '75311-1' }] }, text: div('Amoxicilina 500 mg VO c/8h por 5 días.') },
    ],
  }, `${DEMO.slug}/epicrisis-demo-n3`);

  const base = {
    resourceType: 'DocumentReference',
    meta: { profile: [PROFILE.docRef] },
    status: 'current',
    type: { coding: [{ system: SYS.loinc, code: '18842-5', display: 'Discharge summary' }] },
    subject: { reference: ref },
    custodian: { identifier: { system: DEMO.domain, value: 'hospital-demo' }, display: 'Hospital DEMO' },
  };
  store.create('DocumentReference', {
    ...base,
    identifier: [{ system: `${DEMO.domain}/documento`, value: 'EP-DEMO-1' }],
    date: '2026-06-08T14:30:00-03:00',
    content: [{ attachment: { url: `${origin}/dominio/${DEMO.slug}/Binary/epicrisis-demo-pdf`, contentType: 'application/pdf', title: 'Epicrisis DEMO (nivel 1)' } }],
  }, 'doc-demo-n1');
  store.create('DocumentReference', {
    ...base,
    identifier: [{ system: `${DEMO.domain}/documento`, value: 'EP-DEMO-3' }],
    securityLabel: [{ coding: [{ system: SYS.confidentiality, code: 'R', display: 'restricted' }] }],
    date: '2026-06-08T16:30:00-03:00',
    content: [{ attachment: { url: `${origin}/dominio/${DEMO.slug}/Composition/epicrisis-demo-n3`, contentType: 'application/fhir+json', title: 'Epicrisis DEMO (nivel 3, confidential)' } }],
  }, 'doc-demo-n3');
  return { created: true, ...DEMO };
}

module.exports = { seed, DEMO };
