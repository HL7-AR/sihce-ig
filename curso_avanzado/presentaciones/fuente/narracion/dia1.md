# Día 1 · Arquitectura, perfiles y federación de personas

<!--
Narración para el video. Un bloque por diapositiva, en orden: "## N · Título" (el título debe
aparecer en la diapositiva; video.js --check lo verifica). [pausa] o [pausa 1.5] insertan silencio.
Siglas y términos en inglés: ver pronunciacion.json. Las notas para el docente están en dia1.js.
-->

## 1 · Arquitectura, perfiles y federación de personas
Bienvenidos al curso avanzado de la Guía de Implementación FHIR del SIHCE, el Sistema Integrador de Historias Clínicas Electrónicas de la Ciudad de Buenos Aires. [pausa] En esta primera jornada vamos a ver la arquitectura del sistema, el perfil de persona, cómo validar recursos antes de enviarlos, y cómo federar personas. Para seguir el video vas a necesitar el sandbox del curso configurado y tu número de participante asignado.

## 2 · Hoy: de la arquitectura a la primera persona federada
La jornada tiene cuatro momentos. Primero, la arquitectura: la Ley 5669, la federación jerárquica de dominios, los actores del SIHCE y cómo leer la guía. Después, el perfil PatientXBA y la validación con la operación validate. Tercero, las interacciones con el federador de personas. [pausa] Y el cuarto momento es el más largo: el laboratorio, donde vas a validar, federar y provocar conflictos contra el sandbox. Las exposiciones son cortas a propósito: están pensadas para lo que vas a hacer después.

## 3 · El flujo completo en tres jornadas
Este es el mapa de todo el curso. Federar a la persona, publicar el documento en el dominio, registrarlo en SIHCE, capturar el consentimiento, consultar, descargar y auditar. [pausa] Hoy cubrimos el primer paso, federar, que es requisito de todo lo demás: sin un idPersonaGlobal no se puede registrar ni consultar ningún documento. El día 2 trabajamos documentos y consentimiento, y el día 3 la consulta, la auditoría y el paso a QA. Al final, cada participante automatiza este flujo completo en un script propio.

## 4 · Tu identidad en el sandbox: participante NN
En el sandbox, cada participante simula un dominio distinto, identificado por su número NN. Con ese número se arman la URI de tu dominio, tu repositorio simulado, los identificadores de tus hospitales, tu rango de DNI sintéticos y tu X-Road-Client. [pausa] Así, todo lo que hagas queda identificado, y se puede verificar tu trabajo filtrando la auditoría. Una regla que no tiene excepciones: en el sandbox se usan solo datos sintéticos. Nunca un DNI ni un nombre real.

## 5 · Arquitectura SIHCE
Empecemos por la arquitectura. El objetivo de este bloque es que puedas ubicar cada operación del curso dentro del sistema: quién la inicia, por dónde pasa y quién responde.

## 6 · El nivel integrado guarda punteros, no contenido
La idea central es esta: SIHCE no es un repositorio clínico centralizado. [pausa] Cada dominio, es decir cada institución o red, conserva la historia clínica de sus pacientes y la custodia. El nivel integrado hace dos cosas: federa la identidad de la persona, para que una persona tenga un único idPersonaGlobal, e indexa los documentos, guardando sus metadatos y la URL donde está el contenido. [pausa] Cuando un consumidor quiere ver un documento, el contenido viaja desde el custodio a través del Proxy Central, y siempre después de que el Motor Central de Consentimientos lo autorizó.

## 7 · Actores y por dónde pasa cada llamada
Recorramos los actores. El dominio es el HIS de la institución: federa personas, publica y registra documentos y captura el consentimiento. Todo su tráfico con SIHCE pasa por el Canal X-BA, el bus de interoperabilidad de la Ciudad, basado en X-Road. Del otro lado está el núcleo de SIHCE, con el federador de personas y el registro documental. El MCC evalúa el consentimiento vigente y decide si permite el acceso y con qué nivel de privacidad. Y el Proxy Central resuelve la descarga desde el custodio sin exponer su dirección. [pausa] En el sandbox, el canal se simula con headers. En QA vas a necesitar un servidor de seguridad propio y certificados, y eso lo vemos el día 3.

## 8 · Cómo leer la Guía de Implementación
La guía está organizada en cuatro partes. Operaciones describe lo que hay que implementar: el pedido, la respuesta y los errores de cada interacción. Casos de uso explica cuándo y por qué, y te ayuda a decidir en qué evento de tu HIS disparar cada operación. Artefactos contiene los perfiles, los ejemplos y la terminología, con el nivel de madurez de cada uno. Y Generalidades reúne las convenciones comunes: headers, identificadores, fechas y errores. [pausa] Una regla práctica: ante una duda, el perfil manda sobre el ejemplo. Los ejemplos pueden tener errores, y en este curso vamos a encontrar varios.

## 9 · PatientXBA y validación
Pasemos al perfil de persona, PatientXBA, y a cómo validar un recurso antes de enviarlo al federador.

## 10 · PatientXBA: los identificadores se separan por type
PatientXBA usa slicing: los identificadores se separan según su tipo. El slice DNI tiene tipo NI, es obligatorio y único, y usa el system de RENAPER. El slice idDominio tiene tipo MR y puede repetirse, porque una persona tiene un identificador por cada dominio que la federó. [pausa] El nombre también tiene slicing, por uso: el nombre oficial exige el texto completo, además del apellido y los nombres. Esa última regla es justamente la que no cumple el ejemplo de alta de la guía. Sexo y fecha de nacimiento completan el Set de Datos Mínimos.

