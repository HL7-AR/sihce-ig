'use strict';

/** Registro de AuditEvent (FHIR R4) para consentimiento, consultas ITI-67 y descargas ITI-68. */

const store = require('./store');

const EVENTS = {
  'consent-create': { type: { system: 'http://terminology.hl7.org/CodeSystem/audit-event-type', code: 'rest', display: 'RESTful Operation' }, subtype: { system: 'http://hl7.org/fhir/restful-interaction', code: 'create' }, action: 'C' },
  'consent-update': { type: { system: 'http://terminology.hl7.org/CodeSystem/audit-event-type', code: 'rest', display: 'RESTful Operation' }, subtype: { system: 'http://hl7.org/fhir/restful-interaction', code: 'update' }, action: 'U' },
  'patient-federate': { type: { system: 'http://terminology.hl7.org/CodeSystem/audit-event-type', code: 'rest', display: 'RESTful Operation' }, subtype: { system: 'http://hl7.org/fhir/restful-interaction', code: 'create' }, action: 'C' },
  'patient-update': { type: { system: 'http://terminology.hl7.org/CodeSystem/audit-event-type', code: 'rest', display: 'RESTful Operation' }, subtype: { system: 'http://hl7.org/fhir/restful-interaction', code: 'operation' }, action: 'U' },
  'doc-register': { type: { system: 'http://terminology.hl7.org/CodeSystem/audit-event-type', code: 'rest', display: 'RESTful Operation' }, subtype: { system: 'http://hl7.org/fhir/restful-interaction', code: 'create', display: 'Registro documental (POST DocumentReference)' }, action: 'C' },
  'doc-query': { type: { system: 'http://dicom.nema.org/resources/ontology/DCM', code: '110112', display: 'Query' }, subtype: { system: 'urn:ihe:event-type-code', code: 'ITI-67', display: 'Find Document References' }, action: 'E' },
  'doc-retrieve': { type: { system: 'http://dicom.nema.org/resources/ontology/DCM', code: '110107', display: 'Import' }, subtype: { system: 'urn:ihe:event-type-code', code: 'ITI-68', display: 'Retrieve Document' }, action: 'R' },
};

/**
 * @param {string} kind clave de EVENTS
 * @param {object} req request express (usa req.ctx)
 * @param {object} o {success, description, patientId, entity: [{reference, role}], status}
 */
function record(kind, req, o) {
  const ev = EVENTS[kind];
  const ctx = req.ctx || {};
  const agent = [{
    type: { coding: [{ system: 'http://dicom.nema.org/resources/ontology/DCM', code: '110153', display: 'Source Role ID' }] },
    who: { display: ctx.xroadClient || 'cliente sin X-Road-Client' },
    requestor: true,
    network: { address: String(ctx.ip || ''), type: '2' },
  }];
  if (ctx.organization) {
    agent[0].who = {
      identifier: { system: ctx.organization.system, value: ctx.organization.value },
      display: ctx.xroadClient || undefined,
    };
  }
  if (ctx.purpose) agent[0].purposeOfUse = [{ text: ctx.purpose }];

  const entity = [];
  if (o.patientId) {
    entity.push({ what: { reference: `Patient/${o.patientId}` }, type: { system: 'http://terminology.hl7.org/CodeSystem/audit-entity-type', code: '1', display: 'Person' }, role: { system: 'http://terminology.hl7.org/CodeSystem/object-role', code: '1', display: 'Patient' } });
  }
  (o.entity || []).forEach((e) => entity.push({ what: { reference: e.reference }, type: { system: 'http://terminology.hl7.org/CodeSystem/audit-entity-type', code: '2', display: 'System Object' } }));
  if (o.query) entity.push({ type: { system: 'http://terminology.hl7.org/CodeSystem/audit-entity-type', code: '2' }, role: { system: 'http://terminology.hl7.org/CodeSystem/object-role', code: '24', display: 'Query' }, query: Buffer.from(o.query).toString('base64') });

  const resource = {
    resourceType: 'AuditEvent',
    type: ev.type,
    subtype: [ev.subtype],
    action: ev.action,
    recorded: new Date().toISOString(),
    outcome: o.success ? '0' : '4',
    outcomeDesc: o.description,
    agent,
    source: { site: 'SIHCE sandbox', observer: { display: 'SIHCE Core (sandbox)' } },
    entity,
  };
  try {
    return store.create('AuditEvent', resource);
  } catch (e) {
    return null; // la auditoría nunca debe romper la operación del alumno
  }
}

module.exports = { record };
