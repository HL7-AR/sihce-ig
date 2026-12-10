# Introducción

Este material acompaña la segunda jornada del curso avanzado de la Guía de Implementación FHIR del SIHCE. Trata dos temas que se encadenan: cómo un dominio pone a disposición un documento clínico, y cómo el consentimiento de la persona controla quién puede verlo. Al final se incluye, como anexo, la guía del laboratorio del día.

Para seguirlo necesitás la persona que federaste el día 1: su `idPersonaGlobal` (en los ejemplos, `{pid}`) es el sujeto de todo lo que se registra hoy.

## Qué vas a poder hacer al terminar esta jornada

- Explicar los tres niveles de estructuración de la epicrisis y qué puede producir tu HIS hoy.
- Publicar un documento en el repositorio del dominio y registrarlo en SIHCE con `DocumentReferenceSIHCE`.
- Reconocer y evitar los rechazos más comunes del registro documental.
- Registrar y versionar un consentimiento en sus tres etapas, y predecir la decisión del MCC.

## Dónde estamos en el flujo

| Paso | Estado |
|---|---|
| Federar | Hecho el día 1: tenés el `idPersonaGlobal` |
| **Publicar** | Hoy: la epicrisis en el repositorio de tu dominio |
| **Registrar** | Hoy: un `DocumentReference` en SIHCE con la URL del contenido |
| **Consentir** | Hoy: un `Consent` por persona, versionado en el tiempo |
| Consultar, descargar, auditar | Día 3 |

Las dependencias son estrictas: sin `idPersonaGlobal` no se puede registrar el documento, porque su `subject` es la persona federada; y sin `Consent`, el MCC deniega cualquier consulta.

# La epicrisis

## Tres niveles: cada dominio empieza donde puede

La epicrisis (resumen de alta de una internación) es el documento que se intercambia en esta versión de la guía. Siempre se identifica con el mismo tipo LOINC, **`18842-5` (Discharge summary)**, pero puede tener tres grados de estructuración:

| Nivel | Qué es | Recurso | Ejemplo de contenido |
|---|---|---|---|
| 1 · Documento | El PDF o XML que el HIS ya genera | `Binary` | El PDF que hoy se imprime al alta |
| 2 · Estructura | Secciones con código LOINC y narrativa | `CompositionEpicrisisSIHCE` | Motivo de internación (`46241-6`), Diagnóstico de alta (`78375-3`), Medicación de alta (`75311-1`) |
| 3 · Codificación | El motivo de internación codificado | `Condition` con CIE-10 | `J18.9` Neumonía, no especificada, referenciado desde la sección `46241-6` |

Los niveles **se suman**: un nivel 3 sigue siendo un documento de tipo `18842-5`, con su `DocumentReference`. Así, cada dominio puede empezar por el nivel 1, que cualquier HIS puede producir hoy, e ir agregando estructura. En el laboratorio se trabaja el nivel 1; los niveles 2 y 3 quedan como ejercicio extra, y el sandbox informa el nivel detectado en el header `X-Sandbox-Epicrisis-Level`.

## Dos pasos: publicar en el dominio, registrar en SIHCE

![Publicar el contenido en el dominio y registrar los metadatos en SIHCE.](img/d2-publicar-registrar.jpg)

Fiel al principio de "punteros, no contenido", registrar un documento lleva dos pasos.

**Paso 1 · Publicar.** El dominio publica el contenido en su propio repositorio. En el sandbox, ese repositorio está simulado en `{sandbox}/dominio/alumno-NN/`:

```http
POST {sandbox}/dominio/alumno-07/Binary
Content-Type: application/pdf

< epicrisis-ejemplo.pdf

HTTP/1.1 201 Created
Location: {sandbox}/dominio/alumno-07/Binary/…
```

La `Location` de la respuesta es la URL real del contenido en el custodio.

**Paso 2 · Registrar.** El dominio registra los metadatos en SIHCE con un `DocumentReference` cuyo `content.attachment.url` es esa URL:

```json
{
  "resourceType": "DocumentReference",
  "meta": { "profile": ["http://sihce.gob.ar/StructureDefinition/DocumentReferenceSIHCE"] },
  "status": "current",
  "type": { "coding": [{ "system": "http://loinc.org", "code": "18842-5",
                         "display": "Discharge summary" }] },
  "subject": { "reference": "Patient/{pid}" },
  "identifier": [{ "system": "https://curso.sihce.ar/alumno-07/documento",
                   "value": "EP-2026-0001" }],
  "date": "2026-12-05T10:00:00-03:00",
  "custodian": { "identifier": { "system": "https://curso.sihce.ar/alumno-07",
                                 "value": "alumno-07" },
                 "display": "Hospital alumno 07" },
  "content": [{ "attachment": { "url": "{sandbox}/dominio/alumno-07/Binary/…",
                                "contentType": "application/pdf",
                                "title": "Epicrisis EP-2026-0001" } }]
}
```

SIHCE nunca recibe el PDF. Y la URL que se registra es la del **custodio**, no la del Proxy: es SIHCE quien la reescribe al responder una consulta, como se ve el día 3.

