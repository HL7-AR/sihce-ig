# Sandbox SIHCE (curso avanzado)

Servidor FHIR R4 didáctico que implementa el **contrato de la Guía de Implementación SIHCE**: federación de personas, consentimiento (MCC), registro documental, consulta ITI-67 y descarga ITI-68 vía Proxy Central, con auditoría. Pensado para correr en **Google Cloud Run** y ser compartido por todos los participantes del curso.

> **Sin autorización.** Cualquier persona con la URL puede leer y escribir. Usar **solo datos sintéticos**. No es una implementación de referencia de SIHCE ni reemplaza al ambiente QA.

## Ejecución local

```bash
npm install
npm test                 # recorre el flujo completo (22 casos)
SEED=true ADMIN_TOKEN=dev npm start   # http://localhost:8080 con datos demo
```

Con Docker:

```bash
docker build -t sihce-sandbox .
docker run --rm -p 8080:8080 -e SEED=true sihce-sandbox
```

## Despliegue en Cloud Run

```bash
PROJECT_ID=mi-proyecto ./deploy.sh                    # estado en memoria
PROJECT_ID=mi-proyecto STORAGE=firestore ./deploy.sh  # estado persistido en Firestore
```

El script habilita las APIs, construye desde el código fuente (Cloud Build), despliega con `--allow-unauthenticated`, `--max-instances 1` y `--min-instances 1` (región por defecto `southamerica-east1`), fija `PUBLIC_BASE_URL` e imprime el `ADMIN_TOKEN`.

- **Una sola instancia**: el índice vive en memoria; con más instancias cada alumno vería un estado distinto. 80 requests concurrentes por instancia alcanzan para un curso de ~40 personas.
- **Costo**: `min-instances 1` mantiene una instancia encendida (sin arranques en frío y sin pérdida de estado en memoria). Con `MIN_INSTANCES=0` el costo baja, pero en memoria el estado se pierde cuando la instancia se apaga: en ese caso usar `STORAGE=firestore`.
- Si la organización de GCP restringe `allUsers` (política *Domain restricted sharing*), el despliegue público fallará: hace falta una excepción para el proyecto del curso.

Operaciones del docente:

```bash
curl -X POST -H "X-Admin-Token: $ADMIN_TOKEN" $URL/admin/seed    # persona y documentos demo
curl -X POST -H "X-Admin-Token: $ADMIN_TOKEN" $URL/admin/reset   # borra todo
```

## Configuración

| Variable | Default | Descripción |
|---|---|---|
| `PORT` | `8080` | Puerto HTTP |
| `PUBLIC_BASE_URL` | (de la request) | URL pública canónica; se usa en `Location` y en las URLs del Proxy |
| `SANDBOX_HOSTS` | — | Otros hosts del propio sandbox (separados por coma) para resolver `/dominio/...` internamente |
| `VALIDATION_MODE` | `strict` | `strict` \| `lenient` (override por request con `X-Sandbox-Validation-Mode`) |
| `REQUIRE_XROAD_CLIENT` | `false` | Simula el 401 del Canal X-BA cuando falta `X-Road-Client` |
| `STORAGE` | `memory` | `memory` \| `firestore` (write-through; colección `FIRESTORE_COLLECTION`) |
| `ADMIN_TOKEN` | — | Habilita `/admin/reset` y `/admin/seed` |
| `SEED` | `false` | Carga datos demo al iniciar (en Cloud Run requiere `PUBLIC_BASE_URL`) |
| `ALLOW_EXTERNAL_FETCH` | `true` | Permite el proxy pass a custodios externos (con protección SSRF) |
| `MAX_BINARY_BYTES` | `524288` | Tamaño máximo de un Binary en el repositorio de dominio |
| `MAX_RESOURCES` | `50000` | Capacidad total (luego `507`) |
| `RATE_LIMIT_PER_MINUTE` | `300` | Límite por IP |

## API

Base FHIR: `{origen}/fhir`. La misma API responde bajo una ruta con forma X-Road, p. ej. `{origen}/r1/DEV/GOB/005/PROV-SIHCE-QA`.

