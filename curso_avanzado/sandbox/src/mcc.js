'use strict';

/**
 * Motor Central de Consentimientos (MCC) — simulación.
 *
 * Reglas (Operaciones — Consentimiento):
 *  - Sin Consent activo -> DENY (default operativo).
 *  - Vale la versión más reciente registrada para el paciente (un opt-in posterior solo habilita lo
 *    declarado en él; un opt-out general anula todo lo anterior).
 *  - Etapa 1: provision.type = permit sin provision anidadas -> ALLOW a cualquier hospital, nivel normal.
 *  - Etapa 2: provision.provision con actor Organization -> ALLOW solo al hospital indicado, nivel normal.
 *  - Etapa 3: además securityLabel normal | confidential -> nivel explícito.
 *
 * Supuestos del sandbox (la guía no los fija; se discuten en el curso):
 *  - En etapa 1 el acceso es de nivel "normal": los documentos confidential requieren una
 *    autorización explícita de etapa 3.
 *  - Un documento es confidential si DocumentReference.securityLabel incluye v3-Confidentiality
 *    R o V, o privacy-level#confidential.
 */

const store = require('./store');
const { SYS, codings } = require('./fhir');

function latestConsent(patientId) {
  const ref = `Patient/${patientId}`;
  const list = store.all('Consent').filter((c) => c.patient && c.patient.reference === ref && c.status === 'active');
  if (!list.length) return null;
  list.sort((a, b) => (a.meta.lastUpdated < b.meta.lastUpdated ? 1 : -1));
  return list[0];
}

function actorMatches(actor, org) {
  const idf = actor && actor.reference && actor.reference.identifier;
  return !!(idf && org && idf.value === org.value && (!org.system || idf.system === org.system));
}

/**
 * @returns {{allow:boolean, level?:'normal'|'confidential', stage?:number, reason:string, consent?:object}}
 */
function evaluate(patientId, ctx) {
  const consent = latestConsent(patientId);
  if (!consent) {
    return { allow: false, reason: 'Sin Consent activo para el paciente: el MCC deniega por defecto' };
  }
  const prov = consent.provision || {};
  const cref = `Consent/${consent.id}/_history/${consent.meta.versionId}`;
  if (prov.type === 'deny') {
    return { allow: false, consent, reason: `Opt-out general vigente (${cref})` };
  }
  const nested = Array.isArray(prov.provision) ? prov.provision : [];
  if (!nested.length) {
    return { allow: true, level: 'normal', stage: 1, consent, reason: `Opt-in general (etapa 1, ${cref}): acceso nivel normal` };
  }
  const org = ctx && ctx.organization;
  if (!org) {
    return {
      allow: false,
      consent,
      reason: `El consentimiento vigente (${cref}) autoriza por hospital (etapa 2/3) y la solicitud no informa el hospital solicitante. Enviar X-SIHCE-Organization: {uri-dominio}/Organization|{id} o un JWT con organization_domain + organization_identifier`,
    };
  }
  const match = nested.find((p) => (Array.isArray(p.actor) ? p.actor : []).some((a) => actorMatches(a, org)));
  if (!match) {
    return { allow: false, consent, reason: `Hospital ${org.system || ''}|${org.value} no autorizado en el consentimiento vigente (${cref})` };
  }
  if (match.type === 'deny') {
    return { allow: false, consent, reason: `El consentimiento vigente (${cref}) deniega explícitamente al hospital ${org.value}` };
  }
  const labels = Array.isArray(match.securityLabel) ? match.securityLabel : [];
  const confidential = labels.some((l) => l.system === SYS.privacyLevel && l.code === 'confidential');
  const stage = labels.length ? 3 : 2;
  const level = confidential ? 'confidential' : 'normal';
  return { allow: true, level, stage, consent, reason: `Hospital autorizado (etapa ${stage}, nivel ${level}, ${cref})` };
}

function isConfidential(docRef) {
  return (Array.isArray(docRef.securityLabel) ? docRef.securityLabel : []).some((l) =>
    codings(l).some((c) => (c.system === SYS.confidentiality && ['R', 'V'].includes(c.code))
      || (c.system === SYS.privacyLevel && c.code === 'confidential')));
}

function canSee(decision, docRef) {
  if (!decision.allow) return false;
  return decision.level === 'confidential' || !isConfidential(docRef);
}

module.exports = { evaluate, latestConsent, isConfidential, canSee };
