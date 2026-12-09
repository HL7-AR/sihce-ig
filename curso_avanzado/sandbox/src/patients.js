'use strict';

/** Índice maestro de personas (federador) — utilidades de búsqueda y proyección. */

const crypto = require('crypto');
const store = require('./store');
const { SYS, parseToken, FhirError } = require('./fhir');

/** idPersonaGlobal: 9 dígitos, único. */
function newPersonaGlobalId() {
  for (;;) {
    const id = String(100000000 + crypto.randomInt(0, 899999999));
    if (!store.has('Patient', id)) return id;
  }
}

function dniOf(p) {
  return (p.identifier || []).find((i) => i.system === SYS.renaperDni);
}

function domainIdsOf(p) {
  return (p.identifier || []).filter((i) => i.system !== SYS.renaperDni);
}

function findByDniGender(dni, gender) {
  return store.all('Patient').find((p) => {
    const d = dniOf(p);
    return d && d.value === dni && p.gender === gender;
  }) || null;
}

function findByDomainId(system, value) {
  return store.all('Patient').find((p) => domainIdsOf(p).some((i) => i.system === system && i.value === value)) || null;
}

/**
 * Resuelve un token de identificador de paciente (system|value) a una lista de Patient vigentes.
 * Sistemas admitidos: http://sihce.gob.ar/persona (idPersonaGlobal = id lógico), RENAPER DNI,
 * o el system de un dominio (id local MR).
 */
function resolveByIdentifier(token) {
  const t = parseToken(token);
  if (!t || !t.value) return [];
  if (t.system === SYS.personaGlobal) {
    const p = store.get('Patient', t.value);
    return p ? [p] : [];
  }
  return store.all('Patient').filter((p) => {
    if (!t.system && p.id === t.value) return true;
    return (p.identifier || []).some((i) => i.value === t.value && (!t.system || i.system === t.system));
  });
}

/** Resuelve parámetros de búsqueda patient / subject / patient.identifier a UN id lógico. */
function resolveSearchPatient(query) {
  const direct = query.patient || query.subject;
  if (direct) {
    const id = String(direct).replace(/^.*Patient\//, '');
    return store.has('Patient', id) ? id : null;
  }
  const token = query['patient.identifier'] || query['subject.identifier'];
  if (!token) {
    throw new FhirError(400, 'required',
      'Falta el criterio de paciente: patient.identifier={system}|{value} (p. ej. http://sihce.gob.ar/persona|{idPersonaGlobal}) o patient=Patient/{id}');
  }
  const found = resolveByIdentifier(token);
  if (found.length > 1) {
    throw new FhirError(400, 'multiple-matches',
      `El identificador ${token} corresponde a ${found.length} personas (p. ej. mismo DNI con distinto sexo). Usar http://sihce.gob.ar/persona|{idPersonaGlobal}`);
  }
  return found.length ? found[0].id : null;
}

/** Narrativa generada (como en las respuestas de QA). */
function withNarrative(p) {
  const n = (p.name || []).find((x) => x.use === 'official');
  const text = n ? (n.text || [].concat(n.given || [], n.family || []).join(' ')) : `Patient ${p.id}`;
  const esc = String(text).replace(/[<>&]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]));
  return { ...p, text: { status: 'generated', div: `<div xmlns="http://www.w3.org/1999/xhtml">${esc}</div>` } };
}

/**
 * Vista para la respuesta de federación/patch: DNI + identificadores de dominio del emisor
 * (el federador devuelve el vínculo dominio–persona registrado para ese dominio).
 */
function viewForDomain(p, domainSystems) {
  const out = JSON.parse(JSON.stringify(p));
  out.identifier = (p.identifier || []).filter((i) => i.system === SYS.renaperDni || domainSystems.includes(i.system));
  return out;
}

module.exports = {
  newPersonaGlobalId,
  dniOf,
  domainIdsOf,
  findByDniGender,
  findByDomainId,
  resolveByIdentifier,
  resolveSearchPatient,
  withNarrative,
  viewForDomain,
};
