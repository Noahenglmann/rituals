/* Settings: the sky and colours, which games show in the top bar, sound, and updates. */
(function () {
  const { Store, esc, api } = B;
  // ---- the sky and the colours ----
  const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  let cities = null;
  const loadCities = () => cities ? Promise.resolve() : new Promise((ok, no) => {
    const sc = document.createElement('script'); sc.src = 'js/places.js'; sc.onerror = no;
    sc.onload = () => {
      const land = new Intl.DisplayNames(undefined, { type: 'region' });
      cities = PLACES.split('\n').map((l) => { const [name, reg, co, lat, lon] = l.split('|'); let c = co; try { c = land.of(co); } catch {} return { name, where: (reg ? reg + ', ' : '') + c, lat: +lat, lon: +lon, key: plain(name) }; });
      window.PLACES = null; ok();
    };
    document.head.appendChild(sc);
  });
  // a small picture of each sky
  function previews(el) {
    for (const b of el.querySelectorAll('[data-sky]')) {
      const c = b.querySelector('canvas'), w = c.width = 560, h = c.height = 208, g = c.getContext('2d'), real = b.dataset.sky === 'real';
      const n = B.theme.get().night, bg = g.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, n[2]); bg.addColorStop(1, n[0]); g.fillStyle = bg; g.fillRect(0, 0, w, h);
      if (real) {
        // Orion, from the same star list
        const S = window.STARS, k = 9.2;
        g.strokeStyle = 'rgba(200,225,255,0.28)'; g.lineWidth = 1.5; g.beginPath();
        const at = (ra, de) => [w / 2 - (ra - 83.5) * k, h / 2 - (de - 0) * k];
        for (const seg of CONST_LINES.Ori) seg.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...at(p[0], p[1]))); g.stroke();
        for (let i = 0; i < S.length; i += 4) { const [x, y] = at(S[i], S[i + 1]); if (x < 0 || x > w || y < 0 || y > h) continue; const r = 0.7 + 0.62 * (5.8 - S[i + 2]); g.fillStyle = S[i + 3] > 1.2 ? '#ffd0a0' : '#eaf1ff'; g.globalAlpha = Math.min(1, 0.35 + 0.16 * (5.8 - S[i + 2])); g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
      } else {
        const css = getComputedStyle(document.documentElement);
        for (const [v, x, y, r, a] of [['--au1', 90, 20, 230, 'aa'], ['--au2', 480, 120, 220, '88'], ['--au3', 280, 240, 190, '88']]) { const q = g.createRadialGradient(x, y, 0, x, y, r), col = css.getPropertyValue(v).trim(); q.addColorStop(0, col + a); q.addColorStop(1, col + '00'); g.fillStyle = q; g.fillRect(0, 0, w, h); }
        g.fillStyle = '#fff'; for (let i = 0; i < 70; i++) { g.globalAlpha = 0.25 + (i * 0.37) % 0.7; const r = i % 9 ? 1.4 : 2.8; g.beginPath(); g.arc((i * 197.3) % w, (i * 83.7 + i * i * 3.1) % h, r, 0, 7); g.fill(); }
      }
      g.globalAlpha = 1;
    }
  }
  function looks(el) {
    const q = (s) => el.querySelector(s), find = q('#skyFind'), input = find.querySelector('input'), list = find.querySelector('ul');
    const paint = () => {
      const real = RealSky.on, p = RealSky.place(), id = B.theme.get().id;
      el.querySelectorAll('[data-sky]').forEach((b) => { const on = (b.dataset.sky === 'real') === real; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
      el.querySelectorAll('[data-scheme]').forEach((b) => { const on = b.dataset.scheme === id; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
      q('#skyPlace').innerHTML = real ? `The sky above <b>${esc(p.name)}</b> right now, looking ${RealSky.way()}. <button id="skyChange">Change city</button>` : 'Drifting colours and make-believe stars.';
      if (!real) find.classList.remove('show');
      const ch = q('#skyChange'); if (ch) ch.addEventListener('click', () => { Sound.tap(); find.classList.toggle('show'); if (find.classList.contains('show')) { input.value = ''; list.innerHTML = ''; input.focus(); loadCities().then(search).catch(() => {}); } });
      previews(el);
    };
    let hits = [];
    const search = () => {
      const t = plain(input.value.trim()); hits = [];
      if (cities && t.length > 1) { const head = t.split(',')[0].trim(); hits = cities.filter((c) => c.key.startsWith(head) && plain(c.name + ', ' + c.where).includes(t)).slice(0, 6); }
      list.innerHTML = hits.map((c, i) => `<li><button data-i="${i}">${esc(c.name)} <span>${esc(c.where)}</span></button></li>`).join('') || (cities && t.length > 2 ? '<li class="sky-none"><span>No city by that name. Try a bigger one nearby.</span></li>' : '');
    };
    const choose = (c) => { if (!c) return; RealSky.setPlace({ name: c.name, lat: c.lat, lon: c.lon }); find.classList.remove('show'); Sound.chime(2); paint(); };
    input.addEventListener('input', search);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') choose(hits[0]); if (e.key === 'Escape') find.classList.remove('show'); });
    list.addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b) choose(hits[+b.dataset.i]); });
    q('#setSky').addEventListener('click', (e) => { const b = e.target.closest('[data-sky]'); if (!b) return; Sound.tap(); RealSky.setMode(b.dataset.sky); paint(); });
    q('#setScheme').addEventListener('click', (e) => { const b = e.target.closest('[data-scheme]'); if (!b) return; Sound.tap(); B.theme.set(b.dataset.scheme); paint(); });
    paint();
  }

  // ---- the two of them: pairing once with a code ----
  function together(card) {
    if (!Duo.ready) return;
    let code = '', busy = false;
    const paint = () => {
      if (!card.isConnected) return;
      card.hidden = false;
      const body = card.querySelector('.duo-set');
      if (!Duo.paired) {
        if (body.querySelector('input')) return;   // never redraw under her typing
        body.innerHTML = `<p>Connect with a pairing code. You only do this once.</p><form class="duo-form"><input type="text" placeholder="Pairing code" aria-label="Pairing code" spellcheck="false" autocomplete="off"><button class="btn small">Connect</button></form>`;
        body.querySelector('form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const v = body.querySelector('input').value.trim(); if (!v || busy) return;
          busy = true;
          try { await Duo.pair(v); Sound.sparkle(); B.toast('This Mac is paired ✦'); body.innerHTML = ''; paint(); }
          catch (x) { Sound.soft(); B.toast(x.message === 'no' ? 'That code didn’t work. Ask for a new one.' : 'Couldn’t connect. Check the internet and try again.', 2800); }
          busy = false;
        });
        return;
      }
      const p = Duo.peer, n = Duo.peerName;
      body.innerHTML = `<p>${!Duo.live ? 'Connecting…' : p.online ? `${n} is online.` : p.paired ? `${n} isn’t online right now.` : `${n} isn’t paired yet.`} When you’re both playing Daily Word, you can peek at each other’s boards. The switch for yours is at the top of Daily Word.</p>
        ${Duo.me === 'noah' ? (code ? `<div class="duo-code">${esc(code)}</div><p>Type this into Settings in Rituals on Bubsy’s Mac. It works once, within a day.</p>` : `<button class="btn ghost small" id="duoCode">${p.paired ? 'Pair Bubsy’s Mac again' : 'Make a code for Bubsy'}</button>`) : ''}`;
      const mk = body.querySelector('#duoCode');
      if (mk) mk.addEventListener('click', async () => { Sound.tap(); mk.disabled = true; try { code = await Duo.makeCode(); } catch (x) { B.toast('Couldn’t make a code. Check the internet and try again.', 2800); } paint(); });
    };
    duoPaint = paint; paint();
  }
  let duoPaint = null;
  Duo.onChange(() => { if (duoPaint) duoPaint(); });

  async function render() {
    const el = document.getElementById('view-settings');
    const hidden = Store.get('hiddenGames', []);
    const games = B.views.home.GAMES;
    // Breathe can go in the top bar too: it opens the breathing room. It stays out until she switches it on.
    const care = { writing: games.find((g) => g.id === 'writing'),
      tarot: { id: 'tarot', glyph: '❖', title: 'Tarot', note: 'A card for every day, and readings for any question' },
      breathe: { id: 'breathe', glyph: '≈', title: 'Breathe', note: 'In the top bar. It’s always on Today' } };
    const isOff = (id) => (id === 'tarot' ? !Tarot.isOn() : id === 'breathe' ? !Store.get('breatheTab', false) : hidden.includes(id));
    const row = (g) => `<div class="set-row dl-row ${isOff(g.id) ? 'off' : ''}" data-id="${g.id}"><div class="g"><span class="dl-grip" aria-hidden="true"><i></i><i></i><i></i></span><span>${g.glyph}</span><span>${esc(g.title)}${g.note ? `<em class="set-note">${esc(g.note)}</em>` : ''}</span></div><button class="switch ${isOff(g.id) ? '' : 'on'}" data-g="${g.id}" aria-label="Show ${esc(g.title)}"></button></div>`;
    const info = api ? await api.info() : null;
    el.innerHTML = `
      <div class="set">
        <div class="eyebrow">Make it yours</div>
        <h1>Settings</h1>
        <div class="glass set-card">
          <h3>Sky</h3>
          <div class="pick two" id="setSky">
            <button data-sky="real"><span class="sw"><canvas></canvas></span>Real sky</button>
            <button data-sky="dream"><span class="sw"><canvas></canvas></span>Dream sky</button>
          </div>
          <p class="sky-place" id="skyPlace"></p>
          <div class="sky-find" id="skyFind"><input type="text" placeholder="Search for your city" aria-label="Search for your city" spellcheck="false"><ul></ul></div>
        </div>
        <div class="glass set-card">
          <h3>Colours</h3>
          <div class="pick" id="setScheme" style="margin-top:12px">
            ${B.theme.LIST.map((t) => `<button data-scheme="${t.id}"><span class="sw" style="background:radial-gradient(circle at 50% 115%, ${t.c.mint} 0%, ${t.c.sky}88 38%, transparent 72%), linear-gradient(${t.night[2]}, ${t.night[1]})"></span>${esc(t.name)}</button>`).join('')}
          </div>
        </div>
        <div class="glass set-card">
          <h3>Self care in the top bar</h3>
          <p>These sit first, before the games. Drag to change their order. Turning one off keeps everything you’ve written, drawn and saved.</p>
          <div class="dl-list" id="setSelf">${B.selfOrder().map((id) => row(care[id])).join('')}</div>
        </div>
        <div class="glass set-card">
          <h3>Games in the top bar</h3>
          <p>Drag a game up or down to put it where you like. Turn off anything you don’t play: it disappears from the top bar and from Today, and your progress is kept if you turn it back on.</p>
          <div class="dl-list" id="setGames">${B.ordered(games.filter((g) => !B.isSelf(g.id))).map(row).join('')}</div>
        </div>
        <div class="glass set-card" id="setDuo" hidden>
          <h3>${Duo.paired ? `You and ${esc(Duo.peerName)}` : 'Play together'}</h3>
          <div class="duo-set"></div>
        </div>
        <div class="glass set-card">
          <h3>Sound</h3>
          <div class="set-row"><div class="g"><span>♪</span><span>Gentle sounds and chimes</span></div><button class="switch ${Sound.on ? 'on' : ''}" id="setSound"></button></div>
        </div>
        ${B.library.card()}
        <div class="glass set-card" id="setNew" hidden>
          <h3>What’s new</h3>
          <div class="set-new"></div>
        </div>
        ${info ? `<div class="glass set-card">
          <h3>About</h3>
          <p>Rituals ${esc(info.contentVersion || '')} · made with love.<br>${B.library.ready ? '' : 'Your writing is saved in Documents › Daily Writing.<br>'}Real sky: Yale Bright Star Catalogue, NASA Deep Star Maps, cities from GeoNames. Card sounds: Epidemic Sound, Kenney.</p>
          ${B.library.ready ? '' : '<button class="btn ghost small" id="setFolder">Show my writing folder</button>'}
        </div>` : ''}
      </div>`;
    // the notes that came with this version
    { const x = new XMLHttpRequest(); x.open('GET', 'whats-new.txt');
      x.onload = () => {
        const t = String(x.response || '').replace(/^Here[’']s what[’']s new:\s*/i, '').trim(), card = el.querySelector('#setNew');
        if (t && card) { card.querySelector('.set-new').innerHTML = B.notesHtml(t); card.hidden = false; }
      };
      x.onerror = () => {}; x.send(); }
    looks(el);
    together(el.querySelector('#setDuo'));
    B.library.bind(el);
    el.querySelectorAll('[data-g]').forEach((b) => b.addEventListener('click', () => {
      const id = b.dataset.g;
      if (id === 'breathe') {
        const on = !Store.get('breatheTab', false); Store.set('breatheTab', on);
        b.classList.toggle('on', on); b.closest('.set-row').classList.toggle('off', !on);
        Sound.tap(); B.applyNav(); if (on) B.toast('Breathe is in the top bar ✦', 1800); return;
      }
      if (id === 'tarot') {
        const on = !Tarot.isOn(); b.classList.toggle('on', on); b.closest('.set-row').classList.toggle('off', !on);
        Sound.tap(); if (on) Tarot.add(false); else Tarot.hide(); return;
      }
      const h = Store.get('hiddenGames', []);
      const next = h.includes(id) ? h.filter((x) => x !== id) : h.concat(id);
      if (!B.isSelf(id) && games.every((g) => B.isSelf(g.id) || next.includes(g.id))) { B.toast('Keep at least one game on ✦'); Sound.soft(); return; }
      Store.set('hiddenGames', next);
      b.classList.toggle('on', !next.includes(id)); b.closest('.set-row').classList.toggle('off', next.includes(id));
      Sound.tap(); B.applyNav();
    }));
    for (const list of ['#setSelf', '#setGames']) B.dragList(el.querySelector(list), { onDrop() {
      Store.set('gameOrder', [...el.querySelectorAll('#setSelf .dl-row, #setGames .dl-row')].map((r) => r.dataset.id)); B.applyNav();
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
