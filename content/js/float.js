/* The float space: noah and Bubsy, adrift together. Words begin wherever the mouse is, holding the button draws a line of
   light, and both fade away. In draw mode the lines stay instead (inks.js). What one does is sent in small batches (about 11 a second, and only while
   something is moving and the other one is here too), and played back a beat behind so it glides. */
(function () {
  const GATHER = 88, LIFE = 4200, WORD = 7500, U = 10000;
  const HUE = { noah: [77, 157, 255], bubsy: [79, 224, 138] };
  let box = null, cv, g, w = 0, h = 0, raf = 0, on = false, dpr = 1;
  let strokes = [], motes = [], words = {}, me, them, mouse, mine = null, inking = false, overBar = false, cur = null, lastSend = 0, sendT = 0, sid = 0, out, drawing = false, tool = -1;
  const fresh = () => ({ c: null, s: [], k: {} });
  const clamp = (v) => Math.max(0, Math.min(1, v));

  // a soft ball of light, drawn once for each of them
  const orb = (c) => { const o = document.createElement('canvas'); o.width = o.height = 128; const x = o.getContext('2d'), r = x.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.09, `rgba(${c.map((v) => (v + 510) / 3 | 0)},0.95)`); r.addColorStop(0.24, `rgba(${c},0.42)`); r.addColorStop(1, `rgba(${c},0)`); x.fillStyle = r; x.fillRect(0, 0, 128, 128); return o; };
  const ORB = { noah: orb(HUE.noah), bubsy: orb(HUE.bubsy) };

  // far stars and colour, painted once; the two layers then drift on the graphics chip
  function sky(c, n, big, cloud) {
    const W = c.width = Math.round(innerWidth * 1.2), H = c.height = Math.round(innerHeight * 1.2), x = c.getContext('2d');
    if (cloud) for (const [a, b, r, col] of [[0.25, 0.3, 0.6, '38,72,150'], [0.75, 0.62, 0.65, '20,110,96'], [0.6, 0.15, 0.4, '92,58,150'], [0.2, 0.85, 0.45, '16,64,110']]) {
      const R = r * Math.max(W, H), q = x.createRadialGradient(a * W, b * H, 0, a * W, b * H, R); q.addColorStop(0, `rgba(${col},0.3)`); q.addColorStop(1, `rgba(${col},0)`); x.fillStyle = q; x.fillRect(0, 0, W, H);
    }
    for (let i = 0; i < n; i++) { const s = Math.random() ** 3 * big + 0.35; x.fillStyle = `rgba(${200 + Math.random() * 55 | 0},${215 + Math.random() * 40 | 0},255,${(0.25 + Math.random() * 0.7).toFixed(2)})`; x.beginPath(); x.arc(Math.random() * W, Math.random() * H, s, 0, 7); x.fill(); }
  }
  function size() {
    w = innerWidth; h = innerHeight; dpr = Math.min(1.5, devicePixelRatio || 1); cv.width = w * dpr; cv.height = h * dpr;
    Inks.size(w, h, dpr);
    sky(box.querySelector('.fl-far'), 260, 1, true); sky(box.querySelector('.fl-near'), 70, 1.5, false);
  }

  // ---- drawing ----
  // each point wanders a little as it ages (neighbours wander together), so a line loosens into the dark instead of just dimming
  const at = (p, now) => { const a = Math.max(0, now - p.t) / LIFE, d = a * a * 26; return [p.x * w + Math.sin(p.s + a * 3) * d, p.y * h + Math.cos(p.s * 1.7 + a * 2.4) * d - a * 12]; };
  function frame(now) {
    if (!on) return; raf = requestAnimationFrame(frame); now = performance.now();
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h); Inks.frame(g); g.globalCompositeOperation = 'lighter'; g.lineCap = 'butt';
    strokes = strokes.filter((s) => s === mine || s.live > now - LIFE - 400);
    for (const s of strokes) {
      const P = s.p.filter((p) => p.t <= now && now - p.t < LIFE); if (!P.length) continue;
      s.p = s.p.filter((p) => now - p.t < LIFE);
      const X = P.map((p) => at(p, now)), c = HUE[s.who], core = c.map((v) => (v + 510) / 3 | 0);
      if (P.length === 1) { const a = 1 - (now - P[0].t) / LIFE; g.globalAlpha = a; g.drawImage(ORB[s.who], X[0][0] - 20, X[0][1] - 20, 40, 40); continue; }
      const breath = 1 + Math.sin(now / 260 + s.p.length) * 0.12;
      for (const [wide, al, col] of [[26, 0.06, c], [11, 0.15, c], [4.5, 0.4, c], [1.7, 0.95, core]]) {
        g.strokeStyle = `rgb(${col})`; g.lineWidth = wide * breath;
        for (let i = 0; i < X.length - 1; i++) {
          const a = X[i], b = X[i + 1], f = 1 - (now - P[i].t) / LIFE, m = i ? [(X[i - 1][0] + a[0]) / 2, (X[i - 1][1] + a[1]) / 2] : a, n = i === X.length - 2 ? b : [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
          g.globalAlpha = al * f * Math.sqrt(f); g.beginPath(); g.moveTo(m[0], m[1]); g.quadraticCurveTo(a[0], a[1], n[0], n[1]); g.stroke();
        }
      }
    }
    motes = motes.filter((m) => now - m.t < m.life);
    for (const m of motes) { if (m.t > now) continue; const a = (now - m.t) / m.life, z = m.z * (1 - a * 0.5); g.globalAlpha = Math.sin(a * Math.PI) * 0.8; g.drawImage(ORB[m.who], m.x * w + m.vx * a - z, m.y * h + m.vy * a - z, z * 2, z * 2); }
    // the two of them
    for (const o of [them, me]) {
      if (!o || !o.seen || (o === me && drawing)) continue;
      o.x += (o.tx - o.x) * (o === me ? 0.55 : 0.2); o.y += (o.ty - o.y) * (o === me ? 0.55 : 0.2);
      const r = (o.down ? 30 : 22) + Math.sin(now / 700 + (o === me ? 0 : 2)) * 2; g.globalAlpha = o === me ? 0.85 : 1; g.drawImage(ORB[o.who], o.x * w - r, o.y * h - r, r * 2, r * 2);
    }
    if (drawing && me.seen && !overBar) {   // the tip of the pen, or the eraser's edge
      const rub = tool === Inks.ERASER, r = Inks.wide(tool) / 2; g.globalCompositeOperation = 'source-over'; g.globalAlpha = rub ? 0.8 : 1; g.beginPath(); g.arc(mouse.x * w, mouse.y * h, rub ? r : r + 1, 0, 7);
      if (rub) { g.strokeStyle = '#e2f0ff'; g.lineWidth = 1.5; g.stroke(); } else { g.fillStyle = Inks.COLOURS[tool][1]; g.fill(); g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 1; g.stroke(); }
    }
    const tag = box.querySelector('.fl-tag'); tag.classList.toggle('on', !!(them.seen && Duo.peer.fl)); tag.style.transform = `translate(${(them.x * w).toFixed(1)}px, ${(them.y * h + 26).toFixed(1)}px)`;
  }
  function point(s, x, y, t) { const p = { x, y, t, s: x * 7 + y * 6 + s.id }; s.p.push(p); s.live = t; if (motes.length < 160 && Math.random() < 0.3) motes.push({ who: s.who, x, y, t, life: 1600 + Math.random() * 2200, z: 3 + Math.random() * 5, vx: (Math.random() - 0.5) * 90, vy: -20 - Math.random() * 60 }); }

  // ---- words: each letter glows, hangs there, and drifts off by itself ----
  function word(key, who, x, y, text) {
    let o = words[key];
    if (!o) { const el = document.createElement('div'); el.className = `fl-word ${who}`; box.querySelector('.fl-words').appendChild(el); o = words[key] = { el, text: '' }; }
    let same = 0; while (same < text.length && text[same] === o.text[same]) same++;
    while (o.el.children.length > same) o.el.lastChild.remove();
    for (const ch of text.slice(same)) { const s = document.createElement('span'); s.textContent = ch === ' ' ? '\u00a0' : ch; o.el.appendChild(s); }
    o.text = text;
    o.el.style.left = Math.max(16, Math.min(x * w, w - o.el.offsetWidth - 20)) + 'px'; o.el.style.top = Math.max(16, Math.min(y * h - 24, h - 60)) + 'px';
    clearTimeout(o.off); o.off = setTimeout(() => { o.el.remove(); if (words[key] === o) delete words[key]; if (cur && key === 'me' + cur.id) cur = null; }, WORD + 200);
  }
  function type(e) {
    if (!on) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (drawing) mode(false); else leave(); return; }
    if (e.metaKey || e.ctrlKey) return;
    e.stopPropagation();
    if (e.key === 'Tab') return e.preventDefault();
    const now = Date.now();
    if (e.key === 'Enter') { e.preventDefault(); if (cur) cur = { id: ++sid, x: cur.x, y: clamp(cur.y + 46 / h), t: '', at: now, mx: mouse.x, my: mouse.y }; return; }
    if (e.key === 'Backspace') { e.preventDefault(); if (!cur || !cur.t) return; cur.t = cur.t.slice(0, -1); }
    else {
      if ([...e.key].length !== 1) return;
      e.preventDefault();
      const moved = cur && Math.hypot((mouse.x - cur.mx) * w, (mouse.y - cur.my) * h) > 30;
      if (!cur || moved || now - cur.at > 3500) { if (e.key === ' ') return; cur = { id: ++sid, x: mouse.x, y: mouse.y, t: '', mx: mouse.x, my: mouse.y }; }
      else if (cur.t.length >= 60 || (cur.t.length > 24 && e.key === ' ' && words['me' + cur.id] && words['me' + cur.id].el.offsetWidth > w * 0.6)) cur = { id: ++sid, x: cur.x, y: clamp(cur.y + 46 / h), t: '', mx: cur.mx, my: cur.my };
      if (e.key !== ' ' || cur.t) cur.t += e.key;
    }
    cur.at = now; word('me' + cur.id, Duo.me, cur.x, cur.y, cur.t); out.k[cur.id] = [cur.id, Math.round(cur.x * U), Math.round(cur.y * U), cur.t]; soon();
  }

  // ---- sending and hearing ----
  const n4 = (v) => Math.round(clamp(v) * U);
  function soon() { if (!Duo.peer.fl) { out = fresh(); return; } if (!sendT) sendT = setTimeout(send, Math.max(0, lastSend + GATHER - Date.now())); }
  function send() {
    sendT = 0; if (!on || !Duo.peer.fl) { out = fresh(); return; }
    const m = { t: 'fx' }; if (out.c) m.c = out.c; if (out.s.length) m.s = out.s; const k = Object.values(out.k); if (k.length) m.k = k; const more = Inks.take(m);
    out = fresh(); lastSend = Date.now(); if (mine) out.s.push([mine.id]);   // the same line carries on in the next batch
    if (m.c || m.k || (m.s && m.s.some((s) => s.length > 1)) || m.d || m.z) Duo.send(m);
    if (more) soon();
  }
  const num = (v) => Number.isInteger(v) && v >= 0 && v <= U;
  Duo.hear('fx', (m) => {
    if (!on) return; const now = performance.now(), who = them.who;
    if (Array.isArray(m.c) && num(m.c[0]) && num(m.c[1])) { them.tx = m.c[0] / U; them.ty = m.c[1] / U; them.down = !!m.c[2]; if (!them.seen) { them.x = them.tx; them.y = them.ty; them.seen = true; } }
    Inks.hear(m);
    for (const s of Array.isArray(m.s) ? m.s.slice(0, 8) : []) {
      if (!Array.isArray(s) || !Number.isInteger(s[0]) || s.length > 200 || !s.slice(1).every(num)) continue;
      let k = strokes.find((x) => x.who === who && x.id === s[0]); if (!k) strokes.push(k = { who, id: s[0], p: [], live: now });
      const n = (s.length - 1) >> 1, last = k.p.length ? k.p[k.p.length - 1].t : 0;
      for (let i = 0; i < n; i++) point(k, s[1 + i * 2] / U, s[2 + i * 2] / U, Math.max(last, now) + (i + 1) / n * GATHER);
    }
    for (const k of Array.isArray(m.k) ? m.k.slice(0, 8) : []) if (Array.isArray(k) && Number.isInteger(k[0]) && num(k[1]) && num(k[2]) && typeof k[3] === 'string') word('them' + k[0], who, k[1] / U, k[2] / U, k[3].slice(0, 80));
  });
  function move(e) {
    mouse = { x: clamp(e.clientX / w), y: clamp(e.clientY / h) }; me.tx = mouse.x; me.ty = mouse.y; if (!me.seen) { me.x = mouse.x; me.y = mouse.y; me.seen = true; }
    if (mine) {
      const P = mine.p[mine.p.length - 1];
      if (!P || Math.hypot((P.x - mouse.x) * w, (P.y - mouse.y) * h) > 3) { point(mine, mouse.x, mouse.y, performance.now()); const s = out.s[out.s.length - 1]; if (s && s[0] === mine.id && s.length < 120) s.push(n4(mouse.x), n4(mouse.y)); }
    }
    overBar = !inking && !mine && !!(e.target.closest && e.target.closest('.fl-bar, .fl-x'));
    if (inking) Inks.draw(mouse.x, mouse.y, tool);
    out.c = [n4(mouse.x), n4(mouse.y), mine || inking ? 1 : 0]; soon();
  }
  function down(e) { if (e.button || e.target.closest('.fl-x, .fl-bar')) return; if (drawing) { inking = me.down = true; move(e); return; } mine = { who: Duo.me, id: ++sid, p: [], live: performance.now() }; me.down = true; strokes.push(mine); out.s.push([mine.id]); move(e); }
  function up() { if (!mine && !inking) return; if (inking) { Inks.lift(); inking = false; } else { mine.live = performance.now(); mine = null; } me.down = false; if (out.c) out.c[2] = 0; else out.c = [n4(mouse.x), n4(mouse.y), 0]; soon(); }

  // ---- draw mode ----
  function mode(on) {
    up(); drawing = on; box.classList.toggle('drawing', on); box.querySelector('.fl-hint').classList.add('gone');
    for (const b of box.querySelectorAll('.fl-bar button')) { const sel = b.dataset.tool ? +b.dataset.tool === tool : b.dataset.do === 'mode' && on; b.classList.toggle('sel', sel); if (b.dataset.do !== 'reset') b.setAttribute('aria-pressed', sel); }
  }
  function press(e) {
    const b = e.target.closest('button'); if (!b) return; Sound.tap();
    if (b.dataset.tool) { tool = +b.dataset.tool; mode(true); }
    else if (b.dataset.do === 'mode') mode(!drawing);
    else { Inks.reset(); soon(); }
  }

  // ---- coming and going ----
  function here() {
    if (!on) return;
    if (!Duo.paired) return leave();
    const s = box.querySelector('.fl-here'), n = Duo.peerName, was = s.dataset.fl;
    if (!Duo.peer.fl) { them.seen = false; Inks.finish(); }
    s.textContent = Duo.peer.fl ? `${n} is here` : was === '1' ? `${n} drifted off` : Duo.peer.online ? `Waiting for ${n} to float over` : `${n} isn’t online right now`;
    if (Duo.peer.fl && was !== '1') { Sound.chime(2); Inks.all(); soon(); if (me.seen) { out.c = [n4(me.tx), n4(me.ty), 0]; soon(); } }
    s.dataset.fl = Duo.peer.fl ? '1' : was === '1' ? '2' : was || '0'; s.classList.toggle('quiet', Duo.peer.fl);
  }
  function enter() {
    if (on || !Duo.paired) return;
    on = true; out = fresh(); strokes = []; motes = []; words = {}; mine = cur = null; inking = drawing = overBar = false; if (tool < 0) tool = Duo.me === 'noah' ? 1 : 2; mouse = { x: 0.5, y: 0.5 };
    me = { who: Duo.me, x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, seen: false }; them = { who: Duo.me === 'noah' ? 'bubsy' : 'noah', x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, seen: false };
    if (window.Together) Together.hideCard(); if (document.activeElement) document.activeElement.blur();
    box = document.createElement('div'); box.className = 'fl'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Float space');
    box.innerHTML = `<canvas class="fl-far"></canvas><canvas class="fl-near"></canvas><canvas class="fl-ink"></canvas><canvas class="fl-light"></canvas><div class="fl-words"></div><div class="fl-tag ${them.who}">${Duo.peerName}</div><div class="fl-here"></div>
      <div class="fl-hint">Type anywhere. Hold and move to draw with light.</div><div class="fl-bar" role="toolbar" aria-label="Drawing">
        <button data-do="mode" aria-label="Draw mode" title="Draw mode">${I('pencil')}</button>
        <div class="fl-tools">${Inks.COLOURS.map(([n, c], i) => `<button data-tool="${i}" class="fl-dot" style="--c:${c}" aria-label="${n}" title="${n}"></button>`).join('')}
          <button data-tool="${Inks.ERASER}" aria-label="Eraser" title="Eraser">${I('eraser')}</button><button data-do="reset" class="fl-reset" title="Clear every drawing, for both of you">${I('rotate-ccw')} Reset</button></div>
      </div><button class="fl-x" aria-label="Leave the float space" title="Leave">${I('x')}</button>`;
    document.body.appendChild(box); cv = box.querySelector('.fl-light'); g = cv.getContext('2d'); Inks.open(box.querySelector('.fl-ink')); size(); mode(false); box.querySelector('.fl-hint').classList.remove('gone');
    const bar = box.querySelector('.fl-bar'); bar.addEventListener('mousedown', (e) => e.preventDefault()); bar.addEventListener('click', press);
    box.addEventListener('pointermove', move); box.addEventListener('pointerdown', down); addEventListener('pointerup', up); addEventListener('blur', up); addEventListener('resize', size); addEventListener('keydown', type, true);
    const x = box.querySelector('.fl-x'); x.addEventListener('click', leave);
    requestAnimationFrame(() => { if (box) box.classList.add('on'); }); setTimeout(() => { if (on) document.body.classList.add('floating'); }, 1200);
    const hint = box.querySelector('.fl-hint'); setTimeout(() => hint.classList.add('gone'), 7000);
    Sound.sparkle(); Duo.float(true); here(); raf = requestAnimationFrame(frame);
  }
  function leave() {
    if (!on) return; up(); if (Inks.waiting && Duo.peer.fl) { clearTimeout(sendT); send(); } on = false; cancelAnimationFrame(raf); clearTimeout(sendT); sendT = 0; mine = cur = null;
    removeEventListener('pointerup', up); removeEventListener('blur', up); removeEventListener('resize', size); removeEventListener('keydown', type, true);
    document.body.classList.remove('floating'); Duo.float(false); Sound.soft();
    const b = box; box = null; b.classList.remove('on'); setTimeout(() => b.remove(), 900);
    if (window.Together) setTimeout(Together.next, 1500);
  }
  Duo.onChange(here);
  window.Float = { enter, leave, get on() { return on; } };
})();
