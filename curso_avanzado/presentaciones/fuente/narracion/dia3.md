# Día 3 · Consulta, descarga, auditoría y paso a QA

<!--
Narración para el video. Un bloque por diapositiva, en orden: "## N · Título" (el título debe
aparecer en la diapositiva; video.js --check lo verifica). [pausa] o [pausa 1.5] insertan silencio.
Siglas y términos en inglés: ver pronunciacion.json. Las notas para el docente están en dia3.js.
-->

## 1 · Consulta, descarga, auditoría y paso a QA
Bienvenidos a la tercera y última jornada del curso avanzado FHIR del SIHCE. Hoy cerramos el flujo: consulta con ITI-67, descarga con ITI-68 a través del Proxy Central, auditoría, el Canal X-BA y el desafío final. [pausa] Para empezar, verificá que tenés la persona compartida con tu pareja y que tu Consent quedó en una versión que permite el acceso.

## 2 · Hoy: cerrar el flujo y prepararse para QA
Es la jornada más práctica. Arrancamos con la consulta y la descarga según el perfil IHE MHD, el contexto del hospital que consulta, los errores y la auditoría, y seguimos con un laboratorio donde vas a abrir la epicrisis de otro dominio. [pausa] Después vemos el Canal X-BA y qué cambia del sandbox a QA. Y cerramos con el desafío final: un script propio que recorre el flujo completo con un paciente nuevo.

## 3 · Los últimos tres pasos del flujo
Con la persona federada, el documento registrado y el consentimiento vigente, nos quedan tres pasos: consultar, descargar y auditar. [pausa] Tres ideas para tener presentes. Si el MCC deniega, la respuesta es 403, tanto en la consulta como en la descarga. La única URL que ve el consumidor es la del Proxy. Y cada decisión, permitida o denegada, queda registrada en un AuditEvent, con resultado 0 si fue exitosa o 4 si fue denegada.

## 4 · Consulta y descarga
Veamos entonces la consulta y la descarga: las transacciones ITI-67 e ITI-68 del perfil IHE MHD, a través del Proxy Central.

## 5 · Quién habla con quién en una consulta
En la consulta, ITI-67, el consumidor busca los DocumentReference de la persona. SIHCE le pregunta al MCC, con el contexto del hospital que consulta; filtra los documentos según el nivel de privacidad, y reescribe las URLs para que apunten al Proxy. [pausa] En la descarga, ITI-68, el consumidor le pide el documento al Proxy. El Proxy vuelve a consultar al MCC, trae el contenido desde el custodio y lo devuelve. La URL real del custodio nunca sale de SIHCE.

## 6 · Buscar documentos de la persona
La búsqueda usa el idPersonaGlobal como identificador de la persona, junto con el tipo de documento y el estado current. El pedido lleva el X-Road-Client y, en el sandbox, el hospital que consulta en el header X-SIHCE-Organization. [pausa] En la respuesta, el sandbox informa la decisión del MCC: por ejemplo, permitido, etapa 2, nivel normal. Y cada attachment apunta al Proxy. Un detalle importante: con nivel normal, los documentos confidenciales se filtran en silencio. No aparecen en el resultado, y no es un error.

## 7 · ¿Quién pide? El hospital solicitante
Para aplicar las etapas 2 y 3, el MCC necesita saber qué hospital consulta. En el sandbox se declara de dos formas: con el header X-SIHCE-Organization, que es la más simple para el laboratorio, o con un JWT en el header Authorization, cuyos claims indican el dominio y el identificador de la organización. El sandbox no verifica la firma de ese token. [pausa] Si el consentimiento restringe por hospital y no se informa ninguno, el MCC deniega. Y en QA el contexto no lo da un header libre: lo aportan el Canal X-BA y las credenciales del dominio.

## 8 · Qué responde el SIHCE y qué hace tu visor
Repasemos los errores y qué debería hacer el visor del consumidor en cada caso. 401: falta el X-Road-Client; es un error de configuración y hay que alertar a sistemas. 403: el MCC denegó; el visor muestra un mensaje neutro, sin autorización del paciente. 404: el documento no existe. 410: el documento se registró por error; se quita de la lista y no se reintenta. 502 y 504: el custodio respondió con error o no respondió a tiempo; se reintenta más tarde, con espera creciente. [pausa] El 403 tiene cuatro causas posibles: sin consentimiento, opt-out, hospital no autorizado o nivel insuficiente. El visor no debe revelar cuál es, pero sí registrarla.

## 9 · AuditEvent: ¿quién vio mi historia clínica?
Cada operación genera un AuditEvent: la federación, el registro de documentos, los cambios de consentimiento, cada consulta y cada descarga. Cada evento registra quién, es decir el sistema cliente y el hospital; cuándo; el resultado, éxito o denegado; y el motivo, que es la decisión del MCC con su etapa y nivel. [pausa] En el sandbox podés consultar la auditoría por paciente, por documento o por cliente. En producción, esa consulta es una función del SIHCE para el paciente y para los auditores, y responde a la pregunta que da título a esta diapositiva.

