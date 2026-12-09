# Día 2 · Documentos clínicos y consentimiento

<!--
Narración para el video. Un bloque por diapositiva, en orden: "## N · Título" (el título debe
aparecer en la diapositiva; video.js --check lo verifica). [pausa] o [pausa 1.5] insertan silencio.
Siglas y términos en inglés: ver pronunciacion.json. Las notas para el docente están en dia2.js.
-->

## 1 · Documentos clínicos y consentimiento
Bienvenidos a la segunda jornada del curso avanzado FHIR del SIHCE. Hoy trabajamos con documentos clínicos y consentimiento: la epicrisis, el perfil DocumentReferenceSIHCE, el recurso Consent y el Motor Central de Consentimientos. [pausa] Antes de empezar, tené a mano el idPersonaGlobal que obtuviste el día 1, y el de la persona que compartiste con tu pareja.

## 2 · Hoy: publicar, registrar y controlar el acceso
La jornada tiene dos bloques simétricos. En el primero, documentos: la epicrisis en tres niveles, el perfil DocumentReferenceSIHCE y lo que no hay que hacer al registrar, seguido de un laboratorio para publicar y registrar un documento. [pausa] En el segundo, consentimiento: las tres etapas, el versionado y el opt-out, seguido de un laboratorio donde vas a predecir qué decide el Motor Central de Consentimientos antes de consultar.

## 3 · Del idPersonaGlobal al documento consultable
Volvamos al mapa del curso. Ya federamos a la persona; hoy cubrimos publicar, registrar y consentir. [pausa] Fijate cómo se encadenan: sin idPersonaGlobal no se puede registrar el documento, porque el sujeto del registro es esa persona federada. Y sin consentimiento, el MCC deniega cualquier consulta. Al terminar el día vas a tener una epicrisis publicada en tu dominio, un DocumentReference en SIHCE que apunta a ella, y un Consent versionado para tu paciente.

## 4 · La epicrisis
Empecemos por el documento que vamos a intercambiar: la epicrisis, el resumen de alta de una internación.

## 5 · Tres niveles: cada dominio empieza donde puede
La epicrisis se puede intercambiar en tres niveles de estructuración, siempre con el mismo tipo de documento LOINC: resumen de alta. [pausa] El nivel 1 es un documento: el PDF que tu HIS ya imprime hoy, sin estructura clínica. Es el que hacemos en el laboratorio. El nivel 2 agrega estructura: una Composition con secciones identificadas por código LOINC y su narrativa, como el motivo de internación, el diagnóstico y la medicación de alta. Y el nivel 3 codifica: el motivo de internación como un Condition con su código CIE-10. [pausa] Los niveles se suman. Un nivel 3 sigue siendo un resumen de alta con su DocumentReference, así que cada dominio puede empezar donde puede y avanzar.

## 6 · Dos pasos: publicar en el dominio, registrar en SIHCE
Registrar un documento lleva dos pasos. Primero, el dominio publica el contenido en su propio repositorio. En el sandbox, ese repositorio está simulado en la ruta de tu dominio, y al publicar el PDF recibís un 201 con un header Location: la URL real del contenido. [pausa] Segundo, registrás los metadatos en SIHCE con un DocumentReference cuyo attachment.url es esa URL. SIHCE nunca recibe el PDF. Por eso, si mandás el contenido embebido en attachment.data, el registro se rechaza con 422. Y otra cosa: la URL que se registra es la del custodio, no la del Proxy.

## 7 · DocumentReferenceSIHCE: qué completa el dominio
Recorramos lo que completa el dominio. El identifier, con el system de documentos de tu dominio, único por documento. El status, que arranca como current. El type, que en esta versión es único: el resumen de alta. El subject, que es siempre Patient barra idPersonaGlobal, nunca el id local. La date, que es un instant: fecha, hora y zona horaria. El custodian, la organización que guarda el contenido. Y en el contenido, la URL y el contentType. [pausa] Los errores más comunes son justamente esos: el id local en subject, la fecha sin hora o sin zona, un tipo de contenido fuera del conjunto de valores, o un identifier sin system.

## 8 · Qué no hacer al registrar un documento
Estos son los cuatro rechazos que vas a provocar en el laboratorio. Contenido embebido en attachment.data: 422, porque el contenido queda en el dominio. Paciente local en subject: 422. Fecha incompleta: 422, porque en R4 la fecha es un instant. Y el mismo identifier dos veces: 409. [pausa] Para corregir un documento no se reutiliza su identifier: se registra uno nuevo que declara, con relatesTo.replaces, que reemplaza al anterior.

## 9 · securityLabel y estados del documento
Dos temas más sobre documentos. El primero es la privacidad: con securityLabel se marca un documento como confidential, por ejemplo uno de salud mental. Ese documento solo es visible con un consentimiento de etapa 3 que lo autorice. La guía todavía no define qué sistema de códigos usar, así que el sandbox acepta las dos variantes que ves. [pausa] El segundo es el ciclo de vida. Un documento current pasa a superseded cuando otro lo reemplaza. Y pasa a entered-in-error si se registró por error; en ese caso, el Proxy responde 410 al intentar descargarlo. Estos dos casos quedan como ejercicio extra.

