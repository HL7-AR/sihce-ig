'use strict';

const { Issues, isObj, isNonEmptyString, arr, RE_DATETIME, RE_URI_ABS } = require('./issues');
const { SYS, codings } = require('../fhir');

const DOC_TYPES = ['18842-5']; // SIHCEClinicalDocumentTypeVS
const CONTENT_TYPES = ['application/pdf', 'application/xml', 'application/fhir+json']; // SIHCEDocumentContentTypeVS
const DOC_STATUS = ['current', 'superseded', 'entered-in-error'];

// Slices tipados de CompositionEpicrisisSIHCE (discriminador code.coding.code)
const EPICRISIS_SECTIONS = {
  '48765-2': 'alergias',
  '78375-3': 'diagnosticoAlta',
  '75311-1': 'medicamentosAlta',
  '8648-8': 'evolucionHospitalaria',
  '18776-5': 'planTratamiento',
  '42347-5': 'diagnosticoAdmision',
  '42346-7': 'medicamentosIngreso',
  '46241-6': 'motivoInternacion',
  '8653-8': 'instruccionesAlta',
  '11493-4': 'resumenEstudios',
  '10184-0': 'hallazgosFisicos',
  '47519-4': 'historialProcedimientos',
  '11450-4': 'listaProblemas',
};
const MOTIVO_ICD10_VS = ['J18.9', 'I10', 'E11.9'];

function checkPatientRef(ref, expr, is) {
  if (!isNonEmptyString(ref)) {
    is.error(expr, 'Referencia obligatoria: Patient/{idPersonaGlobal}', { blocking: true, code: 'required' });
    return false;
  }
  if (!/^Patient\/[A-Za-z0-9\-.]{1,64}$/.test(ref)) {
    is.error(expr, 'Debe ser una referencia relativa Patient/{idPersonaGlobal} (id lógico SIHCE obtenido en la federación)', { blocking: true, code: 'value' });
    return false;
  }
  return true;
}

