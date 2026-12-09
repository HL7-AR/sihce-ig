'use strict';

const { Issues, isObj, isNonEmptyString, arr } = require('./issues');
const { validatePatientXBA } = require('./patient');

function checkParametersShell(p, is, allowed) {
  if (!isObj(p) || p.resourceType !== 'Parameters') {
    is.error('Parameters', 'Se esperaba un recurso Parameters', { blocking: true, code: 'structure' });
    return null;
  }
  const params = arr(p.parameter);
  params.forEach((x, idx) => {
    if (!x || !allowed.includes(x.name)) {
      is.error(`Parameters.parameter[${idx}].name`,
        `Parámetro "${x && x.name}" no permitido: el slicing es cerrado (${allowed.join(', ')})`, { blocking: true, code: 'structure' });
    }
  });
  return params;
}

function checkIdentifierParam(params, name, is) {
  const found = params.map((x, idx) => ({ x, idx })).filter((o) => o.x && o.x.name === name);
  if (found.length !== 1) {
    is.error('Parameters.parameter', `Se requiere exactamente un parámetro "${name}" (1..1)`, { blocking: true, code: 'required' });
    return null;
  }
  const { x, idx } = found[0];
  const e = `Parameters.parameter[${idx}]`;
  if (!isObj(x.valueIdentifier)) {
    is.error(`${e}.value[x]`, `"${name}" debe usar valueIdentifier`, { blocking: true, code: 'structure' });
    return null;
  }
  if (!isNonEmptyString(x.valueIdentifier.system)) is.error(`${e}.valueIdentifier.system`, 'system es obligatorio (1..1)', { blocking: true, code: 'required' });
  if (!isNonEmptyString(x.valueIdentifier.value)) is.error(`${e}.valueIdentifier.value`, 'value es obligatorio (1..1)', { blocking: true, code: 'required' });
  return x.valueIdentifier;
}

function getPatientParam(params, is, { strictPatient }) {
  const found = params.map((x, idx) => ({ x, idx })).filter((o) => o.x && o.x.name === 'patient');
  if (found.length !== 1) {
    is.error('Parameters.parameter', 'Se requiere exactamente un parámetro "patient" (1..1)', { blocking: true, code: 'required' });
    return null;
  }
  const { x, idx } = found[0];
  const e = `Parameters.parameter[${idx}].resource`;
  if (!isObj(x.resource) || x.resource.resourceType !== 'Patient') {
    is.error(e, '"patient" debe transportar un recurso Patient en parameter.resource', { blocking: true, code: 'structure' });
    return null;
  }
  const pv = validatePatientXBA(x.resource, e);
  if (strictPatient) {
    is.list.push(...pv.list);
  } else {
    // $patch-identifier: la guía admite un Patient mínimo o vacío "según contrato del endpoint".
    pv.list.filter((i) => i.severity !== 'information').forEach((i) => is.warning(i.expression,
      `${i.diagnostics} (en $patch-identifier el Patient de contexto se acepta mínimo; el perfil lo declara PatientXBA)`));
  }
  return x.resource;
}

/** Parametros Patch Identifier SIHCE */
function validatePatchIdentifierParams(p) {
  const is = new Issues('parametros-patch-identifier-sihce');
  const params = checkParametersShell(p, is, ['old-identifier', 'new-identifier', 'patient']);
  if (!params) return { issues: is };
  const oldId = checkIdentifierParam(params, 'old-identifier', is);
  const newId = checkIdentifierParam(params, 'new-identifier', is);
  const patient = getPatientParam(params, is, { strictPatient: false });
  if (oldId && newId && oldId.system === newId.system && oldId.value === newId.value) {
    is.error('Parameters.parameter', 'old-identifier y new-identifier son iguales', { blocking: true, code: 'business-rule' });
  }
  return { issues: is, oldId, newId, patient };
}

/** Parametros Update SDM SIHCE */
function validateUpdateSdmParams(p) {
  const is = new Issues('parametros-update-sdm-sihce');
  const params = checkParametersShell(p, is, ['patient']);
  if (!params) return { issues: is };
  const patient = getPatientParam(params, is, { strictPatient: true });
  return { issues: is, patient };
}

module.exports = { validatePatchIdentifierParams, validateUpdateSdmParams };
