'use strict';
/**
 * Genera el material de lectura en PDF, uno por día, en ../ (carpeta lectura).
 *   node build.js          los tres días
 *   node build.js 2        solo el día 2
 *   node build.js --html   deja también el .html intermedio (para revisar estilos en el navegador)
 *
 * Fuente: diaN.md (texto de la jornada) + la guía de laboratorio del día como anexo (../../labs).
 * Requiere pandoc y Google Chrome (lo usa sin ventana para imprimir a PDF). Sin dependencias npm.
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const SRC = __dirname;
const OUT = path.join(__dirname, '..');
const LABS = path.join(__dirname, '..', '..', 'labs');
const REPO = 'https://github.com/HL7-AR/sihce-ig/blob/main/curso_avanzado';
const SANDBOX = 'https://sihce-sandbox-569660039899.southamerica-east1.run.app';
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const DAYS = {
  1: {
    file: 'SIHCE-Curso-Dia1-Federacion-Lectura.pdf',
    title: 'Arquitectura, perfiles y federación de personas',
    subtitle: 'La arquitectura del SIHCE, el perfil PatientXBA, la validación y las cuatro interacciones con el federador de personas.',
    labs: ['dia-0-preparacion.md', 'dia-1-federacion.md'],
  },
  2: {
    file: 'SIHCE-Curso-Dia2-Documentos-Consentimiento-Lectura.pdf',
    title: 'Documentos clínicos y consentimiento',
    subtitle: 'La epicrisis en tres niveles, DocumentReferenceSIHCE, el consentimiento en tres etapas y cómo decide el MCC.',
    labs: ['dia-2-documentos-consentimiento.md'],
  },
  3: {
    file: 'SIHCE-Curso-Dia3-Consulta-QA-Lectura.pdf',
    title: 'Consulta, descarga, auditoría y paso a QA',
    subtitle: 'ITI-67 e ITI-68 a través del Proxy Central, errores, AuditEvent, el Canal X-BA y el camino del sandbox a QA.',
    labs: ['dia-3-consulta-cierre.md'],
  },
};

/** Guía de laboratorio como anexo: títulos un nivel más abajo y enlaces relativos al repositorio. */
function labAppendix(name) {
  let md = fs.readFileSync(path.join(LABS, name), 'utf8');
  md = md.replace(/^(#+) /gm, (m, h) => `${h}# `);
  md = md.replace(/^## (.+)$/m, (m, t) => `# Anexo · ${t.replace(/^Día \d+ · /, '')}`);
  md = md.replace(/\]\((?!https?:|#)([^)]+)\)/g, (m, rel) => {
    const target = path.posix.normalize(path.posix.join('labs', rel));
    return `](${REPO}/${target})`;
  });
  return md;
}

function build(day, keepHtml) {
  const d = DAYS[day];
  const body = fs.readFileSync(path.join(SRC, `dia${day}.md`), 'utf8');
  const appendix = d.labs.map(labAppendix).join('\n\n');
  const md = `${body}\n\n${appendix}\n`;

  const html = path.join(SRC, `.dia${day}.html`);
  const fecha = new Date().toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' });
  execFileSync('pandoc', [
    '--from', 'markdown+task_lists-tex_math_dollars-raw_tex', '--to', 'html5',
    '--standalone', '--template', path.join(SRC, 'plantilla.html'),
    '--toc', '--toc-depth', '2', '--highlight-style', 'zenburn',
    '--metadata', `title=${d.title}`, '--metadata', `subtitle=${d.subtitle}`,
    '--metadata', `dia=${day}`, '--metadata', `sandbox=${SANDBOX}`, '--metadata', `fecha=${fecha}`,
    '--output', html,
  ], { input: md, cwd: SRC });

  const pdf = path.join(OUT, d.file);
  execFileSync(CHROME, [
    '--headless', '--disable-gpu', '--no-pdf-header-footer', '--allow-file-access-from-files',
    `--print-to-pdf=${pdf}`, `file://${html}`,
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  if (!keepHtml) fs.rmSync(html);
  console.log('OK', pdf);
}

const args = process.argv.slice(2);
const keepHtml = args.includes('--html');
const days = args.filter((a) => DAYS[a]);
for (const day of (days.length ? days : Object.keys(DAYS))) build(day, keepHtml);
