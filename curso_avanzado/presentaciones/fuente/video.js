'use strict';
/**
 * Convierte cada presentación en un video narrado (MP4 + subtítulos SRT).
 *
 *   node video.js 1 --check        valida la narración contra el .pptx (sin audio, sin clave)
 *   node video.js 1 --preview      borrador con la voz local de macOS (sin clave)
 *   node video.js 1                video final con Azure AI Speech (requiere clave)
 *   node video.js                  los tres días
 *   node video.js 2 --slides 4-6   solo esas diapositivas (para probar la voz)
 *
 * Azure: AZURE_SPEECH_KEY y AZURE_SPEECH_REGION (p. ej. brazilsouth). Opcionales:
 *   AZURE_SPEECH_VOICE (es-AR-TomasNeural), AZURE_SPEECH_RATE (-4%).
 * Preview: SAY_VOICE (Paulina), SAY_RATE (185 palabras por minuto).
 *
 * Narración: narracion/diaN.md, un bloque "## N · Título" por diapositiva. Marcas: [pausa] o
 * [pausa 1.5] (segundos). Pronunciación de siglas y términos en inglés: narracion/pronunciacion.json
 * (solo afecta al audio; los subtítulos muestran el texto original).
 *
 * Requiere ffmpeg/ffprobe, pdftoppm (poppler) y Microsoft PowerPoint para exportar las diapositivas.
 * El audio se guarda en caché por contenido: al cambiar una narración solo se regenera ese audio.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const NARR = path.join(__dirname, 'narracion');
const CACHE = path.join(__dirname, '.video-cache');
const OUT = path.join(ROOT, 'video');

const DECKS = {
  1: { pptx: 'SIHCE-Curso-Dia1-Federacion.pptx', out: 'SIHCE-Curso-Dia1-Federacion' },
  2: { pptx: 'SIHCE-Curso-Dia2-Documentos-Consentimiento.pptx', out: 'SIHCE-Curso-Dia2-Documentos-Consentimiento' },
  3: { pptx: 'SIHCE-Curso-Dia3-Consulta-QA.pptx', out: 'SIHCE-Curso-Dia3-Consulta-QA' },
};

const LEAD = 0.6;   // silencio antes de hablar (s)
const TAIL = 1.2;   // silencio después de hablar (s)
const WIDTH = 1920; // 16:9 → 1920×1080

// ------------------------------------------------------------------ utilidades
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 28, ...opts });
const sha = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 12);
const norm = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const xmlEsc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const xmlUnesc = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const duration = (file) => parseFloat(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]).toString());
const fmtTime = (t) => { const r = Math.round(t); return `${Math.floor(r / 60)}:${String(r % 60).padStart(2, '0')}`; };

function parseArgs(argv) {
  const a = { days: [], mode: 'azure', slides: null };
  for (let i = 0; i < argv.length; i++) {
    const v = argv[i];
    if (v === '--check') a.mode = 'check';
    else if (v === '--preview') a.mode = 'preview';
    else if (v === '--slides') {
      const [from, to] = argv[++i].split('-').map(Number);
      a.slides = [from, to || from];
    } else if (DECKS[v]) a.days.push(v);
    else throw new Error(`Argumento desconocido: ${v}`);
  }
  if (!a.days.length) a.days = Object.keys(DECKS);
  return a;
}

// ------------------------------------------------------------------ narración
function parseNarration(day) {
  const file = path.join(NARR, `dia${day}.md`);
  const blocks = [];
  let cur = null;
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const h = line.match(/^##\s+(\d+)\s*·\s*(.+?)\s*$/);
    if (h) { cur = { n: Number(h[1]), title: h[2], lines: [] }; blocks.push(cur); continue; }
    if (cur && !line.startsWith('<!--')) cur.lines.push(line);
  }
  return blocks.map((b) => ({ n: b.n, title: b.title, text: b.lines.join('\n').replace(/\s+/g, ' ').trim() }));
}

/** Texto para subtítulos: sin marcas de pausa. */
const displayText = (t) => t.replace(/\[pausa(?:\s+[\d.]+)?\]/g, '').replace(/\s+/g, ' ').trim();

