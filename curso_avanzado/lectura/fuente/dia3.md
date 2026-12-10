# Introducción

Este material acompaña la tercera y última jornada del curso avanzado de la Guía de Implementación FHIR del SIHCE. Cierra el flujo con la consulta y la descarga de documentos de otro dominio, la auditoría de los accesos, y el camino del sandbox al ambiente QA. Al final se incluye, como anexo, la guía del laboratorio y del desafío final.

## Qué vas a poder hacer al terminar esta jornada

- Consultar (ITI-67) y descargar (ITI-68) documentos a través del Proxy Central, informando el hospital que consulta.
- Interpretar cada error de la consulta y decidir qué debe hacer el visor de tu HIS.
- Consultar la auditoría y responder "¿quién vio la historia clínica de esta persona?".
- Saber qué necesita tu institución para pasar del sandbox a QA, y automatizar el flujo completo en un script propio.

## Los últimos tres pasos del flujo

Con la persona federada (día 1), el documento registrado y el consentimiento vigente (día 2), quedan **consultar, descargar y auditar**. Tres ideas atraviesan la jornada:

- Si el MCC deniega, la respuesta es **`403`**, tanto en la consulta como en la descarga.
- La única URL que ve el consumidor es la del **Proxy**; nunca la del custodio.
- Cada decisión, permitida o denegada, queda registrada en un **`AuditEvent`**, con `outcome` `0` (éxito) o `4` (denegado).

# Consulta y descarga

## Quién habla con quién

La consulta y la descarga siguen el perfil IHE **MHD** (*Mobile access to Health Documents*), con dos transacciones:

![ITI-67 e ITI-68 en el SIHCE.](img/d3-iti.jpg)

**ITI-67 · Find Document References.** El consumidor busca los `DocumentReference` de la persona. SIHCE consulta al MCC con el contexto del hospital que pregunta, filtra los documentos según el nivel de privacidad autorizado y reescribe cada `attachment.url` para que apunte al Proxy (`{sandbox}/Proxy/Binary/{id}`).

**ITI-68 · Retrieve Document.** El consumidor pide el documento al Proxy. El Proxy **vuelve a consultar al MCC** (el consentimiento pudo cambiar desde la búsqueda), trae el contenido desde el custodio y lo devuelve. La URL real del custodio nunca sale de SIHCE.

## Buscar documentos de la persona

```http
GET /fhir/DocumentReference
      ?patient.identifier=http://sihce.gob.ar/persona|{pid}
      &type=http://loinc.org|18842-5
      &status=current
Accept: application/fhir+json
X-Road-Client: DEV/GOB/12345/Cons-ALUMNO07
X-SIHCE-Organization: https://curso.sihce.ar/alumno-08/Organization|hosp-central
```

Respuesta (fragmento):

```http
HTTP/1.1 200 OK
X-SIHCE-MCC: permit; stage=2; level=normal

"attachment": { "url": "{sandbox}/Proxy/Binary/doc-…",
                "contentType": "application/pdf" }
```

- La búsqueda identifica a la persona por su `idPersonaGlobal`, con el `system` `http://sihce.gob.ar/persona`. Las respuestas de federación de QA no incluyen ese identificador en el `Patient`, así que la guía da por supuesto algo que el ambiente no muestra: es el **hallazgo 6**.
- Con nivel `normal`, los documentos confidenciales **se filtran en silencio**: no aparecen en el resultado, y no es un error.

La descarga es un `GET` simple a la URL que devolvió la búsqueda:

```http
GET {sandbox}/Proxy/Binary/{id}
Accept: application/pdf
X-Road-Client: DEV/GOB/12345/Cons-ALUMNO07
X-SIHCE-Organization: https://curso.sihce.ar/alumno-08/Organization|hosp-central
```

## ¿Quién pide? El hospital solicitante

Para aplicar las etapas 2 y 3, el MCC necesita saber qué hospital consulta. En el sandbox hay dos formas de declararlo:

| Forma | Cómo | Uso |
|---|---|---|
| Header | `X-SIHCE-Organization: {dominio}/Organization|hosp-central` | La más simple, para el laboratorio |
| JWT | `Authorization: Bearer …` con los claims `organization_domain`, `organization_identifier` e `intent_reason` | Extra; el sandbox no verifica la firma |

Para el JWT, el *payload* es:

```json
{ "organization_domain": "https://curso.sihce.ar/alumno-07",
  "organization_identifier": "hosp-central",
  "intent_reason": "Tratamiento" }
```

armado como `base64url(header).base64url(payload).` (con la firma vacía).

Si el consentimiento restringe por hospital y no se informa ninguno, el MCC deniega. **En QA el contexto no lo da un header libre**: lo aportan el Canal X-BA y las credenciales del dominio.

## Qué responde el SIHCE y qué hace tu visor