## DocumentReferenceSIHCE: qué completa el dominio

| Elemento | Valor | Nota |
|---|---|---|
| `identifier` | `{dominio}/documento` \| `EP-2026-0001` | Único por documento; un duplicado devuelve `409` |
| `status` | `current` | Después puede pasar a `superseded` o `entered-in-error` |
| `type` | `http://loinc.org` \| `18842-5` | Único tipo admitido en esta versión |
| `subject` | `Patient/{idPersonaGlobal}` | Nunca el id local del dominio |
| `date` | `2026-12-05T10:00:00-03:00` | Es un `instant` en R4: fecha, hora y zona |
| `custodian` | Organization identificada por el dominio | Quién guarda el contenido |
| `content.attachment` | `url` + `contentType` | `application/pdf`, XML o `application/fhir+json` |

## Qué no hacer al registrar un documento

| Error | Por qué | Respuesta |
|---|---|---|
| Contenido embebido en `attachment.data` | El contenido clínico permanece en el dominio | `422` |
| `subject` con el id local (`Patient/HC-2001`) | Debe ser la persona federada | `422` |
| `date` sin hora o sin zona (`2026-12-05`) | `DocumentReference.date` es `instant` en R4 | `422` |
| `type` distinto de `18842-5` | Fuera del alcance de esta versión | `422` |
| El mismo `identifier` dos veces | Cada documento tiene un id único en su dominio | `409` |

En todos los casos el `OperationOutcome` explica el motivo, con la `expression` del elemento.

::: clave
Para corregir un documento no se reutiliza su identifier

Se registra un documento nuevo, con otro `identifier`, que declara con `relatesTo.replaces` que reemplaza al anterior; y el anterior pasa a `superseded`.
:::

## securityLabel y estados del documento

**Privacidad.** Con `securityLabel` se marca un documento como confidencial; por ejemplo, uno de salud mental. Un documento confidencial solo es visible con un consentimiento de etapa 3 que lo autorice. La guía todavía no define con qué sistema de códigos se marca (**hallazgo 5**), así que el sandbox acepta dos variantes:

```json
"securityLabel": [{ "coding": [{
  "system": "http://terminology.hl7.org/CodeSystem/v3-Confidentiality", "code": "R" }] }]
```

o `V` en el mismo sistema, o `http://sihce.gob.ar/CodeSystem/privacy-level#confidential`.

**Ciclo de vida.**

| Transición | Cuándo | Efecto |
|---|---|---|
| `current` → `superseded` | Otro documento lo reemplaza (`relatesTo.replaces` + `PUT` del anterior) | Deja de aparecer en las búsquedas de documentos vigentes |
| `current` → `entered-in-error` | Se registró por error | El Proxy responde `410 Gone` al intentar descargarlo |

Estos dos casos se practican como ejercicio extra.

# Consentimiento y MCC

La regla general es simple: **sin consentimiento no hay acceso**. El Motor Central de Consentimientos (MCC) evalúa el consentimiento de la persona en cada consulta y en cada descarga.

## Cómo decide el MCC

![La decisión del MCC, paso a paso.](img/d2-mcc.jpg)

El MCC toma el `Consent` activo más reciente de la persona y decide en cascada (así lo implementa el sandbox):

1. Si no hay `Consent` activo → **deniega**.
2. Si `provision.type` es `deny` → **deniega** (opt-out).
3. Si no hay provisiones anidadas → **permite**, etapa 1, nivel `normal`.
4. Si hay provisiones anidadas, el hospital que consulta tiene que estar entre los actores; si no lo está, o si no se informa ningún hospital → **deniega**.
5. Si la provisión que autoriza al hospital incluye `securityLabel` confidencial → nivel `confidential`; si no, `normal`.

El resultado es permitir o denegar, más la etapa y el nivel. Con nivel `normal` solo se ven los documentos sin marca de confidencialidad. El sandbox muestra la decisión en el header `X-SIHCE-MCC` de la búsqueda (por ejemplo, `permit; stage=2; level=normal`) y ofrece `GET /fhir/Consent/$evaluate?patient=Patient/{pid}` para consultarla directamente; ninguno de los dos existe en QA.

## Tres etapas de consentimiento, y el opt-out

![Etapas del consentimiento.](img/d2-etapas.jpg)

| Etapa | Cómo se expresa | Efecto |
|---|---|---|
| 1 · Opt-in general | `provision.type = permit`, sin provisiones anidadas | Cualquier hospital ve los documentos de nivel normal |
| 2 · Por hospital | Provisiones anidadas con actores de rol `IRCP` | Solo los hospitales autorizados; sin hospital informado, deniega |
| 3 · Hospital + nivel | Además, `securityLabel` en la provisión anidada | Habilita los documentos confidenciales para esos hospitales |
| Opt-out | `provision.type = deny` | Anula todo acceso, en cualquier etapa |

Que la etapa 1 otorgue nivel `normal` es un supuesto del sandbox: la guía no define qué nivel otorga el opt-in general (también **hallazgo 5**).

Hay **un único `Consent` por persona**. Cada cambio es una nueva versión del mismo recurso, y el MCC evalúa siempre la vigente.

