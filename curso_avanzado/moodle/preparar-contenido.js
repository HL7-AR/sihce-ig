'use strict';
/**
 * Junta en curso/contenido/ lo que el curso de Moodle necesita, a partir del resto de curso_avanzado/:
 * PDF de lectura, presentaciones, quizzes (Moodle XML), laboratorios y programa (HTML) y curso.json
 * con la estructura. Se corre antes de construir la imagen (deploy.sh lo hace).
 *   node preparar-contenido.js
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(__dirname, 'curso', 'contenido');
const REPO = 'https://github.com/HL7-AR/sihce-ig/blob/main/curso_avanzado';
const SITIO = process.env.SITIO_URL || 'https://sihce-curso-569660039899.southamerica-east1.run.app';
const SANDBOX = 'https://sihce-sandbox-569660039899.southamerica-east1.run.app';
const MEDIA = 'https://storage.googleapis.com/sihce-curso-media';

const DAYS = {
  1: { slug: 'Dia1-Federacion', titulo: 'Arquitectura, perfiles y federación de personas', lab: 'dia-1-federacion.md' },
  2: { slug: 'Dia2-Documentos-Consentimiento', titulo: 'Documentos clínicos y consentimiento', lab: 'dia-2-documentos-consentimiento.md' },
  3: { slug: 'Dia3-Consulta-QA', titulo: 'Consulta, descarga, auditoría y paso a QA', lab: 'dia-3-consulta-cierre.md' },
};

function md2html(file, from, dropTitle) {
  let md = fs.readFileSync(file, 'utf8');
  if (dropTitle) md = md.replace(/^# .*\n/, '');
  // Enlaces relativos del repo: los descargables al sitio del curso, el resto a GitHub.
  const sitio = {
    'sandbox/requests/flujo-completo.http': `${SITIO}/descargas/flujo-completo.http`,
    'sandbox/requests/epicrisis-ejemplo.pdf': `${SITIO}/descargas/epicrisis-ejemplo.pdf`,
    'postman/SIHCE-Sandbox.postman_collection.json': `${SITIO}/descargas/SIHCE-Sandbox.postman_collection.json`,
  };
  md = md.replace(/\]\((?!https?:|#)([^)#]+)(#[^)]*)?\)/g, (m, rel, hash = '') => {
    const target = path.posix.normalize(path.posix.join(from, rel));
    return `](${sitio[target] || `${REPO}/${target}${hash}`})`;
  });
  return execFileSync('pandoc', ['--from', 'gfm', '--to', 'html5', '--shift-heading-level-by=1'], { input: md }).toString();
}

const sandboxBox = `<div class="alert alert-warning">Sandbox: <a href="${SANDBOX}">${SANDBOX}</a> · base FHIR <code>/fhir</code> · usá tu número de participante NN y <b>solo datos sintéticos</b>.</div>`;

function videoHtml(d) {
  const base = `${MEDIA}/SIHCE-Curso-${d.slug}`;
  return `<p>Video narrado de la jornada (unos 10 minutos), con subtítulos en español. Si preferís leer, el PDF de esta sección tiene el mismo contenido con más detalle.</p>
<video controls preload="metadata" playsinline crossorigin="anonymous" style="width:100%;max-width:960px;border-radius:8px;background:#000">
  <source src="${base}.mp4" type="video/mp4">
  <track kind="subtitles" srclang="es" label="Español" src="${base}.vtt" default>
</video>
<p><a href="${base}.mp4">Abrir el video en otra pestaña</a></p>`;
}

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const cp = (from, name) => fs.copyFileSync(from, path.join(OUT, name));

const secciones = [];
secciones.push({
  nombre: 'Preparación previa',
  resumen: '<p>Antes del día 1 (unos 30 minutos): configurá tu herramienta contra el sandbox y leé las secciones indicadas de la guía.</p>',
  actividades: [
    { tipo: 'page', nombre: 'Preparación previa', html: sandboxBox + md2html(path.join(ROOT, 'labs', 'dia-0-preparacion.md'), 'labs', true) },
    { tipo: 'url', nombre: 'Sitio web del curso (material y descargas)', url: SITIO },
  ],
});

for (const [n, d] of Object.entries(DAYS)) {
  cp(path.join(ROOT, 'lectura', `SIHCE-Curso-${d.slug}-Lectura.pdf`), `dia${n}-lectura.pdf`);
  cp(path.join(ROOT, 'presentaciones', `SIHCE-Curso-${d.slug}.pptx`), `dia${n}-presentacion.pptx`);
  cp(path.join(ROOT, 'quiz', 'salida', `dia${n}.moodle.xml`), `dia${n}-quiz.xml`);
  secciones.push({
    nombre: `Día ${n} · ${d.titulo}`,
    resumen: `<p>Mirá el video o leé el PDF, hacé el laboratorio contra el sandbox y cerrá con el quiz (se aprueba con 70 %).</p>`,
    actividades: [
      { tipo: 'page', nombre: `Video · Día ${n}`, html: videoHtml(d) },
      { tipo: 'resource', nombre: `Material de lectura · Día ${n} (PDF)`, archivo: `dia${n}-lectura.pdf`, nombrearchivo: `SIHCE-Curso-${d.slug}-Lectura.pdf` },
      { tipo: 'resource', nombre: `Presentación · Día ${n}`, archivo: `dia${n}-presentacion.pptx`, nombrearchivo: `SIHCE-Curso-${d.slug}.pptx` },
      { tipo: 'page', nombre: `Laboratorio · Día ${n}`, html: sandboxBox + md2html(path.join(ROOT, 'labs', d.lab), 'labs', true) },
      { tipo: 'quiz', nombre: `Quiz · Día ${n}`, xml: `dia${n}-quiz.xml` },
    ],
  });
}

const curso = {
  shortname: 'SIHCE-FHIR-AV',
  fullname: 'Curso avanzado: implementación de la Guía FHIR SIHCE',
  resumen: `<p>Curso intensivo para desarrolladores e integradores de sistemas de historia clínica que se conectan al SIHCE: federación de personas, publicación y registro de documentos, consentimiento, consulta y descarga.</p>
<p>Guía de referencia: <a href="https://hl7-ar.github.io/sihce-ig/en/">hl7-ar.github.io/sihce-ig</a> · Sandbox: <a href="${SANDBOX}">${SANDBOX}</a> · Sitio del curso: <a href="${SITIO}">${SITIO}</a></p>`,
  general: [
    { tipo: 'page', nombre: 'Programa del curso', html: md2html(path.join(ROOT, 'syllabus.md'), '.', false) },
  ],
  secciones,
  aprobacion: 7, // sobre 10
};
fs.writeFileSync(path.join(OUT, 'curso.json'), JSON.stringify(curso, null, 2));
console.log(`OK ${OUT}: ${secciones.length} secciones, ${fs.readdirSync(OUT).length} archivos`);
