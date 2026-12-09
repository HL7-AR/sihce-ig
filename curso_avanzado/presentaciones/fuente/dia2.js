'use strict';
const L = require('./lib');
const { COL, M, CW } = L;

module.exports = async function dia2() {
  const pres = await L.newDeck({ day: 2, title: 'Día 2 · Documentos clínicos y consentimiento' });
  const sec = (title) => { pres.addSection({ title }); return title; };

  L.cover(pres, {
    kicker: 'GOBIERNO DE LA CIUDAD DE BUENOS AIRES  ·  HL7 ARGENTINA',
    day: 2,
    title: 'Documentos clínicos y consentimiento',
    subtitle: 'Curso avanzado · Guía de Implementación FHIR SIHCE',
    meta: '3 horas  ·  Epicrisis, DocumentReferenceSIHCE, Consent y MCC',
    notes: 'Arranque: verificar que todos tienen su idPersonaGlobal del día 1 y el de la persona compartida con la pareja.',
  });

  // ------------------------------------------------------------ introducción
  let S = sec('Introducción');
  let s = L.content(pres, S, {
    tag: 'Agenda', title: 'Hoy: publicar, registrar y controlar el acceso',
    notes: 'Dos bloques simétricos: documentos (parte A) y consentimiento (parte B), cada uno con exposición y laboratorio.',
  });
  L.agenda(pres, s, [
    { time: '0:00 – 0:30', min: 30, type: 'Exposición + demo', label: 'Epicrisis en tres niveles; el contenido queda en el dominio' },
    { time: '0:30 – 0:50', min: 20, type: 'Exposición', label: 'DocumentReferenceSIHCE: elementos, qué no hacer, securityLabel, ciclo de vida' },
    { time: '0:50 – 1:25', min: 35, type: 'Laboratorio', label: 'Parte A: publicar el PDF en el dominio y registrarlo; provocar rechazos' },
    { time: '1:25 – 1:35', min: 10, type: 'Pausa', label: '' },
    { time: '1:35 – 2:00', min: 25, type: 'Exposición', label: 'Consentimiento y MCC: tres etapas, versionado, opt-out' },
    { time: '2:00 – 2:50', min: 50, type: 'Laboratorio', label: 'Parte B: recorrer las etapas prediciendo la decisión del MCC' },
    { time: '2:50 – 3:00', min: 10, type: 'Cierre', label: '¿Qué puede producir hoy tu HIS? ¿Dónde se captura el consentimiento?' },
  ]);

  s = L.content(pres, S, {
    tag: 'Dónde estamos', title: 'Del idPersonaGlobal al documento consultable',
    subtitle: 'Hoy cubrimos los pasos 2 a 4 del flujo',
    notes: 'Recordar el mapa del curso. Sin idPersonaGlobal no se puede registrar el documento: subject es Patient/{idPersonaGlobal}. Sin Consent el MCC deniega cualquier consulta.',
  });
  L.flow(pres, s, [
    { label: 'Federar', sub: 'día 1 ✓', color: COL.grey },
    { label: 'Publicar', sub: 'en el dominio', color: COL.blue },
    { label: 'Registrar', sub: 'en SIHCE', color: COL.blue },
    { label: 'Consentir', sub: 'Consent · MCC', color: COL.blue },
    { label: 'Consultar', sub: 'día 3', color: COL.grey },
    { label: 'Descargar', sub: 'día 3', color: COL.grey },
    { label: 'Auditar', sub: 'día 3', color: COL.grey },
  ], { y: 2.0, h: 1.0, gap: 0.22, size: 12 });
  L.stat(s, { x: M, y: 3.35, w: 2.9, value: '1', label: 'epicrisis por internación, publicada en el repositorio del dominio', color: COL.blue });
  L.stat(s, { x: 3.55, y: 3.35, w: 2.9, value: '1', label: 'DocumentReference en SIHCE con la URL del custodio', color: COL.navy });
  L.stat(s, { x: 6.6, y: 3.35, w: 2.9, value: '1', label: 'Consent por persona, versionado en el tiempo', color: COL.amberDark });

  // ------------------------------------------------------------ epicrisis
  S = sec('Epicrisis');
  L.section(pres, S, {
    title: 'La epicrisis',
    subtitle: 'Tres niveles de estructuración · el contenido queda en el dominio',
    notes: 'Bloque de 30 minutos con demo.',
  });

  s = L.content(pres, S, {
    tag: 'Epicrisis', title: 'Tres niveles: cada dominio empieza donde puede',
    subtitle: 'Mismo tipo de documento (LOINC 18842-5 · Discharge summary), distinto grado de estructura',
    notes: 'Nivel 1: un PDF o XML; cualquier HIS lo puede producir hoy. Nivel 2: Composition con secciones LOINC narrativas. Nivel 3: el motivo de internación codificado con ICD-10 en un Condition. En clase hacemos el nivel 1; los niveles 2 y 3 quedan como extra (el sandbox informa el nivel detectado en el header X-Sandbox-Epicrisis-Level).',
  });
  L.cards(pres, s, [
    { num: 1, head: 'Documento', title: 'Binary PDF / XML', body: ['El HIS genera el PDF que ya imprime', 'Sin estructura clínica', 'Lo hacemos hoy en el laboratorio'], color: COL.sky },
    { num: 2, head: 'Estructura', title: 'CompositionEpicrisisSIHCE', body: ['Secciones con código LOINC y narrativa', 'Motivo de internación 46241-6', 'Diagnóstico de alta 78375-3 · Medicación de alta 75311-1'], color: COL.blue },
    { num: 3, head: 'Codificación', title: 'Condition + ICD-10', body: ['Motivo de internación codificado', 'Ej.: J18.9 Neumonía, no especificada', 'Referenciado desde la sección 46241-6'], color: COL.navy },
  ], { y: 1.85, h: 2.7, bodySize: 12 });
  await L.callout(pres, s, 'Los niveles se suman: un nivel 3 sigue siendo un documento de tipo 18842-5 con su DocumentReference.', { y: 4.62, h: 0.48, size: 12.5, iconName: 'FaLayerGroup' });

  s = L.content(pres, S, {
    tag: 'Arquitectura', title: 'Dos pasos: publicar en el dominio, registrar en SIHCE',
    notes: 'Paso 1: el dominio publica el contenido en su propio repositorio (en el sandbox: /dominio/alumno-NN/Binary, que simula el servidor del custodio). Paso 2: registra los metadatos en SIHCE con un DocumentReference cuyo attachment.url es la URL real del contenido. SIHCE nunca recibe el PDF.',
  });
  L.flow(pres, s, [
    { label: '1 · Publicar', sub: 'POST …/dominio/alumno-NN/Binary', color: COL.blue },
    { label: 'Location', sub: 'URL real del contenido', color: COL.sky },
    { label: '2 · Registrar', sub: 'POST /fhir/DocumentReference', color: COL.navy },
  ], { y: 1.8, h: 1.0, gap: 0.45, size: 13 });
  L.code(pres, s,
    'POST {sandbox}/dominio/alumno-07/Binary\n' +
    'Content-Type: application/pdf\n\n' +
    '< epicrisis-ejemplo.pdf\n\n' +
    'HTTP/1.1 201 Created\n' +
    'Location: {sandbox}/dominio/alumno-07/Binary/…',
    { x: M, y: 3.05, w: 4.4, h: 2.05, label: 'Paso 1 · repositorio del dominio', size: 10 });
  L.bullets(s, [
    { lead: 'El contenido no viaja a SIHCE:', text: 'solo la URL y los metadatos.' },
    { lead: 'attachment.data', text: 'en el POST → rechazo (422).' },
    { lead: 'La URL del Proxy', text: 'no se registra: va la del custodio.' },
  ], { x: 5.15, y: 3.15, w: 4.35, h: 1.9, size: 14, gapAfter: 10 });

  s = L.content(pres, S, {
    tag: 'Perfil', title: 'DocumentReferenceSIHCE: qué completa el dominio',
    notes: 'Recorrer elemento por elemento. Los errores más comunes: subject con el id local en vez del idPersonaGlobal; date sin hora o sin zona (en R4 DocumentReference.date es instant); contentType fuera del ValueSet; identifier sin system.',
  });
  L.table(s, [
    ['Elemento', 'Valor', 'Nota'],
    ['identifier', '{dominio}/documento | EP-2026-0001', 'Único por documento (duplicado → 409)'],
    ['status', 'current', 'superseded · entered-in-error'],
    ['type', 'http://loinc.org | 18842-5', 'Único tipo en esta versión'],
    ['subject', 'Patient/{idPersonaGlobal}', 'Nunca el id local'],
    ['date', '2026-12-05T10:00:00-03:00', 'instant: fecha, hora y zona'],
    ['custodian', 'Organization (identifier del dominio)', 'Quién guarda el contenido'],
    ['content.attachment', 'url + contentType', 'pdf · xml · fhir+json'],
  ], { y: 1.75, colW: [1.75, 3.65, CW - 5.4], size: 11, headSize: 11.5, rowH: 0.4, firstColBold: true, mono: [1] });

  s = L.content(pres, S, {
    tag: 'Errores frecuentes', tagColor: COL.red, title: 'Qué no hacer al registrar un documento',
    notes: 'Estos son exactamente los rechazos que van a provocar en el laboratorio. El sandbox explica cada uno en el OperationOutcome.',
  });
  L.cards(pres, s, [
    { head: 'Contenido embebido', title: 'attachment.data', body: 'El contenido clínico permanece en el dominio. → 422', color: COL.red },
    { head: 'Paciente local', title: 'subject con id local', body: 'Debe ser Patient/{idPersonaGlobal}. → 422', color: COL.red },
    { head: 'Fecha incompleta', title: 'date sin hora/zona', body: 'DocumentReference.date es instant en R4. → 422', color: COL.red },
    { head: 'Duplicado', title: 'Mismo identifier', body: 'Cada documento tiene un id único del dominio. → 409', color: COL.red },
  ], { y: 1.8, h: 2.3, bodySize: 12 });
  await L.callout(pres, s, 'Para corregir un documento no se reutiliza el identifier: se registra uno nuevo con relatesTo.replaces.', { y: 4.3, h: 0.5, size: 12.5, iconName: 'FaExclamationTriangle' });

  s = L.content(pres, S, {
    tag: 'Privacidad y ciclo de vida', title: 'securityLabel y estados del documento',
    notes: 'securityLabel marca documentos confidential (por ejemplo, salud mental o VIH). La guía no define el sistema de códigos (hallazgo 5); el sandbox acepta v3-Confidentiality R/V o privacy-level#confidential. Ciclo de vida: current → superseded cuando otro lo reemplaza; entered-in-error si se registró por error (el Proxy responde 410). Estos dos quedan como extra.',
  });
  L.cards(pres, s, [
    { head: 'securityLabel', title: 'Documento confidential', body: ['v3-Confidentiality R / V', 'o privacy-level#confidential', 'Solo visible con consentimiento etapa 3 que lo autorice'], color: COL.amber },
  ], { x: M, y: 1.8, w: 3.9, h: 2.4, bodySize: 12 });
  L.flow(pres, s, [
    { label: 'current', sub: 'vigente', color: COL.green },
    { label: 'superseded', sub: 'reemplazado', color: COL.blue },
  ], { x: 4.75, y: 1.8, w: 4.75, h: 0.8, gap: 0.4, size: 13 });
  L.flow(pres, s, [
    { label: 'current', sub: 'vigente', color: COL.green },
    { label: 'entered-in-error', sub: 'Proxy → 410 Gone', color: COL.red },
  ], { x: 4.75, y: 2.85, w: 4.75, h: 0.8, gap: 0.4, size: 13 });
  L.bullets(s, [
    { lead: 'Reemplazo:', text: 'nuevo DocumentReference con relatesTo.replaces + PUT del anterior a superseded.' },
    { lead: 'Extra:', text: 'se practica fuera de clase.' },
  ], { x: 4.75, y: 3.9, w: 4.75, h: 1.2, size: 13, gapAfter: 6 });

  // ------------------------------------------------------------ lab A
  S = sec('Laboratorio A');
  s = L.content(pres, S, {
    tag: 'Laboratorio · 35 min', tagColor: COL.amber, title: 'Parte A: publicar y registrar la epicrisis',
    subtitle: 'Guía: labs/dia-2-documentos-consentimiento.md#parte-a  ·  requests 6 y 7 del .http',
    notes: 'Al final del paso 5 la consulta devuelve 403: todavía no hay consentimiento. Es intencional y es el puente a la parte B. Extra: niveles 2 y 3 (Composition y Condition).',
  });
  await L.iconRows(pres, s, [
    { icon: 'FaFilePdf', color: COL.blue, title: '1 · Publicar el PDF en tu repositorio', body: 'POST {sandbox}/dominio/alumno-NN/Binary · guardá la Location' },
    { icon: 'FaFileMedical', color: COL.navy, title: '2 · Registrar el DocumentReference', body: 'subject = Patient/{pid} · identifier EP-2026-0001 · attachment.url = Location' },
    { icon: 'FaTimesCircle', color: COL.red, title: '3 · Provocar los rechazos', body: 'id local en subject, type ≠ 18842-5, attachment.data, date sin hora, identifier duplicado' },
    { icon: 'FaUserSecret', color: COL.amber, title: '4 · Registrar un segundo documento confidential', body: 'securityLabel v3-Confidentiality R (podés apuntar al mismo PDF, con otro identifier)' },
    { icon: 'FaLock', color: COL.muted, title: '5 · Intentar consultar → 403', body: '¿Por qué? Todavía no hay consentimiento' },
  ], { y: 1.8, rowH: 0.56, gap: 0.12, titleSize: 13.5, bodySize: 11.5 });

  // ------------------------------------------------------------ consentimiento
  S = sec('Consentimiento');
  L.section(pres, S, {
    title: 'Consentimiento y MCC',
    subtitle: 'Sin consentimiento no hay acceso · tres etapas · opt-out',
    notes: 'Bloque de 25 minutos antes del laboratorio B.',
  });

  s = L.content(pres, S, {
    tag: 'MCC', title: 'Cómo decide el Motor Central de Consentimientos',
    notes: 'Algoritmo del MCC (como lo implementa el sandbox): toma el Consent activo más reciente de la persona. Sin Consent: deniega. provision.type deny: deniega (opt-out). Sin provisiones anidadas: etapa 1, permite con nivel normal. Con provisiones anidadas: el hospital solicitante debe estar entre los actores; si no informa hospital, deniega. Si la provisión incluye securityLabel confidential, nivel confidential.',
  });
  L.flow(pres, s, [
    { label: '¿Hay Consent activo?', sub: 'no → deny', color: COL.navy },
    { label: '¿provision deny?', sub: 'sí → deny (opt-out)', color: COL.blue },
    { label: '¿Provisiones anidadas?', sub: 'no → permit, normal', color: COL.blue },
    { label: '¿Hospital entre los actores?', sub: 'no → deny', color: COL.sky },
    { label: 'Nivel', sub: 'normal o confidential', color: COL.green },
  ], { y: 1.85, h: 1.15, gap: 0.25, size: 12 });
  L.bullets(s, [
    { lead: 'Resultado:', text: 'permit / deny + etapa + nivel. El sandbox lo muestra en el header X-SIHCE-MCC.' },
    { lead: 'Nivel normal:', text: 've solo documentos sin securityLabel confidential.' },
    { lead: 'Consent/$evaluate', text: '(solo sandbox) devuelve la decisión para tu contexto.' },
  ], { y: 3.3, h: 1.8, size: 14, gapAfter: 10 });

  s = L.content(pres, S, {
    tag: 'Etapas', title: 'Tres etapas de consentimiento, y el opt-out',
    subtitle: 'Un único Consent por persona: cada cambio es una nueva versión (PUT)',
    notes: 'Etapa 1: opt-in general. Etapa 2: solo los hospitales autorizados (actor IRCP con la Organization identificada por {dominio}/Organization). Etapa 3: además, nivel de privacidad. Opt-out: provision.type deny anula todo, aunque haya provisiones anteriores.',
  });
  L.cards(pres, s, [
    { num: 1, head: 'Opt-in general', title: 'permit', body: 'Cualquier hospital ve los documentos de nivel normal.', color: COL.sky },
    { num: 2, head: 'Por hospital', title: '+ actor IRCP', body: 'Solo los hospitales autorizados; sin hospital informado → deny.', color: COL.blue },
    { num: 3, head: 'Hospital + nivel', title: '+ securityLabel', body: 'Habilita el nivel confidential para esos hospitales.', color: COL.navy },
    { num: '✕', head: 'Opt-out', title: 'deny', body: 'Anula todo acceso, en cualquier etapa.', color: COL.red },
  ], { y: 1.85, h: 2.5, bodySize: 12.5 });
  await L.callout(pres, s, 'El MCC evalúa siempre la versión vigente: el último Consent activo de la persona.', { y: 4.55, h: 0.5, size: 12.5, iconName: 'FaUserShield' });

  s = L.content(pres, S, {
    tag: 'Perfil', title: 'ConsentSIHCE: valores fijos y provisión por hospital',
    notes: 'Valores fijos: status active, scope patient-privacy, category LOINC 59284-0 (el ejemplo de la guía usa consent-category#healthcare: hallazgo 4). El actor es la Organization del hospital, identificada por {dominio}/Organization | id. El nivel se expresa con securityLabel en la provisión anidada.',
  });
  L.code(pres, s,
    '"status": "active",\n' +
    '"scope": { "coding": [{ "code": "patient-privacy" }] },\n' +
    '"category": [{ "coding": [{\n' +
    '   "system": "http://loinc.org", "code": "59284-0" }] }],\n' +
    '"patient": { "reference": "Patient/{pid}" },\n' +
    '"provision": { "type": "permit",\n' +
    '  "provision": [{\n' +
    '    "actor": [{ "role": { "coding": [{ "code": "IRCP" }] },\n' +
    '      "reference": { "type": "Organization",\n' +
    '        "identifier": {\n' +
    '          "system": "{dominio}/Organization",\n' +
    '          "value": "hosp-central" } } }],\n' +
    '    "securityLabel": [{ "code": "confidential",\n' +
    '      "system": ".../CodeSystem/privacy-level" }] }] }',
    { x: M, y: 1.75, w: 5.6, h: 3.35, label: 'Consent etapa 3 (fragmento)', size: 9.5 });
  await L.iconRows(pres, s, [
    { icon: 'FaThumbtack', color: COL.navy, title: 'Valores fijos', body: 'status, scope y category LOINC 59284-0' },
    { icon: 'FaHospital', color: COL.blue, title: 'Actor IRCP', body: 'Organization por identifier del dominio' },
    { icon: 'FaUserSecret', color: COL.amber, title: 'Nivel', body: 'securityLabel en la provisión anidada' },
  ], { x: 6.35, y: 1.85, w: 3.15, rowH: 0.85, gap: 0.2, titleSize: 13, bodySize: 11.5 });

  s = L.content(pres, S, {
    tag: 'Versionado', title: 'Un Consent, muchas versiones',
    notes: 'El consentimiento evoluciona: POST la primera vez, PUT para cada cambio. El historial (_history) permite reconstruir qué estaba vigente en cada momento, lo que es clave para auditoría. If-Match evita pisar cambios concurrentes (extra).',
  });
  L.flow(pres, s, [
    { label: 'v1 · POST', sub: 'permit (etapa 1)', color: COL.sky },
    { label: 'v2 · PUT', sub: '+ hosp-central', color: COL.blue },
    { label: 'v3 · PUT', sub: '+ confidential', color: COL.navy },
    { label: 'v4 · PUT', sub: 'deny (opt-out)', color: COL.red },
  ], { y: 1.85, h: 1.0, gap: 0.3, size: 13 });
  L.code(pres, s,
    'GET /fhir/Consent/{id}/_history\n' +
    'GET /fhir/Consent/{id}/_history/2\n' +
    'PUT /fhir/Consent/{id}   If-Match: W/"3"\n' +
    '      → 412 si la versión vigente es otra',
    { x: M, y: 3.15, w: 5.2, h: 1.6, label: 'Historial y concurrencia', size: 10.5 });
  L.bullets(s, [
    { lead: '_history', text: 'reconstruye qué estaba vigente y cuándo.' },
    { lead: 'If-Match', text: 'protege de cambios concurrentes (extra).' },
  ], { x: 6.0, y: 3.2, w: 3.5, h: 1.6, size: 14, gapAfter: 10 });

  // ------------------------------------------------------------ lab B
  S = sec('Laboratorio B');
  s = L.content(pres, S, {
    tag: 'Laboratorio · 50 min', tagColor: COL.amber, title: 'Parte B: predecí antes de consultar',
    subtitle: 'Guía: labs/dia-2-documentos-consentimiento.md#parte-b  ·  anotá la predicción y después verificá',
    notes: 'La clave pedagógica es la predicción: cada uno escribe qué va a decidir el MCC antes de consultar, y verifica con Consent/$evaluate y con la búsqueda (header X-SIHCE-MCC). Las discrepancias son lo más valioso para discutir.',
  });
  L.table(s, [
    ['Versión', 'provision', 'Hospital solicitante', 'Predicción', 'Resultado', 'Docs visibles'],
    ['1', 'permit', '—', '', '', ''],
    ['2', 'permit + hosp-central', '—', '', '', ''],
    ['2', 'permit + hosp-central', 'hosp-central', '', '', ''],
    ['3', '… + confidential', 'hosp-central', '', '', ''],
    ['4', 'deny', 'hosp-central', '', '', ''],
  ], { y: 1.85, colW: [0.8, 2.1, 1.75, 1.45, 1.45, 1.45], size: 12, headSize: 11.5, rowH: 0.45 });
  await L.callout(pres, s, 'Verificá con GET /fhir/Consent/$evaluate?patient=Patient/{pid} y el header X-SIHCE-MCC de la búsqueda.', { y: 4.6, h: 0.48, size: 12.5, iconName: 'FaSearch' });

  // ------------------------------------------------------------ cierre
  S = sec('Puesta en común');
  s = L.content(pres, S, {
    tag: 'Puesta en común', title: 'De vuelta a tu institución',
    notes: 'Discusión de 10 minutos. Mencionar los hallazgos 4 y 5 de la guía.',
  });
  await L.iconRows(pres, s, [
    { icon: 'FaFileAlt', color: COL.blue, title: '¿Qué nivel de epicrisis puede producir hoy tu HIS?', body: '¿Qué secciones ya están estructuradas? ¿Hay codificación ICD-10?' },
    { icon: 'FaSignature', color: COL.navy, title: '¿Dónde se captura el consentimiento?', body: 'Admisión, portal del paciente, consultorio… ¿y la revocación?' },
    { icon: 'FaUserSecret', color: COL.amber, title: '¿Quién decide que un documento es confidential?', body: 'Servicio, tipo de documento, pedido del paciente' },
  ], { y: 1.75, w: 5.2, rowH: 0.8, gap: 0.2 });
  L.cards(pres, s, [
    { head: 'Hallazgos en la guía', title: 'Para discutir el día 3', body: ['4 · el ejemplo de Consent usa consent-category#healthcare en vez de LOINC 59284-0', '5 · no se define el nivel del opt-in general ni el sistema de securityLabel'], color: COL.amber },
  ], { x: 6.0, y: 1.75, w: 3.5, h: 2.6, bodySize: 11.5 });

  L.closing(pres, {
    title: '¡Documento registrado!',
    lines: ['Hoy: epicrisis en tres niveles, DocumentReferenceSIHCE y las etapas del consentimiento.', 'Dejá tu Consent en una versión permit para la consulta en parejas de mañana.'],
    next: 'Día 3: consulta ITI-67, descarga ITI-68, auditoría y desafío final',
    notes: 'Importante para el día 3: cada participante debe dejar a su paciente con un Consent permit (o etapa 2/3 autorizando el hospital de su pareja) para poder hacer el ejercicio en parejas.',
  });

  return pres;
};
