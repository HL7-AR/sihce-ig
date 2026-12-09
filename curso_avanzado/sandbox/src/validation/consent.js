'use strict';

const { Issues, isObj, isNonEmptyString, arr, RE_DATETIME } = require('./issues');
const { SYS, codings, hasCoding } = require('../fhir');

const PRIVACY_CODES = ['normal', 'confidential'];

/** Valida un Consent contra ConsentSIHCE. */
function validateConsentSIHCE(c) {
  const is = new Issues('ConsentSIHCE');
  if (!isObj(c) || c.resourceType !== 'Consent') {
    is.error('Consent', 'Se esperaba un recurso Consent', { blocking: true, code: 'structure' });
    return is;
  }
  if (!arr(c.meta && c.meta.profile).length) {
    is.info('Consent.meta.profile', 'Recomendado: declarar meta.profile = http://sihce.gob.ar/StructureDefinition/ConsentSIHCE');
  }

  if (c.status !== 'active') {
    is.error('Consent.status', `status tiene valor fijo "active" en ConsentSIHCE (recibido "${c.status}"). Para revocar se registra una nueva versión con provision.type = "deny".`, { blocking: true });
  }

  if (!hasCoding(c.scope, SYS.consentScope, 'patient-privacy')) {
    is.error('Consent.scope', `scope debe ser ${SYS.consentScope}#patient-privacy (valor fijo, obligatorio en R4)`, { blocking: true, code: 'required' });
  }

  const cats = arr(c.category);
  if (!cats.length) is.error('Consent.category', 'category es obligatorio (1..*)', { code: 'required' });
  cats.forEach((cat, idx) => {
    const cs = codings(cat);
    const e = `Consent.category[${idx}]`;
    if (cs.length !== 1) is.error(`${e}.coding`, 'category.coding debe tener exactamente 1 coding (1..1)');
    const cd = cs[0];
    if (cd && !(cd.system === SYS.loinc && cd.code === '59284-0')) {
      is.error(`${e}.coding`,
        `category.coding tiene valor fijo ${SYS.loinc}#59284-0 "Consent Document" (recibido ${cd.system}#${cd.code}). Ojo: el ejemplo de la página de Operaciones usa consent-category#healthcare, pero el perfil exige LOINC.`);
    }
  });

  const ref = c.patient && c.patient.reference;
  if (!isNonEmptyString(ref)) is.error('Consent.patient.reference', 'patient.reference es obligatorio: Patient/{idPersonaGlobal}', { blocking: true, code: 'required' });
  else if (!/^Patient\/[A-Za-z0-9\-.]{1,64}$/.test(ref)) is.error('Consent.patient.reference', 'patient.reference debe tener la forma Patient/{idPersonaGlobal} (id lógico devuelto por la federación)', { blocking: true, code: 'value' });

  if (!isNonEmptyString(c.dateTime)) is.error('Consent.dateTime', 'dateTime es obligatorio (fecha de registro o actualización)', { code: 'required' });
  else if (!RE_DATETIME.test(c.dateTime)) is.error('Consent.dateTime', 'dateTime no es un dateTime FHIR válido', { code: 'value' });

  const prov = c.provision;
  if (!isObj(prov)) {
    is.error('Consent.provision', 'provision es obligatorio (1..1)', { blocking: true, code: 'required' });
    return is;
  }
  if (!['permit', 'deny'].includes(prov.type)) {
    is.error('Consent.provision.type', 'provision.type es obligatorio: "permit" (opt-in) o "deny" (opt-out)', { blocking: true, code: 'required' });
  }
  const nested = arr(prov.provision);
  if (prov.type === 'deny' && nested.length) {
    is.warning('Consent.provision.provision', 'Con opt-out general (deny) las autorizaciones por hospital se ignoran: el opt-out anula todo.');
  }
  nested.forEach((pp, pIdx) => {
    const pe = `Consent.provision.provision[${pIdx}]`;
    const actors = arr(pp && pp.actor);
    if (!actors.length) is.error(`${pe}.actor`, 'Cada autorización por hospital requiere actor (1..*)', { blocking: true, code: 'required' });
    actors.forEach((a, aIdx) => {
      const ae = `${pe}.actor[${aIdx}]`;
      if (!hasCoding(a && a.role, SYS.participationType, 'IRCP')) {
        is.error(`${ae}.role`, `actor.role tiene valor fijo ${SYS.participationType}#IRCP`, { code: 'required' });
      }
      const r = a && a.reference;
      if (!isObj(r)) {
        is.error(`${ae}.reference`, 'actor.reference es obligatorio (Organization por identifier)', { blocking: true, code: 'required' });
        return;
      }
      if (r.type !== 'Organization') is.error(`${ae}.reference.type`, 'actor.reference.type tiene valor fijo "Organization"');
      const idf = r.identifier;
      if (!isObj(idf) || !isNonEmptyString(idf.system) || !isNonEmptyString(idf.value)) {
        is.error(`${ae}.reference.identifier`, 'actor.reference.identifier.system y .value son obligatorios (hospital dentro del dominio)', { blocking: true, code: 'required' });
      } else if (!/\/Organization$/.test(idf.system)) {
        is.warning(`${ae}.reference.identifier.system`, 'Por convención el system es {uri-dominio}/Organization (ver NamingSystem Organization hospital)');
      }
    });
    const labels = arr(pp && pp.securityLabel);
    labels.forEach((l, lIdx) => {
      if (!(l && l.system === SYS.privacyLevel && PRIVACY_CODES.includes(l.code))) {
        is.error(`${pe}.securityLabel[${lIdx}]`, `securityLabel debe pertenecer a ${SYS.privacyLevel} (normal | confidential) — binding required`, { blocking: true, code: 'code-invalid' });
      }
    });
    if (!labels.length) {
      is.info(`${pe}.securityLabel`, 'Sin securityLabel: autorización de etapa 2 (el MCC del sandbox la evalúa como nivel "normal"). En etapa 3 el nivel debe ser explícito.');
    }
  });
  return is;
}

module.exports = { validateConsentSIHCE, PRIVACY_CODES };
