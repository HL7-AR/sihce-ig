'use strict';
/**
 * Preguntas del quiz, 10 por jornada. Fuente única: build.js genera Moodle XML, GIFT y JSON.
 *
 * Tipos:
 *   mc  · opción múltiple, una correcta:  { opciones: [{ t, ok?, fb }] }   (fb = devolución de esa opción)
 *   vf  · verdadero/falso:                { respuesta: true|false, fbV, fbF }
 *   emp · emparejar:                       { pares: [[situación, respuesta], …] }
 * Texto plano; `código` entre acentos graves se muestra como código.
 */
module.exports = {
  1: {
    titulo: 'Día 1 · Arquitectura, perfiles y federación de personas',
    preguntas: [
      {
        id: 'd1-01', tipo: 'mc',
        texto: 'Un dominio registra una epicrisis en el SIHCE. ¿Qué guarda el nivel integrado sobre ese documento?',
        opciones: [
          { t: 'Sus metadatos y la URL donde está el contenido en el dominio custodio', ok: true, fb: 'Correcto: el nivel integrado guarda punteros, no contenido.' },
          { t: 'Una copia del PDF, para servirlo si el dominio no está disponible', fb: 'No: el contenido clínico permanece siempre en el dominio custodio.' },
          { t: 'Solo el idPersonaGlobal de la persona', fb: 'No alcanza: el registro documental guarda los metadatos del documento y su URL.' },
          { t: 'El contenido cifrado, que solo el MCC puede descifrar', fb: 'No: SIHCE no recibe el contenido; el MCC decide el acceso, no descifra.' },
        ],
      },
      {
        id: 'd1-02', tipo: 'mc',
        texto: 'En QA, ¿por dónde pasa el tráfico entre el HIS de tu institución y el SIHCE?',
        opciones: [
          { t: 'Por el Canal X-BA, con un servidor de seguridad propio y certificados de la PKI del GCBA', ok: true, fb: 'Correcto. En el sandbox el canal se simula con headers.' },
          { t: 'Por el Proxy Central', fb: 'No: el Proxy Central resuelve las descargas (ITI-68); el transporte es el Canal X-BA.' },
          { t: 'Directamente por HTTPS a la URL pública del SIHCE', fb: 'No: en QA todo el tráfico pasa por el Canal X-BA (X-Road).' },
          { t: 'Por el MCC, que autoriza cada llamada', fb: 'No: el MCC decide sobre el acceso a documentos según el consentimiento, no transporta el tráfico.' },
        ],
      },
      {
        id: 'd1-03', tipo: 'mc',
        texto: 'En `PatientXBA`, ¿qué elemento separa el identificador DNI del idDominio?',
        opciones: [
          { t: '`identifier.type` (código `NI` para el DNI, `MR` para el idDominio)', ok: true, fb: 'Correcto: el slicing de identifier discrimina por type.' },
          { t: '`identifier.use` (`official` o `secondary`)', fb: 'No: use se completa, pero el discriminador del slicing es type.' },
          { t: '`identifier.system`', fb: 'No: el system tiene reglas dentro de cada slice, pero no es el discriminador.' },
          { t: 'El formato de `identifier.value`', fb: 'No: el valor no interviene en el slicing.' },
        ],
      },
      {
        id: 'd1-04', tipo: 'mc',
        texto: 'Enviás un `Patient` con un identificador que tiene `system` y `value` pero no tiene `type`. ¿Qué pasa con ese identificador?',
        opciones: [
          { t: 'No entra en ningún slice: no cuenta ni como DNI ni como idDominio', ok: true, fb: 'Correcto. Es el problema del ejemplo de $update-sdm de la guía (hallazgo 2).' },
          { t: 'El federador deduce el tipo a partir del system', fb: 'No: sin type el identificador no entra en ningún slice.' },
          { t: 'Se toma como idDominio, porque el slice MR admite varios', fb: 'No: para entrar en el slice MR hace falta type MR.' },
          { t: 'Se ignora sin consecuencias', fb: 'No: si era el DNI o el idDominio, el recurso queda sin ese slice obligatorio.' },
        ],
      },
      {
        id: 'd1-05', tipo: 'mc',
        texto: 'En el `OperationOutcome` de `$validate`, ¿qué elemento te dice exactamente qué parte del recurso tiene el problema?',
        opciones: [
          { t: '`issue.expression`', ok: true, fb: 'Correcto: es la ruta FHIRPath del elemento, por ejemplo Patient.name[0].text.' },
          { t: '`issue.severity`', fb: 'No: severity indica la gravedad (error bloquea; warning e information no).' },
          { t: '`issue.code`', fb: 'No: code indica el tipo de problema, no su ubicación.' },
          { t: 'El código HTTP de la respuesta', fb: 'No: el código HTTP no ubica el elemento con problemas.' },
        ],
      },
      {
        id: 'd1-06', tipo: 'mc',
        texto: 'Otro dominio ya federó a una persona. Tu dominio hace `POST /Patient` con el mismo DNI y sexo y tu propio id local. ¿Qué responde el federador?',
        opciones: [
          { t: '`200`: vincula tu identificador MR y devuelve el mismo idPersonaGlobal', ok: true, fb: 'Correcto. El sandbox lo indica con X-SIHCE-Federation: linked-existing.' },
          { t: '`201`: crea una persona nueva para tu dominio', fb: 'No: la persona se identifica por DNI y sexo; ya existe, así que no se crea otra.' },
          { t: '`409`: la persona ya está federada', fb: 'No: que otro dominio la haya federado no es un conflicto; se vincula tu MR.' },
          { t: '`422`: el DNI ya está en uso', fb: 'No: 422 indica un recurso inválido; acá el recurso es válido y la persona existe.' },
        ],
      },
      {
        id: 'd1-07', tipo: 'vf',
        texto: 'Si un `POST /Patient` termina en timeout, reintentarlo puede crear una persona duplicada en el federador.',
        respuesta: false,
        fbV: 'Incorrecto: el alta es idempotente; el reintento devuelve 200 con el mismo idPersonaGlobal.',
        fbF: 'Correcto: el alta es idempotente, así que reintentar tras un timeout es seguro.',
      },
      {
        id: 'd1-08', tipo: 'mc',
        texto: 'Tu dominio usó el id local `HC-1001` para una persona. Ahora intentás federar a otra persona (otro DNI) con el mismo `HC-1001`. ¿Qué pasa y qué corresponde hacer?',
        opciones: [
          { t: '`409`; revisar el padrón local, porque probablemente hay un error de admisión', ok: true, fb: 'Correcto: un 409 no se reintenta; requiere una decisión.' },
          { t: '`200`; el federador reasigna el id local a la persona nueva', fb: 'No: el federador protege la unicidad del vínculo dominio-persona.' },
          { t: '`409`; reintentar con backoff hasta que se resuelva', fb: 'No: un conflicto no se resuelve solo; reintentarlo no sirve.' },
          { t: '`422`; el recurso es inválido', fb: 'No: el recurso es válido; el problema es el conflicto con lo que ya existe.' },
        ],
      },
      {
        id: 'd1-09', tipo: 'mc',
        texto: '¿Qué ocurre si intentás cambiar el DNI de una persona federada con `$update-sdm`?',
        opciones: [
          { t: 'Se rechaza con `422`: el DNI no se cambia por esta vía', ok: true, fb: 'Correcto: $update-sdm corrige nombre, sexo y fecha de nacimiento.' },
          { t: 'Se acepta y el federador actualiza el DNI', fb: 'No: el DNI forma parte de la identificación de la persona; $update-sdm no lo cambia.' },
          { t: 'Se crea una persona nueva con el DNI corregido', fb: 'No: $update-sdm no crea personas.' },
          { t: 'Hay que usar `$patch-identifier`, que cambia el DNI', fb: 'No: $patch-identifier cambia el id local del dominio (MR), no el DNI.' },
        ],
      },
      {
        id: 'd1-10', tipo: 'emp',
        texto: 'Emparejá cada situación del HIS con la interacción del federador que corresponde.',
        pares: [
          ['Antes de dar de alta, saber si la persona ya existe', '`GET /Patient?identifier={dni}&gender={sexo}`'],
          ['Primera vez que tu dominio atiende a la persona', '`POST /Patient`'],
          ['El HIS fusionó dos historias y la persona tiene un id local nuevo', '`$patch-identifier`'],
          ['Admisión corrigió la fecha de nacimiento', '`$update-sdm`'],
        ],
      },
    ],
  },

  2: {
    titulo: 'Día 2 · Documentos clínicos y consentimiento',
    preguntas: [
      {
        id: 'd2-01', tipo: 'mc',
        texto: '¿Qué código LOINC identifica el tipo de documento epicrisis en esta versión de la guía?',
        opciones: [
          { t: '`18842-5` (Discharge summary)', ok: true, fb: 'Correcto: es el único tipo admitido en esta versión.' },
          { t: '`59284-0`', fb: 'No: 59284-0 es la categoría del Consent.' },
          { t: '`46241-6`', fb: 'No: 46241-6 es la sección Motivo de internación dentro de la Composition.' },
          { t: '`78375-3`', fb: 'No: 78375-3 es la sección Diagnóstico de alta.' },
        ],
      },
      {
        id: 'd2-02', tipo: 'mc',
        texto: 'El HIS de tu institución hoy solo genera el PDF de alta que se imprime. ¿Puede participar del SIHCE?',
        opciones: [
          { t: 'Sí: es el nivel 1, un `Binary` PDF registrado como epicrisis 18842-5', ok: true, fb: 'Correcto: los niveles se suman y cada dominio empieza donde puede.' },
          { t: 'No: la guía exige al menos una Composition con secciones LOINC', fb: 'No: la Composition es el nivel 2, no un requisito para empezar.' },
          { t: 'No: hace falta el motivo de internación codificado con CIE-10', fb: 'No: la codificación es el nivel 3.' },
          { t: 'Sí, pero enviando el PDF embebido en el DocumentReference', fb: 'No: el contenido nunca va embebido (attachment.data → 422).' },
        ],
      },
      {
        id: 'd2-03', tipo: 'mc',
        texto: 'Al registrar el `DocumentReference`, ¿qué URL va en `content.attachment.url`?',
        opciones: [
          { t: 'La URL del contenido en el repositorio del dominio custodio (la Location de la publicación)', ok: true, fb: 'Correcto: SIHCE guarda la URL del custodio y la reescribe al Proxy al responder consultas.' },
          { t: 'La URL del Proxy Central', fb: 'No: la URL del Proxy la arma SIHCE al responder la búsqueda; no se registra.' },
          { t: 'La URL del DocumentReference en SIHCE', fb: 'No: attachment.url apunta al contenido, no a los metadatos.' },
          { t: 'Ninguna: se envía el contenido en attachment.data', fb: 'No: el contenido permanece en el dominio; attachment.data se rechaza con 422.' },
        ],
      },
      {
        id: 'd2-04', tipo: 'mc',
        texto: 'Registrás un documento con `"subject": { "reference": "Patient/HC-2001" }`, donde `HC-2001` es tu id local. ¿Qué pasa?',
        opciones: [
          { t: 'Se rechaza con `422`: el subject debe ser `Patient/{idPersonaGlobal}`', ok: true, fb: 'Correcto: es uno de los errores más comunes.' },
          { t: 'Se acepta: SIHCE resuelve el id local con el system del dominio', fb: 'No: SIHCE no resuelve ids locales en subject.' },
          { t: 'Se rechaza con `409`', fb: 'No: 409 es para el identifier duplicado; acá el recurso no es válido.' },
          { t: 'Se acepta, pero el documento no aparece en las búsquedas', fb: 'No: se rechaza en el registro.' },
        ],
      },
      {
        id: 'd2-05', tipo: 'mc',
        texto: '¿Cuál de estos valores de `DocumentReference.date` se acepta?',
        opciones: [
          { t: '`2026-12-05T10:00:00-03:00`', ok: true, fb: 'Correcto: en R4 date es un instant, con fecha, hora y zona.' },
          { t: '`2026-12-05`', fb: 'No: falta la hora y la zona (→ 422).' },
          { t: '`2026-12-05T10:00:00`', fb: 'No: falta la zona horaria.' },
          { t: '`05/12/2026 10:00`', fb: 'No: no es un formato FHIR.' },
        ],
      },
      {
        id: 'd2-06', tipo: 'mc',
        texto: 'Detectás un error en una epicrisis ya registrada. ¿Cómo se corrige?',
        opciones: [
          { t: 'Registrando un documento nuevo, con otro identifier y `relatesTo.replaces`, y pasando el anterior a `superseded`', ok: true, fb: 'Correcto.' },
          { t: 'Volviendo a registrar con el mismo identifier y el PDF corregido', fb: 'No: el identifier duplicado devuelve 409.' },
          { t: 'Borrando el DocumentReference con DELETE', fb: 'No: el ciclo de vida se maneja con status (superseded o entered-in-error).' },
          { t: 'Reemplazando el PDF en el repositorio sin avisar al SIHCE', fb: 'No: los metadatos quedarían desalineados con el contenido.' },
        ],
      },
      {
        id: 'd2-07', tipo: 'mc',
        texto: 'El Consent vigente de la persona es etapa 2 y autoriza solo a `hosp-central`. Un sistema consulta sus documentos sin informar ningún hospital. ¿Qué decide el MCC?',
        opciones: [
          { t: 'Deniega: con provisiones por hospital, hace falta saber quién consulta (`403`)', ok: true, fb: 'Correcto.' },
          { t: 'Permite con nivel normal, como en la etapa 1', fb: 'No: al haber provisiones anidadas, el hospital tiene que estar entre los actores.' },
          { t: 'Permite, pero solo los documentos confidenciales', fb: 'No: sin hospital informado no hay acceso.' },
          { t: 'Devuelve `400` porque falta un parámetro', fb: 'No: la búsqueda es válida; es el MCC el que deniega.' },
        ],
      },
      {
        id: 'd2-08', tipo: 'mc',
        texto: 'La persona tiene dos documentos: uno normal y uno confidencial. Su Consent vigente es etapa 3 y autoriza a `hosp-central` con `securityLabel` confidential. ¿Qué ve `hosp-central`?',
        opciones: [
          { t: 'Los dos documentos', ok: true, fb: 'Correcto: el nivel confidential incluye también los documentos normales.' },
          { t: 'Solo el documento normal', fb: 'No: eso pasaría con nivel normal (etapa 1 o 2).' },
          { t: 'Solo el documento confidencial', fb: 'No: el nivel confidential no oculta los documentos normales.' },
          { t: 'Ninguno: la etapa 3 requiere además un opt-in general', fb: 'No: la etapa 3 ya es un permit con provisiones por hospital y nivel.' },
        ],
      },
      {
        id: 'd2-09', tipo: 'vf',
        texto: 'Si la persona hace opt-out, un hospital que estaba autorizado en una versión anterior de su Consent puede seguir viendo sus documentos.',
        respuesta: false,
        fbV: 'Incorrecto: el MCC evalúa siempre la versión vigente, y el opt-out (provision deny) anula todo acceso.',
        fbF: 'Correcto: el MCC evalúa la versión vigente; el opt-out anula todo.',
      },
      {
        id: 'd2-10', tipo: 'mc',
        texto: 'La persona cambia su consentimiento. ¿Cómo lo registra el dominio?',
        opciones: [
          { t: 'Con un `PUT` sobre el mismo Consent: queda una nueva versión y el historial se conserva', ok: true, fb: 'Correcto: hay un único Consent por persona, versionado.' },
          { t: 'Con un nuevo `POST /Consent` por cada cambio', fb: 'No: el modelo es un Consent por persona; los cambios son versiones.' },
          { t: 'Borrando el Consent anterior y creando otro', fb: 'No: se perdería el historial, clave para la auditoría.' },
          { t: 'Agregando un `securityLabel` en cada DocumentReference', fb: 'No: el consentimiento se expresa en el Consent, no en los documentos.' },
        ],
      },
    ],
  },

  3: {
    titulo: 'Día 3 · Consulta, descarga, auditoría y paso a QA',
    preguntas: [
      {
        id: 'd3-01', tipo: 'mc',
        texto: 'En la respuesta de una búsqueda ITI-67, ¿a dónde apunta `attachment.url`?',
        opciones: [
          { t: 'Al Proxy Central (`/Proxy/Binary/{id}`)', ok: true, fb: 'Correcto: SIHCE reescribe las URLs; la del custodio nunca sale del SIHCE.' },
          { t: 'Al repositorio del dominio custodio', fb: 'No: esa URL se registra, pero el consumidor nunca la ve.' },
          { t: 'Al DocumentReference en SIHCE', fb: 'No: apunta a la descarga del contenido.' },
          { t: 'Viene vacía hasta que el MCC autoriza la descarga', fb: 'No: la URL del Proxy viene en la búsqueda; el MCC se consulta otra vez al descargar.' },
        ],
      },
      {
        id: 'd3-02', tipo: 'mc',
        texto: 'Si el MCC ya autorizó la búsqueda, ¿por qué el Proxy vuelve a consultarlo en la descarga (ITI-68)?',
        opciones: [
          { t: 'Porque el consentimiento pudo cambiar entre la búsqueda y la descarga', ok: true, fb: 'Correcto: por ejemplo, un opt-out posterior.' },
          { t: 'Para obtener la URL del custodio', fb: 'No: la URL del custodio la guarda el registro documental.' },
          { t: 'Porque la búsqueda no consulta al MCC', fb: 'No: la búsqueda también pasa por el MCC.' },
          { t: 'Solo para registrar la auditoría', fb: 'No: la auditoría se registra, pero el motivo de la nueva consulta es que la decisión puede cambiar.' },
        ],
      },
      {
        id: 'd3-03', tipo: 'mc',
        texto: 'El MCC autoriza con nivel normal y la persona tiene un documento confidencial. ¿Qué devuelve la búsqueda?',
        opciones: [
          { t: '`200` sin el documento confidencial: se filtra en silencio', ok: true, fb: 'Correcto: no es un error, es filtrado por nivel.' },
          { t: '`403`, porque hay un documento que no se puede ver', fb: 'No: la búsqueda se permite; solo se filtra ese documento.' },
          { t: '`200` con el documento confidencial sin URL', fb: 'No: el documento directamente no aparece.' },
          { t: '`206` Partial Content', fb: 'No: la respuesta es un 200 con los documentos visibles.' },
        ],
      },
      {
        id: 'd3-04', tipo: 'mc',
        texto: 'El visor de tu HIS recibe un `403` al consultar los documentos de una persona. ¿Qué debería hacer?',
        opciones: [
          { t: 'Mostrar un mensaje neutro ("sin autorización del paciente") y registrar la causa en el log', ok: true, fb: 'Correcto: revelar la causa filtra información, por ejemplo que existe un documento confidencial.' },
          { t: 'Mostrar la causa exacta, por ejemplo "el paciente hizo opt-out"', fb: 'No: el visor no debe revelar cuál de las cuatro causas fue.' },
          { t: 'Reintentar con backoff', fb: 'No: un 403 es una decisión del MCC; reintentar no lo cambia.' },
          { t: 'Alertar a sistemas por un error de configuración', fb: 'No: eso corresponde a un 401.' },
        ],
      },
      {
        id: 'd3-05', tipo: 'emp',
        texto: 'Emparejá cada respuesta del SIHCE con lo que debería hacer el visor.',
        pares: [
          ['`401`', 'Error de configuración: alertar a sistemas'],
          ['`410`', 'Quitar el documento de la lista; no reintentar'],
          ['`502`', 'Reintentar más tarde y avisar al dominio custodio'],
          ['`504`', 'Reintentar con espera creciente (backoff)'],
        ],
      },
      {
        id: 'd3-06', tipo: 'mc',
        texto: 'En QA, ¿cómo llega al MCC la información del hospital que consulta?',
        opciones: [
          { t: 'La aportan el Canal X-BA y las credenciales del dominio', ok: true, fb: 'Correcto.' },
          { t: 'Con el header `X-SIHCE-Organization`', fb: 'No: ese header es una simplificación del sandbox.' },
          { t: 'Con un JWT sin firma', fb: 'No: el sandbox no verifica la firma, pero en QA no se acepta un token sin verificar.' },
          { t: 'Consultando `Consent/$evaluate` antes de cada búsqueda', fb: 'No: $evaluate es un extra didáctico del sandbox.' },
        ],
      },
      {
        id: 'd3-07', tipo: 'mc',
        texto: 'En un `AuditEvent`, ¿qué indica `outcome` = `4`?',
        opciones: [
          { t: 'El acceso fue denegado', ok: true, fb: 'Correcto: 0 es éxito y 4 es denegado.' },
          { t: 'El acceso fue exitoso', fb: 'No: éxito es 0.' },
          { t: 'La etapa 4 del consentimiento (opt-out)', fb: 'No: outcome es el resultado de la operación, no la etapa.' },
          { t: 'Un error del custodio', fb: 'No: indica una denegación.' },
        ],
      },
      {
        id: 'd3-08', tipo: 'mc',
        texto: '¿Cuál de estos elementos existe en el sandbox pero NO en QA?',
        opciones: [
          { t: '`Consent/$evaluate` y el header `X-SIHCE-MCC`', ok: true, fb: 'Correcto: son extras didácticos del sandbox.' },
          { t: 'La búsqueda ITI-67', fb: 'No: ITI-67 es parte del contrato de la guía.' },
          { t: 'La operación `$update-sdm`', fb: 'No: es una interacción del federador definida en la guía.' },
          { t: 'La respuesta `403` cuando el MCC deniega', fb: 'No: es parte del contrato.' },
        ],
      },
      {
        id: 'd3-09', tipo: 'vf',
        texto: 'Si tu script funciona contra el sandbox, ya está listo para QA sin cambios.',
        respuesta: false,
        fbV: 'Incorrecto: el sandbox reproduce el contrato, no la infraestructura. En QA hacen falta Canal X-BA, certificados, subsistema habilitado y credenciales, y no existen los extras del sandbox.',
        fbF: 'Correcto: el contrato es el mismo, pero en QA hay que sumar Canal X-BA, certificados, subsistema y credenciales, y no hay modo lenient ni extras didácticos.',
      },
      {
        id: 'd3-10', tipo: 'mc',
        texto: 'Tu script del desafío final funciona la primera vez, pero la segunda falla al registrar el documento con `409`. ¿Qué falta?',
        opciones: [
          { t: 'Que el identifier del documento sea único en cada ejecución (por ejemplo, con un timestamp)', ok: true, fb: 'Correcto: la federación repetida da 200, pero un identifier de documento duplicado da 409.' },
          { t: 'Federar con un DNI nuevo en cada ejecución', fb: 'No: la federación repetida es idempotente (200).' },
          { t: 'Borrar el Consent antes de empezar', fb: 'No: el 409 viene del registro del documento.' },
          { t: 'Esperar unos segundos y reintentar', fb: 'No: un 409 no se resuelve reintentando.' },
        ],
      },
    ],
  },
};