## 10 · Parte A: publicar y registrar la epicrisis
Pausá el video para hacer la parte A del laboratorio del día 2. Publicás el PDF en tu repositorio y guardás la Location. Registrás el DocumentReference para tu paciente. Provocás cada uno de los rechazos que vimos. Registrás un segundo documento marcado como confidential. [pausa] Y por último, intentás consultar los documentos de tu paciente. La respuesta va a ser 403. ¿Por qué? Porque todavía no hay consentimiento. Es intencional, y es el puente a la segunda parte.

## 11 · Consentimiento y MCC
Pasemos al consentimiento. La regla general es simple: sin consentimiento no hay acceso. Veamos cómo decide el Motor Central de Consentimientos, las tres etapas y el opt-out.

## 12 · Cómo decide el Motor Central de Consentimientos
El MCC toma el Consent activo más reciente de la persona, y decide en cascada. Si no hay Consent, deniega. Si la provisión es deny, deniega: es el opt-out. Si no hay provisiones anidadas, estamos en la etapa 1, y permite con nivel normal. [pausa] Si hay provisiones anidadas, el hospital que consulta tiene que estar entre los actores autorizados; si no lo está, o si no se informa ningún hospital, deniega. Y si la provisión incluye la etiqueta confidential, el nivel es confidential. [pausa] El resultado es permitir o denegar, más la etapa y el nivel. Con nivel normal solo se ven los documentos que no son confidenciales. El sandbox muestra esta decisión en el header X-SIHCE-MCC, y ofrece la operación evaluate para consultarla directamente.

## 13 · Tres etapas de consentimiento, y el opt-out
El consentimiento tiene tres etapas. Etapa 1: opt-in general; cualquier hospital ve los documentos de nivel normal. Etapa 2: por hospital; se agregan actores con el rol IRCP, y solo esos hospitales pueden ver. Etapa 3: hospital más nivel; se agrega la etiqueta de seguridad que habilita los documentos confidenciales para esos hospitales. [pausa] Y el opt-out, con provisión deny, anula todo acceso, en cualquier etapa. Importante: hay un único Consent por persona. Cada cambio es una nueva versión del mismo recurso, y el MCC evalúa siempre la versión vigente.

## 14 · ConsentSIHCE: valores fijos y provisión por hospital
El perfil ConsentSIHCE fija varios valores: el status active, el scope de privacidad del paciente y la categoría LOINC del consentimiento. Ojo, porque el ejemplo de la guía usa otra categoría: es el hallazgo 4. [pausa] El actor de cada provisión anidada es la Organization del hospital, identificada con el system de organizaciones de su dominio. Y el nivel confidential se expresa con securityLabel, dentro de esa misma provisión anidada.

## 15 · Un Consent, muchas versiones
El consentimiento evoluciona en el tiempo. La primera vez se crea con un POST; cada cambio posterior es un PUT sobre el mismo recurso. En el ejemplo: la versión 1 permite en general, la 2 restringe a un hospital, la 3 habilita el nivel confidential y la 4 es un opt-out. [pausa] El historial, con _history, permite reconstruir qué consentimiento estaba vigente en cada momento, algo clave para la auditoría. Y el header If-Match protege de cambios concurrentes: si la versión vigente es otra, la respuesta es 412.

## 16 · Parte B: predecí antes de consultar
Pausá el video para la parte B. Vas a recorrer las versiones del consentimiento, y en cada paso, antes de consultar, anotá tu predicción: qué va a decidir el MCC, con qué nivel, y cuántos documentos vas a ver. [pausa] Después verificá con la operación evaluate y con la búsqueda, mirando el header X-SIHCE-MCC. Lo más valioso del ejercicio son las diferencias entre lo que predijiste y lo que pasó: ahí está lo que todavía no entendimos del modelo.

## 17 · De vuelta a tu institución
Tres preguntas para llevar a tu institución. ¿Qué nivel de epicrisis puede producir hoy tu HIS, y qué secciones ya están estructuradas? ¿Dónde se captura el consentimiento: en admisión, en un portal, en el consultorio? ¿Y la revocación? Y ¿quién decide que un documento es confidencial? [pausa] Sumamos además dos hallazgos sobre la guía: el ejemplo de Consent con una categoría distinta a la del perfil, y la falta de definición del nivel que otorga el opt-in general y del sistema de etiquetas de seguridad.

## 18 · ¡Documento registrado!
Hoy vimos la epicrisis en tres niveles, el perfil DocumentReferenceSIHCE y las etapas del consentimiento. [pausa] Un pedido importante para la próxima jornada: dejá el Consent de tu paciente en una versión que permita el acceso, o que autorice al hospital de tu pareja, para que puedan hacer la consulta cruzada. En el día 3 consultamos, descargamos a través del Proxy, auditamos, y preparamos el paso a QA.
