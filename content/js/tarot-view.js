/* The card viewer: one card, full screen, that she can pick up and look at.
   Drag to turn it (a flick carries it further), pinch to zoom in where her fingers are, two fingers to move around
   once it's close. It stays however she leaves it, and Reset puts it back. Little trackpads in the corner show how, until she has done it. It only draws while something is moving, so it costs nothing at rest. */
(function () {
  const { Store, esc } = B;
  const { CARDS } = TarotCards;
  const MAX = 5, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  let v = null, list, at, opt, card, now, to, raf, last, drag, w, h, shutting, guide;

  // list: [{ c: card id, r: reversed, deck, p: its place }]. from(i): the card on the page it grows out of.
  // moved(i): she went to another card
  function show(cards, i, o = {}) {
    if (v) close(true);
    list = cards.map((x) => ({ ...x, r0: x.r })); at = i; opt = o; shutting = false; drag = null; moved = false;
    v = document.createElement('div'); v.className = 'tv'; v.setAttribute('role', 'dialog');
    v.innerHTML = `<div class="tv-bg"></div><div class="tv-scene"><div class="tv-card"></div></div>
      <button class="mv-x tv-x" aria-label="Close">${I('x')}</button>
      ${list.length > 1 ? `<button class="tz-a l" data-n="-1" aria-label="Previous card">${I('chevron-left')}</button><button class="tz-a r" data-n="1" aria-label="Next card">${I('chevron-right')}</button>` : ''}
      <div class="tv-foot"><div class="tv-name"></div><div class="tv-tools"><button id="tvOut" title="Zoom out" aria-label="Zoom out">${I('minus')}</button><button id="tvFlip">${I('rotate-3d')}<span>See the back</span></button><button id="tvTurn">${I('refresh-cw')}<span>Turn upside down</span></button><button id="tvReset" disabled>${I('rotate-ccw')}Reset</button><button id="tvIn" title="Zoom in" aria-label="Zoom in">${I('plus')}</button><button id="tvHow" title="Show me how" aria-label="Show me how to move the card">${I('hand')}</button></div></div>
      <div class="tv-how" inert></div>`;
    document.body.appendChild(v);
    card = v.querySelector('.tv-card');
    now = { x: 0, y: 0, z: 1, rx: 0, ry: 0, rz: 0 }; to = { ...now };
    fill(); place();
    const a = seat(); if (a) now = { ...now, ...a };
    draw();
    v.querySelector('.tv-x').addEventListener('click', () => close());
    v.querySelectorAll('[data-n]').forEach((b) => b.addEventListener('click', () => step(+b.dataset.n)));
    v.querySelector('#tvFlip').addEventListener('click', flip);
    v.querySelector('#tvTurn').addEventListener('click', turn);
    v.querySelector('#tvReset').addEventListener('click', reset);
    v.querySelector('#tvHow').addEventListener('click', () => { Sound.tap(); if (guide) hideHow(true); else showHow(); });
    v.querySelector('#tvIn').addEventListener('click', () => zoom(1.6)); v.querySelector('#tvOut').addEventListener('click', () => zoom(1 / 1.6));
    const S = v.querySelector('.tv-scene');
    S.addEventListener('pointerdown', down); S.addEventListener('pointermove', move); S.addEventListener('pointerup', up); S.addEventListener('pointercancel', up);
    S.addEventListener('pointerleave', () => { if (!drag && home()) { to.rx = 0; to.ry = 0; go(); } });
    S.addEventListener('dblclick', (e) => { if (to.z > 1.05) { to.z = 1; to.x = to.y = 0; go(); } else zoom(2.6, e.clientX, e.clientY); });
    v.addEventListener('wheel', wheel, { passive: false });
    window.addEventListener('keydown', key, true); addEventListener('resize', onSize);
    v.offsetWidth; v.classList.add('show'); go(); Sound.tarot('swap');
    guide = null; if (!Store.get('cardGuide', false)) setTimeout(() => { if (v && !shutting && !guide) showHow(); }, 700);
  }
  const deckAt = () => Tarot.deckOf(list[at].deck);
  function fill() {
    const x = list[at], d = deckAt(), c = CARDS[x.c];
    v.setAttribute('aria-label', c.name);
    // the paper has a little thickness: a few plain sheets between the two pictures
    card.innerHTML = `${[-1.5, -0.75, 0, 0.75, 1.5].map((z) => `<i class="tv-paper" style="transform:translateZ(${z}px)"></i>`).join('')}
      <div class="tv-side ${x.r ? 'rev' : ''}">${Tarot.face(d, x.c)}<b></b></div><div class="tv-side behind"><img src="${Tarot.back(d)}" alt="" draggable="false"><b></b></div>`;
    name();
  }
  function name() {
    const x = list[at], c = CARDS[x.c];
    v.querySelector('#tvTurn span').textContent = x.r ? 'Turn upright' : 'Turn upside down';
    v.querySelector('.tv-name').innerHTML = `${x.p ? `<span class="eyebrow">${esc(x.p)}</span>` : ''}<h2>${esc(c.name)}${x.r ? ' <small>reversed</small>' : ''}</h2><p>${esc((x.r ? c.kRev : c.kUp).slice(0, 3).join(', '))}</p>`;
  }
  function place() {
    const d = deckAt(), room = innerHeight - 236;
    h = Math.min(room, 900, (innerWidth - 220) / d.ar); w = h * d.ar;
    card.style.width = w + 'px'; card.style.height = h + 'px'; card.style.left = (innerWidth - w) / 2 + 'px'; card.style.top = 34 + (room - h) / 2 + 'px';
  }
  const mid = () => ({ x: innerWidth / 2, y: 34 + (innerHeight - 236) / 2 });
  // where the card sits on the page behind, as a position and size for this one
  function seat() {
    const n = opt.from && opt.from(at), r = n && n.isConnected && n.getBoundingClientRect(); if (!r || !r.width) return null;
    const m = mid(); return { x: r.left + r.width / 2 - m.x, y: r.top + r.height / 2 - m.y, z: Math.min(r.width / w, r.height / h) };
  }
  function onSize() { if (!v) return; place(); hold(); go(); }

  // ---- moving: everything eases toward where it should be ----
  const side = () => Math.round(to.ry / 180) * 180;
  function hold() { const mx = Math.max(0, (w * to.z - innerWidth) / 2 + 90), my = Math.max(0, (h * to.z - innerHeight) / 2 + 130); to.x = to.z > 1.05 ? clamp(to.x, -mx, mx) : 0; to.y = to.z > 1.05 ? clamp(to.y, -my, my) : 0; }
  // where a card starts out: facing her, the way it was drawn. Leaning a little toward the pointer still counts
  let moved = false;
  const home = () => !moved;
  function touched() { if (!moved) { moved = true; v.querySelector('#tvReset').disabled = false; } }
  function reset() {
    if (shutting || !moved) return;
    to = { x: 0, y: 0, z: 1, rx: 0, ry: Math.round(to.ry / 360) * 360, rz: Math.round(to.rz / 360) * 360 };
    // forget whole turns, so it goes back the short way
    now.ry -= to.ry; to.ry = 0; now.rz -= to.rz; to.rz = 0;
    list[at].r = list[at].r0; name(); fresh(); Sound.tarot('place'); go();
  }
  function fresh() { moved = false; v.querySelector('#tvReset').disabled = true; }
  function go() { const s = side() % 360 ? 'See the front' : 'See the back', b = v.querySelector('#tvFlip span'); if (b.textContent !== s) b.textContent = s; if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } }
  function tick(t) {
    raf = 0; if (!v) return;
    const dt = Math.min(50, t - last); last = t;
    const k = 1 - Math.exp(-dt / (drag ? 45 : shutting ? 85 : 130)); let far = 0;
    for (const q of ['x', 'y', 'z', 'rx', 'ry', 'rz']) { const e = to[q] - now[q]; far = Math.max(far, Math.abs(e) * (q === 'z' ? 200 : 1)); now[q] += e * k; }
    if (far < 0.08) { Object.assign(now, to); draw(); return; }
    draw(); raf = requestAnimationFrame(tick);
  }
  function draw() {
    card.style.transform = `translate3d(${now.x.toFixed(2)}px, ${now.y.toFixed(2)}px, 0) scale(${now.z.toFixed(4)}) rotateX(${now.rx.toFixed(2)}deg) rotateY(${now.ry.toFixed(2)}deg) rotateZ(${now.rz.toFixed(2)}deg)`;
    // light slides across it as it turns
    const s = Math.sin(now.ry * Math.PI / 180), lean = Math.min(1, Math.abs(s) * 1.5 + Math.abs(now.rx) / 60);
    card.style.setProperty('--at', (50 - s * 95 + now.rx * 0.9).toFixed(1) + '%'); card.style.setProperty('--li', (lean * 0.55).toFixed(3));
    v.classList.toggle('near', to.z > 1.05);
  }

  // ---- how to move it: three little trackpads. A row is ticked off when she does it, and once she has zoomed and
  // moved around by herself they don't come back, unless she asks (the hand button) ----
  const PADS = [['drag', 'Click and drag', 'Turn it around', 1], ['pinch', 'Pinch', 'Zoom in and out', 2], ['pan', 'Slide two fingers', 'Move around once it’s close', 2]];
  function showHow() {
    const n = v.querySelector('.tv-how'); guide = { zoom: false, pan: false };
    n.innerHTML = `${PADS.map(([k, t, s, f]) => `<div class="tp-row" data-how="${k}"><span class="tp ${k}" aria-hidden="true"><i class="tp-card">${I('sun')}</i>${'<b></b>'.repeat(f)}</span><span class="tp-t"><b>${t}</b><span>${s}</span></span>${I('check')}</div>`).join('')}<button class="tr-link">Got it</button>`;
    n.querySelector('button').addEventListener('click', () => { Sound.tap(); hideHow(true); });
    n.inert = false; n.offsetWidth; n.classList.add('show');
  }
  function hideHow(known) { if (!guide) return; guide = null; if (known) Store.set('cardGuide', true); const n = v.querySelector('.tv-how'); n.classList.remove('show'); n.inert = true; }
  function did(k) {
    if (!guide) return; const r = v.querySelector(`[data-how="${k}"]`); if (r) r.classList.add('did');
    if (k === 'pinch') guide.zoom = true; if (k === 'pan') guide.pan = true;
    if (guide.zoom && guide.pan && !guide.done) { guide.done = true; const g = guide; setTimeout(() => { if (v && guide === g) hideHow(true); }, 1500); }
  }

  function down(e) {
    if (e.button || shutting) return;
    drag = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, vx: 0, vy: 0, side: side(), t: e.timeStamp, on: !!e.target.closest('.tv-card') };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
    v.classList.add('held');
  }
  function move(e) {
    if (shutting) return;
    if (!drag) {   // just passing over: it leans a little toward the pointer
      if (!home() || e.pointerType === 'touch') return;
      const m = mid(); to.ry = clamp((e.clientX - m.x) / w, -1, 1) * 9; to.rx = -clamp((e.clientY - m.y) / h, -1, 1) * 7; go(); return;
    }
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y, dt = Math.max(1, e.timeStamp - drag.t);
    drag.x = e.clientX; drag.y = e.clientY; drag.t = e.timeStamp; drag.vx = drag.vx * 0.6 + (dx / dt) * 0.4; drag.vy = drag.vy * 0.6 + (dy / dt) * 0.4;
    if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 4) { drag.far = true; touched(); did(to.z > 1.05 ? 'pan' : 'drag'); }
    if (to.z > 1.05) { to.x += dx; to.y += dy; hold(); } else { to.ry += dx * 0.5; to.rx = clamp(to.rx - dy * 0.4, -80, 80); }
    go();
  }
  function up(e) {
    if (!drag) return; const g = drag; drag = null; v.classList.remove('held');
    if (!g.far) { if (!g.on && to.z <= 1.05 && e.type === 'pointerup') close(); return; }   // a tap beside the card closes it
    if (to.z > 1.05) return;
    // let go mid-swing and it carries on a little, then stays there
    if (e.timeStamp - g.t < 60) { to.ry += clamp(g.vx * 90, -150, 150); const e90 = (((to.ry % 180) + 180) % 180) - 90; if (Math.abs(e90) < 20) to.ry += (e90 < 0 ? -20 : 20) - e90; /* never come to rest edge-on, where there's nothing to see */ to.rx = clamp(to.rx - clamp(g.vy * 40, -40, 40), -80, 80); }
    if (side() !== g.side) Sound.tarot('turn');
    go();
  }
  function wheel(e) {
    e.preventDefault(); if (shutting) return;
    const u = e.deltaMode === 1 ? 16 : 1; touched();
    if (e.ctrlKey) { did('pinch'); zoom(Math.exp(clamp(-e.deltaY * u, -40, 40) * 0.012), e.clientX, e.clientY); return; }   // a pinch arrives as a wheel with ctrl
    if (to.z > 1.05) { did('pan'); to.x -= e.deltaX * u; to.y -= e.deltaY * u; hold(); } else { to.ry -= clamp(e.deltaX * u, -60, 60) * 0.4; to.rx = clamp(to.rx + clamp(e.deltaY * u, -60, 60) * 0.25, -80, 80); }
    go();
  }
  // the spot under her fingers stays under them
  function zoom(f, cx, cy) {
    const m = mid(), z = clamp(to.z * f, 1, MAX), k = z / to.z;
    if (cx === undefined) { cx = m.x; cy = m.y; }
    to.x = (cx - m.x) - ((cx - m.x) - to.x) * k; to.y = (cy - m.y) - ((cy - m.y) - to.y) * k; to.z = z < 1.03 ? 1 : z; if (home()) to.rx = to.ry = 0; touched();
    hold(); go();
  }
  // the other side of the card, and back again
  function flip() { touched(); to.ry = side() + (side() % 360 ? -180 : 180); to.rx = 0; Sound.tarot('turn'); go(); }
  // upright or reversed, only for looking: it doesn't change the reading
  function turn() { touched(); const x = list[at] = { ...list[at], r: list[at].r ? 0 : 1 }; to.rz += x.r ? 180 : -180; name(); Sound.tarot('swap'); go(); }
  function step(n) {
    if (list.length < 2 || shutting) return;
    at = (at + n + list.length) % list.length; Sound.tarot('swap');
    if (opt.moved) opt.moved(at);
    list[at].r = list[at].r0; fresh(); fill(); place(); to = { x: 0, y: 0, z: 1, rx: 0, ry: 0, rz: 0 }; now = { x: n * 90, y: 0, z: 0.96, rx: 0, ry: n * 38, rz: 0 }; draw(); go();
    card.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220 });
  }
  function key(e) {
    if (e.metaKey) return;
    const k = { Escape: () => close(), ArrowRight: () => step(1), ArrowLeft: () => step(-1), ' ': flip, Enter: flip, '+': () => zoom(1.4), '=': () => zoom(1.4), '-': () => zoom(1 / 1.4), 0: reset }[e.key];
    e.stopImmediatePropagation(); if (k) { e.preventDefault(); k(); }
  }
  function close(quick) {
    if (!v || (shutting && !quick)) return;
    window.removeEventListener('keydown', key, true); removeEventListener('resize', onSize);
    const x = v, done = () => { x.remove(); if (v === x) { v = null; cancelAnimationFrame(raf); raf = 0; } };
    if (quick) return done();
    shutting = true; drag = null; x.classList.remove('show'); Sound.soft();
    const s = seat(); to = { rx: 0, rz: 0, ry: side(), ...(s || { x: 0, y: 0, z: 0.92 }) }; if (to.ry % 360) to.ry += 180; go();
    setTimeout(done, 340);
  }
  window.TarotView = { show, close, flip, zoom, get open() { return !!v && !shutting; } };
})();
