'use strict';

const { Issues, isObj, isNonEmptyString, arr, RE_DATE, RE_DATETIME } = require('./issues');
const { SYS, codings } = require('../fhir');

const GENDERS = ['male', 'female', 'other', 'unknown'];
const IDENTIFIER_USES = ['usual', 'official', 'temp', 'secondary', 'old'];

/** Clasifica identificadores según los slices de PatientXBA (discriminador type.coding.code). */
function classifyIdentifiers(patient) {
  const dni = [];
  const mr = [];
  const untyped = [];
  arr(patient.identifier).forEach((id, idx) => {
    const code = codings(id && id.type).map((c) => c.code)[0];
    if (code === 'NI') dni.push({ id, idx });
    else if (code === 'MR') mr.push({ id, idx });
    else untyped.push({ id, idx });
  });
  return { dni, mr, untyped };
}

/**
 * Extrae DNI e identificadores de dominio. Si faltan los type (no conforme), usa el system como
 * respaldo para poder procesar en modo lenient.
 */
function extractKeys(patient) {
  const { dni, mr, untyped } = classifyIdentifiers(patient);
  const dniAll = dni.map((x) => x.id).concat(untyped.filter((x) => x.id && x.id.system === SYS.renaperDni).map((x) => x.id));
  const mrAll = mr.map((x) => x.id).concat(
    untyped.filter((x) => x.id && x.id.system !== SYS.renaperDni && x.id.system !== SYS.personaGlobal).map((x) => x.id),
  );
  return { dni: dniAll[0], dniCount: dniAll.length, mrs: mrAll };
}

/**
 * Valida un Patient contra PatientXBA (Paciente SIHCE).
 * @param {object} p recurso
 * @param {string} base expresión base (p. ej. "Patient" o "Parameters.parameter[0].resource")
 */
