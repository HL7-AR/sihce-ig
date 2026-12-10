'use strict';
/**
 * Genera, a partir de preguntas.js, los quizzes de las 3 jornadas en salida/:
 *   diaN.moodle.xml   para Moodle: Banco de preguntas → Importar → formato "Moodle XML"
 *   diaN.gift         formato GIFT (Moodle y otros LMS)
 *   diaN.json         para el sitio web del curso
 *   node build.js
 */
const fs = require('fs');
const path = require('path');
const QUIZ = require('./preguntas');

const OUT = path.join(__dirname, 'salida');
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** Texto con `código` → HTML. */
const html = (s) => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>');
/** Texto plano (Moodle no admite HTML en las respuestas de emparejar). */
const plain = (s) => s.replace(/`([^`]+)`/g, '$1');
const cdata = (s) => `<![CDATA[${s.replace(/]]>/g, ']]]]><![CDATA[>')}]]>`;
const txt = (s, fmt = 'html') => `<text>${cdata(fmt === 'html' ? html(s) : plain(s))}</text>`;

function check(day, q) {
  const where = `día ${day}, ${q.id}`;
  if (q.tipo === 'mc' && q.opciones.filter((o) => o.ok).length !== 1) throw new Error(`${where}: debe tener exactamente una opción correcta`);
  if (q.tipo === 'mc' && q.opciones.some((o) => !o.fb)) throw new Error(`${where}: falta devolución en alguna opción`);
  if (q.tipo === 'emp' && q.pares.length < 3) throw new Error(`${where}: emparejar necesita al menos 3 pares`);
}

// ------------------------------------------------------------------ Moodle XML
function moodleXml(day, quiz) {
  const qs = quiz.preguntas.map((q) => {
    const head = `  <question type="${{ mc: 'multichoice', vf: 'truefalse', emp: 'matching' }[q.tipo]}">\n` +
      `    <name><text>${q.id}</text></name>\n` +
      `    <questiontext format="html">${txt(q.texto)}</questiontext>\n` +
      '    <generalfeedback format="html"><text></text></generalfeedback>\n' +
      '    <defaultgrade>1</defaultgrade>\n    <penalty>0.3333333</penalty>\n    <hidden>0</hidden>\n' +
      `    <idnumber>${q.id}</idnumber>\n`;
    let body = '';
    if (q.tipo === 'mc') {
      body = '    <single>true</single>\n    <shuffleanswers>true</shuffleanswers>\n    <answernumbering>abc</answernumbering>\n' +
        q.opciones.map((o) => `    <answer fraction="${o.ok ? 100 : 0}" format="html">${txt(o.t)}\n` +
          `      <feedback format="html">${txt(o.fb)}</feedback>\n    </answer>\n`).join('');
    } else if (q.tipo === 'vf') {
      body = [true, false].map((v) => `    <answer fraction="${q.respuesta === v ? 100 : 0}" format="moodle_auto_format"><text>${v}</text>\n` +
        `      <feedback format="html">${txt(v ? q.fbV : q.fbF)}</feedback>\n    </answer>\n`).join('');
    } else {
      body = '    <shuffleanswers>true</shuffleanswers>\n' +
        q.pares.map(([a, b]) => `    <subquestion format="html">${txt(a)}\n      <answer>${txt(b, 'plain')}</answer>\n    </subquestion>\n`).join('');
    }
    return `${head}${body}  </question>`;
  });
  return '<?xml version="1.0" encoding="UTF-8"?>\n<quiz>\n' +
    `  <question type="category">\n    <category><text>$course$/top/${esc(quiz.titulo)}</text></category>\n  </question>\n` +
    qs.join('\n') + '\n</quiz>\n';
}

// ------------------------------------------------------------------ GIFT
const giftEsc = (s) => html(s).replace(/([~=#{}:\\])/g, '\\$1');
function gift(day, quiz) {
  const out = [`// ${quiz.titulo}`, `$CATEGORY: $course$/top/${quiz.titulo.replace(/([~=#{}:\\])/g, '\\$1')}`, ''];
  for (const q of quiz.preguntas) {
    let ans;
    if (q.tipo === 'mc') ans = q.opciones.map((o) => `  ${o.ok ? '=' : '~'}${giftEsc(o.t)}#${giftEsc(o.fb)}`).join('\n');
    else if (q.tipo === 'vf') ans = `  ${q.respuesta ? 'TRUE' : 'FALSE'}#${giftEsc(q.respuesta ? q.fbF : q.fbV)}#${giftEsc(q.respuesta ? q.fbV : q.fbF)}`;
    else ans = q.pares.map(([a, b]) => `  =${giftEsc(a)} -> ${plain(b).replace(/([~=#{}:\\])/g, '\\$1')}`).join('\n');
    out.push(`::${q.id}:: [html]${giftEsc(q.texto)} {\n${ans}\n}`, '');
  }
  return out.join('\n');
}

// ------------------------------------------------------------------ JSON (sitio web)
function json(day, quiz) {
  return JSON.stringify({
    dia: Number(day),
    titulo: quiz.titulo,
    aprobacion: 0.7,
    preguntas: quiz.preguntas.map((q) => {
      const base = { id: q.id, tipo: q.tipo, texto: html(q.texto) };
      if (q.tipo === 'mc') return { ...base, opciones: q.opciones.map((o) => ({ t: html(o.t), ok: !!o.ok, fb: html(o.fb) })) };
      if (q.tipo === 'vf') return { ...base, respuesta: q.respuesta, fbV: html(q.fbV), fbF: html(q.fbF) };
      return { ...base, pares: q.pares.map(([a, b]) => [html(a), html(b)]) };
    }),
  }, null, 2);
}

fs.mkdirSync(OUT, { recursive: true });
for (const [day, quiz] of Object.entries(QUIZ)) {
  quiz.preguntas.forEach((q) => check(day, q));
  if (quiz.preguntas.length !== 10) throw new Error(`día ${day}: ${quiz.preguntas.length} preguntas (se esperan 10)`);
  fs.writeFileSync(path.join(OUT, `dia${day}.moodle.xml`), moodleXml(day, quiz));
  fs.writeFileSync(path.join(OUT, `dia${day}.gift`), gift(day, quiz));
  fs.writeFileSync(path.join(OUT, `dia${day}.json`), json(day, quiz));
  console.log(`OK día ${day}: ${quiz.preguntas.length} preguntas`);
}