| Método | Ruta | Comportamiento |
|---|---|---|
| GET | `/Patient?identifier=&gender=` | Ambos obligatorios (`400` si falta uno). `identifier` admite DNI, id de dominio o `http://sihce.gob.ar/persona\|{id}` |
| POST | `/Patient` | Valida `PatientXBA`. Nueva persona → `201` con id = idPersonaGlobal (9 dígitos). Persona existente (DNI + sexo) → `200`, agrega el vínculo del dominio. `409` si la fecha de nacimiento difiere, si el id local ya pertenece a otra persona o si el dominio ya tiene otro id local para ella |
| POST | `/Patient/$patch-identifier` | `old-identifier` → `new-identifier`. `404` si no existe el viejo, `409` si el nuevo está en uso. El `patient` de contexto se acepta mínimo (warnings) |
| POST | `/Patient/$update-sdm` | Localiza por el id de dominio; actualiza nombre, sexo, nacimiento y fallecimiento. El DNI no cambia (`422`) |
| GET | `/Patient/{id}`, `/Patient/{id}/_history` | Lectura e historial |
| POST | `/Consent` | Valida `ConsentSIHCE`; `patient` debe existir. `201` + `Location` con `_history/1` |
| PUT | `/Consent/{id}` | Nueva versión. `If-Match` opcional (`412` si no coincide). No se puede cambiar el paciente |
| GET | `/Consent?patient.identifier=&status=`, `/Consent/{id}[/_history[/{vid}]]` | Consulta, versiones |
| GET | `/Consent/$evaluate?patient=` | **Propio del sandbox**: decisión del MCC para el contexto de la request |
| POST/PUT | `/DocumentReference` | Valida `DocumentReferenceSIHCE`; `subject` debe existir; identificador único (`409`) |
| GET | `/DocumentReference?patient.identifier=&type=&date=&status=` | ITI-67. Evalúa MCC (`403` con motivo), filtra por nivel de privacidad, URLs reescritas a `{origen}/Proxy/Binary/{id}`. Header `X-SIHCE-MCC` |
| GET | `/DocumentReference/{id}` | Lectura con MCC |
| GET | `/Proxy/Binary/{id}[?content=n]` | ITI-68 (también bajo la base FHIR). Revalida MCC y hace proxy pass: repositorio simulado o URL externa. `403`, `404`, `410` (entered-in-error), `502`, `504` |
| POST | `/{Patient\|Consent\|DocumentReference\|Composition\|Condition}/$validate` | `OperationOutcome` (`Parameters/$validate?profile=` para las operaciones) |
| GET | `/AuditEvent?patient=\|entity=\|agent=&subtype=&outcome=&_count=` | Auditoría de federación, consentimiento, registro, ITI-67 e ITI-68 |
| GET | `/StructureDefinition`, `/ValueSet`, `/CodeSystem`, `/NamingSystem` | Artefactos de la guía (copiados de `fsh-generated/resources`) |
| GET | `/metadata` | CapabilityStatement |

### Repositorio simulado del dominio (custodio)

`{origen}/dominio/{slug}/` — `slug`: minúsculas, dígitos y guiones (p. ej. `alumno-07`).

| Método | Ruta | |
|---|---|---|
| POST | `/Binary` | PDF/XML crudo (`Content-Type`) o recurso `Binary` JSON. `201` + `Location` |
| GET | `/Binary/{id}` | Bytes; con `Accept: application/fhir+json`, el `Binary` |
| POST / PUT / GET | `/Composition[/{id}]` | Valida `CompositionEpicrisisSIHCE`; header `X-Sandbox-Epicrisis-Level` |
| POST / PUT / GET | `/Condition[/{id}]` | Valida `ConditionEpicrisisSIHCE` |
| GET | `/` | Índice del repositorio |

### Contexto del solicitante

| Header | Uso |
|---|---|
| `X-Road-Client` | Subsistema consumidor; se registra en `AuditEvent` (filtrable con `agent=`) |
| `X-SIHCE-Organization: {sistema}\|{valor}` | Hospital solicitante para el MCC (etapas 2–3) |
| `Authorization: Bearer <jwt>` | Alternativa: claims `organization_domain` + `organization_identifier` (+ `intent_reason`). **No se verifica la firma** |
| `X-Sandbox-Validation-Mode` | `strict` \| `lenient` |

### Reglas del MCC

1. Vale el Consent `active` **más reciente** del paciente; sin ninguno → deny.
2. `provision.type = deny` → deny (opt-out anula todo).
3. Sin `provision.provision` → etapa 1, permit con nivel `normal` para cualquier solicitante.
4. Con `provision.provision` → el hospital solicitante debe coincidir con un `actor` (system + value); sin hospital informado → deny.
5. Nivel: `confidential` si el `securityLabel` de esa autorización lo dice; si no, `normal` (etapa 2 o 3 normal).
6. Documento confidential = `securityLabel` `v3-Confidentiality` `R`/`V` o `privacy-level#confidential`; con nivel `normal` se oculta en ITI-67 y da `403` en ITI-68.

Los puntos 3, 5 y 6 son **supuestos del sandbox** donde la guía no define el comportamiento (ver syllabus, secciones 7 y 8).

## Seguridad del servicio público

- Sin autorización por diseño; mitigaciones de abuso: límite por IP, tamaño de cuerpos, capacidad total, `/admin` con token.
- **SSRF**: el proxy pass externo valida cada IP resuelta al conectar (bloquea loopback, redes privadas, link-local incluido el metadata server de GCP, CGNAT, multicast), no sigue redirects, timeout y tope de 10 MB.
- Los logs registran método, ruta, estado, latencia e IP; nunca los cuerpos.

## Estructura

```
src/
  server.js          app Express, montajes (/fhir, /r1/..., /Proxy, /dominio, /admin)
  config.js          variables de entorno
  store.js           almacén versionado (memoria + Firestore opcional)
  fhir.js            utilidades FHIR (OperationOutcome, Bundles, tokens)
  context.js         contexto del solicitante (X-Road-Client, hospital, JWT)
  patients.js        índice maestro de personas
  mcc.js             Motor Central de Consentimientos
  audit.js           AuditEvent
  safefetch.js       GET saliente con protección SSRF
  seed.js            datos demo
  validation/        validadores derivados de los perfiles (PatientXBA, ConsentSIHCE, ...)
  routes/            patient, consent, documents, proxy, domain, misc
conformance/         StructureDefinition/ValueSet/CodeSystem/NamingSystem de la guía
public/index.html    página de inicio
requests/            flujo-completo.http + PDF de ejemplo
test/flow.test.js    flujo completo (node:test)
```

Para actualizar los artefactos tras un nuevo build de la guía:

```bash
cp ../../fsh-generated/resources/{StructureDefinition,ValueSet,CodeSystem,NamingSystem}-*.json conformance/
```

Los validadores de `src/validation/` están escritos a mano a partir de los FSH; si cambian los perfiles, hay que actualizarlos y correr `npm test`.
