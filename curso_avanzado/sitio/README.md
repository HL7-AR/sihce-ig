# Sitio web del curso

Sitio estático y público con todo el material: por jornada, el video narrado (con subtítulos), el PDF de lectura, la presentación, el laboratorio y el quiz que se corrige en el navegador (el progreso queda en el navegador de cada participante; no hay registro ni notas).

Publicado en Cloud Run: **https://sihce-curso-569660039899.southamerica-east1.run.app** (servicio `sihce-curso`, nginx, escala a cero).

```bash
node build.js                                   # genera public/ a partir del resto de curso_avanzado/
PROJECT_ID=fhir-in-the-clouds ./deploy.sh       # regenera el quiz y el sitio, y publica
```

- Contenido: syllabus y laboratorios (Markdown → HTML con pandoc), `lectura/*.pdf`, `presentaciones/*.pptx`, `quiz/salida/diaN.json` y los archivos del sandbox.
- Videos: se sirven desde el bucket público `gs://sihce-curso-media` (`VIDEO_BASE`); los subtítulos `.vtt` se generan de los `.srt` de `presentaciones/video/`. Para actualizar un video: `gcloud storage cp presentaciones/video/SIHCE-Curso-DiaN-….mp4 gs://sihce-curso-media/`.
- `MOODLE_URL=…` agrega un enlace a Moodle en el menú. **No usarlo:** el sitio se mantiene separado de Moodle para que los interesados revisen los materiales sin entrar a Moodle.
