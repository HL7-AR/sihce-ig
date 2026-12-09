'use strict';
/**
 * Genera las presentaciones en ../ (carpeta presentaciones).
 *   npm install && npm run build            # los 3 días
 *   node build.js 2                          # solo el día 2
 * Requiere APPLY_THEME (ruta a apply_theme.js del skill pptx) solo si se quiere escribir
 * la paleta en el tema del archivo; sin él los colores igual son los del template.
 */
const path = require('path');
const { THEME } = require('./lib');

const DECKS = {
  1: { build: () => require('./dia1')(), file: 'SIHCE-Curso-Dia1-Federacion.pptx' },
  2: { build: () => require('./dia2')(), file: 'SIHCE-Curso-Dia2-Documentos-Consentimiento.pptx' },
  3: { build: () => require('./dia3')(), file: 'SIHCE-Curso-Dia3-Consulta-QA.pptx' },
};

(async () => {
  const which = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(DECKS);
  for (const d of which) {
    const { build, file } = DECKS[d];
    const pres = await build();
    const out = path.join(__dirname, '..', file);
    await pres.writeFile({ fileName: out });
    if (process.env.APPLY_THEME) {
      const { applyTheme } = require(process.env.APPLY_THEME);
      await applyTheme(out, THEME);
    }
    console.log('OK', out);
  }
})().catch((e) => { console.error(e); process.exit(1); });
