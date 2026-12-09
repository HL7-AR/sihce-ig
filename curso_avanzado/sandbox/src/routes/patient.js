'use strict';

/**
 * Persona / federación (Operaciones — Persona)
 *  GET  /Patient?identifier={system|value}&gender={code}
 *  GET  /Patient/{id}
 *  POST /Patient                       Alta / federación (PatientXBA)
 *  POST /Patient/$patch-identifier     Cambio de id local (Parameters)
 *  POST /Patient/$update-sdm           Actualización del set de datos mínimos (Parameters)
 */

const express = require('express');
const store = require('../store');
const audit = require('../audit');
const { send, FhirError, searchBundle, historyBundle, SYS, PROFILE, clone } = require('../fhir');
const { enforce, validationHeaders } = require('../validation');
const { validatePatientXBA, extractKeys, GENDERS } = require('../validation/patient');
const { validatePatchIdentifierParams, validateUpdateSdmParams } = require('../validation/parameters');
const P = require('../patients');

const router = express.Router();

// ---------------------------------------------------------------- búsqueda
router.get('/Patient', (req, res) => {
  const { identifier, gender } = req.query;
  if (!identifier || !gender) {
    throw new FhirError(400, 'required',
      'SIHCE solo soporta la búsqueda combinada identifier + gender (p. ej. identifier=http://renaper.gob.ar/dni|12345678&gender=male). No se admiten DNI o sexo por separado.');
  }
  if (Array.isArray(identifier) || Array.isArray(gender)) throw new FhirError(400, 'not-supported', 'identifier y gender deben informarse una sola vez');
  if (!GENDERS.includes(gender)) throw new FhirError(400, 'code-invalid', `gender "${gender}" no pertenece a AdministrativeGender`);
  const matches = P.resolveByIdentifier(identifier).filter((p) => p.gender === gender).map(P.withNarrative);
  const self = `${req.fhirBase}/Patient?identifier=${encodeURIComponent(identifier)}&gender=${encodeURIComponent(gender)}`;
  send(res, 200, searchBundle(req.fhirBase, matches, self));
});

// ---------------------------------------------------------------- operaciones
router.post(/^\/Patient\/\$patch-identifier$/, (req, res) => {
  const v = validatePatchIdentifierParams(req.body);
  const issues = enforce(req, v.issues);
  const { oldId, newId } = v;

  const patient = P.findByDomainId(oldId.system, oldId.value);
  if (!patient) {
    throw new FhirError(404, 'not-found', `No hay persona federada con el identificador de dominio ${oldId.system}|${oldId.value}`);
  }
  const owner = P.findByDomainId(newId.system, newId.value);
  if (owner && owner.id !== patient.id) {
    throw new FhirError(409, 'conflict', `El identificador ${newId.system}|${newId.value} ya está vinculado a otra persona (Patient/${owner.id})`);
  }
  // Coherencia: si el Patient de contexto trae DNI, debe coincidir con la persona federada.
  const ctxKeys = v.patient ? extractKeys(v.patient) : {};
  const dni = P.dniOf(patient);
  if (ctxKeys.dni && ctxKeys.dni.value && dni && ctxKeys.dni.value !== dni.value) {
    throw new FhirError(422, 'business-rule', `El DNI del Patient de contexto (${ctxKeys.dni.value}) no coincide con el de la persona federada con ${oldId.system}|${oldId.value}`);
  }

  const updated = clone(patient);
  updated.identifier = updated.identifier.map((i) => (i.system === oldId.system && i.value === oldId.value
    ? { ...i, system: newId.system, value: newId.value }
    : i));
  const saved = store.update('Patient', patient.id, updated);
  audit.record('patient-update', req, { success: true, patientId: patient.id, description: `$patch-identifier ${oldId.system}|${oldId.value} -> ${newId.value}` });
  send(res, 200, P.withNarrative(P.viewForDomain(saved, [newId.system])), validationHeaders(req, issues));
});

router.post(/^\/Patient\/\$update-sdm$/, (req, res) => {
  const v = validateUpdateSdmParams(req.body);
  const issues = enforce(req, v.issues);
  const incoming = v.patient;
  const { dni, mrs } = extractKeys(incoming);

  // Localizar la persona por el vínculo de dominio (el dominio solo actualiza personas que federó).
  const byDomain = mrs.map((m) => P.findByDomainId(m.system, m.value)).filter(Boolean);
  const uniq = [...new Set(byDomain.map((p) => p.id))];
  if (!uniq.length) {
    throw new FhirError(404, 'not-found', 'Ningún identificador de dominio del Patient está federado. Federar primero con POST /Patient.');
  }
  if (uniq.length > 1) throw new FhirError(409, 'conflict', 'Los identificadores de dominio informados corresponden a personas distintas');
  const current = store.get('Patient', uniq[0]);
  const curDni = P.dniOf(current);
  if (dni && curDni && dni.value !== curDni.value) {
    throw new FhirError(422, 'business-rule', `El DNI no se modifica por $update-sdm (federado: ${curDni.value}, recibido: ${dni.value})`);
  }
  if (incoming.gender !== current.gender) {
    const clash = P.findByDniGender(curDni.value, incoming.gender);
    if (clash && clash.id !== current.id) {
      throw new FhirError(409, 'conflict', `Ya existe otra persona con DNI ${curDni.value} y sexo ${incoming.gender} (Patient/${clash.id})`);
    }
  }

  const updated = clone(current);
  updated.name = incoming.name;
  updated.gender = incoming.gender;
  updated.birthDate = incoming.birthDate;
  if (incoming.deceasedDateTime) updated.deceasedDateTime = incoming.deceasedDateTime;
  else delete updated.deceasedDateTime;
  const saved = store.update('Patient', current.id, updated);
  audit.record('patient-update', req, { success: true, patientId: current.id, description: '$update-sdm' });
  send(res, 200, P.withNarrative(P.viewForDomain(saved, mrs.map((m) => m.system))), validationHeaders(req, issues));
});

