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
  // the top bar takes as much room as it needs, but stays clear of the window's close buttons
  function fitNav() {
    const room = innerWidth - 2 * (innerHeight >= screen.height ? 12 : 80);
    nav.classList.remove('fit1', 'fit2', 'fit3');
    for (const c of ['fit1', 'fit2', 'fit3']) { if (nav.offsetWidth <= room) break; nav.classList.add(c); }
    placeGlow();
  }
  function go(view) {
    if (!document.getElementById('view-' + view)) return;
    if (view === 'writing' && current !== 'writing') Sound.pen();
    const prev = B.views[current];
    if (prev && prev.onHide && current !== view) prev.onHide();
    current = view;
    nav.querySelectorAll('button[data-view]').forEach((b) => b.classList.toggle('active', b.dataset.view === view));
    if (nav.classList.contains('fit3')) fitNav();
    document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === 'view-' + view));
    placeGlow();
    glow.style.opacity = view === 'settings' ? '0' : '1';
    document.getElementById('settingsBtn').classList.toggle('on', view === 'settings');
    const v = B.views[view];
    if (v && v.onShow) v.onShow();
    if (!(window.Breath && Breath.open_)) Duo.at(view);
    B.Store.set('lastView', view);
    B.paintDone();
  }
  B.go = go;
  B.current = () => current;

  nav.querySelectorAll('button[data-view]').forEach((b) => b.addEventListener('click', () => {
    // Breathe isn't a page: it opens the full-screen breathing room over wherever she is
    if (b.dataset.view === 'breathe') { if (window.Breath) Breath.open(); return; }
    Sound.nav(b.dataset.view); go(b.dataset.view);
  }));
  // games she has switched off in Settings stay out of the top bar
  B.applyNav = () => {
    const hidden = B.Store.get('hiddenGames', []);
    // Tarot and Breathe are tabs only once she adds them
    nav.querySelectorAll('button[data-view]').forEach((b) => b.classList.toggle('hidden', b.dataset.view === 'tarot' ? !Tarot.isOn() : b.dataset.view === 'breathe' ? !B.Store.get('breatheTab', false) : hidden.includes(b.dataset.view)));
    B.orderNav();
    fitNav(); paintDot();
  };
  // a tab fills in once she's done (or played) that one today
  B.paintDone = () => {
    nav.querySelectorAll('button[data-view]').forEach((b) => {
      const v = B.views[b.dataset.view]; if (b.dataset.view === 'home') return;
      let done = B.playedToday(b.dataset.view);
      try { if (!done && v && v.status) done = !!v.status().done; } catch (e) {}
      b.classList.toggle('done', done);
    });
  };
  // a dot on the tab the other one is in: Bubsy is green, noah is blue
  const dot = document.createElement('i'); dot.className = 'duo-dot'; dot.setAttribute('role', 'img');
  function paintDot() {
    const tab = (id) => nav.querySelector(`button[data-view="${id}"]:not(.hidden)`);
    // someone breathing shows on Today if Breathe isn't in this top bar
    const at = Duo.peer.at, b = at && (at === 'settings' ? document.getElementById('settingsBtn') : tab(at) || (at === 'breathe' ? tab('home') : null));
    if (!b) { dot.remove(); return; }
    dot.classList.toggle('bubsy', Duo.me === 'noah'); dot.classList.toggle('noah', Duo.me !== 'noah');
    dot.setAttribute('aria-label', `${Duo.peerName} is here`);
    if (dot.parentNode !== b) b.appendChild(dot);
  }
  Duo.onChange(paintDot);
  document.addEventListener('played', () => B.paintDone());
  nav.querySelectorAll('button[data-view]').forEach((b) => { b.title = b.textContent.trim(); });
  B.applyNav();
  const sb = document.getElementById('settingsBtn');
  sb.addEventListener('click', () => { Sound.nav('settings'); go(current === 'settings' ? 'home' : 'settings'); });
  window.addEventListener('resize', fitNav);

  document.addEventListener('keydown', (e) => {
    if (document.getElementById('modalBack').classList.contains('show')) return;
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'textarea' || tag === 'input') return;
    const v = B.views[current];
    if (v && v.onKey) v.onKey(e);
  });


  // When a new day starts while the app is open, refresh what she sees.
  setInterval(() => {
    const t = B.Dates.today();
    if (t !== lastDay) { lastDay = t; const v = B.views[current]; if (v && v.onShow) v.onShow(); }
    B.paintDone();
  }, 30000);
  let doneT = 0;
  document.addEventListener('click', () => { clearTimeout(doneT); doneT = setTimeout(B.paintDone, 600); });

  // Start on Today each time the app opens: the simplest place to begin.
  document.fonts.ready.then(() => { fitNav(); go('home'); });
  go('home');
  setTimeout(fitNav, 50);
})();