function loadLexicon() {
  const lex = JSON.parse(fs.readFileSync(path.join(NARR, 'pronunciacion.json'), 'utf8'));
  const terms = Object.keys(lex).filter((k) => !k.startsWith('_')).sort((x, y) => y.length - x.length);
  const esc = terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const re = new RegExp(`(?<![\\p{L}\\p{N}_])(${esc.join('|')})(?![\\p{L}\\p{N}_])`, 'gu');
  return (text) => text.replace(re, (m) => lex[m]);
}

/** Divide en segmentos de texto y pausas: [{text}|{pause: s}]. */
function segments(text) {
  const out = [];
  const re = /\[pausa(?:\s+([\d.]+))?\]/g;
  let last = 0, m;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push({ text: text.slice(last, m.index) });
    out.push({ pause: m[1] ? parseFloat(m[1]) : 0.7 });
    last = re.lastIndex;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out.filter((s) => s.pause || s.text.trim());
}

// ------------------------------------------------------------------ pptx → texto de cada diapositiva
function pptxSlideTexts(pptx) {
  const names = run('unzip', ['-Z1', pptx]).toString().split('\n').filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n));
  names.sort((x, y) => Number(x.match(/\d+/)[0]) - Number(y.match(/\d+/)[0]));
  return names.map((n) => {
    const xml = run('unzip', ['-p', pptx, n]).toString();
    return [...xml.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) => xmlUnesc(m[1])).join(' ');
  });
}

function check(day, blocks) {
  const pptx = path.join(ROOT, DECKS[day].pptx);
  const texts = pptxSlideTexts(pptx);
  const errs = [];
  if (texts.length !== blocks.length) errs.push(`el .pptx tiene ${texts.length} diapositivas y la narración ${blocks.length} bloques`);
  blocks.forEach((b, i) => {
    if (b.n !== i + 1) errs.push(`bloque ${i + 1} numerado como ${b.n}`);
    if (!b.text) errs.push(`diapositiva ${b.n}: narración vacía`);
    if (texts[i] !== undefined && !norm(texts[i]).includes(norm(b.title))) errs.push(`diapositiva ${b.n}: el título "${b.title}" no aparece en la diapositiva`);
  });
  return errs;
}

// ------------------------------------------------------------------ diapositivas → PNG
function exportSlides(day) {
  const pptx = path.join(ROOT, DECKS[day].pptx);
  const dir = path.join(CACHE, `dia${day}`, 'slides');
  const stamp = path.join(dir, '.source');
  const srcHash = sha(fs.readFileSync(pptx));
  if (fs.existsSync(stamp) && fs.readFileSync(stamp, 'utf8') === srcHash) return listPngs(dir);

  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  // PowerPoint (sandbox de macOS) solo escribe dentro de su contenedor.
  const box = path.join(os.homedir(), 'Library/Containers/com.microsoft.Powerpoint/Data', `sihce-video-${process.pid}`);
  fs.mkdirSync(box, { recursive: true });
  const inBox = path.join(box, 'deck.pptx');
  const pdf = path.join(box, 'deck.pdf');
  fs.copyFileSync(pptx, inBox);
  console.log(`  exportando diapositivas con PowerPoint…`);
  try {
    run('osascript', ['-e', `
      tell application "Microsoft PowerPoint"
        open POSIX file "${inBox}"
        delay 3
        set p to active presentation
        save p in POSIX file "${pdf}" as save as PDF
        close p saving no
      end tell`], { timeout: 180000 });
    run('pdftoppm', ['-png', '-scale-to-x', String(WIDTH), '-scale-to-y', '-1', pdf, path.join(dir, 'slide')]);
  } finally {
    fs.rmSync(box, { recursive: true, force: true });
  }
  fs.writeFileSync(stamp, srcHash);
  return listPngs(dir);
}

const listPngs = (dir) => fs.readdirSync(dir).filter((f) => f.endsWith('.png')).sort().map((f) => path.join(dir, f));