// ---------------------------------------------------------------- lectura
router.get('/Patient/:id', (req, res) => {
  const p = store.get('Patient', req.params.id);
  if (!p) throw new FhirError(404, 'not-found', `Patient/${req.params.id} no existe`);
  send(res, 200, P.withNarrative(p));
});

router.get('/Patient/:id/_history', (req, res) => {
  const h = store.history('Patient', req.params.id);
  if (!h) throw new FhirError(404, 'not-found', `Patient/${req.params.id} no existe`);
  send(res, 200, historyBundle(req.fhirBase, h, `${req.fhirBase}/Patient/${req.params.id}/_history`));
});

// ---------------------------------------------------------------- alta / federación
router.post('/Patient', (req, res) => {
  const issues = enforce(req, validatePatientXBA(req.body));
  const incoming = req.body;
  const { dni, mrs } = extractKeys(incoming);
  const domainSystems = mrs.map((m) => m.system);

  // Un id de dominio no puede apuntar a dos personas.
  for (const m of mrs) {
    const owner = P.findByDomainId(m.system, m.value);
    if (owner && !(P.dniOf(owner) && P.dniOf(owner).value === dni.value && owner.gender === incoming.gender)) {
      throw new FhirError(409, 'conflict',
        `El identificador de dominio ${m.system}|${m.value} ya está federado con otra persona (Patient/${owner.id}). Si cambió el id local usar $patch-identifier.`);
    }
  }

  const existing = P.findByDniGender(dni.value, incoming.gender);
  if (existing) {
    if (existing.birthDate !== incoming.birthDate) {
      throw new FhirError(409, 'conflict',
        `La persona DNI ${dni.value} (${incoming.gender}) ya está federada con otra fecha de nacimiento (${existing.birthDate}). Revisar el dato o corregirlo con $update-sdm.`);
    }
    const updated = clone(existing);
    let added = 0;
    for (const m of mrs) {
      if (!updated.identifier.some((i) => i.system === m.system && i.value === m.value)) {
        // Un dominio mantiene un único id local por persona: si ya había uno de este system se reemplaza vía $patch-identifier.
        if (updated.identifier.some((i) => i.system === m.system)) {
          throw new FhirError(409, 'conflict',
            `La persona ya tiene un id local para el dominio ${m.system}. Para cambiarlo usar $patch-identifier.`);
        }
        updated.identifier.push({ use: m.use || 'secondary', type: { coding: [{ system: SYS.v2_0203, code: 'MR' }] }, system: m.system, value: m.value });
        added += 1;
      }
    }
    const saved = added ? store.update('Patient', existing.id, updated) : existing;
    audit.record('patient-federate', req, { success: true, patientId: existing.id, description: added ? 'Vínculo de dominio agregado a persona existente' : 'Persona ya federada (idempotente)' });
    return send(res, 200, P.withNarrative(P.viewForDomain(saved, domainSystems)), {
      Location: `${req.fhirBase}/Patient/${existing.id}`,
      'X-SIHCE-Federation': added ? 'linked-existing' : 'already-federated',
      ...validationHeaders(req, issues),
    });
  }

  const id = P.newPersonaGlobalId();
  const resource = {
    resourceType: 'Patient',
    meta: { profile: [PROFILE.patient] },
    identifier: [
      ...mrs.map((m) => ({ use: m.use || 'secondary', type: { coding: [{ system: SYS.v2_0203, code: 'MR' }] }, system: m.system, value: m.value })),
      { use: 'official', type: { coding: [{ system: SYS.v2_0203, code: 'NI' }] }, system: SYS.renaperDni, value: dni.value },
    ],
    active: true,
    name: incoming.name,
    gender: incoming.gender,
    birthDate: incoming.birthDate,
  };
  if (incoming.deceasedDateTime) resource.deceasedDateTime = incoming.deceasedDateTime;
  const saved = store.create('Patient', resource, id);
  audit.record('patient-federate', req, { success: true, patientId: id, description: 'Alta de persona (nuevo idPersonaGlobal)' });
  return send(res, 201, P.withNarrative(P.viewForDomain(saved, domainSystems)), {
    Location: `${req.fhirBase}/Patient/${id}`,
    'X-SIHCE-Federation': 'created',
    ...validationHeaders(req, issues),
  });
});

module.exports = router;
