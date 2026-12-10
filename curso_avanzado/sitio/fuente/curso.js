'use strict';
// Sitio del curso: aviso si el video no está disponible, quiz corregido en el navegador y progreso local.

(function () {
  const KEY = 'sihce-curso-quiz';
  const store = {
    get() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } },
    set(day, score) {
      const all = store.get();
      if (!all[day] || score > all[day]) all[day] = score;
      try { localStorage.setItem(KEY, JSON.stringify(all)); } catch (e) { /* modo privado */ }
    },
  };

  // ---------- video: si no carga, mostrar el aviso
  document.querySelectorAll('[data-video]').forEach((box) => {
    const video = box.querySelector('video');
    const source = video && video.querySelector('source');
    const fail = () => { video.hidden = true; box.querySelector('.sin-video').hidden = false; };
    if (!video || !source) return;
    source.addEventListener('error', fail);
    video.addEventListener('error', fail);
  });

  // ---------- progreso en la portada
  document.querySelectorAll('[data-progreso]').forEach((el) => {
    const s = store.get()[el.dataset.progreso];
    if (s === undefined) { el.textContent = 'Quiz pendiente'; el.className = 'progreso pend'; return; }
    const pct = Math.round(s * 100);
    el.textContent = pct >= 70 ? `Quiz aprobado · ${pct} %` : `Quiz: ${pct} % (se aprueba con 70 %)`;
    el.className = `progreso ${pct >= 70 ? 'ok' : 'pend'}`;
  });

  // ---------- quiz
  const shuffle = (a) => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
  const h = (tag, attrs = {}, html = '') => { const e = document.createElement(tag); Object.assign(e, attrs); if (html) e.innerHTML = html; return e; };

  function renderQuestion(q, i) {
    const box = h('div', { className: 'q' });
    box.appendChild(h('div', { className: 'num' }, `Pregunta ${i + 1}`));
    box.appendChild(h('div', { className: 'enunciado' }, q.texto));
    const name = `q-${q.id}`;
    if (q.tipo === 'mc' || q.tipo === 'vf') {
      const opts = q.tipo === 'mc'
        ? shuffle(q.opciones.map((o) => ({ html: o.t, ok: o.ok, fb: o.fb })))
        : [{ html: 'Verdadero', ok: q.respuesta === true, fb: q.fbV }, { html: 'Falso', ok: q.respuesta === false, fb: q.fbF }];
      opts.forEach((o, k) => {
        const lab = h('label', { className: 'op' });
        const input = h('input', { type: 'radio', name, value: String(k) });
        lab.appendChild(input);
        lab.appendChild(h('span', {}, o.html));
        box.appendChild(lab);
        const fb = h('div', { className: 'fb', hidden: true }, o.fb);
        box.appendChild(fb);
        o.input = input; o.label = lab; o.fbEl = fb;
      });
      box.grade = () => {
        const chosen = opts.find((o) => o.input.checked);
        opts.forEach((o) => { o.input.disabled = true; });
        opts.filter((o) => o.ok).forEach((o) => o.label.classList.add('correcta'));
        if (chosen) {
          chosen.fbEl.hidden = false;
          chosen.fbEl.classList.add(chosen.ok ? 'bien' : 'mal');
          if (!chosen.ok) chosen.label.classList.add('incorrecta');
        } else {
          const right = opts.find((o) => o.ok);
          right.fbEl.hidden = false;
          right.fbEl.innerHTML = 'Sin responder. ' + right.fbEl.innerHTML;
          right.fbEl.classList.add('mal');
        }
        return chosen && chosen.ok ? 1 : 0;
      };
      box.answered = () => opts.some((o) => o.input.checked);
    } else {
      const answers = shuffle(q.pares.map((p) => p[1]));
      const table = h('table', { className: 'emp' });
      const rows = q.pares.map(([left, right]) => {
        const tr = h('tr');
        tr.appendChild(h('td', {}, left));
        const td = h('td');
        const sel = h('select');
        sel.appendChild(h('option', { value: '' }, 'Elegí…'));
        answers.forEach((a) => { const o = h('option', { value: a }); o.innerHTML = a; o.textContent = o.textContent; sel.appendChild(o); });
        td.appendChild(sel);
        tr.appendChild(td);
        table.appendChild(tr);
        return { sel, right, tr };
      });
      box.appendChild(table);
      const fb = h('div', { className: 'fb', hidden: true });
      box.appendChild(fb);
      box.grade = () => {
        let ok = 0;
        rows.forEach((r) => {
          r.sel.disabled = true;
          const tmp = h('span', {}, r.right);
          const good = r.sel.value && r.sel.value === r.right;
          if (good) ok++;
          r.tr.classList.add(good ? 'correcta' : 'incorrecta');
          if (!good) r.tr.lastChild.appendChild(h('div', { className: 'fb mal' }, `Correcta: ${tmp.innerHTML}`));
        });
        const score = ok / rows.length;
        fb.hidden = false;
        fb.className = `fb ${score === 1 ? 'bien' : 'mal'}`;
        fb.textContent = `${ok} de ${rows.length} pares correctos.`;
        return score;
      };
      box.answered = () => rows.every((r) => r.sel.value);
    }
    return box;
  }

  async function mountQuiz(el) {
    const day = (el.dataset.quiz.match(/dia(\d)/) || [])[1];
    let data;
    try { data = await (await fetch(el.dataset.quiz)).json(); } catch (e) { el.textContent = 'No se pudo cargar el quiz.'; return; }
    const start = () => {
      el.innerHTML = '';
      const boxes = data.preguntas.map((q, i) => renderQuestion(q, i));
      boxes.forEach((b) => el.appendChild(b));
      const acciones = h('div', { className: 'quiz-acciones' });
      const enviar = h('button', { className: 'btn', type: 'button' }, 'Enviar respuestas');
      acciones.appendChild(enviar);
      el.appendChild(acciones);
      enviar.addEventListener('click', () => {
        const faltan = boxes.filter((b) => !b.answered()).length;
        if (faltan && !confirm(`Te faltan ${faltan} pregunta(s). ¿Enviar igual?`)) return;
        const score = boxes.reduce((s, b) => s + b.grade(), 0) / boxes.length;
        store.set(day, score);
        const pct = Math.round(score * 100);
        const res = h('div', { className: `resultado ${score >= data.aprobacion ? 'ok' : 'no'}` },
          score >= data.aprobacion
            ? `<b>${pct} %</b> · ¡Aprobado! Revisá las explicaciones de cada respuesta.`
            : `<b>${pct} %</b> · Se aprueba con ${Math.round(data.aprobacion * 100)} %. Revisá las explicaciones y volvé a intentarlo.`);
        el.insertBefore(res, el.firstChild);
        enviar.remove();
        const otra = h('button', { className: 'btn sec', type: 'button' }, 'Volver a intentar');
        otra.addEventListener('click', () => { start(); el.scrollIntoView({ behavior: 'smooth' }); });
        acciones.appendChild(otra);
        res.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    };
    start();
  }
  document.querySelectorAll('[data-quiz]').forEach(mountQuiz);
})();
