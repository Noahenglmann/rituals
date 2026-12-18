/* Moves between the views and wires up the little global bits. */
(function () {
  const nav = document.getElementById('nav');
  const glow = document.getElementById('navGlow');
  let current = 'home';
  let lastDay = B.Dates.today();

  function placeGlow() {
    const b = nav.querySelector(`button[data-view="${current}"]`);
    if (!b) return;
    glow.style.left = b.offsetLeft + 'px';
    glow.style.width = b.offsetWidth + 'px';
  }
  function go(view) {
    if (!document.getElementById('view-' + view)) return;
    const prev = B.views[current];
    if (prev && prev.onHide && current !== view) prev.onHide();
    current = view;
    nav.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.view === view));
    document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === 'view-' + view));
    placeGlow();
    glow.style.opacity = view === 'settings' ? '0' : '1';
    document.getElementById('settingsBtn').classList.toggle('on', view === 'settings');
    const v = B.views[view];
    if (v && v.onShow) v.onShow();
    B.Store.set('lastView', view);
  }
  B.go = go;
  B.current = () => current;

  nav.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { Sound.tap(); go(b.dataset.view); }));
  // games she has switched off in Settings stay out of the top bar
  B.applyNav = () => {
    const hidden = B.Store.get('hiddenGames', []);
    nav.querySelectorAll('button').forEach((b) => b.classList.toggle('hidden', hidden.includes(b.dataset.view)));
    placeGlow();
  };
  B.applyNav();
  const sb = document.getElementById('settingsBtn');
  sb.addEventListener('click', () => { Sound.tap(); go(current === 'settings' ? 'home' : 'settings'); });
  window.addEventListener('resize', placeGlow);

  document.addEventListener('keydown', (e) => {
    if (document.getElementById('modalBack').classList.contains('show')) return;
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'textarea' || tag === 'input') return;
    const v = B.views[current];
    if (v && v.onKey) v.onKey(e);
  });

  const st = document.getElementById('soundToggle');
  const paintSound = () => st.classList.toggle('off', !Sound.on);
  st.addEventListener('click', () => { Sound.toggle(); paintSound(); if (Sound.on) Sound.chime(2); });
  paintSound();

  // When a new day starts while the app is open, refresh what she sees.
  setInterval(() => {
    const t = B.Dates.today();
    if (t !== lastDay) { lastDay = t; const v = B.views[current]; if (v && v.onShow) v.onShow(); }
  }, 30000);

  // Start on Today each time the app opens: the simplest place to begin.
  document.fonts.ready.then(() => { go('home'); });
  go('home');
  setTimeout(placeGlow, 50);
})();
