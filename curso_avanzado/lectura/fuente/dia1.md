# Introducción

Este material acompaña la primera jornada del curso avanzado de la Guía de Implementación FHIR del SIHCE, el Sistema Integrador de Historias Clínicas Electrónicas de la Ciudad de Buenos Aires. Se puede leer en lugar del video o como complemento, y al final incluye, como anexos, la preparación previa y la guía del laboratorio del día.

El curso no enseña FHIR desde cero: supone que conocés HTTP/REST, JSON y lo básico de FHIR R4 (recursos, referencias, búsquedas, `Bundle` y `OperationOutcome`). El foco está en lo que es propio del SIHCE: sus perfiles, sus reglas de negocio y el orden en que tu sistema tiene que hacer cada operación.

## Qué vas a poder hacer al terminar esta jornada

- Ubicar cada operación del curso en la arquitectura del SIHCE: quién la inicia, por dónde pasa y quién responde.
- Leer la guía con criterio: dónde buscar qué, y qué hacer cuando el ejemplo y el perfil no coinciden.
- Construir un `Patient` conforme al perfil `PatientXBA` y validarlo antes de enviarlo.
- Federar personas, interpretar las respuestas del federador (`201`, `200`, `409`) y mantener el vínculo entre tu dominio y la persona.

## El flujo completo del curso

A lo largo de las tres jornadas se recorre un único flujo, que al final del día 3 cada participante automatiza en un script propio:

| Paso | Qué ocurre | Día |
|---|---|---|
| Federar | El dominio da de alta a la persona en el federador y obtiene su `idPersonaGlobal` | 1 |
| Publicar | El dominio publica la epicrisis en su propio repositorio | 2 |
| Registrar | El dominio registra en SIHCE un `DocumentReference` con la URL del contenido | 2 |
| Consentir | Se registra el consentimiento de la persona, que evalúa el MCC | 2 |
| Consultar | Otro dominio busca los documentos de la persona (ITI-67) | 3 |
| Descargar | Ese dominio descarga el contenido a través del Proxy Central (ITI-68) | 3 |
| Auditar | Cada acceso, permitido o denegado, queda registrado en un `AuditEvent` | 3 |

Federar es el primer paso por una razón concreta: **sin `idPersonaGlobal` no se puede registrar ni consultar ningún documento**. Todo lo demás se apoya en esa identidad federada.

## Convenciones del sandbox

En el sandbox, cada participante simula un dominio distinto, identificado con su número **NN** (01, 02, …). Con ese número se arman todos los valores que vas a usar:

| Elemento | Valor para el participante NN |
|---|---|
| URI del dominio (`system` de `idDominio`) | `https://curso.sihce.ar/alumno-NN` |
| Repositorio simulado del dominio | `{sandbox}/dominio/alumno-NN/` |
| Hospitales del dominio (`system` \| `value`) | `https://curso.sihce.ar/alumno-NN/Organization` \| `{id-local}` |
| DNI sintéticos | `90NN0001` … `90NN9999` |
| `X-Road-Client` | `DEV/GOB/12345/Cons-ALUMNONN` |

Todo lo que hagas queda identificado por estos valores, y así se puede verificar tu trabajo filtrando la auditoría por tu `X-Road-Client`. El sandbox es compartido y no tiene autorización: **solo se usan datos sintéticos**, nunca un DNI ni un nombre real.

# Arquitectura del SIHCE

## El nivel integrado guarda punteros, no contenido

La Ley 5669 de la Ciudad establece una historia clínica electrónica integrada a partir de los sistemas de cada institución. El SIHCE implementa esa integración como una **federación jerárquica de dominios**: cada dominio (una institución o una red) conserva y custodia la historia clínica de sus pacientes, y el nivel integrado se limita a vincular.

![El nivel integrado federa la identidad e indexa los documentos; el contenido queda en el dominio.](img/d1-arquitectura.jpg)

El nivel integrado hace dos cosas:

- **Federa la identidad.** Una persona tiene un único `idPersonaGlobal` en el SIHCE, aunque esté registrada en muchos dominios con identificadores locales distintos.
- **Indexa los documentos.** Para cada documento guarda sus metadatos y la URL donde está el contenido en el dominio custodio, pero nunca el contenido.

Cuando un consumidor quiere ver un documento, el contenido viaja desde el custodio a través del **Proxy Central**, y siempre después de que el **Motor Central de Consentimientos (MCC)** autorizó el acceso. Esta idea, punteros y no contenido, explica muchas reglas que vas a ver en los días siguientes: por ejemplo, por qué un `DocumentReference` con el PDF embebido se rechaza.

