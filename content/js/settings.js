/* Settings: which games show in the top bar, sound, and updates. */
(function () {
  const { Store, esc, api } = B;
  async function render() {
    const el = document.getElementById('view-settings');
    const hidden = Store.get('hiddenGames', []);
    const games = B.views.home.GAMES;
    const info = api ? await api.info() : null;
    el.innerHTML = `
      <div class="set">
        <div class="eyebrow">Make it yours</div>
        <h1>Settings</h1>
        <div class="glass set-card">
          <h3>Games in the top bar</h3>
          <p>Drag a game up or down to put it where you like. Turn off anything you don’t play: it disappears from the top bar and from Today, and your progress is kept if you turn it back on.</p>
          <div class="dl-list" id="setGames">${B.ordered(games).map((g) => `<div class="set-row dl-row ${hidden.includes(g.id) ? 'off' : ''}" data-id="${g.id}"><div class="g"><span class="dl-grip" aria-hidden="true"><i></i><i></i><i></i></span><span>${g.glyph}</span><span>${esc(g.title)}</span></div><button class="switch ${hidden.includes(g.id) ? '' : 'on'}" data-g="${g.id}" aria-label="Show ${esc(g.title)}"></button></div>`).join('')}</div>
        </div>
        <div class="glass set-card">
          <h3>Sound</h3>
          <div class="set-row"><div class="g"><span>♪</span><span>Gentle sounds and chimes</span></div><button class="switch ${Sound.on ? 'on' : ''}" id="setSound"></button></div>
        </div>
        ${info ? `<div class="glass set-card">
          <h3>About</h3>
          <p>Rituals ${esc(info.contentVersion || '')} · made with love.<br>Your writing is saved in Documents › Daily Writing.</p>
          <button class="btn ghost small" id="setFolder">Show my writing folder</button>
        </div>` : ''}
      </div>`;
    el.querySelectorAll('[data-g]').forEach((b) => b.addEventListener('click', () => {
      const h = Store.get('hiddenGames', []);
      const id = b.dataset.g;
      const next = h.includes(id) ? h.filter((x) => x !== id) : h.concat(id);
      if (next.length >= games.length) { B.toast('Keep at least one game on ✦'); Sound.soft(); return; }
      Store.set('hiddenGames', next);
      b.classList.toggle('on', !next.includes(id)); b.closest('.set-row').classList.toggle('off', next.includes(id));
      Sound.tap(); B.applyNav();
    }));
    B.dragList(el.querySelector('#setGames'), { onDrop(ids) {
      Store.set('gameOrder', ids); B.applyNav();
      if (window.Sound) Sound.chime && Sound.chime(1);
      B.toast('Saved. The top bar follows your order ✦', 1800);
    } });
    el.querySelector('#setSound').addEventListener('click', (e) => {
      Sound.toggle(); e.currentTarget.classList.toggle('on', Sound.on);
      document.getElementById('soundToggle').classList.toggle('off', !Sound.on);
      if (Sound.on) Sound.chime(2);
    });
    const f = el.querySelector('#setFolder'); if (f) f.addEventListener('click', () => api.writing.open());
  }
  B.views.settings = { render, onShow: render };
})();