// ------------------------------------------------------------------ texto → audio
function ttsConfig(mode) {
  if (mode === 'preview') {
    return { engine: 'say', voice: process.env.SAY_VOICE || 'Paulina', rate: process.env.SAY_RATE || '185' };
  }
  const key = process.env.AZURE_SPEECH_KEY;
  const region = process.env.AZURE_SPEECH_REGION;
  if (!key || !region) {
    throw new Error('Faltan AZURE_SPEECH_KEY y/o AZURE_SPEECH_REGION. Para un borrador sin clave: --preview');
  }
  return { engine: 'azure', key, region, voice: process.env.AZURE_SPEECH_VOICE || 'es-AR-TomasNeural', rate: process.env.AZURE_SPEECH_RATE || '-4%' };
}

function ssml(segs, cfg) {
  const body = segs.map((s) => (s.pause ? `<break time="${Math.round(s.pause * 1000)}ms"/>` : xmlEsc(s.text))).join(' ');
  const lang = cfg.voice.split('-').slice(0, 2).join('-');
  return `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${lang}">` +
    `<voice name="${cfg.voice}"><prosody rate="${cfg.rate}">${body}</prosody></voice></speak>`;
}

async function synthAzure(segs, cfg, file) {
  const url = `https://${cfg.region}.tts.speech.microsoft.com/cognitiveservices/v1`;
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Ocp-Apim-Subscription-Key': cfg.key,
        'Content-Type': 'application/ssml+xml',
        'X-Microsoft-OutputFormat': 'riff-48khz-16bit-mono-pcm',
        'User-Agent': 'sihce-curso-video',
      },
      body: ssml(segs, cfg),
    });
    if (res.ok) { fs.writeFileSync(file, Buffer.from(await res.arrayBuffer())); return; }
    const detail = await res.text().catch(() => '');
    if ((res.status === 429 || res.status >= 500) && attempt < 5) {
      await new Promise((r) => setTimeout(r, 2000 * attempt));
      continue;
    }
    throw new Error(`Azure TTS respondió ${res.status} ${res.statusText} ${detail}`.trim());
  }
}

function synthSay(segs, cfg, file) {
  // say no entiende SSML: las pausas se insertan con su marca [[slnc ms]].
  const text = segs.map((s) => (s.pause ? `[[slnc ${Math.round(s.pause * 1000)}]]` : s.text)).join(' ');
  const aiff = file.replace(/\.wav$/, '.aiff');
  run('say', ['-v', cfg.voice, '-r', cfg.rate, '-o', aiff, text]);
  run('ffmpeg', ['-y', '-v', 'error', '-i', aiff, '-ar', '48000', '-ac', '1', file]);
  fs.rmSync(aiff);
}

async function audioFor(day, block, speak, cfg) {
  const segs = segments(block.text).map((s) => (s.text ? { text: speak(s.text) } : s));
  const id = sha(JSON.stringify([cfg.engine, cfg.voice, cfg.rate, segs]));
  const dir = path.join(CACHE, `dia${day}`, 'audio');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${String(block.n).padStart(2, '0')}-${cfg.engine}-${id}.wav`);
  if (!fs.existsSync(file)) {
    process.stdout.write(`  audio ${block.n}… `);
    if (cfg.engine === 'azure') await synthAzure(segs, cfg, file);
    else synthSay(segs, cfg, file);
    console.log('ok');
  }
  return file;
}

// ------------------------------------------------------------------ subtítulos
function srtTime(t) {
  const ms = Math.max(0, Math.round(t * 1000));
  const p = (n, w = 2) => String(n).padStart(w, '0');
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`;
}

/** Reparte el tiempo hablado de cada diapositiva entre sus frases, en proporción a su largo. */
function captions(text, start, speech) {
  const sentences = [];
  for (const s of displayText(text).split(/(?<=[.!?…:])\s+/)) {
    // Frases largas: partir en comas para que el subtítulo no ocupe más de dos líneas.
    if (s.length <= 90) { sentences.push(s); continue; }
    let buf = '';
    for (const part of s.split(/(?<=,)\s+/)) {
      if (buf && (buf + ' ' + part).length > 90) { sentences.push(buf); buf = part; } else buf = buf ? `${buf} ${part}` : part;
    }
    if (buf) sentences.push(buf);
  }
  const total = sentences.reduce((n, s) => n + s.length, 0) || 1;
  let t = start;
  return sentences.map((s) => {
    const d = speech * (s.length / total);
    const c = { from: t, to: t + d, text: s };
    t += d;
    return c;
  });
}

