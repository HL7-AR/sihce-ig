# Día 3 · Laboratorio: consulta, descarga, auditoría y desafío final

## Parte A · Consulta, descarga y auditoría
**Tiempo en clase**: 50 min

1. Dejá tu Consent en **etapa 1** (`provision.type = permit`). Consultá:
   `GET /fhir/DocumentReference?patient.identifier=http://sihce.gob.ar/persona|{pid}&type=http://loinc.org|18842-5&status=current`
   - Verificá que `attachment.url` apunta a `{sandbox}/Proxy/Binary/{id}` y **no** a tu repositorio.
   - ¿Aparece el documento confidencial? ¿Por qué?
2. Descargá: `GET {sandbox}/Proxy/Binary/{id}` con `Accept: application/pdf`. Intentá descargar el confidencial → `403`.
3. Reproducí y anotá cómo manejarías cada error en un visor: `403` (sin consentimiento / opt-out / hospital no autorizado / nivel insuficiente), `404` (id inexistente), `502` (registrá un documento cuya URL apunte a un Binary inexistente de tu repositorio).
4. **En parejas**, con la persona compartida del día 1 (el consentimiento es único por persona, así que lo gestiona solo uno de los dos):
   - tu pareja publica y registra una epicrisis para esa persona (como en el día 2, parte A) y registra un Consent etapa 2 que autoriza a **tu** hospital (`https://curso.sihce.ar/alumno-NN/Organization|hosp-central`);
   - vos buscás y abrís esa epicrisis enviando `X-SIHCE-Organization: https://curso.sihce.ar/alumno-NN/Organization|hosp-central`;
   - tu pareja hace opt-out y vos repetís la consulta. Después inviertan los roles.
5. Auditoría: `GET /fhir/AuditEvent?patient=Patient/{pid}&subtype=ITI-68`. Armá un informe breve "¿quién vio mi historia clínica?" (quién, cuándo, resultado, motivo).

**Extra**: declarar el hospital con un JWT en lugar del header — payload `{"organization_domain":"https://curso.sihce.ar/alumno-NN","organization_identifier":"hosp-central","intent_reason":"Tratamiento"}`, armado como `base64url(header).base64url(payload).` y enviado como `Authorization: Bearer …` (el sandbox no verifica la firma).

## Parte B · Desafío final
**Tiempo en clase**: 55 min

Escribí un **script propio** (en tu lenguaje, o como colección Postman con tests y variables encadenadas) que, sin intervención manual, ejecute el flujo completo con un **paciente nuevo** (`90NN0003` o siguiente):

1. Buscar por DNI + sexo y federar; guardar el idPersonaGlobal.
2. Publicar el PDF en `{sandbox}/dominio/alumno-NN/Binary`.
3. Registrar el `DocumentReference`.
4. Consultar sin consentimiento y **comprobar** el `403`.
5. Registrar Consent etapa 1; consultar (`200`) y descargar el PDF vía Proxy (`200`).
6. Hacer opt-out y **comprobar** que la descarga devuelve `403`.
7. Imprimir el resumen de `AuditEvent` del paciente.

Requisitos:
- Base URL configurable: correlo contra la base con forma X-Road `{sandbox}/r1/DEV/GOB/005/PROV-SIHCE-QA` (el Proxy se usa con la URL que devuelve la búsqueda).
- Headers `X-Road-Client`, `client_id` y `client_secret` desde configuración, nunca escritos en el código.
- Se puede correr varias veces: la federación repetida devuelve `200`, pero el `identifier` del documento tiene que ser único en cada ejecución (p. ej. con un timestamp), porque un duplicado da `409`.
- El script falla (código de salida ≠ 0) si algún paso no devuelve lo esperado.
- Sin DNI ni nombres en los logs: solo ids, operación y código HTTP.

Como referencia del docente existe una solución en [`sandbox/test/flow.test.js`](../sandbox/test/flow.test.js) (no la mires antes de intentarlo).

## Verificación final (cierre)
El docente corre tu script en vivo y comprueba en el sandbox:
- [ ] `GET /fhir/Patient?identifier=http://renaper.gob.ar/dni|90NN0003&gender=…` → la persona federada.
- [ ] `GET /fhir/Consent?patient=Patient/{pid}` → Consent con al menos 2 versiones (permit → deny).
- [ ] `GET /fhir/AuditEvent?patient=Patient/{pid}` → ITI-67 e ITI-68 con `outcome 0` (éxito) y `4` (denegado).

## Para llevarse: checklist de adhesión a QA
- [ ] Servidor de seguridad X-BA propio y certificados de autenticación y firma (PKI GCBA).
- [ ] Subsistema consumidor registrado y habilitado en los servicios de SIHCE.
- [ ] NamingSystem de tu dominio: ids de paciente, `{uri}/Organization`, `{uri}/documento`.
- [ ] Servidor del custodio accesible desde SIHCE vía X-BA para ITI-68.
- [ ] Proceso de captura y revocación del consentimiento.
- [ ] Monitoreo de errores 4xx/5xx y logs sin datos personales.
