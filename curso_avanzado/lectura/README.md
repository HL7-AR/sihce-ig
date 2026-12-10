# Material de lectura

Un PDF por jornada, para quien prefiere leer en lugar de ver el video, o como complemento. Cada uno incluye el contenido de la jornada (conceptos, ejemplos, tablas de errores, hallazgos de la guía y un resumen) y, como anexo, la guía del laboratorio del día.

| Archivo | Jornada | Páginas |
|---|---|---|
| [SIHCE-Curso-Dia1-Federacion-Lectura.pdf](SIHCE-Curso-Dia1-Federacion-Lectura.pdf) | Día 1 · Arquitectura, perfiles y federación (+ preparación previa) | 18 |
| [SIHCE-Curso-Dia2-Documentos-Consentimiento-Lectura.pdf](SIHCE-Curso-Dia2-Documentos-Consentimiento-Lectura.pdf) | Día 2 · Documentos clínicos y consentimiento | 15 |
| [SIHCE-Curso-Dia3-Consulta-QA-Lectura.pdf](SIHCE-Curso-Dia3-Consulta-QA-Lectura.pdf) | Día 3 · Consulta, descarga, auditoría y paso a QA | 15 |

## Regenerarlos

El texto está en [`fuente/diaN.md`](fuente/) (Markdown de pandoc; `::: clave` arma un recuadro de puntos clave). Los anexos se toman de [`../labs/`](../labs/) al generar, así que una corrección en un laboratorio llega sola al PDF.

```bash
cd fuente
node build.js          # los tres
node build.js 2        # solo el día 2
node build.js --html   # deja también el HTML intermedio, para ajustar estilos en el navegador
```

Requiere pandoc y Google Chrome (se usa sin ventana para imprimir a PDF); no usa dependencias npm. Estilo en `estilo.css` y `plantilla.html`; las figuras de `fuente/img/` son diapositivas exportadas de las presentaciones.
