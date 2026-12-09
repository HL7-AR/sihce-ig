'use strict';
/**
 * Estilo común de las presentaciones del curso, tomado del template "SIHCE Connectathon"
 * (template_ppt/SIHCE_Connectathon.pptx): azul institucional 0B2D6E, azules 1565C0 / 42A5F5,
 * ámbar FFB300, fondo F4F7FC, Calibri, logos Buenos Aires Ciudad (izquierda) y HL7 Argentina (derecha).
 */
const path = require('path');
const pptxgen = require('pptxgenjs');
const React = require('react');
const ReactDOMServer = require('react-dom/server');
const sharp = require('sharp');
const Fa = require('react-icons/fa');

const COL = {
  navy: '0B2D6E',
  blue: '1565C0',
  sky: '42A5F5',
  amber: 'FFB300',
  amberDark: 'B07A00',
  bg: 'F4F7FC',
  muted: '5A6A8A',
  ice: 'BBDEFB',
  white: 'FFFFFF',
  green: '2E7D32',
  red: 'C62828',
  grey: '9AA5B8',
  code: '0F1E3D',
  codeText: 'E3F2FD',
  codeKey: '90CAF9',
  rowAlt: 'EAF1FB',
  line: 'D5DEEC',
};

const THEME = {
  name: 'SIHCE Curso',
  headFontFace: 'Calibri',
  bodyFontFace: 'Calibri',
  colors: {
    dk1: COL.navy, lt1: COL.white, dk2: COL.muted, lt2: COL.bg,
    accent1: COL.blue, accent2: COL.sky, accent3: COL.amber, accent4: COL.green,
    accent5: COL.red, accent6: COL.ice, hlink: COL.blue, folHlink: COL.muted,
  },
};

const ASSETS = path.join(__dirname, 'assets');
const URL_GUIA = 'hl7-ar.github.io/sihce-ig';
const W = 10;
const H = 5.625;
const M = 0.5;
const CW = W - 2 * M; // ancho útil
const TOP = 1.8; // inicio del área de contenido
const BOTTOM = 5.12; // fin del área de contenido

// ---------------------------------------------------------------- imágenes
async function pngData(input) {
  const buf = await sharp(input).png().toBuffer();
  return `image/png;base64,${buf.toString('base64')}`;
}

const iconCache = new Map();
async function icon(name, color = COL.white) {
  const key = `${name}-${color}`;
  if (!iconCache.has(key)) {
    const Comp = Fa[name];
    if (!Comp) throw new Error(`Icono inexistente: ${name}`);
    const svg = ReactDOMServer.renderToStaticMarkup(React.createElement(Comp, { color: `#${color}`, size: 256 }));
    iconCache.set(key, await pngData(Buffer.from(svg)));
  }
  return iconCache.get(key);
}

const svgCircle = (hex, alpha) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><circle cx="300" cy="300" r="300" fill="#${hex}" fill-opacity="${alpha}"/></svg>`);
const svgPill = (w, h, r, hex) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w * 200}" height="${h * 200}"><rect width="100%" height="100%" rx="${r * 200}" fill="#${hex}"/></svg>`);

