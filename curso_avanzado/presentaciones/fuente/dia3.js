'use strict';
const L = require('./lib');
const { COL, M, CW } = L;

module.exports = async function dia3() {
  const pres = await L.newDeck({ day: 3, title: 'Día 3 · Consulta, descarga, auditoría y paso a QA' });
  const sec = (title) => { pres.addSection({ title }); return title; };

  L.cover(pres, {
    kicker: 'GOBIERNO DE LA CIUDAD DE BUENOS AIRES  ·  HL7 ARGENTINA',
    day: 3,
    title: 'Consulta, descarga, auditoría y paso a QA',
    subtitle: 'Curso avanzado · Guía de Implementación FHIR SIHCE',
    meta: '3 horas  ·  ITI-67, ITI-68, AuditEvent, Canal X-BA y desafío final',
    notes: 'Verificar que cada pareja tiene la persona compartida y que el Consent de cada participante quedó en una versión permit.',
  });

  // ------------------------------------------------------------ introducción
  let S = sec('Introducción');
  let s = L.content(pres, S, {
    tag: 'Agenda', title: 'Hoy: cerrar el flujo y prepararse para QA',
    notes: 'El día más práctico: casi dos horas de laboratorio y desafío final.',
  });
  L.agenda(pres, s, [
    { time: '0:00 – 0:25', min: 25, type: 'Exposición + demo', label: 'IHE MHD en SIHCE: ITI-67, ITI-68 vía Proxy, contexto del solicitante, errores, AuditEvent' },
    { time: '0:25 – 1:15', min: 50, type: 'Laboratorio', label: 'Parte A: consultar y descargar; en parejas, abrir la epicrisis del otro dominio' },
    { time: '1:15 – 1:25', min: 10, type: 'Pausa', label: '' },
    { time: '1:25 – 1:45', min: 20, type: 'Exposición', label: 'Canal X-BA, diferencias sandbox ↔ QA, checklist de adhesión' },
    { time: '1:45 – 2:40', min: 55, type: 'Desafío final', label: 'Parte B: script propio con el flujo completo y un paciente nuevo' },
    { time: '2:40 – 3:00', min: 20, type: 'Cierre', label: 'Verificación de desafíos, hallazgos de la guía, próximos pasos' },
  ]);

  s = L.content(pres, S, {
    tag: 'Dónde estamos', title: 'Los últimos tres pasos del flujo',
    notes: 'Con persona federada, documento registrado y consentimiento vigente, hoy consultamos, descargamos y auditamos.',
  });
  L.flow(pres, s, [
    { label: 'Federar', sub: 'día 1 ✓', color: COL.grey },
    { label: 'Publicar', sub: 'día 2 ✓', color: COL.grey },
    { label: 'Registrar', sub: 'día 2 ✓', color: COL.grey },
    { label: 'Consentir', sub: 'día 2 ✓', color: COL.grey },
    { label: 'Consultar', sub: 'ITI-67', color: COL.sky },
    { label: 'Descargar', sub: 'ITI-68 · Proxy', color: COL.blue },
    { label: 'Auditar', sub: 'AuditEvent', color: COL.navy },
  ], { y: 2.0, h: 1.0, gap: 0.22, size: 12 });
  L.stat(s, { x: M, y: 3.25, w: 2.9, value: '403', label: 'si el MCC deniega la consulta o la descarga', color: COL.red });
  L.stat(s, { x: 3.55, y: 3.25, w: 2.9, value: 'Proxy', label: 'la única URL que ve el consumidor', color: COL.blue });
  L.stat(s, { x: 6.6, y: 3.25, w: 2.9, value: '0 / 4', label: 'outcome del AuditEvent: éxito / denegado', color: COL.navy });
  await L.callout(pres, s, 'Cada consulta y cada descarga pasa por el MCC, y cada decisión (permit o deny) queda auditada.', { y: 4.58, h: 0.5, size: 12.5, iconName: 'FaUserShield' });

  // ------------------------------------------------------------ ITI-67/68
  S = sec('Consulta y descarga');
  L.section(pres, S, {
    title: 'Consulta y descarga',
    subtitle: 'IHE MHD: ITI-67 y ITI-68 vía Proxy Central',
    notes: 'Bloque de 25 minutos con demo.',
  });

  s = L.content(pres, S, {
    tag: 'IHE MHD', title: 'Quién habla con quién en una consulta',
    notes: 'ITI-67: el consumidor busca DocumentReference de la persona. SIHCE consulta al MCC con el contexto del hospital solicitante, filtra por nivel y reescribe las URLs para que apunten al Proxy. ITI-68: el consumidor pide el Binary al Proxy; el Proxy vuelve a consultar al MCC, trae el contenido del custodio y lo devuelve. La URL del custodio nunca sale de SIHCE.',
  });
  L.flow(pres, s, [
    { label: 'Consumidor', sub: 'HIS de otro dominio', color: COL.sky },
    { label: 'SIHCE', sub: 'registro documental', color: COL.navy },
    { label: 'MCC', sub: 'permit / deny + nivel', color: COL.amber },
    { label: 'Proxy Central', sub: 'ITI-68', color: COL.blue },
    { label: 'Custodio', sub: 'repositorio del dominio', color: COL.green },
  ], { y: 1.75, h: 0.85, gap: 0.28, size: 12.5 });
  L.cards(pres, s, [
    { head: 'ITI-67 · Find Document References', title: 'Buscar', body: ['GET /DocumentReference?patient.identifier=…', 'MCC deny → 403', 'Filtra por nivel de privacidad', 'attachment.url → {sandbox}/Proxy/Binary/{id}'], color: COL.sky },
    { head: 'ITI-68 · Retrieve Document', title: 'Descargar', body: ['GET /Proxy/Binary/{id}', 'El Proxy vuelve a consultar al MCC', 'Trae el contenido del custodio', 'El consumidor nunca ve la URL real'], color: COL.blue },
  ], { y: 2.82, h: 2.3, bodySize: 11.5, titleSize: 13 });

  s = L.content(pres, S, {
    tag: 'ITI-67', title: 'Buscar documentos de la persona',
    notes: 'La búsqueda usa el idPersonaGlobal como identifier de la persona (hallazgo 6: en QA las respuestas de federación no incluyen ese identifier). El sandbox devuelve el resultado del MCC en X-SIHCE-MCC. Si el nivel es normal, los documentos confidential no aparecen: no es un error, es filtrado.',
  });
  L.code(pres, s,
    'GET /fhir/DocumentReference\n' +
    '  ?patient.identifier=http://sihce.gob.ar/persona|{pid}\n' +
    '  &type=http://loinc.org|18842-5\n' +
    '  &status=current\n' +
    'X-Road-Client: DEV/GOB/12345/Cons-ALUMNO07\n' +
    'X-SIHCE-Organization: https://curso.sihce.ar/alumno-08/Organization|hosp-central\n\n' +
    'HTTP/1.1 200 OK\n' +
    'X-SIHCE-MCC: permit; stage=2; level=normal\n\n' +
    '"attachment": { "url": "{sandbox}/Proxy/Binary/doc-…",\n' +
    '                "contentType": "application/pdf" }',
    { x: M, y: 1.75, w: CW, h: 2.65, label: 'Consulta con contexto del hospital solicitante', size: 10.5 });
  await L.callout(pres, s, 'Nivel normal: los documentos confidential se filtran en silencio. No es un error.', { y: 4.58, h: 0.5, size: 12.5, iconName: 'FaFilter' });

  s = L.content(pres, S, {
    tag: 'Contexto', title: '¿Quién pide? El hospital solicitante',
    notes: 'El MCC necesita saber qué hospital consulta para aplicar las etapas 2 y 3. En el sandbox se declara con el header X-SIHCE-Organization (system|value) o con un JWT cuyos claims son organization_domain y organization_identifier (el sandbox no verifica la firma). En QA el contexto viene del canal y de las credenciales del dominio.',
  });
  L.cards(pres, s, [
    { head: 'Header (sandbox)', title: 'X-SIHCE-Organization', body: '{dominio}/Organization|hosp-central\n\nLa forma más simple para el laboratorio.', color: COL.blue },
    { head: 'JWT (extra)', title: 'Authorization: Bearer', body: 'Claims organization_domain + organization_identifier + intent_reason.\nEl sandbox no verifica la firma.', color: COL.navy },
    { head: 'Sin contexto', title: 'Etapas 2 y 3 → deny', body: 'Si el Consent restringe por hospital y no se informa ninguno, el MCC deniega.', color: COL.red },
  ], { y: 1.8, h: 2.6, bodySize: 12 });
  await L.callout(pres, s, 'En QA el contexto lo aportan el Canal X-BA y las credenciales del dominio, no un header libre.', { y: 4.58, h: 0.5, size: 12.5, iconName: 'FaKey' });

  s = L.content(pres, S, {
    tag: 'Errores', tagColor: COL.red, title: 'Qué responde el SIHCE y qué hace tu visor',
    notes: 'Repasar cada error y la acción esperada en el visor del consumidor. El 403 tiene cuatro causas distintas (sin Consent, opt-out, hospital no autorizado, nivel insuficiente): el visor no debe revelar cuál es, pero sí registrarla.',
  });
  L.table(s, [
    ['Código', 'Cuándo', 'Qué hace el visor'],
    ['401', 'Falta X-Road-Client (si el canal lo exige)', 'Error de configuración: alertar a sistemas'],
    ['403', 'MCC deniega: sin Consent, opt-out, hospital o nivel', 'Mensaje neutro: “sin autorización del paciente”'],
    ['404', 'DocumentReference o Binary inexistente', 'Documento no disponible'],
    ['410', 'Documento entered-in-error', 'Quitar de la lista; no reintentar'],
    ['502', 'El custodio respondió con error', 'Reintentar más tarde; avisar al dominio'],
    ['504', 'El custodio no respondió a tiempo', 'Reintentar con backoff'],
  ], { y: 1.75, colW: [0.9, 4.1, CW - 5.0], size: 11.5, headSize: 11.5, rowH: 0.45, firstColBold: true });

  s = L.content(pres, S, {
    tag: 'Auditoría', title: 'AuditEvent: ¿quién vio mi historia clínica?',
    notes: 'Cada operación genera un AuditEvent: federación, registro, cambios de consentimiento, consultas (ITI-67) y descargas (ITI-68), con resultado 0 (éxito) o 4 (denegado). En el sandbox se pueden consultar por patient, entity o agent; en producción la consulta de auditoría es una función del SIHCE para el paciente y los auditores.',
  });
  L.code(pres, s,
    'GET /fhir/AuditEvent\n' +
    '  ?patient=Patient/{pid}\n' +
    '  &subtype=ITI-68\n\n' +
    'subtype   ITI-67 · ITI-68 ·\n' +
    '          consent-create · doc-register…\n' +
    'outcome   0 = éxito · 4 = denegado\n' +
    'agent     X-Road-Client + hospital',
    { x: M, y: 1.75, w: 4.6, h: 3.35, label: 'Consulta de auditoría (sandbox)', size: 10.5 });
  await L.iconRows(pres, s, [
    { icon: 'FaUser', color: COL.blue, title: 'Quién', body: 'Sistema cliente y hospital solicitante' },
    { icon: 'FaClock', color: COL.navy, title: 'Cuándo', body: 'recorded, en orden cronológico' },
    { icon: 'FaCheckCircle', color: COL.green, title: 'Resultado', body: 'Éxito o denegado por el MCC' },
    { icon: 'FaQuestionCircle', color: COL.amber, title: 'Motivo', body: 'Decisión del MCC: etapa y nivel' },
  ], { x: 5.4, y: 1.75, w: 4.1, rowH: 0.7, gap: 0.18, titleSize: 13.5, bodySize: 11.5 });

  // ------------------------------------------------------------ lab A
  S = sec('Laboratorio A');
  s = L.content(pres, S, {
    tag: 'Laboratorio · 50 min', tagColor: COL.amber, title: 'Parte A: consultar, descargar y auditar',
    subtitle: 'Guía: labs/dia-3-consulta-cierre.md#parte-a',
    notes: 'El ejercicio en parejas es el corazón del día: cruza dominios. Como el consentimiento es uno por persona, en la persona compartida lo gestiona solo uno; después invierten los roles. Extra: contexto por JWT.',
  });
  L.cards(pres, s, [
    { head: '1 · Consultar', title: 'ITI-67', body: ['Consent en etapa 1', '¿attachment.url apunta al Proxy?', '¿Aparece el confidential?'], color: COL.sky },
    { head: '2 · Descargar', title: 'ITI-68', body: ['GET /Proxy/Binary/{id}', 'El confidential → 403'], color: COL.blue },
    { head: '3 · Errores', title: '403 · 404 · 502', body: ['Reproducilos', '¿Qué muestra tu visor en cada caso?'], color: COL.red },
    { head: '4 · En parejas', title: 'Otro dominio', body: ['Tu pareja autoriza a tu hospital', 'Abrís su epicrisis', 'Opt-out → 403', 'Inviertan roles'], color: COL.navy },
    { head: '5 · Auditoría', title: 'Informe', body: ['¿Quién vio mi historia?', 'Quién, cuándo, resultado, motivo'], color: COL.amber },
  ], { y: 1.8, h: 3.3, bodySize: 11.5, titleSize: 13, gap: 0.15 });

  // ------------------------------------------------------------ X-BA y QA
  S = sec('Canal X-BA y QA');
  L.section(pres, S, {
    title: 'Del sandbox a QA',
    subtitle: 'Canal X-BA · qué cambia · checklist de adhesión',
    notes: 'Bloque de 20 minutos.',
  });

  s = L.content(pres, S, {
    tag: 'Canal X-BA', title: 'El canal: X-Road de la Ciudad',
    notes: 'Cada institución necesita un servidor de seguridad X-BA propio, certificados de la PKI del GCBA (autenticación y firma) y un subsistema consumidor registrado y habilitado para los servicios de SIHCE. Las llamadas usan la base con forma X-Road y los headers del ambiente. El desafío final se corre contra la base con forma X-Road del sandbox para practicar la configuración.',
  });
  await L.iconRows(pres, s, [
    { icon: 'FaServer', color: COL.navy, title: 'Servidor de seguridad propio', body: 'Intermedia todo el tráfico de tu institución con SIHCE' },
    { icon: 'FaCertificate', color: COL.blue, title: 'PKI GCBA', body: 'Certificados de autenticación y de firma' },
    { icon: 'FaSitemap', color: COL.sky, title: 'Subsistema consumidor', body: 'Registrado y habilitado para cada servicio SIHCE' },
    { icon: 'FaKey', color: COL.amber, title: 'Headers del ambiente', body: 'X-Road-Client, client_id, client_secret: desde configuración, nunca en el código' },
  ], { y: 1.75, w: 5.0, rowH: 0.68, gap: 0.17, titleSize: 13.5, bodySize: 11.5 });
  L.code(pres, s,
    '# QA (según habilitación)\n' +
    'https://x-road-hml-provider\n' +
    '  .gcba.gob.ar/r1/DEV/GOB/005\n' +
    '  /PROV-SIHCE-QA\n\n' +
    '# Sandbox, misma forma\n' +
    '{sandbox}/r1/DEV/GOB/005\n' +
    '  /PROV-SIHCE-QA',
    { x: 5.8, y: 1.75, w: 3.7, h: 3.35, label: 'Base URL con forma X-Road', size: 10.5 });

  s = L.content(pres, S, {
    tag: 'Sandbox vs QA', title: 'El sandbox reproduce el contrato, no la infraestructura',
    notes: 'Repasar la tabla del syllabus §7. Lo que funciona en el sandbox debería funcionar en QA en cuanto a contrato (recursos, operaciones, códigos HTTP), pero hay que sumar seguridad, identidad validada y datos reales bajo normativa. Los extras didácticos ($evaluate, headers X-SIHCE-MCC y X-Sandbox-*) no existen en QA.',
  });
  L.table(s, [
    ['Aspecto', 'Sandbox del curso', 'SIHCE QA / producción'],
    ['Autenticación', 'Ninguna; contexto por headers o JWT sin verificar', 'Canal X-BA (certificados, subsistemas) + credenciales del dominio'],
    ['Validación', 'Validador propio; strict / lenient', 'Según despliegue del proveedor; sin lenient'],
    ['Federación', 'Identidad por DNI + sexo', 'Validación de identidad según el federador'],
    ['Custodio', 'Repositorio simulado /dominio/{slug}', 'Servidor del dominio, detrás de X-BA'],
    ['Extras', '$evaluate, X-SIHCE-MCC, X-Sandbox-*', 'No existen'],
    ['Datos', 'Solo sintéticos; reiniciable', 'Datos reales bajo normativa'],
  ], { y: 1.75, colW: [1.5, 3.4, CW - 4.9], size: 11, headSize: 11.5, rowH: 0.45, firstColBold: true });

  // ------------------------------------------------------------ desafío final
  S = sec('Desafío final');
  s = L.content(pres, S, {
    tag: 'Desafío final · 55 min', tagColor: COL.amber, title: 'Tu script: el flujo completo, sin intervención manual',
    subtitle: 'En tu lenguaje o como colección Postman con tests  ·  con un paciente nuevo (90NN0003)',
    notes: 'Requisitos: base URL configurable (correrlo contra la base con forma X-Road), headers desde configuración, re-ejecutable (identifier del documento único por ejecución, p. ej. con timestamp), código de salida distinto de 0 si algún paso falla, logs sin DNI ni nombres. La solución de referencia es sandbox/test/flow.test.js: no mostrarla antes.',
  });
  L.flow(pres, s, [
    { label: '1 · Federar', sub: 'buscar + POST', color: COL.navy },
    { label: '2 · Publicar', sub: 'Binary PDF', color: COL.blue },
    { label: '3 · Registrar', sub: 'en SIHCE', color: COL.blue },
    { label: '4 · Consultar', sub: 'esperar 403', color: COL.red },
    { label: '5 · Consentir', sub: '200 + descarga', color: COL.green },
    { label: '6 · Opt-out', sub: 'esperar 403', color: COL.red },
    { label: '7 · Auditar', sub: 'resumen', color: COL.sky },
  ], { y: 1.85, h: 1.0, gap: 0.2, size: 11.5 });
  L.cards(pres, s, [
    { head: 'Configurable', title: 'Base X-Road', body: 'Base URL y headers desde configuración.', color: COL.navy },
    { head: 'Re-ejecutable', title: 'identifier único', body: 'Timestamp en el id del documento (si no, 409).', color: COL.blue },
    { head: 'Verificable', title: 'Exit code ≠ 0', body: 'Falla si un paso no da lo esperado.', color: COL.amber },
    { head: 'Privado', title: 'Logs sin PII', body: 'Solo ids, operación y código HTTP.', color: COL.green },
  ], { y: 3.15, h: 1.95, bodySize: 12, titleSize: 13 });

  s = L.content(pres, S, {
    tag: 'Aprobación', title: 'Qué verifica el docente en vivo',
    notes: 'El docente corre el script y verifica en el sandbox. Junto con la asistencia y los laboratorios núcleo, esto completa la aprobación.',
  });
  await L.iconRows(pres, s, [
    { icon: 'FaIdCard', color: COL.navy, title: 'Persona federada', body: 'GET /fhir/Patient?identifier=http://renaper.gob.ar/dni|90NN0003&gender=…' },
    { icon: 'FaHistory', color: COL.blue, title: 'Consent versionado', body: 'GET /fhir/Consent?patient=Patient/{pid} → al menos 2 versiones (permit → deny)' },
    { icon: 'FaClipboardCheck', color: COL.green, title: 'Auditoría completa', body: 'GET /fhir/AuditEvent?patient=Patient/{pid} → ITI-67 e ITI-68 con outcome 0 y 4' },
  ], { y: 1.75, rowH: 0.7, gap: 0.2, titleSize: 14, bodySize: 12 });
  await L.callout(pres, s, 'Aprobación = asistencia a las 3 jornadas + laboratorios núcleo + desafío final corriendo de punta a punta.', { y: 4.55, h: 0.52, size: 12.5, iconName: 'FaTrophy' });

  // ------------------------------------------------------------ cierre
  S = sec('Puesta en común');
  s = L.content(pres, S, {
    tag: 'La guía', title: 'Seis puntos de la guía para mejorar',
    notes: 'Retomar los hallazgos que aparecieron durante los tres días (syllabus §8). Invitar a reportarlos al equipo de la guía con ejemplos concretos.',
  });
  L.table(s, [
    ['#', 'Hallazgo', 'Día'],
    ['1', 'El ejemplo de POST /Patient omite name.text, obligatorio en el slice oficial de PatientXBA', '1'],
    ['2', 'El ejemplo de $update-sdm envía identificadores sin type: no entran en ningún slice', '1'],
    ['3', '$patch-identifier: el perfil exige un patient conforme pero la página admite uno vacío; la respuesta difiere entre páginas', '1'],
    ['4', 'El ejemplo de Consent usa consent-category#healthcare; el perfil fija LOINC 59284-0', '2'],
    ['5', 'No se define el nivel que otorga el opt-in general ni el sistema de securityLabel', '2–3'],
    ['6', 'La búsqueda por patient.identifier supone el identifier persona, ausente en las respuestas de QA', '3'],
  ], { y: 1.7, colW: [0.45, CW - 1.05, 0.6], size: 11, headSize: 11.5, rowH: 0.47 });

  s = L.content(pres, S, {
    tag: 'Próximos pasos', title: 'Checklist de adhesión a QA',
    notes: 'Para llevarse: lo que cada institución necesita tener listo antes de pedir el pase a QA.',
  });
  await L.iconRows(pres, s, [
    { icon: 'FaServer', color: COL.navy, title: 'Servidor de seguridad X-BA y certificados PKI GCBA' },
    { icon: 'FaSitemap', color: COL.blue, title: 'Subsistema consumidor registrado y habilitado' },
    { icon: 'FaTags', color: COL.sky, title: 'NamingSystems del dominio: pacientes, Organization, documento' },
  ], { x: M, y: 1.8, w: 4.4, rowH: 0.75, gap: 0.3, titleSize: 13.5 });
  await L.iconRows(pres, s, [
    { icon: 'FaExchangeAlt', color: COL.green, title: 'Custodio accesible desde SIHCE vía X-BA (ITI-68)' },
    { icon: 'FaSignature', color: COL.amber, title: 'Proceso de captura y revocación del consentimiento' },
    { icon: 'FaChartLine', color: COL.red, title: 'Monitoreo de 4xx/5xx y logs sin datos personales' },
  ], { x: 5.1, y: 1.8, w: 4.4, rowH: 0.75, gap: 0.3, titleSize: 13.5 });

  L.closing(pres, {
    title: '¡Flujo completo!',
    lines: ['Federar → publicar → registrar → consentir → consultar → descargar → auditar.', 'El sandbox sigue disponible para practicar; el próximo paso es QA.'],
    next: 'Próximo paso: checklist de adhesión y solicitud de pase a QA',
    notes: 'Agradecer. Recordar el canal de consultas y que el sandbox se reinicia antes del próximo curso.',
  });

  return pres;
};
