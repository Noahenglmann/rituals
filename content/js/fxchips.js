/* Effect buttons that are also sliders. Each effect's button fills from the left with its level:
   drag along it, or swipe two fingers on the trackpad while over it, to set how much of that effect
   plays; tap to turn it on or off. They stretch a little at the ends and spring back, and glow more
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
    const d = Math.sign(over) * Math.min(14, Math.sqrt(Math.abs(over)) * 1.6);
    b.style.transform = `translateX(${d.toFixed(1)}px) scaleX(${(1 + Math.abs(d) / 220).toFixed(3)})`;
  }
  function springBack(b) {
    b.classList.add('spring'); b.style.transform = '';
    setTimeout(() => b.classList.remove('spring'), 600);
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
        stretch(b, raw > 1 ? (raw - 1) * drag.w : raw < 0 ? raw * drag.w : 0);
        if (Math.abs(v - X.level(id)) > 0.002 || (v > 0) !== X.has(id)) { X.setLevel(id, v); paint(b, v); live && live(); }
      });
      const end = () => {
        if (!drag) return;
        const tap = !drag.moved; drag = null;
        b.classList.remove('press', 'dragging');
        if (tap) { X.toggle(id); paint(b, X.playing ? X.level(id) : 0); live && live(); }
        springBack(b);
        done && done();
      };
      b.addEventListener('pointerup', end);
      b.addEventListener('pointercancel', end);
      b.addEventListener('click', (e) => e.preventDefault());
      // two fingers on the trackpad: swipe right or up for more, left or down for less
      let wheelT = null, over = 0;
      b.addEventListener('wheel', (e) => {
        e.preventDefault();
        const k = e.deltaMode === 1 ? 16 : 1;
        const d = (e.deltaY - e.deltaX) * k / 260;
        const cur = X.playing ? X.level(id) : 0, raw = cur + d, v = clamp(raw);
        if (raw > 1 || raw < 0) over = Math.max(-40, Math.min(40, over + (raw - v) * 160)); else over *= 0.5;
        stretch(b, over);
        if (Math.abs(v - cur) > 0.0005) { X.setLevel(id, v); paint(b, v); live && live(); }
        b.classList.add('dragging');
        clearTimeout(wheelT);
        wheelT = setTimeout(() => { over = 0; b.classList.remove('dragging'); springBack(b); done && done(); }, 160);
      }, { passive: false });
    });
  }

  window.FxChips = { html, bind };
})();