// ---------------------------------------------------------------- presentación y layouts
async function newDeck({ day, title }) {
  const pres = new pptxgen();
  pres.layout = 'LAYOUT_16x9';
  pres.author = 'Curso avanzado FHIR SIHCE';
  pres.company = 'GCBA - HL7 Argentina';
  pres.title = title;
  pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };

  const logoBA = path.join(ASSETS, 'logo-ba.png');
  const logoHL7 = path.join(ASSETS, 'logo-hl7.png');
  const pill = await pngData(svgPill(1.4, 0.47, 0.09, COL.white));
  const c1 = await pngData(svgCircle(COL.blue, 0.45));
  const c2 = await pngData(svgCircle(COL.blue, 0.3));

  const logosLight = [
    { image: { x: 0.12, y: 0.11, w: 1.24, h: 0.41, path: logoBA, altText: 'Buenos Aires Ciudad' } },
    { image: { x: 8.58, y: 0.12, w: 1.3, h: 0.39, path: logoHL7, altText: 'HL7 Argentina' } },
  ];
  const logosDark = [
    { image: { x: 0.04, y: 0.08, w: 1.4, h: 0.47, data: pill } },
    { image: { x: 8.53, y: 0.08, w: 1.4, h: 0.47, data: pill } },
    ...logosLight,
  ];
  const decor = [
    { image: { x: 6.9, y: -1.5, w: 3.8, h: 3.8, data: c1 } },
    { image: { x: 7.9, y: 3.6, w: 2.8, h: 2.8, data: c2 } },
  ];
  const footerText = `Curso avanzado FHIR SIHCE  ·  Día ${day}`;
  const footer = (dark) => [
    { text: { text: footerText, options: { x: M, y: 5.3, w: 5, h: 0.22, fontSize: 9, color: dark ? COL.ice : COL.muted, margin: 0 } } },
    { text: { text: URL_GUIA, options: { x: 5.6, y: 5.3, w: 3.3, h: 0.22, fontSize: 9, color: COL.sky, align: 'right', margin: 0 } } },
  ];
  const slideNumber = (dark) => ({ x: 9.05, y: 5.27, w: 0.45, h: 0.28, fontSize: 9, color: dark ? COL.ice : COL.muted, align: 'right' });

  pres.defineSlideMaster({ title: 'PORTADA', background: { color: COL.navy }, objects: [...decor, ...logosDark] });
  pres.defineSlideMaster({
    title: 'SECCION',
    background: { color: COL.navy },
    objects: [
      ...decor, ...logosDark, ...footer(true),
      { placeholder: { options: { name: 'title', type: 'title', x: M, y: 1.95, w: 7, h: 1.0, fontSize: 38, bold: true, color: COL.white, align: 'left', valign: 'bottom', margin: 0 }, text: '' } },
      { placeholder: { options: { name: 'body', type: 'body', x: M, y: 3.1, w: 6.6, h: 1.1, fontSize: 16, color: COL.ice, align: 'left', valign: 'top', margin: 0 }, text: '' } },
    ],
    slideNumber: slideNumber(true),
  });
  pres.defineSlideMaster({
    title: 'CONTENIDO',
    background: { color: COL.bg },
    objects: [
      ...logosLight, ...footer(false),
      { placeholder: { options: { name: 'title', type: 'title', x: M, y: 0.92, w: CW, h: 0.5, fontSize: 28, bold: true, color: COL.navy, align: 'left', valign: 'middle', margin: 0 }, text: '' } },
    ],
    slideNumber: slideNumber(false),
  });
  pres.defineSlideMaster({ title: 'CIERRE', background: { color: COL.navy }, objects: [...decor, ...logosDark] });
  return pres;
}

// ---------------------------------------------------------------- tipos de diapositiva
function section(pres, sectionTitle, { title, subtitle, notes }) {
  const s = pres.addSlide({ masterName: 'SECCION', sectionTitle });
  s.addText(title, { placeholder: 'title' });
  if (subtitle) s.addText(subtitle, { placeholder: 'body' });
  if (notes) s.addNotes(notes);
  return s;
}

/** Diapositiva de contenido: etiqueta (kicker) + título + bajada opcional. */
function content(pres, sectionTitle, { tag, tagColor = COL.sky, title, subtitle, notes }) {
  const s = pres.addSlide({ masterName: 'CONTENIDO', sectionTitle });
  if (tag) {
    const w = Math.max(1.1, 0.2 + tag.length * 0.085);
    s.addShape(pres.shapes.RECTANGLE, { x: M, y: 0.66, w, h: 0.22, fill: { color: tagColor }, line: { color: tagColor }, objectName: 'Etiqueta' });
    s.addText(tag.toUpperCase(), { x: M, y: 0.66, w, h: 0.22, fontSize: 8.5, bold: true, color: COL.white, align: 'center', valign: 'middle', margin: 0, charSpacing: 1, isTextBox: true });
  }
  s.addText(title, { placeholder: 'title' });
  if (subtitle) {
    s.addText(subtitle, { x: M, y: 1.42, w: CW, h: 0.28, fontSize: 12, color: COL.muted, margin: 0, isTextBox: true });
  }
  if (notes) s.addNotes(notes);
  return s;
}