| Código | Cuándo | Qué hace el visor |
|---|---|---|
| `401` | Falta `X-Road-Client` (si el canal lo exige) | Error de configuración: alertar a sistemas |
| `403` | El MCC deniega: sin `Consent`, opt-out, hospital no autorizado o nivel insuficiente | Mensaje neutro: "sin autorización del paciente" |
| `404` | `DocumentReference` o `Binary` inexistente | Documento no disponible |
| `410` | Documento `entered-in-error` | Quitarlo de la lista; no reintentar |
| `502` | El custodio respondió con error | Reintentar más tarde; avisar al dominio |
| `504` | El custodio no respondió a tiempo | Reintentar con espera creciente (*backoff*) |

::: clave
El 403 tiene cuatro causas, y el visor no debe revelar cuál

Sin consentimiento, opt-out, hospital no autorizado o nivel insuficiente: para quien consulta, todas son "sin autorización del paciente". Revelar la causa (por ejemplo, que existe un documento confidencial) filtra información. La causa sí se registra en el log y en la auditoría.
:::

# Auditoría

## AuditEvent: ¿quién vio mi historia clínica?

Cada operación genera un `AuditEvent`: la federación, el registro de documentos, los cambios de consentimiento, cada consulta (ITI-67) y cada descarga (ITI-68).

| Dato | Dónde | Ejemplo |
|---|---|---|
| Qué | `subtype` | `ITI-67`, `ITI-68`, `patient-federate`, `doc-register`, `consent-create`, `consent-update` |
| Quién | `agent` | El `X-Road-Client` y el hospital solicitante |
| Cuándo | `recorded` | Fecha y hora del evento |
| Resultado | `outcome` | `0` éxito · `4` denegado |
| Motivo | `outcomeDesc` | La decisión del MCC, con etapa y nivel |

En el sandbox, la auditoría se consulta por paciente, por documento (`entity`) o por cliente (`agent`):

```http
GET /fhir/AuditEvent?patient=Patient/{pid}&subtype=ITI-68
```

En producción, esa consulta es una función del SIHCE para el paciente y para los auditores, y responde la pregunta que da título a esta sección.

# Del sandbox a QA

## El Canal X-BA

Para conectarse al SIHCE real, cada institución necesita:

| Requisito | Para qué |
|---|---|
| Servidor de seguridad X-BA propio | Intermedia todo el tráfico de la institución con el SIHCE |
| Certificados de la PKI del GCBA | Autenticación y firma |
| Subsistema consumidor registrado y habilitado | Autoriza a la institución a usar cada servicio del SIHCE |
| Headers del ambiente | `X-Road-Client`, `client_id` y `client_secret`, siempre desde la configuración, nunca escritos en el código |

Las llamadas usan una URL base con forma X-Road. El sandbox expone una base con la misma forma, para practicar esa configuración:

```text
# QA (según habilitación)
https://x-road-hml-provider.gcba.gob.ar/r1/DEV/GOB/005/PROV-SIHCE-QA

# Sandbox, misma forma
{sandbox}/r1/DEV/GOB/005/PROV-SIHCE-QA
```

## El sandbox reproduce el contrato, no la infraestructura

![Sandbox del curso frente al ambiente QA.](img/d3-sandbox-qa.jpg)

Lo que funciona en el sandbox debería funcionar en QA en cuanto al **contrato**: recursos, operaciones y códigos HTTP. Pero hay que sumar lo que el sandbox no tiene:

| Aspecto | Sandbox del curso | SIHCE QA / producción |
|---|---|---|
| Autenticación | Ninguna; contexto por headers o JWT sin verificar | Canal X-BA (certificados, subsistemas) + credenciales del dominio |
| Validación | Validador propio; `strict` / `lenient` | Según el despliegue del proveedor; sin `lenient` |
| Federación | Identidad por DNI + sexo | Validación de identidad según el federador |
| Custodio | Repositorio simulado `/dominio/{slug}` | Servidor del dominio, detrás de X-BA |
| Extras didácticos | `$evaluate`, `X-SIHCE-MCC`, `X-Sandbox-*`, `AuditEvent` consultable | No existen |
| Datos | Solo sintéticos; reiniciable | Datos reales bajo normativa |

**Supuestos del sandbox** donde la guía no define el comportamiento: fecha de nacimiento distinta para el mismo DNI y sexo → `409`; la etapa 1 otorga nivel `normal`; un documento es confidencial con `v3-Confidentiality` `R`/`V` o `privacy-level#confidential`; identificador de documento duplicado → `409`.

# Desafío final

## Tu script: el flujo completo, sin intervención manual

El desafío es un script propio (en tu lenguaje, o una colección Postman con tests y variables encadenadas) que ejecute el flujo completo con un **paciente nuevo** (`90NN0003` o siguiente):

