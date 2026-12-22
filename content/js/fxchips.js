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
      return `<button class="fxc ${v > 0.001 ? 'on' : 'off'}" data-fxc="${esc(t.id)}" style="--c:${esc(t.c || '#ffc7a1')};--lv:${v.toFixed(3)}" title="${esc(t.note || t.title)}" aria-label="${esc(t.title)}"><span class="fxc-fill"></span><span class="fxc-t">${esc(t.title)}</span></button>`;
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
  function bind(root, X, onLive, done) {
    // keep every button in step (turning one on can bring the rest of her mix back)
    const live = () => {
      root.querySelectorAll('[data-fxc]').forEach((o) => { const v = X.playing ? X.level(o.dataset.fxc) : 0; if (Math.abs(parseFloat(o.style.getPropertyValue('--lv')) - v) > 0.001) paint(o, v); });
      onLive && onLive();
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
        if (Math.abs(v - X.level(id)) > 0.002 || (v > 0) !== X.has(id)) { X.setLevel(id, v); paint(b, v); live && live(); if (window.Sound && Sound.stepTone) Sound.stepTone(id, v); }
      });
      const end = () => {
        if (!drag) return;
        const tap = !drag.moved; clearTimeout(drag.back); drag = null;
        b.classList.remove('press', 'dragging');
        if (tap) { X.toggle(id); const v = X.playing ? X.level(id) : 0; paint(b, v); live && live(); if (window.Sound && Sound.stepToggle) Sound.stepToggle(id, v > 0.001, v > 0.001 ? v : X.level(id) || 0.6); }
        springBack(b);
        done && done();
      };
      b.addEventListener('pointerup', end);
      b.addEventListener('pointercancel', end);
      b.addEventListener('click', (e) => e.preventDefault());
      // two fingers on the trackpad: swipe right or up for more, left or down for less
      // at either end it gives a little and springs straight back, and the trackpad's momentum
      // doesn't keep it pinned there
      let wheelT = null, backT = null, locked = false;
      b.addEventListener('wheel', (e) => {
        e.preventDefault();
        const k = e.deltaMode === 1 ? 16 : 1;
        const d = (e.deltaY - e.deltaX) * k / 260;
        const cur = X.playing ? X.level(id) : 0, raw = cur + d, v = clamp(raw);
        if (raw > 1 || raw < 0) {
          if (!locked) {
            locked = true; stretch(b, raw > 1 ? 10 : -10);
            clearTimeout(backT); backT = setTimeout(() => springBack(b), 70);
          }
        } else if (Math.abs(d) > 0.0005) locked = false;
        if (Math.abs(v - cur) > 0.0005) { X.setLevel(id, v); paint(b, v); live && live(); if (window.Sound && Sound.stepTone) Sound.stepTone(id, v); }
        b.classList.add('dragging');
        clearTimeout(wheelT);
        wheelT = setTimeout(() => { locked = false; b.classList.remove('dragging'); done && done(); }, 160);
      }, { passive: false });
    });
  }

  // Each button glows softly with its own sound: brighter on a wave, a crackle or a chime, dimmer between.
  // Measured against that effect's own average, so quiet ones shimmer too. Runs at ~20 fps only while a
  // button is on screen and the app is in use (power.js sets body.app-away / app-still), else it rests.
  const follow = {};
  let ticking = false, lastT = 0;
  function visibleChips() {
    return [...document.querySelectorAll('.fxc.on')].filter((b) => b.offsetParent && !b.closest('.sp:not(.show)'));
  }
  function frame(t) {
    const X = window.Focus && Focus.Fx, chips = X && X.playing ? visibleChips() : [];
    const rest = document.hidden || document.body.classList.contains('app-away') || document.body.classList.contains('app-still');
    if (!chips.length || rest) {
      document.querySelectorAll('.fxc[style*="--pulse"]').forEach((b) => b.style.removeProperty('--pulse'));
      ticking = false; return;
    }
    requestAnimationFrame(frame);
    if (t - lastT < 50) return;
    lastT = t;
    for (const b of chips) {
      const id = b.dataset.fxc, r = X.rms(id), f = follow[id] || (follow[id] = { avg: r || 0.01, p: 0 });
      f.avg = f.avg * 0.985 + r * 0.015;
      const target = Math.max(0, Math.min(1, (r / Math.max(f.avg, 1e-4) - 0.55) / 1.3));
      f.p += (target - f.p) * (target > f.p ? 0.55 : 0.12);       // quick to brighten, slow to fade
      b.style.setProperty('--pulse', f.p.toFixed(3));
    }
  }
  function wake() { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }
  setInterval(wake, 1000);             // picks the glow back up when the panel opens or she comes back
  document.addEventListener('sound:change', wake);

  window.FxChips = { html, bind, wake };
})();