## 10 · Parte A: consultar, descargar y auditar
Pausá el video para la parte A del laboratorio. Primero consultá los documentos de tu paciente con el consentimiento en etapa 1, y fijate si el documento confidencial aparece. Después descargá a través del Proxy, y probá el confidencial. Reproducí los errores 403, 404 y 502, y pensá qué mostraría tu visor. [pausa] El corazón del día es el ejercicio en parejas: tu pareja autoriza a tu hospital, y vos abrís su epicrisis desde tu dominio. Después tu pareja hace opt-out, comprobás el 403, e invierten los roles. Y para cerrar, armá el informe de quién vio la historia clínica de tu paciente.

## 11 · Del sandbox a QA
Pasemos ahora del sandbox a QA: el Canal X-BA, qué cambia entre los dos ambientes, y la lista de lo que necesita tu institución para adherir.

## 12 · El canal: X-Road de la Ciudad
Para conectarse al SIHCE real, cada institución necesita cuatro cosas. Un servidor de seguridad X-BA propio, que intermedia todo su tráfico. Certificados de la infraestructura de clave pública del Gobierno de la Ciudad, de autenticación y de firma. Un subsistema consumidor registrado y habilitado para cada servicio del SIHCE. Y los headers del ambiente, que deben venir de la configuración, nunca escritos en el código. [pausa] Las llamadas usan una URL base con forma X-Road. El sandbox expone una base con la misma forma, así que el desafío final se corre contra ella para practicar esa configuración.

## 13 · El sandbox reproduce el contrato, no la infraestructura
El sandbox reproduce el contrato: los recursos, las operaciones y los códigos HTTP. Lo que funciona en el sandbox debería funcionar en QA en ese sentido. [pausa] Pero la infraestructura es otra. En QA la autenticación pasa por el canal y las credenciales del dominio; la validación no tiene modo lenient; la identidad se valida según el federador; el custodio es el servidor real de tu dominio, detrás de X-BA; y los datos son reales, bajo la normativa. Los extras didácticos del sandbox, como la operación evaluate y los headers informativos, no existen en QA.

## 14 · Tu script: el flujo completo, sin intervención manual
El desafío final: un script propio, en tu lenguaje o como colección Postman con tests, que recorra el flujo completo con un paciente nuevo. Federar, publicar el PDF, registrarlo, consultar esperando un 403, crear el consentimiento y descargar, hacer opt-out esperando otra vez 403, y resumir la auditoría. [pausa] Cuatro requisitos. Configurable: URL base y headers desde la configuración. Re-ejecutable: con un identificador de documento único en cada corrida, por ejemplo con un timestamp, porque si no vas a recibir 409. Verificable: que termine con un exit code distinto de cero si algún paso falla. Y privado: logs sin datos personales, solo identificadores, operación y código HTTP.

## 15 · Qué verifica el docente en vivo
Así se verifica el desafío. Primero, que la persona esté federada, buscándola por DNI y sexo. Segundo, que su Consent tenga al menos dos versiones, de permitir a denegar. Y tercero, que la auditoría muestre consultas y descargas con resultado 0 y con resultado 4. [pausa] La aprobación del curso combina la asistencia a las tres jornadas, los laboratorios núcleo y el desafío final corriendo de punta a punta.

## 16 · Seis puntos de la guía para mejorar
A lo largo de las tres jornadas encontramos seis puntos de la guía para mejorar. Tres del primer día: el ejemplo de alta sin el texto del nombre, el ejemplo de update-sdm con identificadores sin tipo, y las inconsistencias de patch-identifier. Dos del segundo: la categoría del ejemplo de Consent, y la falta de definición del nivel del opt-in general y del sistema de etiquetas. Y uno de hoy: la búsqueda supone un identificador de persona que no aparece en las respuestas de QA. [pausa] Si los encontraste en tu implementación, reportalos al equipo de la guía con ejemplos concretos.

## 17 · Checklist de adhesión a QA
Para llevarte: lo que tu institución necesita antes de pedir el pase a QA. El servidor de seguridad X-BA con sus certificados. El subsistema consumidor registrado y habilitado. Los NamingSystems de tu dominio, para pacientes, organizaciones y documentos. Tu custodio accesible desde SIHCE a través de X-BA, para la descarga. Un proceso de captura y revocación del consentimiento. Y monitoreo de errores, con logs sin datos personales.

## 18 · ¡Flujo completo!
Completamos el flujo: federar, publicar, registrar, consentir, consultar, descargar y auditar. [pausa] El sandbox sigue disponible para que practiques, y el próximo paso es QA, empezando por el checklist de adhesión. Gracias por participar del curso.