| Paso | Operación | Resultado esperado |
|---|---|---|
| 1 | Buscar por DNI + sexo y federar | `201` (o `200` si se repite); guardar el `idPersonaGlobal` |
| 2 | Publicar el PDF en el repositorio del dominio | `201` + `Location` |
| 3 | Registrar el `DocumentReference` | `201` |
| 4 | Consultar sin consentimiento | `403` |
| 5 | Registrar `Consent` etapa 1, consultar y descargar vía Proxy | `200` y `200` |
| 6 | Opt-out y volver a descargar | `403` |
| 7 | Resumir los `AuditEvent` del paciente | ITI-67 e ITI-68 con `outcome` `0` y `4` |

**Requisitos:**

- **Configurable:** URL base y headers desde la configuración. Se corre contra la base con forma X-Road del sandbox; el Proxy se usa con la URL que devuelve la búsqueda.
- **Re-ejecutable:** la federación repetida devuelve `200`, pero el `identifier` del documento tiene que ser único en cada corrida (por ejemplo, con un *timestamp*); si no, la respuesta es `409`.
- **Verificable:** el script termina con un código de salida distinto de 0 si algún paso no da lo esperado.
- **Privado:** logs sin DNI ni nombres; solo ids, operación y código HTTP.

## Qué se verifica

- La persona está federada: `GET /fhir/Patient?identifier=http://renaper.gob.ar/dni|90NN0003&gender=…`.
- El `Consent` tiene al menos dos versiones (de `permit` a `deny`): `GET /fhir/Consent?patient=Patient/{pid}`.
- La auditoría muestra ITI-67 e ITI-68 con éxito y con denegación: `GET /fhir/AuditEvent?patient=Patient/{pid}`.

La aprobación del curso combina la asistencia a las tres jornadas, los laboratorios núcleo y el desafío final corriendo de punta a punta.

# Puntos de la guía para mejorar

Durante las tres jornadas aparecieron seis puntos donde la guía puede mejorar. Si los encontraste en tu implementación, conviene reportarlos al equipo de la guía con ejemplos concretos.

| # | Hallazgo | Día |
|---|---|---|
| 1 | El ejemplo de `POST /Patient` en *Operaciones — Persona* omite `name.text`, obligatorio (1..1) en el slice oficial de `PatientXBA`. | 1 |
| 2 | El ejemplo de `$update-sdm` envía identificadores sin `type`: no entran en ningún slice de `PatientXBA`. | 1 |
| 3 | `$patch-identifier`: el perfil exige un `patient` conforme a `PatientXBA`, pero la página admite un `Patient` vacío; además, Casos de uso y Operaciones describen respuestas distintas. | 1 |
| 4 | El ejemplo de Consent etapa 1 usa `consent-category#healthcare`; el perfil fija LOINC `59284-0`. | 2 |
| 5 | No se define qué nivel de privacidad otorga el opt-in general frente a documentos confidenciales, ni con qué sistema de códigos se marca un documento como confidencial. | 2–3 |
| 6 | La búsqueda por `patient.identifier=http://sihce.gob.ar/persona|…` supone ese identificador en `Patient`, pero las respuestas de federación de QA no lo incluyen. | 3 |

# Checklist de adhesión a QA

Lo que tu institución necesita tener listo antes de pedir el pase a QA:

- [ ] Servidor de seguridad X-BA propio y certificados de autenticación y firma (PKI GCBA).
- [ ] Subsistema consumidor registrado y habilitado en los servicios del SIHCE.
- [ ] NamingSystems del dominio: ids de paciente, `{uri}/Organization` y `{uri}/documento`.
- [ ] Servidor del custodio accesible desde el SIHCE vía X-BA, para ITI-68.
- [ ] Proceso de captura y revocación del consentimiento.
- [ ] Monitoreo de errores 4xx/5xx y logs sin datos personales.

# Resumen

::: clave
Puntos clave del día 3

- ITI-67 busca por `idPersonaGlobal`; SIHCE consulta al MCC, filtra por nivel y reescribe las URLs al Proxy.
- ITI-68 descarga vía Proxy, que vuelve a consultar al MCC; la URL del custodio nunca sale del SIHCE.
- El MCC necesita el hospital solicitante para las etapas 2 y 3; en QA lo aportan el canal y las credenciales.
- El `403` tiene cuatro causas y el visor no revela cuál; `410`, `502` y `504` piden acciones distintas.
- Cada acceso queda en un `AuditEvent` con `outcome` `0` o `4`.
- El sandbox reproduce el contrato, no la infraestructura: para QA hacen falta X-BA, PKI, subsistema y datos bajo normativa.
:::

El sandbox sigue disponible para practicar. El próximo paso es el checklist de adhesión y la solicitud de pase a QA.