## Actores y por dónde pasa cada llamada

![Actores del SIHCE.](img/d1-actores.jpg)

| Actor | Rol |
|---|---|
| **Dominio** | El sistema de historia clínica (HIS) de la institución. Federa personas, publica y registra documentos y captura el consentimiento. |
| **Canal X-BA** | Bus de interoperabilidad de la Ciudad, basado en X-Road, con servidores de seguridad, PKI y subsistemas habilitados. Todo el tráfico entre dominios y SIHCE pasa por él. |
| **SIHCE Core** | El federador de personas (`Patient`) y el registro documental (`DocumentReference`). |
| **MCC** | Evalúa el consentimiento vigente de la persona y decide si permite el acceso y con qué nivel de privacidad. |
| **Proxy Central** | Resuelve la descarga desde el custodio sin exponer su URL, y registra la auditoría. |

En el sandbox, el Canal X-BA se simula con headers (`X-Road-Client` y, para el hospital que consulta, `X-SIHCE-Organization`). En QA, cada institución necesita su propio servidor de seguridad y certificados; eso se trata el día 3.

## Cómo leer la Guía de Implementación

La guía ([hl7-ar.github.io/sihce-ig](https://hl7-ar.github.io/sihce-ig/en/)) está organizada en cuatro partes, y conviene saber qué buscar en cada una:

| Parte | Qué contiene | Cuándo ir |
|---|---|---|
| **Operaciones** | Pedido, respuesta y errores de cada interacción (Persona, Documentos, Consentimiento) | Para implementar una llamada |
| **Casos de uso** | Escenarios de negocio y actores | Para decidir en qué evento del HIS disparar cada operación |
| **Artefactos** | Perfiles (`StructureDefinition`), ejemplos, `ValueSet`, `CodeSystem` y `NamingSystem`, con su madurez (FMM) | Para saber exactamente qué es obligatorio |
| **Generalidades** | Headers del canal, identificadores, fechas y manejo de errores comunes | Antes de empezar, y ante cualquier duda transversal |

Los **NamingSystems** definen los `system` de los identificadores que se usan en todo el curso: el DNI de RENAPER (`http://renaper.gob.ar/dni`), el `idPersonaGlobal` (`http://sihce.gob.ar/persona`) y los identificadores propios de cada dominio.

::: clave
Ante una duda, el perfil manda sobre el ejemplo

Los ejemplos de la guía pueden tener errores; el perfil (`StructureDefinition`) es la fuente normativa. En este curso vas a encontrar seis puntos donde ejemplo y perfil no coinciden, o donde la guía no define el comportamiento.
:::

# PatientXBA: el perfil de persona

## Slicing de identificadores y nombre

`PatientXBA` usa *slicing*: los elementos repetibles se dividen en porciones (*slices*) según un discriminador, y cada porción tiene sus propias reglas.

| Slice | Discriminador | Cardinalidad | Regla clave |
|---|---|---|---|
| DNI | `identifier.type` = `NI` | 1..1 | `system` = `http://renaper.gob.ar/dni` |
| idDominio | `identifier.type` = `MR` | 1..\* | `system` = URI de tu dominio |
| Nombre oficial | `name.use` = `official` | 1..1 | `text` obligatorio, además de `family` y `given` |
| Sexo y fecha de nacimiento | — | 1..1 | Parte del Set de Datos Mínimos (SDM) |

El slice **idDominio puede repetirse** porque una persona tiene un identificador `MR` por cada dominio que la federó: si la atienden en dos instituciones, en el federador aparece con dos `MR`, cada uno con el `system` de su dominio.

Un identificador que no tiene `type` no entra en ningún slice, y por eso no cuenta ni como DNI ni como idDominio: es un error frecuente, y está presente en uno de los ejemplos de la guía.

## Un PatientXBA completo

```json
{
  "resourceType": "Patient",
  "meta": { "profile": ["http://sihce.gob.ar/StructureDefinition/PatientXBA"] },
  "identifier": [
    { "use": "secondary",
      "type": { "coding": [{ "system": "http://terminology.hl7.org/CodeSystem/v2-0203", "code": "MR" }] },
      "system": "https://curso.sihce.ar/alumno-07",
      "value": "HC-1001" },
    { "use": "official",
      "type": { "coding": [{ "system": "http://terminology.hl7.org/CodeSystem/v2-0203", "code": "NI" }] },
      "system": "http://renaper.gob.ar/dni",
      "value": "90070001" }
  ],
  "name": [{ "use": "official", "text": "YANINA GABRIELA PALUMBO",
             "family": "PALUMBO", "given": ["YANINA", "GABRIELA"] }],
  "gender": "female",
  "birthDate": "1984-09-25"
}
```

El ejemplo de alta de la guía omite `name.text`. Como el slice oficial lo exige, ese ejemplo no valida tal cual: es el **hallazgo 1** del curso.

# Validar antes de enviar

## $validate y OperationOutcome

Antes de federar, validá. Con `POST /fhir/Patient/$validate` y el recurso en el cuerpo, el sandbox devuelve un `OperationOutcome`:

```json
{ "resourceType": "OperationOutcome",
  "issue": [{
    "severity": "error",
    "code": "invariant",
    "expression": ["Patient.name[0].text"],
    "diagnostics": "name[oficial].text es obligatorio (1..1) en PatientXBA…" }] }
```

| Elemento | Qué indica |
|---|---|
| `severity` | `error` bloquea; `warning` e `information` no |
| `code` | Tipo de problema (`required`, `invariant`, `code-invalid`, …) |
| `expression` | Ruta FHIRPath exacta del elemento con problemas |
| `diagnostics` | Explicación legible, útil para el log o para traducir a un mensaje del HIS |

Cuando el recurso es correcto, el resultado tiene un único `issue` de severidad `information` ("Sin observaciones").

## Modos strict y lenient (solo sandbox)

Una escritura inválida (`POST` o `PUT`) se rechaza con **`422 Unprocessable Entity`** y el `OperationOutcome` en el cuerpo. Para el laboratorio, el sandbox permite elegir el modo con el header `X-Sandbox-Validation-Mode`:

- `strict` (por defecto): rechaza con `422`.
- `lenient`: acepta el recurso y devuelve los problemas como advertencias en el header `X-Sandbox-Validation`.

En QA no existe el modo lenient: hay que enviar recursos conformes. Usalo solo para explorar.

# Federación de personas

## Las cuatro interacciones con el federador

| # | Interacción | Pedido | Uso |
|---|---|---|---|
| 1 | Búsqueda | `GET /Patient?identifier={dni}&gender={sexo}` | Habitual |
| 2 | Alta | `POST /Patient` con un `PatientXBA` | Habitual |
| 3 | Cambio de id local | `POST /Patient/$patch-identifier` | Mantenimiento |
| 4 | Corrección del SDM | `POST /Patient/$update-sdm` | Mantenimiento |

La **búsqueda** se hace solo por DNI y sexo:

```http
GET /fhir/Patient?identifier=http://renaper.gob.ar/dni|90070001&gender=female
X-Road-Client: DEV/GOB/12345/Cons-ALUMNO07
```

Sin `gender`, la respuesta es `400`. Antes de federar, el resultado es un `Bundle` con `total: 0`.

## Alta: 201 si la persona es nueva, 200 si ya existía

![Alta en el federador.](img/d1-alta.jpg)

El federador identifica a la persona por **DNI y sexo**:

- Si no existe, la crea y responde **`201 Created`**. El `id` del recurso es el nuevo `idPersonaGlobal`.
- Si existe, vincula el identificador `MR` de tu dominio y responde **`200 OK`**.
- Si tu dominio repite el mismo `POST`, responde `200` sin cambios: la operación es **idempotente**.

El header `Location` apunta a `/Patient/{idPersonaGlobal}`. Guardá ese valor en tu HIS junto al id local: lo vas a usar como `subject` de cada documento y para cada consulta. El `idPersonaGlobal` tiene el `system` `http://sihce.gob.ar/persona`.

El sandbox informa además qué pasó en el header `X-SIHCE-Federation`:

| Valor | Significado | Código |
|---|---|---|
| `created` | Persona nueva | `201` |
| `linked-existing` | La persona existía; se vinculó tu `MR` | `200` |
| `already-federated` | Tu dominio ya la había federado con ese id | `200` |

::: clave
Reintentar el alta es seguro

Como el alta es idempotente, si un `POST /Patient` termina en *timeout* podés repetirlo: el resultado es el mismo `idPersonaGlobal`.
:::

## Conflictos: cuándo el federador responde 409

Un `409 Conflict` indica que el pedido contradice lo que el federador ya sabe. En el laboratorio vas a provocar estos:

| Conflicto | Ejemplo | Cómo se resuelve |
|---|---|---|
| Datos distintos (supuesto del sandbox) | Mismo DNI y sexo con otra fecha de nacimiento | Corregir con `$update-sdm`, si el dato correcto es el nuevo |
| id local ocupado | Tu dominio ya usó `HC-1001` para otra persona | Revisar el padrón local; probablemente hay un error de admisión |
| Doble vínculo | Tu dominio ya tiene otro id local para esta persona | `$patch-identifier` (por ejemplo, tras fusionar historias) |

A diferencia de un *timeout*, **un `409` no se reintenta**: requiere una decisión humana o un proceso de corrección.

## Mantenimiento: $patch-identifier y $update-sdm

Las dos operaciones reciben un recurso `Parameters` con *slicing* cerrado.

**`$patch-identifier`** cambia el id local de la persona en el federador, con los parámetros `old-identifier`, `new-identifier` y `patient`:

```json
{ "resourceType": "Parameters",
  "parameter": [
    { "name": "old-identifier",
      "valueIdentifier": { "system": "https://curso.sihce.ar/alumno-07", "value": "HC-1001" } },
    { "name": "new-identifier",
      "valueIdentifier": { "system": "https://curso.sihce.ar/alumno-07", "value": "HC-2001" } },
    { "name": "patient", "resource": { "resourceType": "Patient" } } ] }
```

**`$update-sdm`** corrige el Set de Datos Mínimos (nombre, sexo y fecha de nacimiento) enviando el `Patient` completo en el parámetro `patient`. El DNI no se cambia por esta vía: intentarlo devuelve `422`. Conviene dispararla cuando tu HIS corrige datos filiatorios.

Los ejemplos de la guía para estas dos operaciones tienen inconsistencias, que se retoman en el cierre del curso:

- **Hallazgo 2:** el ejemplo de `$update-sdm` envía identificadores sin `type`, que no entran en ningún slice de `PatientXBA`.
- **Hallazgo 3:** en `$patch-identifier`, el perfil exige un `patient` conforme a `PatientXBA`, pero la página admite un `Patient` vacío; además, Casos de uso y Operaciones describen respuestas distintas.

## Una persona, dos dominios

El ejercicio en parejas muestra la federación en acción. Dos participantes eligen un DNI del rango de uno de ellos, y cada uno federa a esa persona desde su propio dominio, con su propio id local:

| Paso | Dominio | Pedido | Resultado |
|---|---|---|---|
| 1 | alumno-07 | `POST /Patient` con `MR` `HC-1001` y DNI `90070005` | `201`: crea la persona |
| 2 | alumno-08 | `POST /Patient` con `MR` `P-555` y el mismo DNI y sexo | `200`: vincula su `MR` |

Los dos obtienen **el mismo `idPersonaGlobal`**, y la búsqueda muestra la persona con dos identificadores `MR`, uno por dominio. Ese `idPersonaGlobal` se usa el día 3 para consultar los documentos que publique la pareja.

# Llevarlo a tu institución

La federación es simple en el protocolo, pero hay decisiones de diseño en el HIS:

- **¿En qué evento federar?** Admisión, asignación de turno, primera consulta o alta de internación. Cuanto antes se federe, antes se pueden registrar y consultar documentos; pero hace falta tener el DNI y el sexo validados.
- **¿Dónde guardar el `idPersonaGlobal`?** Junto al id local, en el padrón de pacientes. Todas las operaciones de los días 2 y 3 lo necesitan.
- **¿Qué hacer ante un `409`?** Una cola de revisión, un aviso a admisión, o un proceso de corrección de datos. Nunca un reintento automático.
- **¿Cuándo usar `$update-sdm`?** Cada vez que el HIS corrige nombre, sexo o fecha de nacimiento de una persona ya federada.

# Resumen

::: clave
Puntos clave del día 1

- SIHCE guarda punteros, no contenido: federa identidades e indexa documentos; el contenido queda en el dominio.
- `PatientXBA` separa identificadores por `type` (DNI `NI` 1..1, idDominio `MR` 1..\*) y exige `name.text` en el nombre oficial.
- Validá con `$validate` antes de enviar; un error en una escritura devuelve `422` con `OperationOutcome`.
- La búsqueda es por DNI y sexo. El alta responde `201` si crea y `200` si vincula, y es idempotente.
- Un `409` no se reintenta: requiere una decisión. `$patch-identifier` cambia el id local; `$update-sdm` corrige el SDM, pero no el DNI.
- Guardá el `idPersonaGlobal`: es el `subject` de todo lo que sigue.
:::

**Para la próxima jornada**, tené a mano tu `idPersonaGlobal` y el de la persona que compartiste con tu pareja.
