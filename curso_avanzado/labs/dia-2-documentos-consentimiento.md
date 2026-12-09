# Día 2 · Laboratorio: documentos y consentimiento

Necesitás la persona federada el día 1 (`{pid}` = su idPersonaGlobal).

## Parte A · Documentos
**Tiempo en clase**: 35 min

> `{sandbox}/dominio/alumno-NN/` simula el servidor de tu **hospital custodio**: el contenido vive ahí; SIHCE solo guarda metadatos y la URL.

1. Publicá el PDF de epicrisis (sintético) en tu repositorio: `POST {sandbox}/dominio/alumno-NN/Binary`, `Content-Type: application/pdf`, cuerpo = [`epicrisis-ejemplo.pdf`](../sandbox/requests/epicrisis-ejemplo.pdf) (request 6 del `.http`). Guardá la `Location`.
2. Registrá el documento en SIHCE: `POST /fhir/DocumentReference` (request 7) con `subject = Patient/{pid}`, `identifier` `{tu-dominio}/documento|EP-2026-0001`, `date` con hora y zona, `custodian` y `attachment.url` = la URL del paso 1.
3. Provocá cada rechazo y anotá el código y el motivo:
   - `subject` con tu id local (`Patient/HC-2001`) en lugar del idPersonaGlobal;
   - `type` LOINC distinto de `18842-5`;
   - el PDF embebido en `attachment.data`;
   - `date` sin hora (`2026-12-05`);
   - el mismo `identifier` dos veces.
4. Registrá un **segundo** documento marcado como confidencial, agregando:
   ```json
   "securityLabel": [{ "coding": [{ "system": "http://terminology.hl7.org/CodeSystem/v3-Confidentiality", "code": "R" }] }]
   ```
   (podés apuntar al mismo PDF, con otro `identifier`).
5. Intentá consultar: `GET /fhir/DocumentReference?patient.identifier=http://sihce.gob.ar/persona|{pid}` → `403`. ¿Por qué?

**Extra (niveles 2 y 3)**: publicá una `CompositionEpicrisisSIHCE` con secciones Motivo de internación (46241-6), Diagnóstico de alta (78375-3) y Medicación de alta (75311-1) en `POST {sandbox}/dominio/alumno-NN/Composition`; luego una `Condition` ICD-10 `J18.9` y referenciala desde la sección 46241-6 con `PUT`. Mirá el header `X-Sandbox-Epicrisis-Level`.

## Parte B · Consentimiento
**Tiempo en clase**: 50 min

Antes de cada consulta, **escribí tu predicción** en la tabla; después verificá con `GET /fhir/Consent/$evaluate?patient=Patient/{pid}` y con la búsqueda de documentos (header `X-SIHCE-MCC`).

1. **Etapa 1**: `POST /fhir/Consent` con `provision.type = permit` (request 9). Guardá el `id`.
2. **Etapa 2**: `PUT /fhir/Consent/{id}` autorizando solo a `{tu-dominio}/Organization|hosp-central`. Consultá sin header de hospital, con `X-SIHCE-Organization: {tu-dominio}/Organization|hosp-central` y con el hospital de tu pareja.
3. **Etapa 3**: agregá `securityLabel` `normal` y después `confidential` (request 12). ¿Cuándo aparece el documento confidencial?
4. **Opt-out**: `PUT` con `provision.type = deny`.
5. `GET /fhir/Consent/{id}/_history`: reconstruí la línea de tiempo.

| Versión | provision | Hospital solicitante | Predicción | Resultado | Docs visibles |
|---|---|---|---|---|---|
| 1 | permit | — | | | |
| 2 | permit + hosp-central | — | | | |
| 2 | permit + hosp-central | hosp-central | | | |
| 3 | … + confidential | hosp-central | | | |
| 4 | deny | hosp-central | | | |

## Verificación
- [ ] Dos `DocumentReference` registrados para `{pid}`, uno confidencial.
- [ ] Un Consent con ≥ 4 versiones y la tabla completa coincidiendo con los resultados.

## Extra
- Concurrencia: `PUT` con `If-Match: W/"1"` cuando la versión vigente es otra → `412`.
- Corrección: registrá un documento nuevo con `relatesTo.replaces` y pasá el anterior a `status: superseded` con `PUT`.