// ---------------------------------------------------------------- componentes
/** Tarjetas al estilo del template: banda superior de color con número/encabezado. */
function cards(pres, s, items, { x = M, y = TOP, w = CW, h = BOTTOM - TOP, gap = 0.2, bodySize = 12, titleSize = 14 } = {}) {
  const n = items.length;
  const cw = (w - gap * (n - 1)) / n;
  items.forEach((it, i) => {
    const cx = x + i * (cw + gap);
    const color = it.color || COL.blue;
    s.addShape(pres.shapes.RECTANGLE, { x: cx, y, w: cw, h, fill: { color: COL.white }, line: { color, width: 1 }, objectName: `Tarjeta ${i + 1}` });
    s.addShape(pres.shapes.RECTANGLE, { x: cx, y, w: cw, h: 0.48, fill: { color }, line: { color } });
    const hasNum = it.num !== undefined;
    if (hasNum) {
      s.addText(String(it.num), { x: cx + 0.08, y, w: 0.42, h: 0.48, fontSize: 20, bold: true, color: COL.white, valign: 'middle', margin: 0, isTextBox: true });
    }
    s.addText((it.head || '').toUpperCase(), {
      x: cx + (hasNum ? 0.5 : 0.12), y, w: cw - (hasNum ? 0.58 : 0.24), h: 0.48,
      fontSize: 9, bold: true, color: COL.white, valign: 'middle', margin: 0, charSpacing: 0.5, isTextBox: true,
    });
    let ty = y + 0.58;
    if (it.title) {
      s.addText(it.title, { x: cx + 0.12, y: ty, w: cw - 0.24, h: 0.5, fontSize: titleSize, bold: true, color: it.titleColor || (color === COL.amber ? COL.amberDark : color === COL.sky ? COL.blue : color), valign: 'top', margin: 0, isTextBox: true });
      ty += 0.52;
    }
    const body = Array.isArray(it.body)
      ? it.body.map((b, j, a) => ({ text: b, options: { bullet: { indent: 12 }, breakLine: j < a.length - 1, paraSpaceAfter: 4 } }))
      : it.body;
    s.addText(body, { x: cx + 0.12, y: ty, w: cw - 0.24, h: y + h - ty - 0.1, fontSize: bodySize, color: COL.navy, valign: 'top', margin: 0, isTextBox: true });
    if (it.badge) {
      s.addText(it.badge, { x: cx + 0.12, y: y + h - 0.42, w: cw - 0.24, h: 0.3, fontSize: 10, bold: true, color: it.badgeColor || color, margin: 0, isTextBox: true });
    }
  });
}

/** Filas con ícono en círculo de color + título en negrita + descripción. */
async function iconRows(pres, s, items, { x = M, y = TOP, w = CW, rowH = 0.62, gap = 0.12, titleSize = 14, bodySize = 12 } = {}) {
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const ry = y + i * (rowH + gap);
    const d = Math.min(0.5, rowH);
    const color = it.color || COL.blue;
    s.addShape(pres.shapes.OVAL, { x, y: ry + (rowH - d) / 2, w: d, h: d, fill: { color }, line: { color } });
    s.addImage({ data: await icon(it.icon), x: x + d * 0.24, y: ry + (rowH - d) / 2 + d * 0.24, w: d * 0.52, h: d * 0.52, altText: it.title });
    s.addText([
      { text: it.title, options: { bold: true, fontSize: titleSize, color: COL.navy, breakLine: !!it.body } },
      ...(it.body ? [{ text: it.body, options: { fontSize: bodySize, color: COL.muted } }] : []),
    ], { x: x + d + 0.18, y: ry, w: w - d - 0.18, h: rowH, valign: 'middle', margin: 0, isTextBox: true });
  }
}

/** Panel de código oscuro (Courier New). */
function code(pres, s, text, { x, y, w, h, label, size = 10 }) {
  s.addShape(pres.shapes.RECTANGLE, { x, y, w, h, fill: { color: COL.code }, line: { color: COL.code }, objectName: 'Código' });
  let ty = y + 0.1;
  if (label) {
    s.addText(label, { x: x + 0.15, y: y + 0.08, w: w - 0.3, h: 0.24, fontSize: 9, bold: true, color: COL.amber, margin: 0, isTextBox: true });
    ty = y + 0.34;
  }
  s.addText(text, { x: x + 0.15, y: ty, w: w - 0.3, h: y + h - ty - 0.08, fontFace: 'Courier New', fontSize: size, color: COL.codeText, valign: 'top', margin: 0, isTextBox: true, lineSpacingMultiple: 1.05 });
}

