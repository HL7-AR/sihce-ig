'use strict';
/**
 * Genera el sitio web del curso en public/ (servido por nginx en Cloud Run; ver deploy.sh).
 *   node build.js
 *
 * Toma el material del resto de curso_avanzado/: syllabus y laboratorios (Markdown → HTML con pandoc),
 * PDF de lectura, presentaciones, quiz (quiz/salida/diaN.json) y archivos del sandbox.
 * Videos: se sirven desde VIDEO_BASE (un bucket de Cloud Storage); los subtítulos .vtt se generan
 * a partir de los .srt de presentaciones/video/ si existen. Sin video, la página lo indica.
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(__dirname, 'public');
const REPO = 'https://github.com/HL7-AR/sihce-ig/blob/main/curso_avanzado';
const SANDBOX = 'https://sihce-sandbox-569660039899.southamerica-east1.run.app';
const GUIA = 'https://hl7-ar.github.io/sihce-ig/en/';
const VIDEO_BASE = (process.env.VIDEO_BASE || 'https://storage.googleapis.com/sihce-curso-media').replace(/\/$/, '');
const MOODLE_URL = process.env.MOODLE_URL || '';

const DAYS = {
  1: {
    slug: 'Dia1-Federacion', titulo: 'Arquitectura, perfiles y federación de personas',
    resumen: 'La arquitectura del SIHCE, el perfil PatientXBA, la validación con $validate y las cuatro interacciones con el federador.',
    lab: 'dia-1-federacion.md',
    temas: ['Ley 5669 y federación jerárquica', 'Actores: dominio, Canal X-BA, MCC, Proxy', 'PatientXBA y slicing', '$validate y OperationOutcome', 'Alta 201/200, conflictos 409', '$patch-identifier y $update-sdm'],
  },
  2: {
    slug: 'Dia2-Documentos-Consentimiento', titulo: 'Documentos clínicos y consentimiento',
    resumen: 'La epicrisis en tres niveles, publicar y registrar con DocumentReferenceSIHCE, y el consentimiento en tres etapas evaluado por el MCC.',
    lab: 'dia-2-documentos-consentimiento.md',
    temas: ['Epicrisis: niveles 1, 2 y 3', 'Publicar en el dominio, registrar en SIHCE', 'Errores 422 y 409 del registro', 'securityLabel y ciclo de vida', 'Cómo decide el MCC', 'Etapas, opt-out y versionado'],
  },
  3: {
    slug: 'Dia3-Consulta-QA', titulo: 'Consulta, descarga, auditoría y paso a QA',
    resumen: 'ITI-67 e ITI-68 a través del Proxy Central, errores y visor, AuditEvent, el Canal X-BA y el desafío final.',
    lab: 'dia-3-consulta-cierre.md',
    temas: ['ITI-67 e ITI-68 vía Proxy', 'Hospital solicitante', 'Errores y qué hace el visor', 'AuditEvent', 'Canal X-BA y sandbox vs QA', 'Desafío final y checklist'],
  },
};

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const copy = (from, to) => { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(from, to); };
const exists = (p) => fs.existsSync(p);

/** Markdown → fragmento HTML, con enlaces relativos del repo resueltos. */
function md2html(file, { from = 'labs', dropTitle = false } = {}) {
  let md = fs.readFileSync(file, 'utf8');
  if (dropTitle) md = md.replace(/^# .*\n/, '');
  const local = {
    'sandbox/requests/flujo-completo.http': 'descargas/flujo-completo.http',
    'sandbox/requests/epicrisis-ejemplo.pdf': 'descargas/epicrisis-ejemplo.pdf',
    'postman/SIHCE-Sandbox.postman_collection.json': 'descargas/SIHCE-Sandbox.postman_collection.json',
    'labs/dia-0-preparacion.md': 'preparacion.html',
    'labs/dia-1-federacion.md': 'dia1.html#laboratorio', 'labs/dia-2-documentos-consentimiento.md': 'dia2.html#laboratorio',
    'labs/dia-3-consulta-cierre.md': 'dia3.html#laboratorio',
  };
  md = md.replace(/\]\((?!https?:|#)([^)#]+)(#[^)]*)?\)/g, (m, rel, hash = '') => {
    const target = path.posix.normalize(path.posix.join(from, rel));
    if (local[target]) return `](${local[target].includes('#') ? local[target] : local[target] + hash})`;
    return `](${REPO}/${target}${hash})`;
  });
  return execFileSync('pandoc', ['--from', 'gfm', '--to', 'html5', '--shift-heading-level-by=1'], { input: md }).toString();
}

function srtToVtt(srt) {
  return 'WEBVTT\n\n' + srt.replace(/\r/g, '').replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2').trim() + '\n';
}

// ------------------------------------------------------------------ plantilla
function page({ title, active, body, desc }) {
  const nav = [['index.html', 'Inicio'], ['preparacion.html', 'Preparación'], ['dia1.html', 'Día 1'], ['dia2.html', 'Día 2'], ['dia3.html', 'Día 3']]
    .map(([href, label]) => `<a href="${href}"${active === href ? ' aria-current="page"' : ''}>${label}</a>`).join('');
  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · Curso avanzado FHIR SIHCE</title>
<meta name="description" content="${esc(desc || 'Curso avanzado de implementación de la Guía FHIR SIHCE.')}">
<link rel="icon" href="img/favicon.png">
<link rel="stylesheet" href="estilo.css">
</head>
<body>
<header class="top">
  <div class="wrap top-in">
    <a class="marca" href="index.html"><img src="img/logo-ba.png" alt="Buenos Aires Ciudad"><span>Curso avanzado<br><b>FHIR SIHCE</b></span></a>
    <nav>${nav}${MOODLE_URL ? `<a class="moodle" href="${esc(MOODLE_URL)}">Moodle</a>` : ''}</nav>
  </div>
</header>
<main>
${body}
</main>
<footer class="pie">
  <div class="wrap">
    <img src="img/logo-hl7.png" alt="HL7 Argentina">
    <p>Curso avanzado de implementación de la <a href="${GUIA}">Guía FHIR SIHCE</a> · Gobierno de la Ciudad de Buenos Aires · HL7 Argentina.<br>
    Sandbox del curso: <a href="${SANDBOX}">${SANDBOX.replace('https://', '')}</a> · solo datos sintéticos.</p>
  </div>
</footer>
<script src="curso.js" defer></script>
</body>
</html>
`;
}

// ------------------------------------------------------------------ páginas
function index() {
  const cards = Object.entries(DAYS).map(([n, d]) => `
    <a class="dia-card" href="dia${n}.html">
      <span class="pill">Día ${n}</span>
      <h3>${esc(d.titulo)}</h3>
      <p>${esc(d.resumen)}</p>
      <ul>${d.temas.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
      <span class="progreso" data-progreso="${n}"></span>
    </a>`).join('');
  const body = `
<section class="hero">
  <div class="wrap">
    <p class="kicker">Gobierno de la Ciudad de Buenos Aires · HL7 Argentina</p>
    <h1>Curso avanzado: implementación de la Guía FHIR SIHCE</h1>
    <p class="lead">De la federación de personas a la consulta de documentos clínicos. Para desarrolladores e integradores de los sistemas de historia clínica que se conectan al SIHCE.</p>
    <div class="acciones"><a class="btn" href="preparacion.html">Empezar por la preparación</a><a class="btn sec" href="${GUIA}">Abrir la guía</a></div>
  </div>
</section>
<section class="wrap bloque">
  <h2>Cómo está organizado</h2>
  <div class="pasos">
    <div><b>1 · Ver o leer</b><p>Cada jornada tiene un video narrado de unos 10 minutos y un PDF de lectura con el mismo contenido y más detalle. Elegí uno o usá los dos.</p></div>
    <div><b>2 · Practicar</b><p>El laboratorio de cada día se hace contra el sandbox del curso: un SIHCE didáctico, sin autorización y con datos sintéticos.</p></div>
    <div><b>3 · Comprobar</b><p>Un quiz de 10 preguntas con devolución en cada respuesta. Se aprueba con 70 %; podés repetirlo.</p></div>
  </div>
</section>
<section class="wrap bloque">
  <h2>Las tres jornadas</h2>
  <div class="dias">${cards}</div>
</section>
<section class="wrap bloque doble">
  <div>
    <h2>Requisitos</h2>
    <ul>
      <li>HTTP/REST, JSON y un lenguaje de backend.</li>
      <li>FHIR R4 básico: recursos, referencias, búsquedas, <code>Bundle</code>, <code>OperationOutcome</code>.</li>
      <li>VS Code con REST Client, o Postman, configurado contra el sandbox (ver <a href="preparacion.html">preparación</a>).</li>
    </ul>
  </div>
  <div>
    <h2>Material general</h2>
    <ul class="descargas">
      <li><a href="programa.html">Programa completo del curso</a></li>
      <li><a href="descargas/flujo-completo.http">Flujo completo para REST Client (.http)</a></li>
      <li><a href="descargas/SIHCE-Sandbox.postman_collection.json" download>Colección Postman</a></li>
      <li><a href="${SANDBOX}">Sandbox del curso</a></li>
    </ul>
  </div>
</section>`;
  return page({ title: 'Inicio', active: 'index.html', body });
}

function dayPage(n, d, quiz) {
  const mp4 = `${VIDEO_BASE}/SIHCE-Curso-${d.slug}.mp4`;
  const vtt = `video/SIHCE-Curso-${d.slug}.vtt`;
  const hasVtt = exists(path.join(OUT, vtt));
  const nav = `<nav class="pasos-dia"><a href="#video">Video</a><a href="#lectura">Lectura</a><a href="#laboratorio">Laboratorio</a><a href="#quiz">Quiz</a></nav>`;
  const body = `
<section class="hero chico">
  <div class="wrap">
    <span class="pill">Día ${n}</span>
    <h1>${esc(d.titulo)}</h1>
    <p class="lead">${esc(d.resumen)}</p>
    ${nav}
  </div>
</section>
<section class="wrap bloque" id="video">
  <h2>Video</h2>
  <div class="video" data-video>
    <video controls preload="metadata" playsinline>
      <source src="${mp4}" type="video/mp4">
      ${hasVtt ? `<track kind="subtitles" srclang="es" label="Español" src="${vtt}" default>` : ''}
    </video>
    <div class="sin-video" hidden>El video de esta jornada estará disponible pronto. Mientras tanto, el <a href="#lectura">material de lectura</a> cubre el mismo contenido.</div>
  </div>
</section>
<section class="wrap bloque doble" id="lectura">
  <div>
    <h2>Material de lectura</h2>
    <p>El contenido de la jornada en texto corrido, con ejemplos, tablas de errores, los hallazgos de la guía y un resumen. Incluye el laboratorio como anexo.</p>
    <a class="btn" href="material/SIHCE-Curso-${d.slug}-Lectura.pdf">Descargar el PDF</a>
  </div>
  <div>
    <h2>Presentación</h2>
    <p>Las diapositivas de la jornada, con notas.</p>
    <a class="btn sec" href="material/SIHCE-Curso-${d.slug}.pptx">Descargar la presentación (.pptx)</a>
  </div>
</section>
<section class="wrap bloque lab" id="laboratorio">
  <h2>Laboratorio</h2>
  <div class="aviso">Sandbox: <a href="${SANDBOX}">${SANDBOX.replace('https://', '')}</a> · base FHIR <code>/fhir</code> · usá tu número de participante NN y <b>solo datos sintéticos</b>.</div>
  ${md2html(path.join(ROOT, 'labs', d.lab), { dropTitle: true })}
</section>
<section class="wrap bloque" id="quiz">
  <h2>Quiz</h2>
  <p>10 preguntas sobre la jornada. Al enviar ves el resultado y una explicación para cada respuesta. Se aprueba con 70 %.</p>
  <div class="quiz" data-quiz="quiz/dia${n}.json"></div>
</section>`;
  return page({ title: `Día ${n} · ${d.titulo}`, active: `dia${n}.html`, body, desc: d.resumen });
}

function simplePage(title, active, file, from) {
  const body = `<section class="wrap bloque doc">${md2html(file, { from })}</section>`;
  return page({ title, active, body });
}

// ------------------------------------------------------------------ armado
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

for (const f of ['estilo.css', 'curso.js']) copy(path.join(__dirname, 'fuente', f), path.join(OUT, f));
for (const f of ['logo-ba.png', 'logo-hl7.png']) copy(path.join(ROOT, 'presentaciones', 'fuente', 'assets', f), path.join(OUT, 'img', f));
copy(path.join(__dirname, 'fuente', 'favicon.png'), path.join(OUT, 'img', 'favicon.png'));
copy(path.join(ROOT, 'sandbox', 'requests', 'flujo-completo.http'), path.join(OUT, 'descargas', 'flujo-completo.http'));
copy(path.join(ROOT, 'sandbox', 'requests', 'epicrisis-ejemplo.pdf'), path.join(OUT, 'descargas', 'epicrisis-ejemplo.pdf'));
copy(path.join(ROOT, 'postman', 'SIHCE-Sandbox.postman_collection.json'), path.join(OUT, 'descargas', 'SIHCE-Sandbox.postman_collection.json'));

for (const [n, d] of Object.entries(DAYS)) {
  copy(path.join(ROOT, 'lectura', `SIHCE-Curso-${d.slug}-Lectura.pdf`), path.join(OUT, 'material', `SIHCE-Curso-${d.slug}-Lectura.pdf`));
  copy(path.join(ROOT, 'presentaciones', `SIHCE-Curso-${d.slug}.pptx`), path.join(OUT, 'material', `SIHCE-Curso-${d.slug}.pptx`));
  const quizJson = path.join(ROOT, 'quiz', 'salida', `dia${n}.json`);
  if (!exists(quizJson)) throw new Error(`Falta ${quizJson}: correr node quiz/build.js`);
  copy(quizJson, path.join(OUT, 'quiz', `dia${n}.json`));
  const srt = path.join(ROOT, 'presentaciones', 'video', `SIHCE-Curso-${d.slug}.srt`);
  if (exists(srt)) {
    fs.mkdirSync(path.join(OUT, 'video'), { recursive: true });
    fs.writeFileSync(path.join(OUT, 'video', `SIHCE-Curso-${d.slug}.vtt`), srtToVtt(fs.readFileSync(srt, 'utf8')));
  }
  fs.writeFileSync(path.join(OUT, `dia${n}.html`), dayPage(n, d));
}
fs.writeFileSync(path.join(OUT, 'index.html'), index());
fs.writeFileSync(path.join(OUT, 'preparacion.html'), simplePage('Preparación previa', 'preparacion.html', path.join(ROOT, 'labs', 'dia-0-preparacion.md'), 'labs'));
fs.writeFileSync(path.join(OUT, 'programa.html'), simplePage('Programa', '', path.join(ROOT, 'syllabus.md'), '.'));
fs.writeFileSync(path.join(OUT, 'salud'), 'ok\n');
console.log(`OK ${OUT}  (videos desde ${VIDEO_BASE}${MOODLE_URL ? `; Moodle ${MOODLE_URL}` : ''})`);