/** DocumentReferenceSIHCE */
function validateDocumentReferenceSIHCE(d) {
  const is = new Issues('DocumentReferenceSIHCE');
  if (!isObj(d) || d.resourceType !== 'DocumentReference') {
    is.error('DocumentReference', 'Se esperaba un recurso DocumentReference', { blocking: true, code: 'structure' });
    return is;
  }
  if (!arr(d.meta && d.meta.profile).length) {
    is.info('DocumentReference.meta.profile', 'Recomendado: declarar meta.profile = http://sihce.gob.ar/StructureDefinition/DocumentReferenceSIHCE');
  }

  const ids = arr(d.identifier);
  if (!ids.length) is.error('DocumentReference.identifier', 'identifier es obligatorio (1..*): id del documento asignado por el dominio emisor', { blocking: true, code: 'required' });
  ids.forEach((id, idx) => {
    if (!isObj(id) || !isNonEmptyString(id.system)) is.error(`DocumentReference.identifier[${idx}].system`, 'identifier.system es obligatorio (URI/NamingSystem del dominio)', { blocking: true, code: 'required' });
    if (!isObj(id) || !isNonEmptyString(id.value)) is.error(`DocumentReference.identifier[${idx}].value`, 'identifier.value es obligatorio', { blocking: true, code: 'required' });
  });

  if (!isNonEmptyString(d.status)) is.error('DocumentReference.status', 'status es obligatorio', { blocking: true, code: 'required' });
  else if (!DOC_STATUS.includes(d.status)) is.error('DocumentReference.status', `status inválido (${DOC_STATUS.join(' | ')})`, { blocking: true, code: 'code-invalid' });

  const tc = codings(d.type);
  if (!tc.length) is.error('DocumentReference.type', 'type es obligatorio (LOINC)', { blocking: true, code: 'required' });
  else {
    if (tc.length !== 1) is.error('DocumentReference.type.coding', 'type.coding debe tener exactamente 1 coding (1..1)');
    const t = tc[0];
    if (t.system !== SYS.loinc) is.error('DocumentReference.type.coding.system', `type.coding.system tiene valor fijo ${SYS.loinc}`, { blocking: true });
    else if (!DOC_TYPES.includes(t.code)) {
      is.error('DocumentReference.type.coding.code', `Código ${t.code} fuera de SIHCEClinicalDocumentTypeVS (binding required). En esta versión: 18842-5 (epicrisis)`, { blocking: true, code: 'code-invalid' });
    }
  }

  checkPatientRef(d.subject && d.subject.reference, 'DocumentReference.subject.reference', is);

  if (!isNonEmptyString(d.date)) is.error('DocumentReference.date', 'date es obligatorio (fecha del documento clínico)', { code: 'required' });
  else if (!RE_DATETIME.test(d.date)) is.error('DocumentReference.date', 'date debe ser un instant/dateTime FHIR válido', { code: 'value' });
  else if (!/T/.test(d.date)) is.error('DocumentReference.date', 'DocumentReference.date es de tipo instant en R4: requiere fecha, hora y zona horaria', { code: 'value' });

  if (d.custodian !== undefined) {
    const c = d.custodian;
    if (!isObj(c) || (!c.reference && !c.identifier)) is.error('DocumentReference.custodian', 'custodian debe referenciar una Organization (reference o identifier)');
    else if (c.reference && !/^Organization\//.test(c.reference) && !/^https?:\/\//.test(c.reference)) is.error('DocumentReference.custodian.reference', 'custodian solo admite Reference(Organization)');
  } else {
    is.info('DocumentReference.custodian', 'Recomendado: informar el custodian (organización del dominio emisor).');
  }

  const contents = arr(d.content);
  if (!contents.length) is.error('DocumentReference.content', 'content es obligatorio (1..*)', { blocking: true, code: 'required' });
  contents.forEach((ct, idx) => {
    const e = `DocumentReference.content[${idx}].attachment`;
    const a = ct && ct.attachment;
    if (!isObj(a)) { is.error(e, 'attachment es obligatorio (1..1)', { blocking: true, code: 'required' }); return; }
    if (!isNonEmptyString(a.url)) is.error(`${e}.url`, 'attachment.url es obligatorio: URL absoluta del contenido en el dominio emisor', { blocking: true, code: 'required' });
    else if (!RE_URI_ABS.test(a.url)) is.error(`${e}.url`, 'attachment.url debe ser una URL absoluta http(s) en el dominio emisor', { blocking: true, code: 'value' });
    else if (/\/Proxy\/Binary\//.test(a.url)) is.error(`${e}.url`, 'En el POST se registra la URL REAL del dominio emisor, no la del Proxy Central', { blocking: true, code: 'business-rule' });
    if (a.data !== undefined) is.error(`${e}.data`, 'El contenido clínico NO se envía en el POST: permanece en el dominio y se referencia por url', { blocking: true, code: 'business-rule' });
    if (!isNonEmptyString(a.contentType)) is.error(`${e}.contentType`, 'attachment.contentType es obligatorio', { blocking: true, code: 'required' });
    else if (!CONTENT_TYPES.includes(a.contentType)) is.error(`${e}.contentType`, `contentType fuera de SIHCEDocumentContentTypeVS (${CONTENT_TYPES.join(' | ')})`, { blocking: true, code: 'code-invalid' });
  });

  arr(d.securityLabel).forEach((l, idx) => {
    const cs = codings(l);
    if (!cs.some((c) => c.system === SYS.confidentiality && ['N', 'R', 'V'].includes(c.code))
      && !cs.some((c) => c.system === SYS.privacyLevel)) {
      is.warning(`DocumentReference.securityLabel[${idx}]`, `El MCC del sandbox reconoce ${SYS.confidentiality} (N | R | V) o ${SYS.privacyLevel}`);
    }
  });
  return is;
}

/** ConditionEpicrisisSIHCE */
function validateConditionEpicrisis(c) {
  const is = new Issues('ConditionEpicrisisSIHCE');
  if (!isObj(c) || c.resourceType !== 'Condition') {
    is.error('Condition', 'Se esperaba un recurso Condition', { blocking: true, code: 'structure' });
    return is;
  }
  if (!codings(c.clinicalStatus).length) is.error('Condition.clinicalStatus', 'clinicalStatus es obligatorio (1..1)', { code: 'required' });
  const cc = codings(c.code);
  if (!cc.length) is.error('Condition.code', 'code es obligatorio (ICD-10)', { blocking: true, code: 'required' });
  else if (!cc.some((x) => x.system === SYS.icd10)) {
    is.warning('Condition.code', `Binding extensible a SIHCEMotivoInternacionICD10VS: se espera al menos un coding ${SYS.icd10}`);
  } else if (!cc.some((x) => x.system === SYS.icd10 && MOTIVO_ICD10_VS.includes(x.code))) {
    is.info('Condition.code', 'Código ICD-10 fuera de la lista representativa del ValueSet (aceptable: binding extensible)');
  }
  checkPatientRef(c.subject && c.subject.reference, 'Condition.subject.reference', is);
  return is;
}

/** CompositionEpicrisisSIHCE */
function validateCompositionEpicrisis(c) {
  const is = new Issues('CompositionEpicrisisSIHCE');
  if (!isObj(c) || c.resourceType !== 'Composition') {
    is.error('Composition', 'Se esperaba un recurso Composition', { blocking: true, code: 'structure' });
    return is;
  }
  if (c.status !== 'final') is.error('Composition.status', 'status tiene valor fijo "final"', { code: 'value' });
  const tc = codings(c.type);
  if (!tc.some((x) => x.system === SYS.loinc && x.code === '18842-5')) {
    is.error('Composition.type', `type tiene valor fijo ${SYS.loinc}#18842-5 (Discharge Summary)`, { blocking: true, code: 'value' });
  }
  checkPatientRef(c.subject && c.subject.reference, 'Composition.subject.reference', is);
  if (!isNonEmptyString(c.date)) is.error('Composition.date', 'date es obligatorio', { code: 'required' });
  else if (!RE_DATETIME.test(c.date)) is.error('Composition.date', 'date no es un dateTime FHIR válido', { code: 'value' });
  if (!arr(c.author).length) is.error('Composition.author', 'author es obligatorio (1..*)', { code: 'required' });
  if (!isNonEmptyString(c.title)) is.error('Composition.title', 'title es obligatorio', { code: 'required' });
  if (c.custodian && c.custodian.reference && !/^Organization\//.test(c.custodian.reference)) {
    is.error('Composition.custodian', 'custodian solo admite Reference(Organization)');
  }

  const seen = {};
  arr(c.section).forEach((s, idx) => {
    const e = `Composition.section[${idx}]`;
    const cs = codings(s && s.code);
    const code = cs[0] && cs[0].code;
    const slice = EPICRISIS_SECTIONS[code];
    if (!slice) {
      is.info(`${e}.code`, `Sección ${code || '(sin código)'} fuera de los slices tipados (slicing abierto: permitido)`);
      return;
    }
    if (cs.length !== 1) is.error(`${e}.code.coding`, `La sección ${slice} requiere exactamente 1 coding (1..1)`);
    if (cs[0].system !== SYS.loinc) is.error(`${e}.code.coding.system`, `La sección ${slice} requiere system ${SYS.loinc}`);
    seen[slice] = (seen[slice] || 0) + 1;
    if (seen[slice] > 1) is.error(`${e}`, `La sección ${slice} admite 0..1`);
    if (!s.text || !isNonEmptyString(s.text.div)) is.warning(`${e}.text`, `Nivel 2: la sección ${slice} debería tener narrativa (text.div)`);
    if (slice === 'motivoInternacion') {
      arr(s.entry).forEach((en, eIdx) => {
        if (!en || !/^(Condition\/|#)/.test(en.reference || '')) {
          is.error(`${e}.entry[${eIdx}]`, 'motivoInternacion.entry solo admite Reference(ConditionEpicrisisSIHCE)');
        }
      });
    } else if (arr(s.entry).length) {
      is.info(`${e}.entry`, `En esta versión solo Motivo de internación tiene entries normativas; ${slice} es narrativa`);
    }
  });
  if (!seen.motivoInternacion) is.info('Composition.section', 'Sin sección Motivo de internación (46241-6): obligatoria por consenso, codificada en nivel 3');
  return is;
}

/** Nivel de madurez inferido de una epicrisis (para mensajes didácticos). */
function epicrisisLevel(composition) {
  const motivo = arr(composition.section).find((s) => codings(s.code).some((c) => c.code === '46241-6'));
  return motivo && arr(motivo.entry).length ? 3 : 2;
}

module.exports = {
  validateDocumentReferenceSIHCE,
  validateCompositionEpicrisis,
  validateConditionEpicrisis,
  epicrisisLevel,
  CONTENT_TYPES,
};
