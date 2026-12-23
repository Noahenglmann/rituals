/* The card viewer: one card, full screen, that she can pick up and look at.
   Drag to turn it (a flick turns it right over), pinch to zoom in where her fingers are, two fingers to move around
   once it's close. It only draws while something is moving, so it costs nothing at rest. */
(function () {
  const { esc } = B;
  const { CARDS } = TarotCards;
  const MAX = 5, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  let v = null, list, at, opt, card, now, to, raf, last, drag, calmT, w, h, shutting, hint;

  // list: [{ c: card id, r: reversed, deck, p: its place }]. from(i): the card on the page it grows out of.
  // moved(i): she went to another card
  function show(cards, i, o = {}) {
    if (v) close(true);
    list = cards; at = i; opt = o; shutting = false; drag = null; hint = true;
    v = document.createElement('div'); v.className = 'tv'; v.setAttribute('role', 'dialog');
    v.innerHTML = `<div class="tv-bg"></div><div class="tv-scene"><div class="tv-card"></div></div>
      <button class="mv-x tv-x" aria-label="Close">${I('x')}</button>
      ${list.length > 1 ? `<button class="tz-a l" data-n="-1" aria-label="Previous card">${I('chevron-left')}</button><button class="tz-a r" data-n="1" aria-label="Next card">${I('chevron-right')}</button>` : ''}
      <div class="tv-foot"><div class="tv-name"></div><div class="tv-tools"><button id="tvOut" title="Zoom out" aria-label="Zoom out">${I('minus')}</button><button id="tvFlip">${I('rotate-3d')}Turn it over</button><button id="tvIn" title="Zoom in" aria-label="Zoom in">${I('plus')}</button></div>
        <div class="tv-hint">Drag to turn it. Pinch to look closer.</div></div>`;
    document.body.appendChild(v);
    card = v.querySelector('.tv-card');
    now = { x: 0, y: 0, z: 1, rx: 0, ry: 0 }; to = { ...now };
    fill(); place();
    const a = seat(); if (a) now = { ...now, ...a };
    draw();
    v.querySelector('.tv-x').addEventListener('click', () => close());
    v.querySelectorAll('[data-n]').forEach((b) => b.addEventListener('click', () => step(+b.dataset.n)));
    v.querySelector('#tvFlip').addEventListener('click', flip);
    v.querySelector('#tvIn').addEventListener('click', () => zoom(1.6)); v.querySelector('#tvOut').addEventListener('click', () => zoom(1 / 1.6));
    const S = v.querySelector('.tv-scene');
    S.addEventListener('pointerdown', down); S.addEventListener('pointermove', move); S.addEventListener('pointerup', up); S.addEventListener('pointercancel', up);
    S.addEventListener('pointerleave', () => { if (!drag && to.z < 1.05) { to.rx = 0; to.ry = side(); go(); } });
    S.addEventListener('dblclick', (e) => { if (to.z > 1.05) { to.z = 1; to.x = to.y = 0; go(); } else zoom(2.6, e.clientX, e.clientY); });
    v.addEventListener('wheel', wheel, { passive: false });
    window.addEventListener('keydown', key, true); addEventListener('resize', onSize);
    v.offsetWidth; v.classList.add('show'); go(); Sound.tarot('swap');
  }
  const deckAt = () => Tarot.deckOf(list[at].deck);
  function fill() {
    const x = list[at], d = deckAt(), c = CARDS[x.c];
    v.setAttribute('aria-label', c.name);
    // the paper has a little thickness: a few plain sheets between the two pictures
    card.innerHTML = `${[-1.5, -0.75, 0, 0.75, 1.5].map((z) => `<i class="tv-paper" style="transform:translateZ(${z}px)"></i>`).join('')}
      <div class="tv-side ${x.r ? 'rev' : ''}">${Tarot.face(d, x.c)}<b></b></div><div class="tv-side behind"><img src="${Tarot.back(d)}" alt="" draggable="false"><b></b></div>`;
    v.querySelector('.tv-name').innerHTML = `${x.p ? `<span class="eyebrow">${esc(x.p)}</span>` : ''}<h2>${esc(c.name)}${x.r ? ' <small>reversed</small>' : ''}</h2><p>${esc((x.r ? c.kRev : c.kUp).slice(0, 3).join(', '))}</p>`;
  }
  function place() {
    const d = deckAt(), room = innerHeight - 214;
    h = Math.min(room, 900, (innerWidth - 220) / d.ar); w = h * d.ar;
    card.style.width = w + 'px'; card.style.height = h + 'px'; card.style.left = (innerWidth - w) / 2 + 'px'; card.style.top = 34 + (room - h) / 2 + 'px';
  }
  const mid = () => ({ x: innerWidth / 2, y: 34 + (innerHeight - 214) / 2 });
  // where the card sits on the page behind, as a position and size for this one
  function seat() {
    const n = opt.from && opt.from(at), r = n && n.isConnected && n.getBoundingClientRect(); if (!r || !r.width) return null;
    const m = mid(); return { x: r.left + r.width / 2 - m.x, y: r.top + r.height / 2 - m.y, z: Math.min(r.width / w, r.height / h) };
  }
  function onSize() { if (!v) return; place(); hold(); go(); }

  // ---- moving: everything eases toward where it should be ----
  const side = () => Math.round(to.ry / 180) * 180;
  function hold() { const mx = Math.max(0, (w * to.z - innerWidth) / 2 + 90), my = Math.max(0, (h * to.z - innerHeight) / 2 + 130); to.x = to.z > 1.05 ? clamp(to.x, -mx, mx) : 0; to.y = to.z > 1.05 ? clamp(to.y, -my, my) : 0; }
  function go() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } }
  function tick(t) {
    raf = 0; if (!v) return;
    const dt = Math.min(50, t - last); last = t;
    const k = 1 - Math.exp(-dt / (drag ? 45 : shutting ? 85 : 130)); let far = 0;
    for (const q of ['x', 'y', 'z', 'rx', 'ry']) { const e = to[q] - now[q]; far = Math.max(far, Math.abs(e) * (q === 'z' ? 200 : 1)); now[q] += e * k; }
    if (far < 0.08) { Object.assign(now, to); draw(); return; }
    draw(); raf = requestAnimationFrame(tick);
  }
  function draw() {
    card.style.transform = `translate3d(${now.x.toFixed(2)}px, ${now.y.toFixed(2)}px, 0) scale(${now.z.toFixed(4)}) rotateX(${now.rx.toFixed(2)}deg) rotateY(${now.ry.toFixed(2)}deg)`;
    // light slides across it as it turns
    const s = Math.sin(now.ry * Math.PI / 180), lean = Math.min(1, Math.abs(s) * 1.5 + Math.abs(now.rx) / 60);
    card.style.setProperty('--at', (50 - s * 95 + now.rx * 0.9).toFixed(1) + '%'); card.style.setProperty('--li', (lean * 0.55).toFixed(3));
    v.classList.toggle('near', to.z > 1.05);
  }
  function calm(ms = 160) { clearTimeout(calmT); calmT = setTimeout(() => { if (v && !drag) { to.rx = 0; to.ry = side(); go(); } }, ms); }
  const used = () => { if (hint) { hint = false; v.classList.add('known'); } };

  function down(e) {
    if (e.button || shutting) return;
    drag = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, vx: 0, t: e.timeStamp, on: !!e.target.closest('.tv-card') };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
    v.classList.add('held');
  }
  function move(e) {
    if (shutting) return;
    if (!drag) {   // just passing over: it leans a little toward the pointer
      if (to.z > 1.05 || e.pointerType === 'touch') return;
      const m = mid(); to.ry = side() + clamp((e.clientX - m.x) / w, -1, 1) * 9; to.rx = -clamp((e.clientY - m.y) / h, -1, 1) * 7; go(); return;
    }
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y, dt = Math.max(1, e.timeStamp - drag.t);
    drag.x = e.clientX; drag.y = e.clientY; drag.t = e.timeStamp; drag.vx = drag.vx * 0.6 + (dx / dt) * 0.4;
    if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 4) { drag.far = true; used(); }
    if (to.z > 1.05) { to.x += dx; to.y += dy; hold(); } else { to.ry += dx * 0.5; to.rx = clamp(to.rx - dy * 0.4, -65, 65); }
    go();
  }
  function up(e) {
    if (!drag) return; const g = drag; drag = null; v.classList.remove('held');
    if (!g.far) { if (!g.on && to.z <= 1.05 && e.type === 'pointerup') close(); return; }   // a tap beside the card closes it
    if (to.z > 1.05) return;
    if (e.timeStamp - g.t < 60) to.ry += clamp(g.vx * 90, -150, 150);   // a flick carries on turning
    const was = Math.abs(Math.round(now.ry / 180) - Math.round(to.ry / 180)) > 0; to.ry = side(); to.rx = 0; if (was) Sound.tarot('turn');
    go();
  }
  function wheel(e) {
    e.preventDefault(); if (shutting) return;
    const u = e.deltaMode === 1 ? 16 : 1;
    if (e.ctrlKey) { zoom(Math.exp(clamp(-e.deltaY * u, -40, 40) * 0.012), e.clientX, e.clientY); return; }   // a pinch arrives as a wheel with ctrl
    used();
    if (to.z > 1.05) { to.x -= e.deltaX * u; to.y -= e.deltaY * u; hold(); } else { to.ry -= clamp(e.deltaX * u, -60, 60) * 0.4; to.rx = clamp(to.rx + clamp(e.deltaY * u, -60, 60) * 0.25, -50, 50); calm(); }
    go();
  }
  // the spot under her fingers stays under them
  function zoom(f, cx, cy) {
    const m = mid(), z = clamp(to.z * f, 1, MAX), k = z / to.z; used();
    if (cx === undefined) { cx = m.x; cy = m.y; }
    to.x = (cx - m.x) - ((cx - m.x) - to.x) * k; to.y = (cy - m.y) - ((cy - m.y) - to.y) * k; to.z = z < 1.03 ? 1 : z; to.rx = 0; to.ry = side();
    hold(); go();
  }
  function flip() { used(); to.ry = side() + 180; to.rx = 0; Sound.tarot('turn'); go(); }
  function step(n) {
    if (list.length < 2 || shutting) return;
    at = (at + n + list.length) % list.length; Sound.tarot('swap');
    if (opt.moved) opt.moved(at);
    fill(); place(); to = { x: 0, y: 0, z: 1, rx: 0, ry: 0 }; now = { x: n * 90, y: 0, z: 0.96, rx: 0, ry: n * 38 }; draw(); go();
    card.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220 });
  }
  function key(e) {
    if (e.metaKey) return;
    const k = { Escape: () => close(), ArrowRight: () => step(1), ArrowLeft: () => step(-1), ' ': flip, Enter: flip, '+': () => zoom(1.4), '=': () => zoom(1.4), '-': () => zoom(1 / 1.4) }[e.key];
    e.stopImmediatePropagation(); if (k) { e.preventDefault(); k(); }
  }
  function close(quick) {
    if (!v || (shutting && !quick)) return;
    clearTimeout(calmT); window.removeEventListener('keydown', key, true); removeEventListener('resize', onSize);
    const x = v, done = () => { x.remove(); if (v === x) { v = null; cancelAnimationFrame(raf); raf = 0; } };
    if (quick) return done();
    shutting = true; drag = null; x.classList.remove('show'); Sound.soft();
    const s = seat(); to = { rx: 0, ry: side(), ...(s || { x: 0, y: 0, z: 0.92 }) }; if (to.ry % 360) to.ry += 180; go();
    setTimeout(done, 340);
  }
  window.TarotView = { show, close, flip, zoom, get open() { return !!v && !shutting; } };
})();
