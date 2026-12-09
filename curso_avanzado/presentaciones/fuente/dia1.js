'use strict';
const L = require('./lib');
const { COL, M, CW, TOP } = L;

module.exports = async function dia1() {
  const pres = await L.newDeck({ day: 1, title: 'Día 1 · Arquitectura, perfiles y federación de personas' });
  const sec = (title) => { pres.addSection({ title }); return title; };

  // ------------------------------------------------------------ portada
  L.cover(pres, {
    kicker: 'GOBIERNO DE LA CIUDAD DE BUENOS AIRES  ·  HL7 ARGENTINA',
    day: 1,
    title: 'Arquitectura, perfiles y federación de personas',
    subtitle: 'Curso avanzado · Guía de Implementación FHIR SIHCE',
    meta: '3 horas  ·  Exposición breve + laboratorio contra el sandbox',
    notes: 'Bienvenida. Presentación del docente y ronda rápida: institución, HIS que usan, experiencia con FHIR. Confirmar que todos completaron la preparación previa (sandbox configurado, NN asignado, pareja asignada).',
  });

  // ------------------------------------------------------------ introducción
  let S = sec('Introducción');
  let s = L.content(pres, S, {
    tag: 'Agenda', title: 'Hoy: de la arquitectura a la primera persona federada',
    notes: 'Repasar la agenda. Remarcar que el laboratorio ocupa la mayor parte del tiempo: las exposiciones son cortas y orientadas a lo que van a hacer después.',
  });
  L.agenda(pres, s, [
    { time: '0:00 – 0:35', min: 35, type: 'Exposición', label: 'Ley 5669, federación jerárquica, actores del SIHCE, cómo leer la guía' },
    { time: '0:35 – 1:00', min: 25, type: 'Exposición + demo', label: 'PatientXBA: slicing, valores fijos; $validate y OperationOutcome' },
    { time: '1:00 – 1:10', min: 10, type: 'Pausa', label: '' },
    { time: '1:10 – 1:30', min: 20, type: 'Exposición', label: 'Federación: búsqueda, alta, idempotencia, conflictos, $patch-identifier, $update-sdm' },
    { time: '1:30 – 2:45', min: 75, type: 'Laboratorio', label: 'Validar, federar, provocar conflictos; en parejas: una persona, dos dominios' },
    { time: '2:45 – 3:00', min: 15, type: 'Cierre', label: 'Puesta en común: ¿cuándo federar en tu institución?' },
  ]);

  s = L.content(pres, S, {
    tag: 'El curso', title: 'El flujo completo en tres jornadas',
    subtitle: 'Al final del día 3 cada participante automatiza este flujo en un script propio',
    notes: 'Mostrar el mapa del curso. Hoy cubrimos el primer paso (federar), que es prerequisito de todo lo demás: sin idPersonaGlobal no se registra ni se consulta nada.',
  });
  L.flow(pres, s, [
    { label: 'Federar', sub: 'PatientXBA', color: COL.navy },
    { label: 'Publicar', sub: 'en el dominio', color: COL.blue },
    { label: 'Registrar', sub: 'en SIHCE', color: COL.blue },
    { label: 'Consentir', sub: 'Consent · MCC', color: COL.blue },
    { label: 'Consultar', sub: 'ITI-67', color: COL.sky },
    { label: 'Descargar', sub: 'ITI-68 · Proxy', color: COL.sky },
    { label: 'Auditar', sub: 'AuditEvent', color: COL.sky },
  ], { y: 2.0, h: 1.0, gap: 0.22, size: 12 });
  L.cards(pres, s, [
    { head: 'Día 1', title: 'Federación', body: 'Arquitectura, perfiles, validación y federación de personas', color: COL.navy },
    { head: 'Día 2', title: 'Documentos y consentimiento', body: 'Epicrisis, DocumentReferenceSIHCE, Consent en tres etapas, MCC', color: COL.blue },
    { head: 'Día 3', title: 'Consulta y paso a QA', body: 'ITI-67/68, Proxy Central, auditoría, Canal X-BA, desafío final', color: COL.sky },
  ], { y: 3.35, h: 1.7, bodySize: 12, titleSize: 14 });

  s = L.content(pres, S, {
    tag: 'Convenciones', title: 'Tu identidad en el sandbox: participante NN',
    subtitle: 'Cada participante simula un dominio distinto; NN es tu número asignado (01, 02, …)',
    notes: 'Cada participante tiene un número NN. Todo lo que hagan queda identificado por esos valores, y así el docente puede verificar los laboratorios filtrando AuditEvent por X-Road-Client. Insistir: solo datos sintéticos, nunca DNI ni nombres reales.',
  });
  L.table(s, [
    ['Elemento', 'Valor para el participante NN'],
    ['URI del dominio (system de idDominio)', 'https://curso.sihce.ar/alumno-NN'],
    ['Repositorio simulado del dominio', '{sandbox}/dominio/alumno-NN/'],
    ['Hospitales (system | value)', 'https://curso.sihce.ar/alumno-NN/Organization|{id}'],
    ['DNI sintéticos', '90NN0001 … 90NN9999'],
    ['X-Road-Client', 'DEV/GOB/12345/Cons-ALUMNONN'],
  ], { y: 1.85, colW: [2.75, CW - 2.75], size: 11.5, headSize: 12, rowH: 0.42, firstColBold: true, mono: [1] });
  await L.callout(pres, s, 'Sandbox: https://sihce-sandbox-569660039899.southamerica-east1.run.app  ·  base FHIR /fhir  ·  solo datos sintéticos', { y: 4.5, h: 0.5, size: 12, iconName: 'FaServer' });

  // ------------------------------------------------------------ arquitectura
  S = sec('Arquitectura');
  L.section(pres, S, {
    title: 'Arquitectura SIHCE',
    subtitle: 'Ley 5669 · federación jerárquica de dominios · actores',
    notes: 'Bloque de 35 minutos. Objetivo: que puedan ubicar cada operación del curso en la arquitectura.',
  });

  s = L.content(pres, S, {
    tag: 'Arquitectura', title: 'El nivel integrado guarda punteros, no contenido',
    subtitle: 'Ley 5669 de la Ciudad: historia clínica electrónica integrada a partir de los dominios',
    notes: 'Idea central: SIHCE no es un repositorio clínico centralizado. Cada dominio (institución o red) conserva la historia clínica; SIHCE federa la identidad de la persona e indexa los documentos (metadatos + URL). El contenido viaja del custodio al consumidor a través del Proxy Central, siempre previa decisión del MCC.',
  });
  L.cards(pres, s, [
    {
      head: 'Dominio', title: 'Custodia el contenido', color: COL.blue,
      body: ['Historia clínica de sus pacientes', 'Publica las epicrisis en su repositorio', 'Identifica a la persona con su idDominio'],
    },
    {
      head: 'SIHCE (nivel integrado)', title: 'Federa e indexa', color: COL.navy,
      body: ['Federador: una persona = un idPersonaGlobal', 'Registro documental: DocumentReference con la URL del custodio', 'MCC: decide el acceso según el consentimiento'],
    },
    {
      head: 'Consumidor', title: 'Consulta con permiso', color: COL.sky,
      body: ['Busca documentos de la persona (ITI-67)', 'Descarga vía Proxy Central (ITI-68)', 'Nunca ve la URL real del custodio'],
    },
  ], { y: 1.8, h: 2.65 });
  await L.callout(pres, s, 'Federación jerárquica: cada dominio mantiene sus datos; SIHCE solo vincula identidades y documentos.', { y: 4.58, h: 0.5, size: 12.5 });

  s = L.content(pres, S, {
    tag: 'Arquitectura', title: 'Actores y por dónde pasa cada llamada',
    notes: 'Recorrer de izquierda a derecha. Todo el tráfico entre dominios y SIHCE pasa por el Canal X-BA (X-Road de la Ciudad). En el sandbox el canal se simula con headers; en QA requiere servidor de seguridad propio y certificados (lo vemos el día 3).',
  });
  await L.iconRows(pres, s, [
    { icon: 'FaHospital', color: COL.blue, title: 'Dominio', body: 'HIS de la institución. Federa personas, publica y registra documentos, captura el consentimiento.' },
    { icon: 'FaNetworkWired', color: COL.navy, title: 'Canal X-BA', body: 'Bus de interoperabilidad (X-Road) con servidores de seguridad, PKI y subsistemas habilitados.' },
    { icon: 'FaServer', color: COL.blue, title: 'SIHCE Core', body: 'Federador de personas (Patient) y registro documental (DocumentReference).' },
    { icon: 'FaUserShield', color: COL.amber, title: 'MCC · Motor Central de Consentimientos', body: 'Evalúa el Consent vigente: permite o deniega, y con qué nivel de privacidad.' },
    { icon: 'FaExchangeAlt', color: COL.sky, title: 'Proxy Central', body: 'Resuelve la descarga desde el custodio sin exponer su URL y registra la auditoría.' },
  ], { y: 1.6, rowH: 0.56, gap: 0.12, titleSize: 13.5, bodySize: 11.5 });

  s = L.content(pres, S, {
    tag: 'La guía', title: 'Cómo leer la Guía de Implementación',
    subtitle: 'hl7-ar.github.io/sihce-ig  ·  FHIR R4  ·  v2.2.x',
    notes: 'Mostrar la guía en vivo: menú Operaciones (lo que se implementa), Casos de Uso (por qué y cuándo), Artefactos (perfiles, ejemplos, terminología). Explicar FMM: madurez de cada artefacto. NamingSystems: los system de identificadores que vamos a usar todo el curso.',
  });
  L.cards(pres, s, [
    { num: 1, head: 'Operaciones', title: 'Qué se implementa', body: 'Persona, Documentos y Consentimiento: request, respuesta y errores de cada interacción.', color: COL.navy },
    { num: 2, head: 'Casos de uso', title: 'Cuándo y por qué', body: 'Escenarios de negocio y actores; ayudan a decidir en qué evento del HIS disparar cada operación.', color: COL.blue },
    { num: 3, head: 'Artefactos', title: 'Perfiles y ejemplos', body: 'StructureDefinitions, ValueSets, CodeSystems y NamingSystems. Cada artefacto indica su madurez (FMM).', color: COL.sky },
    { num: 4, head: 'Generalidades', title: 'Convenciones', body: 'Headers del canal, identificadores, formato de fechas y manejo de errores comunes a todas las operaciones.', color: COL.amber },
  ], { y: 1.8, h: 2.6, bodySize: 12 });
  await L.callout(pres, s, 'Ante una duda, el perfil (StructureDefinition) manda sobre el ejemplo: los ejemplos pueden tener errores.', { y: 4.58, h: 0.5, size: 12.5, iconName: 'FaBook' });

  // ------------------------------------------------------------ PatientXBA
  S = sec('PatientXBA y validación');
  L.section(pres, S, {
    title: 'PatientXBA y validación',
    subtitle: 'Slicing de identifier y name · $validate · OperationOutcome',
    notes: 'Bloque de 25 minutos con demo en vivo contra el sandbox.',
  });

  s = L.content(pres, S, {
    tag: 'Perfil', title: 'PatientXBA: los identificadores se separan por type',
    notes: 'Slicing de identifier por type.coding.code: el slice DNI (NI) es obligatorio y único, con system de RENAPER; el slice idDominio (MR) puede repetirse: una persona tiene un MR por cada dominio que la federó. Slicing de name por use: el nombre oficial exige text. Esta última regla es la que rompe el ejemplo de la guía (hallazgo 1).',
  });
  L.table(s, [
    ['Slice', 'Discriminador', 'Card.', 'Regla clave'],
    ['DNI', 'type = NI', '1..1', 'system http://renaper.gob.ar/dni'],
    ['idDominio', 'type = MR', '1..*', 'system = URI de tu dominio'],
    ['name oficial', 'use = official', '1..1', 'text obligatorio + family + given'],
    ['gender / birthDate', '—', '1..1', 'Parte del Set de Datos Mínimos (SDM)'],
  ], { x: M, y: 1.75, w: 4.55, colW: [1.15, 1.05, 0.55, 1.8], size: 10.5, headSize: 10.5, rowH: 0.5 });
  L.code(pres, s,
    '"identifier": [\n' +
    '  { "type": { "coding": [{ "code": "MR",\n' +
    '      "system": ".../v2-0203" }] },\n' +
    '    "system": "https://curso.sihce.ar/alumno-07",\n' +
    '    "value": "HC-1001" },\n' +
    '  { "type": { "coding": [{ "code": "NI",\n' +
    '      "system": ".../v2-0203" }] },\n' +
    '    "system": "http://renaper.gob.ar/dni",\n' +
    '    "value": "90070001" }\n' +
    '],\n' +
    '"name": [{ "use": "official",\n' +
    '  "text": "YANINA GABRIELA PALUMBO",\n' +
    '  "family": "PALUMBO",\n' +
    '  "given": ["YANINA", "GABRIELA"] }]',
    { x: 5.3, y: 1.75, w: 4.2, h: 3.35, label: 'PatientXBA (fragmento)', size: 9.5 });

  s = L.content(pres, S, {
    tag: 'Validación', title: 'Validar antes de enviar: $validate y OperationOutcome',
    notes: 'Demo: enviar el ejemplo de alta de la guía tal cual a /Patient/$validate y leer el OperationOutcome: severity, code, expression y diagnostics. Mostrar el header X-Sandbox-Validation-Mode: strict rechaza con 422; lenient acepta y devuelve los problemas como warnings en el header X-Sandbox-Validation. En QA no existe modo lenient: hay que mandar recursos conformes.',
  });
  L.code(pres, s,
    'POST /fhir/Patient/$validate\n\n' +
    '{ "resourceType": "OperationOutcome",\n' +
    '  "issue": [{\n' +
    '    "severity": "error",\n' +
    '    "code": "invariant",\n' +
    '    "expression": ["Patient.name[0].text"],\n' +
    '    "diagnostics": "name[oficial].text es\n' +
    '      obligatorio (1..1) en PatientXBA…" }] }',
    { x: M, y: 1.75, w: 4.6, h: 2.6, label: 'Request y respuesta', size: 10 });
  await L.iconRows(pres, s, [
    { icon: 'FaCheckCircle', color: COL.green, title: 'severity', body: 'error bloquea; warning e information no' },
    { icon: 'FaCrosshairs', color: COL.blue, title: 'expression', body: 'Ruta FHIRPath del elemento con problemas' },
    { icon: 'FaSlidersH', color: COL.amber, title: 'Modo strict / lenient', body: 'Header X-Sandbox-Validation-Mode (solo sandbox)' },
  ], { x: 5.35, y: 1.75, w: 4.15, rowH: 0.7, gap: 0.2, titleSize: 13.5, bodySize: 11.5 });
  await L.callout(pres, s, 'Error de validación en una escritura → 422 Unprocessable Entity con OperationOutcome.', { y: 4.55, h: 0.5, size: 12.5, iconName: 'FaExclamationTriangle' });

  // ------------------------------------------------------------ federación
  S = sec('Federación');
  L.section(pres, S, {
    title: 'Federación de personas',
    subtitle: 'Búsqueda, alta, idempotencia, conflictos y mantenimiento',
    notes: 'Bloque de 20 minutos antes del laboratorio.',
  });

  s = L.content(pres, S, {
    tag: 'Federación', title: 'Las 4 interacciones con el Federador',
    subtitle: 'FHIR R4  ·  Operaciones — Persona',
    notes: 'Mismo esquema que en la Connectathon. Las dos primeras son las habituales: buscar antes de federar y federar. Las dos últimas son de mantenimiento: cambio del id local (por ejemplo, fusión de historias en el HIS) y corrección del Set de Datos Mínimos.',
  });
  L.cards(pres, s, [
    { num: 1, head: 'Servicio de consulta', title: 'Búsqueda', body: 'GET /Patient?identifier= {dni}&gender= {sexo}\nSolo DNI + sexo; sin gender → 400.', color: COL.navy, badge: '+ HABITUAL' },
    { num: 2, head: 'Servicio de federación', title: 'Alta', body: 'POST /Patient con PatientXBA.\nDevuelve el idPersonaGlobal.', color: COL.blue, badge: '+ HABITUAL' },
    { num: 3, head: 'Modificación de id', title: '$patch-identifier', body: 'Cambia el idDominio (MR) de la persona en el federador.', color: COL.sky, badge: '– HABITUAL' },
    { num: 4, head: 'Modificación de SDM', title: '$update-sdm', body: 'Corrige el Set de Datos Mínimos. No cambia el DNI.', color: COL.amber, badge: '– HABITUAL' },
  ], { y: 1.8, h: 3.25, bodySize: 12 });

  s = L.content(pres, S, {
    tag: 'Federación', title: 'Alta: 201 si la persona es nueva, 200 si ya existía',
    notes: 'El federador identifica a la persona por DNI + sexo. Si no existe la crea (201, id nuevo = idPersonaGlobal). Si existe, vincula el MR del dominio (200). Si el mismo dominio repite el mismo POST, responde 200 sin cambios: la operación es idempotente, así que reintentar tras un timeout es seguro. El sandbox informa qué pasó en el header X-SIHCE-Federation.',
  });
  L.flow(pres, s, [
    { label: 'Buscar', sub: 'DNI + sexo', color: COL.navy },
    { label: '¿Existe?', sub: 'en el federador', color: COL.blue },
    { label: 'No → 201', sub: 'nueva persona', color: COL.green },
    { label: 'Sí → 200', sub: 'vincula tu MR', color: COL.sky },
  ], { y: 1.75, h: 0.85, gap: 0.3, size: 13 });
  L.bullets(s, [
    { lead: 'id del Patient = idPersonaGlobal', text: '(system http://sihce.gob.ar/persona). Lo usás en todo lo demás.' },
    { lead: 'Idempotente:', text: 'repetir el mismo POST desde el mismo dominio → 200 sin cambios.' },
    { lead: 'Location', text: 'apunta a /Patient/{idPersonaGlobal}; guardalo en tu HIS junto al id local.' },
    { lead: 'Header X-SIHCE-Federation', text: '(sandbox): created · linked-existing · already-federated.' },
  ], { y: 2.85, h: 1.65, size: 14, gapAfter: 10 });
  await L.callout(pres, s, 'Reintentar el alta tras un timeout es seguro: el resultado es el mismo idPersonaGlobal.', { y: 4.58, h: 0.5, size: 12.5, iconName: 'FaRedo' });

  s = L.content(pres, S, {
    tag: 'Federación', title: 'Conflictos: cuándo el federador responde 409',
    notes: 'Los tres conflictos que van a provocar en el laboratorio. El primero es un supuesto del sandbox (la guía no lo define): fecha de nacimiento distinta para el mismo DNI y sexo; se corrige con $update-sdm. Los otros dos protegen la unicidad del vínculo dominio-persona.',
  });
  L.cards(pres, s, [
    { head: 'Datos distintos', title: 'Otra fecha de nacimiento', body: 'Mismo DNI y sexo con birthDate diferente.\nCorregir con $update-sdm.', color: COL.red, badge: 'Supuesto del sandbox', badgeColor: COL.muted },
    { head: 'id local ocupado', title: 'MR de otra persona', body: 'Tu dominio ya usó HC-1001 para una persona distinta.', color: COL.red },
    { head: 'Doble vínculo', title: 'Dos MR del mismo dominio', body: 'Tu dominio ya tiene otro id local para esta persona. Usar $patch-identifier.', color: COL.red },
  ], { y: 1.8, h: 2.55 });
  await L.callout(pres, s, 'Un 409 no se reintenta: requiere una decisión (corregir datos, revisar el padrón local o cambiar el id).', { y: 4.55, h: 0.5, size: 12.5, iconName: 'FaExclamationTriangle' });

  s = L.content(pres, S, {
    tag: 'Mantenimiento', title: '$patch-identifier y $update-sdm',
    subtitle: 'Ambas reciben Parameters con slicing cerrado; los perfiles están en la guía',
    notes: '$patch-identifier: parámetros old-identifier, new-identifier y patient. $update-sdm: corrige nombre, sexo, fecha de nacimiento; el DNI no se cambia por esta vía (422). Mencionar los hallazgos 2 y 3 de la guía sobre estos ejemplos; los retomamos el día 3.',
  });
  L.code(pres, s,
    'POST /fhir/Patient/$patch-identifier\n\n' +
    '{ "resourceType": "Parameters",\n' +
    '  "parameter": [\n' +
    '    { "name": "old-identifier",\n' +
    '      "valueIdentifier": { "system": "{dominio}",\n' +
    '                           "value": "HC-1001" } },\n' +
    '    { "name": "new-identifier",\n' +
    '      "valueIdentifier": { "system": "{dominio}",\n' +
    '                           "value": "HC-2001" } },\n' +
    '    { "name": "patient", "resource": { … } } ] }',
    { x: M, y: 1.8, w: 4.75, h: 3.3, label: 'Cambio de id local', size: 9.5 });
  L.cards(pres, s, [
    { head: '$update-sdm', title: 'Corrige el SDM', body: ['Nombre, sexo, fecha de nacimiento', 'Cambiar el DNI por esta vía → 422', 'Disparalo cuando el HIS corrige datos filiatorios'], color: COL.amber },
  ], { x: 5.45, y: 1.8, w: 4.05, h: 3.3 });

  // ------------------------------------------------------------ laboratorio
  S = sec('Laboratorio');
  s = L.content(pres, S, {
    tag: 'Laboratorio · 75 min', tagColor: COL.amber, title: 'Laboratorio día 1: validar y federar',
    subtitle: 'Guía: labs/dia-1-federacion.md  ·  pasos núcleo en clase, extra para después',
    notes: 'Repartir el tiempo: A 20 min, B 30 min, C 20 min, verificación 5 min. Circular entre los puestos. Quien termine antes: extras (validador oficial HL7, ejemplo $update-sdm de la guía, traducir OperationOutcome a mensajes para administrativos).',
  });
  L.cards(pres, s, [
    { head: 'A · 20 min', title: 'Validación', body: ['Validar el ejemplo de la guía', 'Corregir hasta “Sin observaciones”', 'Probar strict (422) y lenient'], color: COL.navy },
    { head: 'B · 30 min', title: 'Federación', body: ['Buscar (total 0) y federar', 'Repetir el POST: ¿qué cambia?', 'Provocar dos 409', '$patch-identifier y $update-sdm'], color: COL.blue },
    { head: 'C · 20 min', title: 'En parejas', body: ['Una persona, dos dominios', 'Mismo idPersonaGlobal, dos MR', 'Guardalo para el día 3'], color: COL.sky },
    { head: 'Verificación · 5 min', title: 'Comprobar', body: ['AuditEvent?agent= tu X-Road-Client', 'La persona compartida tiene dos MR'], color: COL.amber },
  ], { y: 1.8, h: 3.3, bodySize: 12 });

  s = L.content(pres, S, {
    tag: 'En parejas', tagColor: COL.amber, title: 'Una persona, dos dominios',
    notes: 'Eligen un DNI del rango de uno de los dos. Cada uno federa desde su dominio con su propio id local. Deben obtener el mismo idPersonaGlobal: el primero recibe 201 y el segundo 200. La búsqueda muestra los dos MR. Ese idPersonaGlobal se usa el día 3 para consultar los documentos que publique la pareja.',
  });
  L.flow(pres, s, [
    { label: 'Dominio alumno-07', sub: 'POST /Patient · HC-1001', color: COL.blue },
    { label: 'Federador', sub: 'DNI 90070005 + sexo', color: COL.navy },
    { label: 'Dominio alumno-08', sub: 'POST /Patient · P-555', color: COL.sky },
  ], { y: 1.85, h: 1.0, gap: 0.45, size: 13 });
  L.stat(s, { x: M, y: 3.15, w: 2.8, value: '201', label: 'El primero crea la persona', color: COL.green });
  L.stat(s, { x: 3.6, y: 3.15, w: 2.8, value: '200', label: 'El segundo vincula su MR', color: COL.blue });
  L.stat(s, { x: 6.7, y: 3.15, w: 2.8, value: '1 id', label: 'Mismo idPersonaGlobal, dos identificadores MR', color: COL.navy });

  // ------------------------------------------------------------ cierre
  S = sec('Puesta en común');
  s = L.content(pres, S, {
    tag: 'Puesta en común', title: '¿Cuándo federar en tu institución?',
    notes: 'Discusión de 15 minutos. Preguntas guía: ¿en qué evento del HIS federan (admisión, primera consulta, alta)? ¿qué hacen ante un 409? ¿dónde guardan el idPersonaGlobal? Mencionar los hallazgos 1 a 3 de la guía que aparecieron en el laboratorio.',
  });
  await L.iconRows(pres, s, [
    { icon: 'FaClock', color: COL.blue, title: '¿En qué evento del HIS?', body: 'Admisión, turno, primera consulta, alta de internación…' },
    { icon: 'FaDatabase', color: COL.navy, title: '¿Dónde guardás el idPersonaGlobal?', body: 'Junto al id local, para registrar y consultar documentos' },
    { icon: 'FaExclamationTriangle', color: COL.red, title: '¿Qué hace el HIS ante un 409?', body: 'Cola de revisión, aviso a admisión, corrección de datos' },
  ], { y: 1.75, w: 5.1, rowH: 0.8, gap: 0.2 });
  L.cards(pres, s, [
    { head: 'Hallazgos en la guía', title: 'Para discutir el día 3', body: ['1 · el ejemplo de alta omite name.text', '2 · $update-sdm con identificadores sin type', '3 · $patch-identifier: patient vacío y respuesta distinta entre páginas'], color: COL.amber },
  ], { x: 6.0, y: 1.75, w: 3.5, h: 2.6, bodySize: 11.5 });

  L.closing(pres, {
    title: '¡Persona federada!',
    lines: ['Hoy: arquitectura, PatientXBA, validación y las 4 interacciones con el federador.', 'Guardá tu idPersonaGlobal y el de la persona compartida con tu pareja.'],
    next: 'Día 2: epicrisis, DocumentReferenceSIHCE y consentimiento (MCC)',
    notes: 'Recordar: traer el idPersonaGlobal de la persona compartida. Mañana se publica la epicrisis en el repositorio del dominio.',
  });

  return pres;
};
