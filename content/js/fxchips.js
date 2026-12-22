/* Effect buttons that are also sliders. Each effect's button fills from the left with its level:
   drag along it, or swipe two fingers on the trackpad while over it, to set how much of that effect
   plays; tap to turn it on or off. A soft note climbs a pentatonic scale as the level changes. They stretch a little at the ends and spring back, and glow more
   the higher they go. Used by the sound panel and the Daily Page music menu. */
(function () {
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const clamp = (v) => Math.max(0, Math.min(1, v));

  function html(X) {
    return X.list.map((t) => {
      const v = X.playing ? X.level(t.id) : 0;
      return `<button class="fxc ${v > 0.001 ? 'on' : 'off'}" data-fxc="${esc(t.id)}" style="--c:${esc(t.c || '#ffc7a1')};--lv:${v.toFixed(3)}" title="${esc(t.note || t.title)}" aria-label="${esc(t.title)}"><span class="fxc-glow"></span><span class="fxc-fill"></span><span class="fxc-t">${esc(t.title)}</span></button>`;
    }).join('');
  }

  function paint(b, v) {
    b.style.setProperty('--lv', v.toFixed(3));
    const was = b.classList.contains('on'), now = v > 0.001;
    b.classList.toggle('on', now); b.classList.toggle('off', !now);
    if (was !== now) { b.classList.remove('flare'); void b.offsetWidth; b.classList.add(now ? 'flare' : 'fade'); setTimeout(() => b.classList.remove('flare', 'fade'), 700); }
  }

  // stretch past the ends, like a rubber band (Apple's overscroll feel)
  function stretch(b, over) {
    if (!over) { b.style.transform = ''; return; }
    const d = Math.sign(over) * Math.min(6, Math.sqrt(Math.abs(over)) * 1.1);
    b.style.transform = `translateX(${d.toFixed(1)}px) scaleX(${(1 + Math.abs(d) / 300).toFixed(3)})`;
  }
  function springBack(b) {
    b.classList.add('spring'); b.style.transform = '';
    setTimeout(() => b.classList.remove('spring'), 380);
  }

  // live(): cheap update while she drags (switch, section); done(): after she lets go
  function bind(root, X, onLive, done0) {
    const done = () => { done0 && done0(); setTimeout(wake, 200); };
    setTimeout(wake, 300);
    // keep every button in step (turning one on can bring the rest of her mix back)
    // only when Effects as a whole turns on or off do the other buttons need repainting
    let wasPlaying = X.playing;
    const live = () => {
      if (X.playing !== wasPlaying) {
        wasPlaying = X.playing;
        root.querySelectorAll('[data-fxc]').forEach((o) => paint(o, X.playing ? X.level(o.dataset.fxc) : 0));
        onLive && onLive();
      }
    };
    root.querySelectorAll('[data-fxc]').forEach((b) => {
      const id = b.dataset.fxc;
      let drag = null;
      b.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        b.setPointerCapture(e.pointerId);
        drag = { x0: e.clientX, v0: X.playing ? X.level(id) : 0, w: Math.max(80, b.offsetWidth), moved: false };
        b.classList.add('press');
      });
      b.addEventListener('pointermove', (e) => {
        if (!drag) return;
        const dx = e.clientX - drag.x0;
        if (!drag.moved && Math.abs(dx) < 4) return;
        if (!drag.moved) { drag.moved = true; b.classList.add('dragging'); }
        const raw = drag.v0 + dx / drag.w, v = clamp(raw);
        const over = raw > 1 ? (raw - 1) * drag.w : raw < 0 ? raw * drag.w : 0;
        stretch(b, over);
        clearTimeout(drag.back);
        if (over) drag.back = setTimeout(() => springBack(b), 120);   // don't stay stretched while she holds it at the end
        if (Math.abs(v - X.level(id)) > 0.002 || (v > 0) !== X.has(id)) { X.setLevel(id, v); paint(b, v); live(); if (window.Sound && Sound.stepTone) Sound.stepTone(id, v); }
      });
      const end = () => {
        if (!drag) return;
        const tap = !drag.moved; clearTimeout(drag.back); drag = null;
        b.classList.remove('press', 'dragging');
        if (tap) { X.toggle(id); const v = X.playing ? X.level(id) : 0; paint(b, v); live(); if (window.Sound && Sound.stepToggle) Sound.stepToggle(id, v > 0.001, v > 0.001 ? v : X.level(id) || 0.6); }
        springBack(b);
        done && done();
      };
      b.addEventListener('pointerup', end);
      b.addEventListener('pointercancel', end);
      b.addEventListener('click', (e) => e.preventDefault());
      // two fingers on the trackpad: swipe right or up for more, left or down for less
      // at either end it gives a little and springs straight back, and the trackpad's momentum
      // doesn't keep it pinned there
      // the wheel events are gathered and applied once per frame, so a fast swipe stays smooth
      let wheelT = null, backT = null, locked = false, pending = 0, raf = 0;
      const apply = () => {
        raf = 0;
        const d = pending; pending = 0;
        const cur = X.playing ? X.level(id) : 0, raw = cur + d, v = clamp(raw);
        if (raw > 1 || raw < 0) {
          if (!locked) {
            locked = true; stretch(b, raw > 1 ? 10 : -10);
            clearTimeout(backT); backT = setTimeout(() => springBack(b), 70);
          }
        } else if (Math.abs(d) > 0.0005) locked = false;
        if (Math.abs(v - cur) > 0.0005) { X.setLevel(id, v); paint(b, v); live(); if (window.Sound && Sound.stepTone) Sound.stepTone(id, v); }
      };
      b.addEventListener('wheel', (e) => {
        e.preventDefault();
        const k = e.deltaMode === 1 ? 16 : 1;
        pending += (e.deltaY - e.deltaX) * k / 260;
        if (!raf) raf = requestAnimationFrame(apply);
        if (!b.classList.contains('dragging')) b.classList.add('dragging');
        clearTimeout(wheelT);
        wheelT = setTimeout(() => { locked = false; b.classList.remove('dragging'); done && done(); }, 160);
      }, { passive: false });
    });
  }

  // Each button glows softly with its own sound: brighter on a wave, a crackle or a chime, dimmer between.
  // Measured against that effect's own average, so quiet ones shimmer too. Kept cheap: ~10 updates a
  // second (a CSS fade fills in between), only the glow layer's opacity changes and only when it moves
  // visibly, and it rests while she drags, while the panel is closed and when the app is away or idle.
  const follow = {};
  let ticking = false, lastT = 0;
  const resting = () => document.hidden || document.body.classList.contains('app-away') || document.body.classList.contains('app-still') || !!document.querySelector('.fxc.dragging, .fxc.press');
  function frame(t) {
    const X = window.Focus && Focus.Fx;
    const chips = X && X.playing ? [...document.querySelectorAll('.fxc.on')].filter((b) => !b.closest('.sp:not(.show)') && b.offsetParent) : [];
    if (!chips.length || resting()) { ticking = false; return; }
    requestAnimationFrame(frame);
    if (t - lastT < 100) return;
    lastT = t;
    for (const b of chips) {
      const g = b.firstElementChild; if (!g) continue;
      const id = b.dataset.fxc, r = X.rms(id), f = follow[id] || (follow[id] = { avg: r || 0.01, p: 0, shown: -1 });
      f.avg = f.avg * 0.97 + r * 0.03;
      const target = Math.max(0, Math.min(1, (r / Math.max(f.avg, 1e-4) - 0.55) / 1.3));
      f.p += (target - f.p) * (target > f.p ? 0.6 : 0.25);
      const o = Math.round(f.p * (0.25 + X.level(id) * 0.65) * 20) / 20;      // steps of 0.05: skip changes nobody would see
      if (o !== f.shown) { f.shown = o; g.style.opacity = o; }
    }
  }
  function wake() { if (!ticking && !resting()) { ticking = true; requestAnimationFrame(frame); } }
  // no polling: it starts when the buttons are shown (bind), when she lets go of one, comes back to the
  // app or moves over the panel, and stops by itself when none are on screen
  document.addEventListener('sound:change', wake);
  document.addEventListener('visibilitychange', wake);
  window.addEventListener('focus', wake);
  document.addEventListener('pointermove', (e) => { if (!ticking && e.target.closest && e.target.closest('.sp-fx, .mx-fx')) wake(); }, { passive: true });

  window.FxChips = { html, bind, wake };
})();
