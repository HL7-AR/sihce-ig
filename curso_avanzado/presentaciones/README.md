# Presentaciones del curso

Una presentación por jornada, con el estilo y los logos del template `template_ppt/SIHCE_Connectathon.pptx`. Cada diapositiva tiene notas para el docente con los tiempos y los puntos a remarcar.

| Archivo | Jornada | Diapositivas |
|---|---|---|
| [SIHCE-Curso-Dia1-Federacion.pptx](SIHCE-Curso-Dia1-Federacion.pptx) | Día 1 · Arquitectura, perfiles y federación | 20 |
| [SIHCE-Curso-Dia2-Documentos-Consentimiento.pptx](SIHCE-Curso-Dia2-Documentos-Consentimiento.pptx) | Día 2 · Documentos clínicos y consentimiento | 18 |
| [SIHCE-Curso-Dia3-Consulta-QA.pptx](SIHCE-Curso-Dia3-Consulta-QA.pptx) | Día 3 · Consulta, descarga, auditoría y paso a QA | 18 |

## Regenerarlas

Las presentaciones se generan con código ([`fuente/`](fuente/), pptxgenjs): para cambiar contenido conviene editar `fuente/diaN.js` y regenerar, así las tres mantienen el mismo estilo.

```bash
cd fuente
npm install
npm run build          # las tres
node build.js 2        # solo el día 2
```

- `lib.js`: paleta, layouts (portada, sección, contenido, cierre) y componentes (tarjetas, flujos, tablas, código, agenda).
- `dia1.js`, `dia2.js`, `dia3.js`: contenido y notas del docente de cada jornada.
- Opcional: `APPLY_THEME=/ruta/a/apply_theme.js` escribe la paleta del curso en el tema del archivo (los colores de las diapositivas no dependen de esto).

## Videos narrados

[`fuente/video.js`](fuente/video.js) convierte cada presentación en un MP4 (1920×1080) con voz en off y subtítulos `.srt`. La salida va a `video/` (no se versiona).

- **Narración:** [`fuente/narracion/diaN.md`](fuente/narracion/), un bloque `## N · Título` por diapositiva, escrita para escucharse (distinta de las notas del docente). `[pausa]` o `[pausa 1.5]` agregan silencio.
- **Pronunciación:** [`fuente/narracion/pronunciacion.json`](fuente/narracion/pronunciacion.json) dice cómo leer siglas, códigos HTTP y términos en inglés (`DocumentReference` → «dókiument réferens»). Solo afecta al audio.
- **Requisitos:** ffmpeg, poppler (`pdftoppm`) y Microsoft PowerPoint (exporta las diapositivas a PDF).

```bash
cd fuente
node video.js --check                 # narración vs. diapositivas: cantidad y títulos; duración estimada
node video.js 1 --preview             # borrador con la voz local de macOS, sin clave
export AZURE_SPEECH_KEY=…             # clave de un recurso Azure AI Speech (no guardarla en el repo)
export AZURE_SPEECH_REGION=brazilsouth
node video.js 1 --slides 10-11        # probar voz y pronunciación en pocas diapositivas
node video.js                         # los tres videos finales
```

Opcionales: `AZURE_SPEECH_VOICE` (por defecto `es-AR-TomasNeural`; alternativa `es-AR-ElenaNeural`) y `AZURE_SPEECH_RATE` (`-4%`). El audio queda en caché por contenido (`fuente/.video-cache/`): al corregir una narración solo se vuelve a sintetizar esa diapositiva. Si se agregan o quitan diapositivas en `diaN.js`, hay que actualizar la narración; `--check` avisa si no coinciden.
