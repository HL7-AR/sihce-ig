# Preparación previa (~30 min, antes del día 1)

1. Pedí al docente tu número de participante **NN** y anotá tus valores:
   - Dominio: `https://curso.sihce.ar/alumno-NN` · Slug: `alumno-NN` · DNI: `90NN0001`, `90NN0002`…
   - `X-Road-Client: DEV/GOB/12345/Cons-ALUMNONN`
2. Instalá una herramienta y cargá el material:
   - VS Code + extensión **REST Client**, abriendo [`sandbox/requests/flujo-completo.http`](../sandbox/requests/flujo-completo.http), **o**
   - Postman, importando [`postman/SIHCE-Sandbox.postman_collection.json`](../postman/SIHCE-Sandbox.postman_collection.json).
   - Configurá `host` (URL del sandbox que envía el docente) y `nn`.
3. Abrí `{sandbox}/` en el navegador y ejecutá `GET {sandbox}/fhir/metadata`. Si responde un `CapabilityStatement`, estás listo/a.
4. Leé en la guía (15 min): [Casos de Uso](https://hl7-ar.github.io/sihce-ig/en/CasosDeUso.html) y la tabla de [Operaciones](https://hl7-ar.github.io/sihce-ig/en/Operaciones.html).

> El sandbox es compartido y no tiene autorización: usá **solo datos sintéticos**.
