# Día 1 · Laboratorio: validación y federación de personas

**Tiempo en clase**: 75 min · Los pasos marcados **Extra** son opcionales.

## A. Validación (20 min)
1. Copiá el ejemplo de alta de [Operaciones — Persona](https://hl7-ar.github.io/sihce-ig/en/Operaciones-Persona.html#op-alta-federacion), poné tu dominio, un id local (`HC-1001`) y tu DNI `90NN0001`, y enviálo a `POST /fhir/Patient/$validate`.
   - ¿Qué error aparece, en qué `expression`, y qué dice el perfil `PatientXBA` sobre ese elemento?
2. Corregilo hasta obtener solo `information` ("Sin observaciones").
3. Enviá el ejemplo **sin corregir** a `POST /fhir/Patient` con `X-Sandbox-Validation-Mode: strict` (→ `422`) y con `lenient` (→ se acepta con warnings, ver header `X-Sandbox-Validation`). No federes todavía con esa versión: usá un DNI `90NN0099` para esta prueba.

## B. Federación (30 min)
4. `GET /fhir/Patient?identifier=http://renaper.gob.ar/dni|90NN0001&gender=female` → `total: 0`. Probá también sin `gender` → `400`.
5. Federá la persona corregida (`POST /fhir/Patient`). Anotá: código HTTP, `Location`, `id` (= **idPersonaGlobal**), header `X-SIHCE-Federation` e identificadores devueltos.
6. Repetí el mismo POST. ¿Qué cambia? ¿Es seguro reintentar ante un timeout?
7. Provocá y anotá dos conflictos `409`:
   - misma persona con otra `birthDate`;
   - otra persona (`90NN0002`) reutilizando el id local `HC-1001`.
8. `$patch-identifier`: `HC-1001` → `HC-2001` (request 4 del `.http`). Verificá buscando por `{tu-dominio}|HC-2001`.
9. `$update-sdm`: corregí el nombre (request 5). Intentá cambiar el DNI por esta vía → `422`.

## C. En parejas: dos dominios, una persona (20 min)
10. Elijan un DNI del rango de uno de los dos. Ambos federan a esa persona desde su propio dominio, con ids locales distintos.
11. Verifiquen que obtienen el **mismo** `idPersonaGlobal` y que la búsqueda muestra los dos identificadores `MR`.
12. Guardá ese `idPersonaGlobal`: el día 3 vas a consultar los documentos que publique tu pareja para esa persona.

## Verificación (5 min)
- [ ] `GET /fhir/AuditEvent?agent=DEV/GOB/12345/Cons-ALUMNONN` muestra tu federación y el cambio de identificador.
- [ ] La persona del paso 10 tiene dos identificadores `MR` de dominios distintos.

## Extra
- Validá los mismos recursos con el validador oficial HL7 y el paquete de la guía; compará los resultados.
- Validá el ejemplo de `$update-sdm` de la guía: `POST /fhir/Parameters/$validate?profile=http://sihce.gob.ar/StructureDefinition/parametros-update-sdm-sihce`. ¿Por qué los identificadores sin `type` no entran en los slices?
- En tu lenguaje, escribí una función que traduzca un `OperationOutcome` a mensajes para el personal administrativo.
