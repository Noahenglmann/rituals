/* Today: greeting, moon, a Reiki thought for the day, and the games. */
(function () {
  const { Dates, esc } = B;
  const PRINCIPLES = [
    'Just for today, I will not worry.',
    'Just for today, I will not be angry.',
    'Just for today, I will be grateful.',
    'Just for today, I will do my work honestly.',
    'Just for today, I will be kind to every living thing.',
  ];
  const CHAKRAS = [
    { name: 'Solar Plexus', color: '#ffd76a', note: 'Your inner sun. I am confident, warm and whole.' },        // Sun
    { name: 'Third Eye', color: '#7f8cff', note: 'Moon day. I trust what I quietly know.' },                   // Mon
    { name: 'Root', color: '#ff7a7a', note: 'Feet on the earth. I am safe, steady and held.' },               // Tue
    { name: 'Throat', color: '#6fd0ff', note: 'My voice matters. I speak and write my truth.' },              // Wed
    { name: 'Sacral', color: '#ffad6a', note: 'Creative waters flow. I let joy in.' },                         // Thu
    { name: 'Heart', color: '#7ff0b2', note: 'Green light of the heart. I give and receive love easily.' },   // Fri
    { name: 'Crown', color: '#d1a8ff', note: 'Open to the stars. I am connected to everything.' },           // Sat
  ];
  const GAMES = [
    { id: 'wordle', title: 'Daily Word', glyph: '✦', sub: 'Six tries to find the day’s five-letter word.', orb: 'radial-gradient(circle at 35% 35%, #c6fbe4, #3fc7a0 45%, transparent 70%)' },
    { id: 'crossword', title: 'Mini Crossword', glyph: '✚', sub: 'A small, cozy crossword for every day.', orb: 'radial-gradient(circle at 35% 35%, #d6ecff, #4f8fff 45%, transparent 70%)' },
    { id: 'hive', title: 'Honeycomb', glyph: '⬡', sub: 'Seven letters. How many words can you find?', orb: 'radial-gradient(circle at 35% 35%, #e7ffd6, #6fd08a 45%, transparent 70%)' },
    { id: 'sudoku', title: 'Sudoku', glyph: '⊞', sub: 'A calm grid of nine, gentle on Monday, tricky by Sunday.', orb: 'radial-gradient(circle at 35% 35%, #fff1d6, #e8b25a 45%, transparent 70%)' },
    { id: 'mines', title: 'Minesweeper', glyph: '✸', sub: 'Clear the board by logic alone. No guessing, ever.', orb: 'radial-gradient(circle at 35% 35%, #ffe0ea, #e0708f 45%, transparent 70%)' },
    { id: 'cribbage', title: 'Cribbage', glyph: '⚲', sub: 'A relaxing game against the Moon, to 121.', orb: 'radial-gradient(circle at 35% 35%, #e6f3ff, #6aa6d8 40%, transparent 70%)' },
    { id: 'blackjack', title: 'Blackjack', glyph: '♠', sub: 'A calm table, and a coach to teach you counting.', orb: 'radial-gradient(circle at 35% 35%, #dff7ff, #3aa0c8 45%, transparent 70%)' },
    { id: 'sets', title: 'Constellations', glyph: '✶', sub: 'Collect three star sets before the computers do.', orb: 'radial-gradient(circle at 35% 35%, #e3ffef, #2fae86 45%, transparent 70%)' },
    { id: 'writing', title: 'Daily Page', glyph: '✎', sub: 'Write 300 words today. Good or bad, you wrote.', orb: 'radial-gradient(circle at 35% 35%, #d7fff6, #2bc4c9 45%, transparent 70%)' },
  ];

  // not games: these sit with Daily Page under Self care. Tarot shows once she has added it.
  const BREATHE = { id: 'breathe', title: 'Breathe', glyph: '≈', sub: 'A quiet minute to slow down and breathe.' };
  const TAROT = { id: 'tarot', title: 'Tarot', glyph: '❖', sub: 'A card for the day, and readings for any question.' };

  // a small, quiet preview of each game for the corner of its card
  function preview(id) {
    const V = B.views[id] || {};
    if (id === 'wordle') {
      const rows = (V.previewRows && V.previewRows()) || [];
      return Array.from({ length: 4 }, (_, i) => `<div class="mr">${Array.from({ length: 5 }, (_, j) => `<i class="${rows[i] ? rows[i][j] : i === rows.length ? 'cur' : ''}"></i>`).join('')}</div>`).join('');
    }
    if (id === 'crossword') {
      const black = [4, 20];
      return `<div class="mg">${Array.from({ length: 25 }, (_, i) => `<i class="${black.includes(i) ? 'b' : ''}">${[0, 1, 2, 3].includes(i) ? '<b></b>' : ''}</i>`).join('')}</div>`;
    }
    if (id === 'hive') return `<div class="mh">${[0, 1, 2, 3, 4, 5, 6].map((n) => `<i class="h${n}"></i>`).join('')}</div>`;
    if (id === 'sudoku') return `<div class="msd">${'5.3.7.6..1.9.8.2..'.slice(0, 9).split('').map((c, i) => `<i class="${i === 4 ? 'on' : ''}">${c === '.' ? '' : c}</i>`).join('')}</div>`;
    if (id === 'mines') return `<div class="mms">${['', '', '1', 'q', '', '1', '2', 'f', '1', '2', 'q', 'q'].map((c) => `<i class="${c === 'q' ? 'q' : c === 'f' ? 'q f' : ''}">${c === 'q' || c === 'f' ? '' : c}</i>`).join('')}</div>`;
    if (id === 'cribbage') {
      const row = (cls, peg) => `<div class="mb-row">${Array.from({ length: 10 }, (_, i) => `<i class="${i === peg ? 'peg ' + cls : ''}"></i>`).join('')}</div>`;
      return `<div class="mb">${row('me', 6)}${row('ai', 3)}</div>`;
    }
    if (id === 'blackjack') return `<div class="mc"><span class="c1">A<em>♠</em></span><span class="c2">K<em class="red">♥</em></span></div>`;
    if (id === 'sets') return `<svg class="ms" viewBox="0 0 120 90"><path d="M14 64 L40 40 L66 52 L94 18 L108 46" /><circle cx="14" cy="64" r="3"/><circle cx="40" cy="40" r="2.4"/><circle cx="66" cy="52" r="3.4"/><circle cx="94" cy="18" r="2.6"/><circle cx="108" cy="46" r="2"/></svg>`;
    if (id === 'tarot') {
      const x = Tarot.daily();
      if (Tarot.state !== 'ready') return '';
      if (x) return Tarot.mini(Tarot.deckOf(x.deck), x.c, x.r);
      return `<span class="mt" style="--ar:${Tarot.deck().ar}"><img src="${Tarot.back(Tarot.deck(), true)}" alt=""></span>`.repeat(2);
    }
    if (id === 'breathe') return '<i></i>';
    if (id === 'writing') {
      const n = V.todayWords ? V.todayWords() : 0, lines = 7, full = Math.min(lines, Math.ceil((n / 300) * lines));
      return `<div class="mp">${Array.from({ length: lines }, (_, i) => `<i class="${i < full ? 'on' : ''}" style="width:${[86, 92, 70, 88, 80, 90, 54][i]}%"></i>`).join('')}</div>`;
    }
    return '';
  }

  function greeting() {
    const h = (Sky.now ? Sky.now() : new Date()).getHours();
    if (h < 5) return 'Hello, night owl';
    if (h < 12) return 'Good morning';
    if (h < 17) return 'Good afternoon';
    if (h < 21) return 'Good evening';
    return 'Good night';
  }

  // the greeting follows the clock, even if the app stays open all day
  document.addEventListener('sky:tod', () => { const g = document.getElementById('greetWord'); if (g) g.textContent = greeting(); });

  function render() {
    const el = document.getElementById('view-home');
    const today = Dates.today();
    const now = new Date();
    const m = Sky.moon(now), s = Sky.sunSign(now);
    const dayIndex = Dates.diff(today, '2026-01-01');
    const principle = PRINCIPLES[((dayIndex % 5) + 5) % 5];
    const ch = CHAKRAS[now.getDay()];
    const daysToFull = Math.round(m.toFull);
    const fullLine = m.name === 'Full Moon' ? 'The moon is full tonight' : daysToFull <= 1 ? 'Full moon tomorrow' : `Full moon in ${daysToFull} days`;

    const hidden = B.Store.get('hiddenGames', []);
    const care = { writing: hidden.includes('writing') ? null : GAMES.find((g) => g.id === 'writing'), tarot: window.Tarot && Tarot.isOn() ? TAROT : null, breathe: window.Breath ? BREATHE : null };
    const self = B.selfOrder().map((id) => care[id]).filter(Boolean);
    const games = B.ordered(GAMES.filter((g) => !B.isSelf(g.id) && !hidden.includes(g.id)), undefined, true);
    const card = (g) => {
      const st = g.id === 'breathe' ? breathStatus() : (B.views[g.id] && B.views[g.id].status) ? B.views[g.id].status() : { text: '', done: false };
      return `<button class="glass game-card" data-go="${g.id}">
              <div class="mini mini-${g.id}" aria-hidden="true">${preview(g.id)}</div>
              <div class="glyph">${g.glyph}</div>
              <h3>${g.title}</h3>
              <div class="sub">${g.sub}</div>
              <div class="status"><span class="pill ${st.done ? 'done' : ''}">${esc(st.text)}</span>${st.extra ? `<span style="color:var(--muted);font-weight:500">${esc(st.extra)}</span>` : ''}</div>
            </button>`;
    };

    el.innerHTML = `
      <div class="home">
        <div class="hero">
          <div class="greet">
            ${window.Breath ? Breath.mini() : ''}
            <div class="eyebrow">${esc(Dates.nice(today, { weekday: 'long' }))}</div>
            <h1><span id="greetWord">${greeting()}</span>,<br><em>Bubsy</em></h1>
            <div class="date">${esc(Dates.nice(today, { month: 'long', day: 'numeric', year: 'numeric' }))} · Sun in ${s.sign}</div>
            <div class="principle">
              <div class="eyebrow">Reiki thought for today</div>
              <p>${esc(principle)}</p>
            </div>
          </div>
          <div class="glass moon-card">
            <canvas id="homeMoon"></canvas>
            <div>
              <div class="eyebrow">${Sky.ambient && Sky.ambient.moonUp > 0.5 ? 'In the sky right now' : 'Tonight’s moon'}</div>
              <h3>${m.name}</h3>
              <div class="meta">
                <b>${Math.round(m.illum * 100)}%</b> lit · Moon in <b>${m.sign}</b> ${m.signGlyph}<br>
                ${fullLine}
              </div>
              <div class="chakra-row">
                <span class="chakra-dot" style="color:${ch.color}"></span>
                <div class="meta"><b>${ch.name} chakra</b><br>${esc(ch.note)}</div>
              </div>
            </div>
          </div>
        </div>
        ${window.Stones ? Stones.section() : ''}
        ${self.length ? `<div class="section-title"><h2>Self care</h2></div><div class="cards">${self.map(card).join('')}</div>` : ''}
        ${games.length ? `<div class="section-title"><h2>Games</h2></div><div class="cards">${games.map(card).join('')}</div>` : ''}
        <div class="section-title"><h2>Your month under the moon</h2></div>
        <div class="glass cal-wrap" id="homeCal"></div>
      </div>`;
    const hm = el.querySelector('#homeMoon');
    Sky.drawMoon(hm, m.phase, 150);
    hm.title = 'See the moon up close';
    hm.addEventListener('click', () => window.Moon && Moon.open());
    el.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => { if (b.dataset.go === 'breathe') { Sound.tap(); breathe(); return; } Sound.nav(b.dataset.go); B.go(b.dataset.go); }));
    const bb = el.querySelector('#breatheBtn'); if (bb) bb.addEventListener('click', () => { Sound.tap(); breathe(); });
    if (window.Stones) { Stones.bind(); Stones.paintBadge(); }
    if (window.Calendar) Calendar.mount(el.querySelector('#homeCal'));
  }

  // the real moon arrives a moment after the app opens: swap it in
  document.addEventListener('moon:ready', () => { const c = document.getElementById('homeMoon'); if (c) Sky.drawMoon(c, Sky.moon(new Date()).phase, 150); });

  // the little card on Today needs her decks
  document.addEventListener('tarot:pack', () => { const c = document.querySelector('#view-home .mini-tarot'); if (c) c.innerHTML = preview('tarot'); });

  function breathStatus() {
    const n = (B.Store.get('breaths', {})[Dates.today()] || []).length;
    return n ? { text: n === 1 ? 'Breathed today' : `${n} times today`, done: true } : { text: 'Whenever you need it' };
  }
  function breathe() { if (window.Breath) Breath.open(); }

  // back from the breathing room: her card already counts it
  document.addEventListener('played', () => { const p = document.querySelector('#view-home [data-go="breathe"] .pill'); if (p) { const st = breathStatus(); p.textContent = st.text; p.classList.toggle('done', !!st.done); } });

  B.views.home = { render, onShow: render, GAMES, breathe };
})();
