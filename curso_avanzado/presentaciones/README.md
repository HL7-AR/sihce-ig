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