/** Lista con viñetas. items: string | {text, bold?, color?, sub?: [..]} */
function bullets(s, items, { x = M, y = TOP, w = CW, h = BOTTOM - TOP, size = 15, color = COL.navy, gapAfter = 8 } = {}) {
  const runs = [];
  items.forEach((it, i) => {
    const last = i === items.length - 1;
    if (typeof it === 'string') {
      runs.push({ text: it, options: { bullet: { indent: 16 }, breakLine: !last || false, paraSpaceAfter: gapAfter } });
      return;
    }
    if (it.lead) {
      runs.push({ text: it.lead, options: { bold: true, bullet: { indent: 16 }, color: it.color || COL.navy } });
      runs.push({ text: it.text ? ` ${it.text}` : '', options: { breakLine: !last || !!it.sub, paraSpaceAfter: gapAfter } });
    } else {
      runs.push({ text: it.text, options: { bullet: { indent: 16 }, bold: !!it.bold, color: it.color, breakLine: !last || !!it.sub, paraSpaceAfter: gapAfter } });
    }
    (it.sub || []).forEach((sb, j) => {
      runs.push({ text: sb, options: { bullet: { indent: 16 }, indentLevel: 1, fontSize: size - 2, color: COL.muted, breakLine: !(last && j === it.sub.length - 1), paraSpaceAfter: 4 } });
    });
  });
  s.addText(runs, { x, y, w, h, fontSize: size, color, valign: 'top', margin: 0, isTextBox: true });
}

/** Flujo horizontal de pasos (cajas + flechas). */
function flow(pres, s, steps, { x = M, y = TOP, w = CW, h = 0.95, gap = 0.3, size = 12 } = {}) {
  const n = steps.length;
  const bw = (w - gap * (n - 1)) / n;
  steps.forEach((st, i) => {
    const bx = x + i * (bw + gap);
    const color = st.color || COL.blue;
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: bx, y, w: bw, h, fill: { color }, line: { color }, rectRadius: 0.08, objectName: `Paso ${i + 1}` });
    s.addText([
      { text: st.label, options: { bold: true, fontSize: size, color: COL.white, breakLine: !!st.sub } },
      ...(st.sub ? [{ text: st.sub, options: { fontSize: size - 2, color: COL.white } }] : []),
    ], { x: bx + 0.06, y, w: bw - 0.12, h, align: 'center', valign: 'middle', margin: 0, isTextBox: true });
    if (i < n - 1) {
      s.addText('→', { x: bx + bw, y, w: gap, h, fontSize: 16, bold: true, color: COL.muted, align: 'center', valign: 'middle', margin: 0, isTextBox: true });
    }
  });
}

/** Tabla con encabezado azul institucional y filas alternadas. */
function table(s, rows, { x = M, y = TOP, w = CW, colW, size = 11, headSize = 11, rowH = 0.3, firstColBold = false, mono = [] } = {}) {
  const data = rows.map((r, ri) => r.map((cell, ci) => {
    const isHead = ri === 0;
    const opts = {
      fontSize: isHead ? headSize : size,
      bold: isHead || (firstColBold && ci === 0),
      color: isHead ? COL.white : COL.navy,
      fill: { color: isHead ? COL.navy : ri % 2 === 0 ? COL.rowAlt : COL.white },
      valign: 'middle',
      margin: [3, 6, 3, 6],
    };
    if (!isHead && mono.includes(ci)) opts.fontFace = 'Courier New';
    if (typeof cell === 'object' && cell !== null) return { text: cell.text, options: { ...opts, ...cell.options } };
    return { text: String(cell), options: opts };
  }));
  s.addTable(data, { x, y, w, colW, rowH, border: { type: 'solid', pt: 0.5, color: COL.line } });
}

/** Agenda: barra proporcional + filas con horario, tipo y contenido. */
function agenda(pres, s, blocks, { y = TOP } = {}) {
  const TYPE = {
    'Exposición': COL.blue,
    'Exposición + demo': COL.blue,
    'Laboratorio': COL.amber,
    'Desafío final': COL.amber,
    'Pausa': COL.grey,
    'Cierre': COL.sky,
  };
  const total = blocks.reduce((a, b) => a + b.min, 0);
  let bx = M;
  blocks.forEach((b, i) => {
    const bw = (CW * b.min) / total;
    s.addShape(pres.shapes.RECTANGLE, { x: bx, y, w: bw - 0.03, h: 0.16, fill: { color: TYPE[b.type] }, line: { color: TYPE[b.type] }, objectName: `Bloque ${i + 1}` });
    bx += bw;
  });
  const rows = [['Horario', 'Bloque', 'Contenido']].concat(blocks.map((b) => [
    b.time,
    { text: b.type, options: { bold: true, color: b.type.startsWith('Lab') || b.type.startsWith('Desaf') ? COL.amberDark : TYPE[b.type] === COL.grey ? COL.muted : TYPE[b.type] } },
    b.label,
  ]));
  table(s, rows, { y: y + 0.3, colW: [1.15, 1.75, CW - 2.9], size: 11.5, rowH: Math.min(0.42, 2.95 / (blocks.length + 1)) });
}