## ConsentSIHCE: valores fijos y provisión por hospital

```json
{
  "resourceType": "Consent",
  "meta": { "profile": ["http://sihce.gob.ar/StructureDefinition/ConsentSIHCE"] },
  "status": "active",
  "scope": { "coding": [{ "system": "http://terminology.hl7.org/CodeSystem/consentscope",
                          "code": "patient-privacy" }] },
  "category": [{ "coding": [{ "system": "http://loinc.org", "code": "59284-0",
                              "display": "Consent Document" }] }],
  "patient": { "reference": "Patient/{pid}" },
  "dateTime": "2026-12-06",
  "provision": {
    "type": "permit",
    "provision": [{
      "actor": [{
        "role": { "coding": [{
          "system": "http://terminology.hl7.org/CodeSystem/v3-ParticipationType",
          "code": "IRCP" }] },
        "reference": { "type": "Organization",
          "identifier": { "system": "https://curso.sihce.ar/alumno-07/Organization",
                          "value": "hosp-central" } } }],
      "securityLabel": [{ "system": "http://sihce.gob.ar/CodeSystem/privacy-level",
                          "code": "confidential" }]
    }]
  }
}
```

- **Valores fijos:** `status` `active`, `scope` `patient-privacy` y `category` LOINC `59284-0`. El ejemplo de etapa 1 de la guía usa `consent-category#healthcare`, que no respeta el perfil: es el **hallazgo 4**.
- **Actor:** la `Organization` del hospital, identificada por el `system` de organizaciones de su dominio (`{dominio}/Organization`) y su id local.
- **Nivel:** se expresa con `securityLabel` dentro de la misma provisión anidada.

## Un Consent, muchas versiones

El consentimiento evoluciona: la primera vez se crea con `POST /fhir/Consent`, y cada cambio posterior es un `PUT /fhir/Consent/{id}` sobre el mismo recurso.

| Versión | Operación | Contenido |
|---|---|---|
| 1 | `POST` | `permit` (etapa 1) |
| 2 | `PUT` | `permit` + `hosp-central` (etapa 2) |
| 3 | `PUT` | + `confidential` (etapa 3) |
| 4 | `PUT` | `deny` (opt-out) |

El historial permite reconstruir qué estaba vigente en cada momento, algo clave para la auditoría:

```http
GET /fhir/Consent/{id}/_history
GET /fhir/Consent/{id}/_history/2
PUT /fhir/Consent/{id}        If-Match: W/"3"   → 412 si la versión vigente es otra
```

El header `If-Match` protege de cambios concurrentes: si otro sistema actualizó el consentimiento mientras tanto, la respuesta es `412 Precondition Failed` en lugar de pisar el cambio.

## Predecí antes de consultar

El laboratorio de consentimiento se basa en la predicción: antes de cada consulta, anotá qué va a decidir el MCC, con qué nivel y cuántos documentos vas a ver; después verificalo. Con dos documentos registrados (uno normal y uno confidencial), los resultados esperados son:

| Versión | provision | Hospital solicitante | Decisión | Documentos visibles |
|---|---|---|---|---|
| 1 | `permit` | — | permit, etapa 1, normal | 1 (el normal) |
| 2 | `permit` + `hosp-central` | — | deny | — (`403`) |
| 2 | `permit` + `hosp-central` | `hosp-central` | permit, etapa 2, normal | 1 |
| 3 | … + `confidential` | `hosp-central` | permit, etapa 3, confidential | 2 |
| 4 | `deny` | `hosp-central` | deny | — (`403`) |

Si tu predicción no coincidió con el resultado, ahí hay algo del modelo para revisar: es la parte más valiosa del ejercicio.

# Llevarlo a tu institución

- **¿Qué nivel de epicrisis puede producir hoy tu HIS?** ¿Qué secciones ya están estructuradas? ¿Hay codificación CIE-10 del motivo de internación?
- **¿Dónde se captura el consentimiento?** En admisión, en un portal del paciente, en el consultorio. ¿Y la revocación? Cada cambio tiene que llegar al SIHCE como una nueva versión.
- **¿Quién decide que un documento es confidencial?** El servicio que lo produce, el tipo de documento o el pedido del paciente. La regla tiene que estar definida antes de registrar.

# Resumen

::: clave
Puntos clave del día 2

- La epicrisis es siempre LOINC `18842-5`; los niveles 1 (PDF), 2 (Composition) y 3 (Condition CIE-10) se suman.
- Registrar es publicar en el dominio y registrar en SIHCE la URL del custodio. Nunca `attachment.data`.
- `subject` = `Patient/{idPersonaGlobal}`, `date` con hora y zona, `identifier` único: los errores típicos son `422` y `409`.
- Sin `Consent` no hay acceso. Etapa 1 general, etapa 2 por hospital, etapa 3 con nivel; el opt-out anula todo.
- Un `Consent` por persona, versionado con `PUT`; el MCC evalúa siempre la versión vigente.
:::

**Para la próxima jornada**, dejá el `Consent` de tu paciente en una versión que permita el acceso, o que autorice al hospital de tu pareja, para poder hacer la consulta cruzada.
