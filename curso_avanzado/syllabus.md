# Curso avanzado: implementación de la Guía FHIR SIHCE
### De la federación de personas a la consulta de documentos clínicos

| | |
|---|---|
| **Destinatarios** | Desarrolladores/as de sistemas de historia clínica, integradores/as y arquitectos/as de los dominios que se conectan al SIHCE (público, seguridad social y privado) |
| **Modalidad** | Intensivo: **3 jornadas de 3 h** (9 h) + preparación previa de ~30 min |
| **Guía de referencia** | [Guía de Implementación SIHCE — FHIR R4](https://hl7-ar.github.io/sihce-ig/en/) (v2.2.x) |
| **Entorno práctico** | Sandbox SIHCE del curso (Cloud Run, sin autorización, datos sintéticos) — ver [sandbox/README.md](sandbox/README.md) |
| **Resultado** | Cada participante recorre el **flujo completo** contra el sandbox y lo automatiza en un script propio |

---

## 1. Propósito

Que cada participante salga sabiendo implementar, en el sistema de su institución, el flujo de interoperabilidad SIHCE de punta a punta:

```
federar persona ──► publicar documento en el dominio ──► registrar DocumentReference
      │                                                            │
      └──► registrar consentimiento (MCC) ──► consultar ITI-67 ──► descargar ITI-68 vía Proxy ──► auditar
```

El curso es **avanzado e intensivo**: no enseña FHIR desde cero. Las exposiciones son breves y la mayor parte del tiempo se trabaja contra el sandbox.

## 2. Requisitos de ingreso

- HTTP/REST, JSON y un lenguaje de backend (Java, C#, TypeScript/Node, Python, Go…).
- FHIR R4 básico: recursos, referencias, búsquedas, `Bundle`, `OperationOutcome`.
- **Preparación previa obligatoria (~30 min)**: ver [dia-0-preparacion.md](labs/dia-0-preparacion.md). Sin ella no se llega con los tiempos del día 1.

## 3. Objetivos de aprendizaje

Al terminar, el/la participante será capaz de:

1. **Ubicar** cada operación en la arquitectura SIHCE (dominio, Canal X-BA, SIHCE Core, MCC, Proxy Central).
2. **Producir** recursos que conformen los perfiles de la guía e **interpretar** un `OperationOutcome`.
3. **Federar** personas con `PatientXBA` y mantener el vínculo dominio–persona.
4. **Publicar** una epicrisis en el dominio y **registrarla** con `DocumentReferenceSIHCE`.
5. **Registrar** consentimientos en sus tres etapas y **predecir** la decisión del MCC.
6. **Consultar** (ITI-67) y **descargar** (ITI-68) documentos de otro dominio, manejando los errores, y **auditar** los accesos.

## 4. Metodología y convenciones

Cada jornada alterna bloques cortos de exposición con demo en vivo y laboratorio guiado. Las guías de laboratorio ([`labs/`](labs/)) separan los pasos **núcleo** (todos los hacen en clase) de los **extra** (para quien termina antes o para después del curso).

Se usa la herramienta que cada uno prefiera: VS Code + REST Client ([`flujo-completo.http`](sandbox/requests/flujo-completo.http)) o Postman ([`postman/`](postman/)). Los ejercicios en parejas simulan dos dominios distintos.

| Elemento | Valor para el/la participante NN |
|---|---|
| URI del dominio (system de `idDominio`) | `https://curso.sihce.ar/alumno-NN` |
| Repositorio simulado del dominio | `{sandbox}/dominio/alumno-NN/` |
| Hospitales del dominio | `https://curso.sihce.ar/alumno-NN/Organization` \| `{id-local}` |
| DNI sintéticos | `90NN0001` … `90NN9999` |
| `X-Road-Client` | `DEV/GOB/12345/Cons-ALUMNONN` |

---

## 5. Programa

### Día 1 · Arquitectura, perfiles y federación de personas

| Horario | Bloque | Contenido |
|---|---|---|
| 0:00 – 0:35 | Exposición | Ley 5669 y federación jerárquica de dominios (el nivel integrado guarda punteros, no contenido). Actores: dominio, Canal X-BA, SIHCE Core, MCC, Proxy Central. Cómo leer la guía: Operaciones, Casos de Uso, Artefactos; madurez FMM. NamingSystems |
| 0:35 – 1:00 | Exposición + demo | `PatientXBA`: slicing de `identifier` (DNI `NI` 1..1, `idDominio` `MR` 1..\*) y de `name`; valores fijos y bindings. `$validate` y `OperationOutcome`. Modos `strict` / `lenient` |
| 1:00 – 1:10 | Pausa | |
| 1:10 – 1:30 | Exposición | Federación: búsqueda solo por DNI + sexo, alta con `idPersonaGlobal`, `201` vs `200`, idempotencia, conflictos `409`, `$patch-identifier`, `$update-sdm` |
| 1:30 – 2:45 | Laboratorio | [Día 1](labs/dia-1-federacion.md): validar y corregir el ejemplo de la guía, federar, reintentar, provocar conflictos, cambiar id local y SDM. **En parejas**: una persona federada desde dos dominios |
| 2:45 – 3:00 | Cierre | Puesta en común; ¿cuándo federar en tu institución? |

**Guía**: [Generalidades](https://hl7-ar.github.io/sihce-ig/en/Aspectos-Generales.html) · [Casos de Uso](https://hl7-ar.github.io/sihce-ig/en/CasosDeUso.html) · [Operaciones — Persona](https://hl7-ar.github.io/sihce-ig/en/Operaciones-Persona.html) · [PatientXBA](https://hl7-ar.github.io/sihce-ig/en/StructureDefinition-PatientXBA.html)

### Día 2 · Documentos clínicos y consentimiento

| Horario | Bloque | Contenido |
|---|---|---|
| 0:00 – 0:30 | Exposición + demo | Epicrisis en tres niveles: 1 Binary PDF/XML, 2 `CompositionEpicrisisSIHCE` con secciones LOINC narrativas, 3 Motivo de internación codificado (`Condition` + ICD-10). El contenido queda en el dominio |
| 0:30 – 0:50 | Exposición | `DocumentReferenceSIHCE`: `identifier` del dominio, `type` LOINC, `subject` = `Patient/{idPersonaGlobal}`, `date`, `custodian`, `attachment.url` + `contentType`. Qué no hacer. `securityLabel` y ciclo de vida |
| 0:50 – 1:25 | Laboratorio | [Día 2 · parte A](labs/dia-2-documentos-consentimiento.md#parte-a--documentos): publicar el PDF en el repositorio del dominio y registrarlo; provocar los rechazos típicos |
| 1:25 – 1:35 | Pausa | |
| 1:35 – 2:00 | Exposición | Consentimiento y MCC: sin Consent se deniega; etapas 1 (general), 2 (por hospital), 3 (hospital + nivel `normal`/`confidential`); versionado; opt-out anula todo |
| 2:00 – 2:50 | Laboratorio | [Día 2 · parte B](labs/dia-2-documentos-consentimiento.md#parte-b--consentimiento): recorrer las tres etapas y el opt-out **prediciendo** la decisión del MCC antes de cada consulta |
| 2:50 – 3:00 | Cierre | ¿Qué secciones de la epicrisis puede producir hoy tu HIS? ¿Dónde se captura el consentimiento? |

**Guía**: [Epicrisis](https://hl7-ar.github.io/sihce-ig/en/Epicrisis.html) · [Operaciones — Documentos](https://hl7-ar.github.io/sihce-ig/en/Operaciones-Documentos.html) · [Operaciones — Consentimiento](https://hl7-ar.github.io/sihce-ig/en/Operaciones-Consentimiento.html) · [ConsentSIHCE](https://hl7-ar.github.io/sihce-ig/en/StructureDefinition-ConsentSIHCE.html)

### Día 3 · Consulta, descarga, auditoría y paso a QA

| Horario | Bloque | Contenido |
|---|---|---|
| 0:00 – 0:25 | Exposición + demo | IHE MHD en SIHCE: ITI-67 (búsqueda) e ITI-68 (descarga) vía Proxy Central; SIHCE nunca expone la URL del custodio. Contexto del hospital solicitante (claims JWT). Errores 401/403/404/410/502/504. `AuditEvent` |
| 0:25 – 1:15 | Laboratorio | [Día 3 · parte A](labs/dia-3-consulta-cierre.md#parte-a--consulta-descarga-y-auditoría): consultar y descargar; **en parejas**, abrir la epicrisis del otro dominio con su autorización y verla desaparecer tras el opt-out; informe "¿quién vio mi historia?" |
| 1:15 – 1:25 | Pausa | |
| 1:25 – 1:45 | Exposición | Canal X-BA: servidores de seguridad, PKI, subsistemas, headers del ambiente. Diferencias sandbox ↔ QA (§7) y checklist de adhesión |
| 1:45 – 2:40 | Desafío final | [Día 3 · parte B](labs/dia-3-consulta-cierre.md#parte-b--desafío-final): script propio que ejecuta el flujo completo con un paciente nuevo, contra la base con forma X-Road |
| 2:40 – 3:00 | Cierre | Verificación de los desafíos en el sandbox, puntos de la guía para mejorar (§8), próximos pasos hacia QA |

**Guía**: [Operaciones — Documentos § Consulta y Proxy](https://hl7-ar.github.io/sihce-ig/en/Operaciones-Documentos.html#op-documento-consulta) · [Seguridad](https://hl7-ar.github.io/sihce-ig/en/Seguridad.html) · [Operaciones (headers)](https://hl7-ar.github.io/sihce-ig/en/Operaciones.html)

### Qué queda fuera del tiempo de clase

Por la duración, estos temas se presentan pero se practican como **extra** en las guías: epicrisis nivel 2 y 3 completas, corrección y anulación de documentos (`superseded`, `entered-in-error`), concurrencia con `If-Match`, contexto por JWT, validador oficial HL7, modelos lógicos y ConceptMaps de la guía.

---

## 6. Aprobación

| Requisito | Cómo se verifica |
|---|---|
| Asistencia a las 3 jornadas | Registro del docente |
| Laboratorios núcleo de los días 1 a 3 | En el sandbox, filtrando por el `X-Road-Client` del participante (`AuditEvent?agent=…`) |
| Desafío final | El script corre en vivo, de punta a punta, con un paciente nuevo, y deja en el sandbox: persona federada, documento registrado, Consent versionado y AuditEvent de ITI-67 e ITI-68 con éxito y denegación |

## 7. El sandbox frente al ambiente QA de SIHCE

El sandbox reproduce el **contrato** de la guía y su lógica de negocio, no la infraestructura de producción.

| Aspecto | Sandbox del curso | SIHCE QA / producción |
|---|---|---|
| Autenticación | **Ninguna.** Contexto declarado por headers o JWT sin verificar | Canal X-BA (certificados, subsistemas) + credenciales y JWT del dominio |
| Base URL | `/fhir` o ruta con forma X-Road | `https://x-road-hml-provider.gcba.gob.ar/r1/DEV/GOB/005/PROV-SIHCE-QA` (según habilitación) |
| Validación | Validador propio derivado de los perfiles; modo `strict`/`lenient` | Según despliegue del proveedor |
| Federación | Identidad por DNI + sexo; sin consulta a RENAPER | Validación de identidad según el federador |
| Custodio | Repositorio simulado `/dominio/{slug}` o URL pública propia | Servidor FHIR/documental del dominio, detrás de X-BA |
| Extras didácticos | `Consent/$evaluate`, `AuditEvent` consultable, headers `X-SIHCE-MCC` y `X-Sandbox-Validation` | No existen |
| Datos | **Solo sintéticos**; el docente puede reiniciar el sandbox | Datos reales bajo normativa |

**Supuestos del sandbox donde la guía no define el comportamiento:**
- Federación con la misma persona y fecha de nacimiento distinta → `409` (corregir con `$update-sdm`).
- Etapa 1 (opt-in general) otorga nivel `normal`: los documentos confidential requieren autorización explícita de etapa 3.
- Documento confidential = `securityLabel` `v3-Confidentiality` `R`/`V` o `privacy-level#confidential`.
- Identificador de documento duplicado → `409`.

## 8. Puntos de la guía para discutir

Aparecen durante los laboratorios; se retoman en el cierre del día 3.

| # | Hallazgo | Día |
|---|---|---|
| 1 | El ejemplo de `POST /Patient` en *Operaciones — Persona* omite `name.text`, obligatorio (1..1) en el slice oficial de `PatientXBA`. | 1 |
| 2 | El ejemplo de `$update-sdm` envía identificadores sin `type`: no entran en ningún slice de `PatientXBA`. | 1 |
| 3 | `$patch-identifier`: el perfil exige un `patient` conforme a `PatientXBA`, pero la página admite un `Patient` vacío; además, *Casos de Uso* indica respuesta "OperationOutcome / Patient" y *Operaciones*, `Patient`. | 1 |
| 4 | El ejemplo de Consent etapa 1 usa `consent-category#healthcare`; el perfil fija LOINC `59284-0`. | 2 |
| 5 | No se define qué nivel de privacidad otorga el opt-in general frente a documentos confidential, ni con qué sistema de códigos se marca un `DocumentReference` como confidential. | 2–3 |
| 6 | La búsqueda por `patient.identifier=http://sihce.gob.ar/persona\|…` supone ese identificador en `Patient`, pero las respuestas de federación de QA no lo incluyen. | 3 |

## 9. Recursos

- Guía: <https://hl7-ar.github.io/sihce-ig/en/> · FHIR R4: <https://hl7.org/fhir/R4/> · IHE MHD: <https://profiles.ihe.net/ITI/MHD/>
- Sandbox: [sandbox/README.md](sandbox/README.md) · requests: [flujo-completo.http](sandbox/requests/flujo-completo.http) · Postman: [postman/](postman/)
