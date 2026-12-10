# Moodle del curso en Cloud Run

Moodle 4.5 LTS con el curso armado: una sección de preparación y una por jornada, cada una con video, PDF de lectura, presentación, laboratorio y quiz de 10 preguntas (aprobación 7/10, intentos ilimitados).

| Recurso | Detalle |
|---|---|
| Servicio `sihce-moodle` | Cloud Run, PHP 8.3 + Apache, 0–1 instancias (escala a cero; el primer acceso tarda unos segundos) |
| Cloud SQL `sihce-moodle-db` | Postgres 16, `db-f1-micro`, conexión por socket |
| Bucket `sihce-moodle-data` | moodledata (privado), montado con Cloud Storage FUSE; cachés y temporales en `/tmp` |
| Jobs `sihce-moodle-instalar` / `sihce-moodle-curso` | Instalación o actualización de la base, y armado del curso |
| Cloud Scheduler `sihce-moodle-cron` | Cron de Moodle cada 15 minutos |
| Secret Manager | `sihce-moodle-db-pass`, `sihce-moodle-admin-pass`, `sihce-moodle-cron` (generadas por el script; nunca en el repo) |

## Operación

```bash
PROJECT_ID=fhir-in-the-clouds ./deploy.sh todo     # todo, en orden (idempotente)
./deploy.sh imagen && ./deploy.sh servicio         # tras cambiar el contenido o la configuración
./deploy.sh curso                                  # recrea el curso (borra el anterior, con sus inscripciones)
./deploy.sh backup                                 # recrea el curso y descarga el respaldo SIHCE-FHIR-AV.mbz
./deploy.sh apagar | encender                      # entre cohortes: detiene Cloud SQL y el cron
gcloud secrets versions access latest --secret sihce-moodle-admin-pass --project fhir-in-the-clouds   # contraseña de admin
```

- **Participantes:** se cargan por CSV en *Administración del sitio → Usuarios → Subir usuarios*, con las columnas `username,firstname,lastname,email,course1` y `course1 = SIHCE-FHIR-AV` para inscribirlos. El sitio no envía mails (`noemailever`): las contraseñas iniciales se definen en el CSV (columna `password`) y se comunican por otro medio.
- **Contenido:** `preparar-contenido.js` arma `curso/contenido/` (PDF, presentaciones, Moodle XML del quiz, laboratorios en HTML) y `curso/crear_curso.php` crea el curso con las API de Moodle. Los videos se insertan desde el bucket público `sihce-curso-media`, con subtítulos.
- **Prueba local:** `docker build --platform linux/amd64 -t sihce-moodle:local . && ./probar-local.sh` instala Moodle contra un Postgres temporal, arma el curso y exporta el respaldo, sin dejar nada corriendo.
- **Costo:** con Cloud SQL encendido, unos USD 10–15/mes más el cómputo de Cloud Run mientras se usa; apagado, solo almacenamiento.
