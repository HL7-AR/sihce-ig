# Quiz del curso

10 preguntas por jornada (30 en total): opción múltiple con devolución en cada opción, verdadero/falso y emparejar. Evalúan comprensión (predecir el código HTTP, la decisión del MCC, qué hace el visor), no memoria.

La fuente es [`preguntas.js`](preguntas.js); `node build.js` valida que cada pregunta tenga una sola respuesta correcta y devolución en todas las opciones, y genera en [`salida/`](salida/):

| Archivo | Uso |
|---|---|
| `diaN.moodle.xml` | Moodle: *Banco de preguntas → Importar → Moodle XML*. Crea la categoría del día |
| `diaN.gift` | Formato GIFT, para Moodle u otros LMS |
| `diaN.json` | Quiz del sitio web del curso (se corrige en el navegador) |

Criterio sugerido: aprobación con 70 %, intentos ilimitados, devolución al terminar cada intento.