/** Cifra destacada. */
function stat(s, { x, y, w, value, label, color = COL.blue, valueSize = 40 }) {
  s.addText(value, { x, y, w, h: 0.7, fontSize: valueSize, bold: true, color, align: 'left', valign: 'bottom', margin: 0, isTextBox: true });
  s.addText(label, { x, y: y + 0.72, w, h: 0.5, fontSize: 12, color: COL.muted, valign: 'top', margin: 0, isTextBox: true });
}

/** Caja destacada (mensaje clave). */
async function callout(pres, s, text, { x = M, y, w = CW, h = 0.55, color = COL.navy, iconName = 'FaLightbulb', size = 13 } = {}) {
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, fill: { color }, line: { color }, rectRadius: 0.06, objectName: 'Mensaje clave' });
  s.addImage({ data: await icon(iconName, COL.amber), x: x + 0.18, y: y + (h - 0.28) / 2, w: 0.28, h: 0.28 });
  s.addText(text, { x: x + 0.6, y, w: w - 0.75, h, fontSize: size, color: COL.white, valign: 'middle', margin: 0, isTextBox: true });
}

/** Portada. */
function cover(pres, { kicker, day, title, subtitle, meta, notes }) {
  pres.addSection({ title: 'Portada' });
  const s = pres.addSlide({ masterName: 'PORTADA', sectionTitle: 'Portada' });
  s.addText(kicker, { x: M, y: 1.05, w: CW, h: 0.3, fontSize: 9, bold: true, color: COL.sky, charSpacing: 2, margin: 0, isTextBox: true });
  s.addText(`Día ${day}`, { x: M, y: 1.4, w: 6, h: 0.75, fontSize: 44, bold: true, color: COL.sky, margin: 0, isTextBox: true });
  s.addText(title, { x: M, y: 2.15, w: 7.4, h: 1.15, fontSize: 32, bold: true, color: COL.white, valign: 'top', margin: 0, isTextBox: true });
  s.addShape(pres.shapes.RECTANGLE, { x: M, y: 3.5, w: 6.2, h: 0.48, fill: { color: COL.blue }, line: { color: COL.blue } });
  s.addText(subtitle, { x: M + 0.15, y: 3.5, w: 6, h: 0.48, fontSize: 13, color: COL.white, valign: 'middle', margin: 0, isTextBox: true });
  s.addText(meta, { x: M, y: 4.55, w: 7, h: 0.3, fontSize: 11, color: COL.ice, margin: 0, isTextBox: true });
  if (notes) s.addNotes(notes);
  return s;
}

/** Cierre. */
function closing(pres, { title, lines, next, notes }) {
  pres.addSection({ title: 'Cierre' });
  const s = pres.addSlide({ masterName: 'CIERRE', sectionTitle: 'Cierre' });
  s.addText(title, { x: M, y: 1.15, w: 7, h: 0.9, fontSize: 40, bold: true, color: COL.white, margin: 0, isTextBox: true });
  s.addText(lines.map((l, i) => ({ text: l, options: { breakLine: i < lines.length - 1, paraSpaceAfter: 8 } })), {
    x: M, y: 2.15, w: 7, h: 1.6, fontSize: 15, color: COL.ice, valign: 'top', margin: 0, isTextBox: true,
  });
  if (next) {
    s.addShape(pres.shapes.RECTANGLE, { x: M, y: 3.95, w: 6.6, h: 0.55, fill: { color: COL.blue }, line: { color: COL.blue } });
    s.addText(next, { x: M + 0.15, y: 3.95, w: 6.4, h: 0.55, fontSize: 13, bold: true, color: COL.white, valign: 'middle', margin: 0, isTextBox: true });
  }
  s.addText('Gobierno de la Ciudad de Buenos Aires  ·  HL7 Argentina  ·  FHIR® es marca registrada de HL7 International', {
    x: M, y: 5.05, w: CW, h: 0.3, fontSize: 9, color: COL.ice, margin: 0, isTextBox: true,
  });
  if (notes) s.addNotes(notes);
  return s;
}

module.exports = {
  COL, THEME, M, CW, W, H, TOP, BOTTOM,
  icon, newDeck, section, content, cards, iconRows, code, bullets, flow, table, agenda, stat, callout, cover, closing,
};
