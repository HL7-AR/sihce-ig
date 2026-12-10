# Curso avanzado · Implementación de la Guía FHIR SIHCE

Curso intensivo (**3 jornadas de 3 h**) para desarrolladores que integran sistemas de historia clínica con el SIHCE, basado en la [Guía de Implementación SIHCE](https://hl7-ar.github.io/sihce-ig/en/): federación de personas, publicación y registro de documentos, consentimiento, consulta y descarga.

| Contenido | Para qué |
|---|---|
| [syllabus.md](syllabus.md) | Programa con agenda por bloques, aprobación, diferencias sandbox ↔ QA y puntos de la guía para discutir |
| [labs/dia-0-preparacion.md](labs/dia-0-preparacion.md) | Preparación previa (~30 min) |
| [labs/dia-1-federacion.md](labs/dia-1-federacion.md) | Día 1: validación y federación |
| [labs/dia-2-documentos-consentimiento.md](labs/dia-2-documentos-consentimiento.md) | Día 2: documentos y consentimiento |
| [labs/dia-3-consulta-cierre.md](labs/dia-3-consulta-cierre.md) | Día 3: consulta, descarga, auditoría y desafío final |
| [sandbox/](sandbox/) | Servidor SIHCE didáctico para Cloud Run (Node.js), tests del flujo completo, `deploy.sh` |
| [sandbox/requests/flujo-completo.http](sandbox/requests/flujo-completo.http) | Flujo completo listo para VS Code REST Client |
| [postman/](postman/) | Colección Postman equivalente (`node build-collection.js` la regenera) |
| [presentaciones/](presentaciones/) | Presentaciones de las 3 jornadas y videos narrados (`video.js`, Azure Speech) |
| [lectura/](lectura/) | Material de lectura en PDF, uno por día (`node fuente/build.js`) |
| [quiz/](quiz/) | 10 preguntas por día; genera Moodle XML, GIFT y JSON (`node build.js`) |
| [sitio/](sitio/) | Sitio web del curso (videos, lectura, quiz en el navegador) en Cloud Run |
| [moodle/](moodle/) | Moodle 4.5 en Cloud Run + Cloud SQL, creación del curso y respaldo `.mbz` |

## En línea

| Servicio | URL |
|---|---|
| Sitio del curso | https://sihce-curso-569660039899.southamerica-east1.run.app |
| Moodle | https://sihce-moodle-569660039899.southamerica-east1.run.app (curso `SIHCE-FHIR-AV`) |
| Sandbox FHIR | https://sihce-sandbox-569660039899.southamerica-east1.run.app |

Moodle es apagable entre cohortes: `cd moodle && ./deploy.sh apagar` / `./deploy.sh encender` (ver [moodle/README.md](moodle/README.md)).

## Puesta en marcha (docente)

```bash
cd sandbox
npm install && npm test                  # verifica el flujo completo
PROJECT_ID=fhir-in-the-clouds STORAGE=firestore ./deploy.sh   # publica en Cloud Run y muestra la URL y el ADMIN_TOKEN
curl -X POST -H "X-Admin-Token: <token>" https://sihce-sandbox-569660039899.southamerica-east1.run.app/admin/seed   # datos demo para las demos en vivo
```

Sandbox del curso: **https://sihce-sandbox-569660039899.southamerica-east1.run.app** (base FHIR `/fhir`; región São Paulo; datos persistidos en la base Firestore `sihce-sandbox`; una sola instancia siempre encendida).

Antes del día 1: asignar a cada participante su número **NN** (define dominio, slug y rango de DNI sintéticos; ver syllabus §4), armar las parejas y enviar la URL del sandbox con la [preparación previa](labs/dia-0-preparacion.md).