// ------------------------------------------------------------------ armado del video
function clip(png, wav, file, total) {
  run('ffmpeg', [
    '-y', '-v', 'error',
    '-loop', '1', '-framerate', '30', '-i', png,
    '-i', wav,
    '-filter_complex', `[1:a]adelay=${Math.round(LEAD * 1000)},apad,aresample=48000,aformat=channel_layouts=stereo[a]`,
    '-map', '0:v', '-map', '[a]',
    '-t', total.toFixed(3),
    '-vf', `scale=${WIDTH}:-2,format=yuv420p`,
    '-c:v', 'libx264', '-tune', 'stillimage', '-preset', 'medium', '-crf', '20', '-r', '30',
    '-c:a', 'aac', '-b:a', '160k',
    file,
  ]);
}

async function buildVideo(day, blocks, opts) {
  const cfg = ttsConfig(opts.mode);
  const speak = loadLexicon();
  const pngs = exportSlides(day);
  if (pngs.length !== blocks.length) throw new Error(`Se exportaron ${pngs.length} imágenes y hay ${blocks.length} narraciones`);

  const [from, to] = opts.slides || [1, blocks.length];
  const chosen = blocks.filter((b) => b.n >= from && b.n <= to);
  const clipsDir = path.join(CACHE, `dia${day}`, 'clips');
  fs.mkdirSync(clipsDir, { recursive: true });
  fs.mkdirSync(OUT, { recursive: true });

  const list = [];
  const srt = [];
  let t = 0;
  for (const b of chosen) {
    const wav = await audioFor(day, b, speak, cfg);
    const speech = duration(wav);
    const total = LEAD + speech + TAIL;
    const png = pngs[b.n - 1];
    const id = sha(JSON.stringify([fs.statSync(png).mtimeMs, path.basename(wav), total, LEAD, WIDTH]));
    const mp4 = path.join(clipsDir, `${String(b.n).padStart(2, '0')}-${id}.mp4`);
    if (!fs.existsSync(mp4)) clip(png, wav, mp4, total);
    list.push(mp4);
    srt.push(...captions(b.text, t + LEAD, speech));
    t += total;
  }

  const suffix = (opts.mode === 'preview' ? '-borrador' : '') + (opts.slides ? `-d${from}-${to}` : '');
  const base = path.join(OUT, DECKS[day].out + suffix);
  const concat = path.join(clipsDir, 'lista.txt');
  fs.writeFileSync(concat, list.map((f) => `file '${f.replace(/'/g, "'\\''")}'`).join('\n'));
  run('ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', concat, '-c', 'copy', '-movflags', '+faststart', `${base}.mp4`]);
  fs.writeFileSync(`${base}.srt`, srt.map((c, i) => `${i + 1}\n${srtTime(c.from)} --> ${srtTime(c.to)}\n${c.text}\n`).join('\n'));
  console.log(`OK ${base}.mp4  (${fmtTime(t)})\n   ${base}.srt`);
}

// ------------------------------------------------------------------ main
(async () => {
  const opts = parseArgs(process.argv.slice(2));
  let failed = false;
  for (const day of opts.days) {
    console.log(`Día ${day}`);
    const blocks = parseNarration(day);
    const errs = check(day, blocks);
    if (errs.length) {
      failed = true;
      errs.forEach((e) => console.error(`  ✗ ${e}`));
      continue;
    }
    if (opts.mode === 'check') {
      const words = blocks.reduce((n, b) => n + displayText(b.text).split(/\s+/).length, 0);
      const est = blocks.length * (LEAD + TAIL) + (words / 150) * 60;
      console.log(`  ✓ ${blocks.length} diapositivas · ${words} palabras · ~${fmtTime(est)} de video`);
      continue;
    }
    await buildVideo(day, blocks, opts);
  }
  if (failed) process.exit(1);
})().catch((e) => { console.error(e.message || e); process.exit(1); });