function validatePatientXBA(p, base = 'Patient') {
  const is = new Issues('PatientXBA');
  if (!isObj(p) || p.resourceType !== 'Patient') {
    is.error(base, 'Se esperaba un recurso Patient', { blocking: true, code: 'structure' });
    return is;
  }

  if (!arr(p.meta && p.meta.profile).length) {
    is.info(`${base}.meta.profile`, 'Recomendado: declarar meta.profile = http://sihce.gob.ar/StructureDefinition/PatientXBA');
  }
  if (p.language !== undefined && p.language !== 'es-AR') {
    is.error(`${base}.language`, `language tiene valor fijo "es-AR" en PatientXBA (recibido "${p.language}")`);
  }

  // ---- identifier (slicing por type.coding.code) ----
  const { dni, mr, untyped } = classifyIdentifiers(p);
  untyped.forEach(({ id, idx }) => {
    const hint = id && id.system === SYS.renaperDni ? 'NI (DNI)' : 'MR (id de dominio)';
    is.error(`${base}.identifier[${idx}].type`,
      `identifier sin type.coding: no entra en ningún slice de PatientXBA (discriminador type.coding.code). Para este system corresponde ${hint} con system ${SYS.v2_0203}`);
  });
  const dniFallback = untyped.filter((x) => x.id && x.id.system === SYS.renaperDni);
  const mrFallback = untyped.filter((x) => x.id && x.id.system !== SYS.renaperDni);

  if (dni.length + dniFallback.length === 0) {
    is.error(`${base}.identifier`, 'Falta el identificador DNI (slice DNI 1..1: type NI, system http://renaper.gob.ar/dni)', { blocking: true, code: 'required' });
  } else if (dni.length > 1) {
    is.error(`${base}.identifier`, 'El slice DNI admite un solo identificador (1..1)', { blocking: true });
  }
  dni.forEach(({ id, idx }) => {
    const e = `${base}.identifier[${idx}]`;
    const tc = codings(id.type);
    if (tc.length !== 1) is.error(`${e}.type.coding`, 'type.coding debe tener exactamente 1 coding (1..1)');
    if (tc[0] && tc[0].system !== SYS.v2_0203) is.error(`${e}.type.coding.system`, `system del tipo debe ser ${SYS.v2_0203}`);
    if (id.use !== 'official') is.error(`${e}.use`, 'El DNI debe tener use = "official" (valor fijo)');
    if (id.system !== SYS.renaperDni) is.error(`${e}.system`, `El DNI debe tener system = ${SYS.renaperDni} (valor fijo)`, { blocking: true });
    if (!isNonEmptyString(id.value)) is.error(`${e}.value`, 'Falta el número de DNI', { blocking: true, code: 'required' });
    else if (!/^\d{7,8}$/.test(id.value)) is.warning(`${e}.value`, 'El DNI suele tener 7 u 8 dígitos sin puntos');
  });

  if (mr.length + mrFallback.length === 0) {
    is.error(`${base}.identifier`, 'Falta al menos un identificador de dominio (slice idDominio 1..*: type MR, system = URI del dominio)', { blocking: true, code: 'required' });
  }
  mr.forEach(({ id, idx }) => {
    const e = `${base}.identifier[${idx}]`;
    const tc = codings(id.type);
    if (tc.length !== 1) is.error(`${e}.type.coding`, 'type.coding debe tener exactamente 1 coding (1..1)');
    if (tc[0] && tc[0].system !== SYS.v2_0203) is.error(`${e}.type.coding.system`, `system del tipo debe ser ${SYS.v2_0203}`);
    if (id.use !== undefined && !IDENTIFIER_USES.includes(id.use)) is.error(`${e}.use`, `use "${id.use}" no pertenece a IdentifierUse (binding required)`);
    if (id.use !== 'secondary') is.warning(`${e}.use`, 'Por convención SIHCE el id de dominio se envía con use = "secondary"');
    if (!isNonEmptyString(id.system)) is.error(`${e}.system`, 'El sandbox necesita el system (URI del dominio) para identificar al dominio emisor', { blocking: true, code: 'required' });
    else if (!/^(https?|urn):/i.test(id.system)) is.warning(`${e}.system`, 'El system debería ser una URI absoluta (NamingSystem del dominio)');
    if (!isNonEmptyString(id.value)) is.error(`${e}.value`, 'Falta el id local del paciente en el dominio', { blocking: true, code: 'required' });
  });
  mrFallback.forEach(({ id, idx }) => {
    if (!isNonEmptyString(id.system) || !isNonEmptyString(id.value)) {
      is.error(`${base}.identifier[${idx}]`, 'identifier de dominio sin system/value', { blocking: true, code: 'required' });
    }
  });

  // ---- name (slicing por use) ----
  const names = arr(p.name);
  const oficiales = names.map((n, idx) => ({ n, idx })).filter((x) => x.n && x.n.use === 'official');
  const sociales = names.map((n, idx) => ({ n, idx })).filter((x) => x.n && x.n.use === 'usual');
  if (oficiales.length !== 1) {
    is.error(`${base}.name`, `Se requiere exactamente un nombre con use = "official" (slice oficial 1..1); hay ${oficiales.length}`, { blocking: true, code: 'required' });
  }
  oficiales.forEach(({ n, idx }) => {
    const e = `${base}.name[${idx}]`;
    if (!isNonEmptyString(n.family)) is.error(`${e}.family`, 'Falta family (apellidos) en el nombre oficial', { blocking: true, code: 'required' });
    if (!arr(n.given).length) is.error(`${e}.given`, 'Falta given (nombres) en el nombre oficial', { blocking: true, code: 'required' });
    if (!isNonEmptyString(n.text)) is.error(`${e}.text`, 'name[oficial].text es obligatorio (1..1) en PatientXBA: nombre completo legible');
    if (n.prefix !== undefined) is.error(`${e}.prefix`, 'prefix no está permitido en el nombre oficial (0..0)');
    if (n.suffix !== undefined) is.error(`${e}.suffix`, 'suffix no está permitido en el nombre oficial (0..0)');
  });
  if (sociales.length > 1) is.error(`${base}.name`, 'Solo se admite un nombre social (use = "usual", 0..1)');
  sociales.forEach(({ n, idx }) => {
    const e = `${base}.name[${idx}]`;
    if (arr(n.given).length !== 1) is.error(`${e}.given`, 'El nombre social requiere exactamente un given (1..1)');
    ['text', 'family', 'prefix'].forEach((k) => {
      if (n[k] !== undefined) is.error(`${e}.${k}`, `${k} no está permitido en el nombre social (0..0)`);
    });
  });

  // ---- gender / birthDate / deceased ----
  if (!isNonEmptyString(p.gender)) is.error(`${base}.gender`, 'gender es obligatorio (1..1) y es parte de la clave de búsqueda DNI + sexo', { blocking: true, code: 'required' });
  else if (!GENDERS.includes(p.gender)) is.error(`${base}.gender`, `gender "${p.gender}" no pertenece a AdministrativeGender (male | female | other | unknown)`, { blocking: true, code: 'code-invalid' });

  if (!isNonEmptyString(p.birthDate)) is.error(`${base}.birthDate`, 'birthDate es obligatorio (1..1)', { blocking: true, code: 'required' });
  else if (!RE_DATE.test(p.birthDate)) is.error(`${base}.birthDate`, 'birthDate debe ser una fecha FHIR (YYYY, YYYY-MM o YYYY-MM-DD)', { blocking: true, code: 'value' });
  else if (p.birthDate.length < 10) is.warning(`${base}.birthDate`, 'Se recomienda la fecha completa YYYY-MM-DD');

  if (p.deceasedBoolean !== undefined) is.error(`${base}.deceased[x]`, 'deceased[x] solo admite dateTime en PatientXBA (deceasedDateTime)');
  if (p.deceasedDateTime !== undefined && !RE_DATETIME.test(p.deceasedDateTime)) is.error(`${base}.deceasedDateTime`, 'deceasedDateTime no es un dateTime FHIR válido');

  return is;
}

module.exports = { validatePatientXBA, extractKeys, classifyIdentifiers, GENDERS };