## 11 · Validar antes de enviar: $validate y OperationOutcome
Antes de enviar una persona, validala. Con un POST a la operación validate de Patient, el sandbox responde con un OperationOutcome. Cada problema trae su severidad, un código, la expresión, que es la ruta exacta del elemento con problemas, y un diagnóstico legible. Solo los problemas de severidad error bloquean. [pausa] El sandbox tiene dos modos, que se eligen con un header: en modo strict, una escritura inválida se rechaza con 422; en modo lenient se acepta y los problemas vuelven como advertencias. Tené en cuenta que en QA no existe el modo lenient: hay que enviar recursos conformes.

## 12 · Federación de personas
Ahora sí, la federación: búsqueda, alta, idempotencia, conflictos y mantenimiento.

## 13 · Las 4 interacciones con el Federador
El federador ofrece cuatro interacciones. Las dos habituales son la búsqueda, que se hace solo por DNI y sexo, y si falta el sexo responde 400; y el alta, un POST con un PatientXBA, que devuelve el idPersonaGlobal. [pausa] Las otras dos son de mantenimiento. patch-identifier cambia el identificador local de la persona en el federador, por ejemplo cuando el HIS fusiona dos historias. Y update-sdm corrige el Set de Datos Mínimos, pero no permite cambiar el DNI.

## 14 · Alta: 201 si la persona es nueva, 200 si ya existía
El federador identifica a la persona por DNI y sexo. Si no existe, la crea y responde 201. Si ya existe, vincula el identificador de tu dominio y responde 200. [pausa] El id del recurso Patient es el idPersonaGlobal, y lo vas a usar en todo lo demás: guardalo en tu HIS junto al id local. Algo importante: la operación es idempotente. Si tu dominio repite el mismo POST, la respuesta es 200 sin cambios. Por eso, reintentar el alta después de un timeout es seguro. El sandbox además te dice qué pasó en el header X-SIHCE-Federation.

## 15 · Conflictos: cuándo el federador responde 409
Hay tres situaciones en las que el federador responde 409. La primera es un supuesto del sandbox, porque la guía no la define: el mismo DNI y sexo con otra fecha de nacimiento. Se resuelve corrigiendo con update-sdm. [pausa] La segunda: tu dominio ya usó ese identificador local para otra persona. Y la tercera: tu dominio ya tiene otro identificador local para esta misma persona; ahí corresponde patch-identifier. [pausa] A diferencia de un timeout, un 409 no se reintenta. Requiere una decisión: corregir datos, revisar el padrón local o cambiar el identificador.

## 16 · $patch-identifier y $update-sdm
Las dos operaciones de mantenimiento reciben un recurso Parameters con slicing cerrado. patch-identifier lleva el identificador viejo, el nuevo y la persona. update-sdm corrige nombre, sexo y fecha de nacimiento; si intentás cambiar el DNI por esta vía, la respuesta es 422. Disparala cuando tu HIS corrige datos filiatorios. [pausa] Los ejemplos de la guía para estas dos operaciones tienen inconsistencias. Anotalas: las retomamos el último día.

## 17 · Laboratorio día 1: validar y federar
Llegó el momento del laboratorio. Pausá el video y seguí la guía del día 1 en la carpeta labs. En la parte A validás el ejemplo de la guía y lo corregís hasta que no tenga observaciones, probando los modos strict y lenient. En la parte B buscás y federás, repetís el POST para ver qué cambia, provocás dos conflictos y probás las operaciones de mantenimiento. La parte C es en parejas. Y al final, verificá tu trabajo consultando la auditoría con tu X-Road-Client.

## 18 · Una persona, dos dominios
El ejercicio en parejas muestra la federación en acción. Elijan un DNI del rango de uno de los dos. Cada uno federa a esa persona desde su propio dominio, con su propio identificador local. [pausa] El primero recibe 201, porque crea la persona. El segundo recibe 200, porque vincula su identificador. Y los dos obtienen el mismo idPersonaGlobal. Si buscan a la persona, van a ver los dos identificadores MR. Guarden ese idPersonaGlobal: el día 3 lo usamos para consultar los documentos de la pareja.

## 19 · ¿Cuándo federar en tu institución?
Para cerrar, tres preguntas para llevar a tu institución. ¿En qué evento de tu HIS conviene federar: la admisión, el turno, la primera consulta, el alta? ¿Dónde vas a guardar el idPersonaGlobal? Y ¿qué hace tu sistema ante un 409: una cola de revisión, un aviso a admisión? [pausa] Además, en el laboratorio aparecieron los primeros tres hallazgos sobre la guía: el ejemplo de alta sin el texto del nombre, el ejemplo de update-sdm con identificadores sin tipo, y las inconsistencias de patch-identifier.

## 20 · ¡Persona federada!
Hoy recorrimos la arquitectura del SIHCE, el perfil PatientXBA, la validación y las cuatro interacciones con el federador. [pausa] Guardá tu idPersonaGlobal y el de la persona que compartiste con tu pareja: los vas a necesitar. En la próxima jornada publicamos la epicrisis, la registramos en SIHCE y controlamos quién puede verla con el consentimiento. Nos vemos en el día 2.
