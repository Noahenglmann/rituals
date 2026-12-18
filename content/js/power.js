/* Keeping her battery: the app rests when she isn't looking at it.
   - away: the window is hidden, minimized, covered, or she's in another app. Everything decorative stops.
   - still: the app is in front but she hasn't touched it for a while. The sky slows right down and the
     looping glows pause.
   Focus music is never touched: it keeps playing however the app rests. */
(function () {
  const STILL_AFTER = 90 * 1000;
  let away = document.hidden || !document.hasFocus(), still = false, lastInput = performance.now(), stillT = 0;
  const subs = [];
  function apply() {
    document.body.classList.toggle('app-away', away);
    document.body.classList.toggle('app-still', still && !away);
    for (const f of subs) { try { f(state()); } catch {} }
  }
  const state = () => ({ away, still: still && !away, rest: away || still });
  function wake() {
    lastInput = performance.now();
    if (still) { still = false; apply(); }
    clearTimeout(stillT); stillT = setTimeout(() => { if (performance.now() - lastInput >= STILL_AFTER - 50) { still = true; apply(); } }, STILL_AFTER);
  }
  const setAway = (v) => { if (v !== away) { away = v; apply(); } if (!v) wake(); };
  document.addEventListener('visibilitychange', () => setAway(document.hidden || !document.hasFocus()));
  window.addEventListener('blur', () => setAway(true));
  window.addEventListener('focus', () => setAway(document.hidden));
  // any touch of the keyboard, mouse or trackpad wakes it (passive, so it costs nothing while she types)
  for (const ev of ['pointermove', 'pointerdown', 'keydown', 'wheel']) window.addEventListener(ev, () => { if (still || performance.now() - lastInput > 1000) wake(); else lastInput = performance.now(); }, { passive: true, capture: true });
  B.power = { get away() { return away; }, get still() { return still && !away; }, onChange(f) { subs.push(f); }, wake };
  apply(); wake();
})();
