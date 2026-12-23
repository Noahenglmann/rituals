/* Tarot: the page. A card for the day, the spreads, the decks, a library of all 78 cards and her past readings.
   The readings themselves happen in the full-screen room (tarot-room.js).
   Store: 'tarotOn' true once she has added it, false if she said not now
          'tarotSet' { deck, rev, majors, pick }    'tarotSpreads' her own spreads
          'tarotDaily'[day] = { c, r, deck }        'tarotLog' = every reading, newest first:
          { id, d, at, spread, name, q, deck, note, star, cards: [{ c, r, up, p: place, h: hint, x: extra card }] } */
(function () {
  const { Store, Dates, esc, api } = B;
  const { CARDS, LIST, SUITS } = TarotCards;
  const PACK_V = 1;      // the decks this version of the app knows about (decks/decks.json)
  const POOL = 'tarot';  // the name of the download

  // ---- settings ----
  const DEF = { deck: 'rider-waite-smith', rev: true, majors: false, pick: true };
  const set = () => Object.assign({}, DEF, Store.get('tarotSet', {}));
  const put = (k, v) => Store.set('tarotSet', Object.assign(set(), { [k]: v }));

  // ---- the decks: kept outside the app's own files, so updates never download them again ----
  let base = null, PACK = null, state = 'looking', progress = 0;
  const script = (src) => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); no(); }; document.head.appendChild(s); });
  async function find() {
    const tries = [];
    if (api && api.packs) { try { const p = await api.packs.status(POOL); if (p && p.ready) tries.push(p.url); } catch {} }
    tries.push('../../packs/tarot/', '../decks/');
    for (const t of tries) {
      try { window.TAROT_PACK = null; await script(t + 'pack.js'); if (window.TAROT_PACK) { base = t; PACK = window.TAROT_PACK; state = 'ready'; break; } } catch {}
    }
    if (!PACK && state !== 'loading') state = 'none';
    changed();
    return !!PACK;
  }
  async function download() {
    if (state === 'loading' || !(api && api.packs)) return;
    state = 'loading'; progress = 0; changed();
    try { await api.packs.get(POOL); PACK = null; await find(); if (PACK && window.Sound) Sound.sparkle(); }
    catch { state = PACK ? 'ready' : 'failed'; changed(); }
  }
  if (api && api.packs) api.packs.onProgress((n, p) => { if (n !== POOL) return; progress = p; const b = document.querySelector('#trProg > div'); if (b) b.style.width = Math.round(p * 100) + '%'; });
  const changed = () => document.dispatchEvent(new Event('tarot:pack'));

  // decks that were taken out of the app. Someone may still have their files from an earlier download, so they're skipped here
  const GONE = ['soimoi', 'golden-hour', 'hunch'];
  const decks = () => (PACK ? PACK.decks.filter((d) => !GONE.includes(d.id)) : []);
  // a reading done with a deck that's gone shows the same cards in the classic one
  const deckOf = (id) => decks().find((d) => d.id === id) || decks().find((d) => d.id === DEF.deck) || decks()[0] || { id: '', name: '', ar: 0.583, missing: [] };
  const deck = () => deckOf(set().deck);
  const has = (d, c) => (d.missing === 'minors' ? c.startsWith('major') : !d.missing.includes(c));
  const src = (d, c, small) => `${base}${d.id}/${small ? 't/' : ''}${c}.webp`;
  const info = (d) => (window.TarotDecks || {})[d.id] || d.info || null;
  const back = (d, small) => (d.back && !(info(d) || {}).noBack ? src(d, 'back', small) : 'img/tarot-back.svg');
  // the round "i" that opens the story of a deck
  const infoBtn = (d) => (info(d) ? `<button class="tr-i" data-about="${d.id}" title="About this deck" aria-label="About ${esc(d.name)}">${I('info')}</button>` : '');
  const wireInfo = (box) => box.querySelectorAll('[data-about]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); aboutDeck(b.dataset.about); }));
  // a card face. A deck that has lost this card shows a plain one with its name instead
  function face(d, id, small) {
    const c = CARDS[id];
    if (has(d, id)) return `<img src="${src(d, id, small)}" alt="${esc(c.name)}" draggable="false" ${small ? 'loading="lazy"' : ''}>`;
    return `<span class="tc-lost" style="--c:${SUITS[c.suit].c}"><i>${esc(c.rank)}</i><b>${esc(c.name)}</b><em>not in this deck</em></span>`;
  }
  // a small card for lists: turned round when it was drawn reversed
  const mini = (d, id, r, cls = '') => `<span class="tm ${cls} ${r ? 'rev' : ''}" style="--ar:${d.ar}">${face(d, id, true)}</span>`;

  // ---- chance: the system's own randomness, and a proper shuffle ----
  function rnd(n) { const a = new Uint32Array(1), lim = Math.floor(4294967296 / n) * n; do crypto.getRandomValues(a); while (a[0] >= lim); return a[0] % n; }
  function shuffled(list) { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  // the cards to draw from: those this deck has (or only its major cards), each the right way up or reversed
  function pool(d = deck()) { const s = set(); return LIST.filter((c) => has(d, c.id) && (!s.majors || c.major)).map((c) => ({ c: c.id, r: s.rev && rnd(2) ? 1 : 0 })); }

  // ---- card of the day ----
  const daily = (d = Dates.today()) => Store.get('tarotDaily', {})[d] || null;
  function drawDaily() {
    const all = Store.get('tarotDaily', {}), t = Dates.today();
    if (all[t]) return all[t];
    const x = shuffled(pool())[0];
    all[t] = { c: x.c, r: x.r, deck: deck().id }; Store.set('tarotDaily', all);
    B.played('tarot');
    return all[t];
  }

  // ---- past readings ----
  const log = () => Store.get('tarotLog', []);
  function save(r) { const l = log(), i = l.findIndex((x) => x.id === r.id); if (i < 0) l.unshift(r); else l[i] = r; Store.set('tarotLog', l); }
  function drop(id) { Store.set('tarotLog', log().filter((x) => x.id !== id)); }
  const seenOf = (id) => log().reduce((n, r) => n + r.cards.filter((x) => x.up && x.c === id).length, 0) + Object.values(Store.get('tarotDaily', {})).filter((x) => x.c === id).length;
  function stats() {
    const all = [], n = {}, su = { major: 0, wands: 0, cups: 0, swords: 0, pentacles: 0 };
    log().forEach((r) => r.cards.forEach((x) => x.up && all.push(x)));
    Object.values(Store.get('tarotDaily', {})).forEach((x) => all.push(x));
    all.forEach((x) => { n[x.c] = (n[x.c] || 0) + 1; su[CARDS[x.c].suit]++; });
    return { total: all.length, readings: log().length, su, rev: all.filter((x) => x.r).length, top: Object.entries(n).filter((x) => x[1] > 1).sort((a, b) => b[1] - a[1]).slice(0, 4) };
  }

  // take a question to the Daily Page: it becomes today's prompt unless she already has one
  function toPage(cat, text) {
    const all = Store.get('prompts', {}), t = Dates.today();
    if (all[t] && all[t].text !== text) { B.go('writing'); setTimeout(() => B.toast('Today already has a prompt, so it stays as it is'), 500); return; }
    all[t] = { cat, text }; Store.set('prompts', all);
    if (B.views.writing && B.views.writing.open) B.views.writing.open(t); else B.go('writing');
  }

  // ---- the page ----
  let el = null, tab = 'read', q = '', find1 = '', suit = 'all', past = '', star = false;
  const TABS = [['read', 'Read'], ['cards', 'Cards'], ['decks', 'Decks'], ['past', 'Past readings']];
  const chips = (l, cls = '') => l.map((k) => `<span class="tr-k ${cls}">${esc(k)}</span>`).join('');

  function render() {
    el = document.getElementById('view-tarot');
    el.innerHTML = `<div class="tr">
      <div class="tr-head"><div><div class="eyebrow">${esc(headLine())}</div><h1>Tarot</h1></div>
        <div class="tr-tabs" role="tablist">${TABS.map(([k, n]) => `<button data-t="${k}" class="${k === tab ? 'on' : ''}">${n}</button>`).join('')}</div></div>
      <div class="tr-body" id="trBody"></div></div>`;
    el.querySelectorAll('[data-t]').forEach((b) => b.addEventListener('click', () => { if (tab === b.dataset.t) return; tab = b.dataset.t; Sound.tap(); el.querySelectorAll('[data-t]').forEach((x) => x.classList.toggle('on', x === b)); el.scrollTop = 0; body(); }));
    body();
  }
  function headLine() { const m = Sky.moon(new Date()); return `${m.name} · Moon in ${m.sign}`; }
  function body() {
    const box = el && el.querySelector('#trBody'); if (!box) return;
    if (state !== 'ready') return getDecks(box);
    ({ read: pageRead, cards: pageCards, decks: pageDecks, past: pagePast })[tab](box);
  }
  // before the decks are here
  function getDecks(box) {
    const can = api && api.packs;
    box.innerHTML = `<div class="glass tr-get"><div class="tr-get-ico">${I('tarot')}</div>
      ${state === 'looking' ? '<h2>Finding your decks</h2>' : state === 'loading' ? `<h2>Bringing your decks</h2><p>You can use the rest of Rituals while they arrive.</p><div class="progress" id="trProg"><div style="width:${Math.round(progress * 100)}%"></div></div>`
        : `<h2>${state === 'failed' ? 'That didn’t work this time' : 'Your decks aren’t here yet'}</h2><p>${state === 'failed' ? 'Nothing is lost. Check that you’re online and try again.' : 'Fourteen decks, about 80 MB. They only need to download once.'}</p>${can ? `<div class="actions"><button class="btn" id="trGet">${state === 'failed' ? 'Try again' : 'Get the decks'}</button></div>` : ''}`}</div>`;
    const g = box.querySelector('#trGet'); if (g) g.addEventListener('click', () => { Sound.tap(); download(); });
  }

  // a tiny plan of a spread, for its tile
  function plan(s) {
    const P = s.open ? [['', '', 0, 0], ['', '', 0.5, 0.04], ['', '', 1, 0.1]] : s.pos, w = 1, h = 1.55;
    const xs = P.map((p) => p[2] * 1.22), ys = P.map((p) => p[3] * 1.85);
    const x0 = Math.min(...xs) - 0.1, y0 = Math.min(...ys) - 0.1, x1 = Math.max(...xs) + w + 0.1, y1 = Math.max(...ys) + h + 0.1;
    return `<svg class="tr-plan" viewBox="${x0} ${y0} ${x1 - x0} ${y1 - y0}" aria-hidden="true">${P.map((p, i) => `<rect x="${xs[i]}" y="${ys[i]}" width="${w}" height="${h}" rx="0.16" ${p[4] ? `transform="rotate(90 ${xs[i] + w / 2} ${ys[i] + h / 2})"` : ''} style="--i:${i}"/>`).join('')}</svg>`;
  }

  function pageRead(box) {
    const s = set(), d = deck(), m = Sky.moon(new Date()), open = log().find((r) => r.cards.some((x) => !x.up));
    const groups = [['quick', 'Quick'], ['deep', 'Deeper'], ['time', 'Moon and time'], ['own', 'Your way']];
    const all = TarotSpreads.all();
    box.innerHTML = `
      <div class="tr-top">
        <div class="glass tr-day" id="trDay"></div>
        <div class="glass tr-ask">
          <div class="eyebrow">Ask the cards</div>
          <textarea id="trQ" rows="2" maxlength="300" placeholder="What’s on your mind? You can leave this empty too." spellcheck="true">${esc(q)}</textarea>
          <div class="tr-deckline"><button class="tr-deckrow" id="trDeck" title="Change deck"><span class="tr-fan">${['major-17', 'major-18', 'major-19'].filter((c) => has(d, c)).map((c) => mini(d, c)).join('')}</span>
            <span class="tr-deckt"><b>${esc(d.name)}</b><span>${esc([d.by, d.year].filter(Boolean).join(', '))}</span></span><span class="tr-chg">Change deck</span></button>${infoBtn(d)}</div>
          <div class="tr-opts">
            ${opt('rev', 'Reversed cards', 'Cards can land upside down', s.rev)}
            ${opt('majors', 'Major cards only', 'Just the 22 big ones', s.majors)}
            ${opt('pick', 'Pick them myself', 'Choose from a fan of cards', s.pick)}
          </div>
        </div>
      </div>
      ${open ? `<button class="glass tr-resume" id="trResume">${I('history')}<span><b>You have cards still face down</b><span>${esc(open.name)}, ${esc(when(open))}</span></span><span class="tr-chg">Turn them over</span></button>` : ''}
      ${groups.map(([g, name]) => `<div class="tr-g"><h2>${name}</h2><div class="tr-spreads">${all.filter((x) => x.group === g).map((x) => `
        <button class="glass tr-sp ${x.moon === m.name ? 'tonight' : ''}" data-s="${esc(x.id)}">${plan(x)}<span class="tr-spt"><b>${esc(x.name)}</b><span>${esc(x.sub)}</span></span>${x.moon === m.name ? '<em>Tonight</em>' : ''}${x.mine ? `<i class="tr-edit" data-edit="${esc(x.id)}" title="Edit">${I('pencil')}</i>` : ''}</button>`).join('')}
        ${g === 'own' ? `<button class="glass tr-sp tr-new" id="trNew"><span class="tr-plus">${I('plus')}</span><span class="tr-spt"><b>Make a spread</b><span>Name the cards and put them where you like.</span></span></button>` : ''}</div></div>`).join('')}`;
    paintDay();
    const ta = box.querySelector('#trQ'); ta.addEventListener('input', () => { q = ta.value; });
    wireInfo(box);
    box.querySelector('#trDeck').addEventListener('click', () => { Sound.tap(); go('decks'); });
    box.querySelectorAll('[data-opt]').forEach((b) => b.addEventListener('click', () => { const k = b.dataset.opt, v = !set()[k]; put(k, v); b.querySelector('.switch').classList.toggle('on', v); b.setAttribute('aria-pressed', v); Sound.tap(); }));
    box.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); Sound.tap(); editSpread(b.dataset.edit); }));
    box.querySelectorAll('[data-s]').forEach((b) => b.addEventListener('click', () => { TarotRoom.start(b.dataset.s, q.trim()); q = ''; ta.value = ''; }));
    box.querySelector('#trNew').addEventListener('click', () => { Sound.tap(); editSpread(null); });
    const r = box.querySelector('#trResume'); if (r) r.addEventListener('click', () => TarotRoom.show(open.id));
  }
  const opt = (k, t, sub, on) => `<button class="tr-opt" data-opt="${k}" aria-pressed="${on}"><span><b>${t}</b><span>${sub}</span></span><span class="switch ${on ? 'on' : ''}"></span></button>`;

  function paintDay() {
    const box = el.querySelector('#trDay'); if (!box) return;
    const x = daily(), d = deckOf(x ? x.deck : set().deck), c = x && CARDS[x.c];
    box.innerHTML = `<button class="tc-flat ${x ? 'up' : ''} ${x && x.r ? 'rev' : ''}" id="trDayCard" style="--ar:${d.ar}" aria-label="${x ? esc(c.name) : 'Turn over today’s card'}">
        <span class="tc-in"><span class="tc-back"><img src="${back(d)}" alt="" draggable="false"></span><span class="tc-face">${x ? face(d, x.c) : ''}</span></span></button>
      <div class="tr-dayt">${dayText(x, c)}</div>`;
    const b = box.querySelector('#trDayCard');
    b.addEventListener('click', () => {
      if (daily()) { const y = daily(); return TarotView.show([{ c: y.c, r: y.r, deck: y.deck, p: 'Card of the day' }], 0, { from: () => b }); }
      const y = drawDaily(), im = new Image();
      b.querySelector('.tc-face').innerHTML = face(d, y.c); b.classList.toggle('rev', !!y.r);
      Sound.tarot('turn');
      const turn = () => { requestAnimationFrame(() => requestAnimationFrame(() => b.classList.add('up'))); };
      im.onload = im.onerror = turn; im.src = has(d, y.c) ? src(d, y.c) : back(d);
      const t = box.querySelector('.tr-dayt'); t.classList.add('swap');
      setTimeout(() => { t.innerHTML = dayText(y, CARDS[y.c]); t.classList.remove('swap'); wire(); Sound.tarot('reveal'); }, 520);
    });
    const wire = () => {
      const m = box.querySelector('#trDayMore'); if (m) m.addEventListener('click', () => { const y = daily(); Sound.tap(); showCard(y.c, { r: y.r, deck: y.deck }); });
      const w = box.querySelector('#trDayWrite'); if (w) w.addEventListener('click', () => { const y = CARDS[daily().c]; toPage(y.name, y.ask); });
    };
    wire();
  }
  function dayText(x, c) {
    if (!x) return `<div class="eyebrow">Card of the day</div><h2>What is today about?</h2><p>Take a breath, then turn it over. It stays with you until midnight.</p>`;
    return `<div class="eyebrow">Card of the day</div><h2>${esc(c.name)}${x.r ? ' <small>reversed</small>' : ''}</h2><div class="tr-ks">${chips(x.r ? c.kRev : c.kUp)}</div>
      <p>${esc(x.r ? c.rev : c.up)}</p><div class="tr-dayb"><button class="btn ghost small" id="trDayMore">More about this card</button><button class="btn ghost small" id="trDayWrite">${I('pen-line')}Write about it</button></div>`;
  }

  // from anywhere else in the app: one reading, laid out again, with all the others behind it
  function openReading(id) { tab = 'past'; past = ''; star = false; B.go('tarot'); TarotRoom.show(id); }

  // ---- making a spread ----
  function editSpread(id) {
    const list = Store.get('tarotSpreads', []), s = list.find((x) => x.id === id) || { id: 'my-' + Date.now(), name: '', pos: ['', '', ''] };
    let pos = s.pos.slice(), xy = s.xy && s.xy.length === pos.length ? s.xy.map((p) => p.slice()) : null, moving = false;
    B.modal(`<h2>${id ? 'Edit your spread' : 'Make a spread'}</h2><input class="tr-in" id="spName" maxlength="40" placeholder="Name, like Sunday check-in" value="${esc(s.name)}">
      <div class="tr-poslist" id="spPos"></div><div id="spBoard" hidden></div>
      <div class="sp-row"><button class="btn ghost small" id="spAdd">${I('plus')}Add a card</button><button class="btn ghost small" id="spMove"></button></div>
      <div class="actions"><button class="btn" id="spSave">Save</button>${id ? '<button class="btn ghost" id="spDel">Delete</button>' : ''}<button class="btn ghost" data-close>Cancel</button></div>`, { dismiss: false });
    const M = document.getElementById('modal'), P = M.querySelector('#spPos');
    const paint = (focus) => {
      P.innerHTML = pos.map((p, i) => `<div class="tr-posrow"><span>${i + 1}</span><input class="tr-in" data-i="${i}" maxlength="40" placeholder="${['What I feel', 'What I need', 'What comes next'][i] || 'What this card is for'}" value="${esc(p)}">${pos.length > 1 ? `<button data-x="${i}" aria-label="Remove">${I('x')}</button>` : ''}</div>`).join('');
      P.querySelectorAll('input').forEach((n) => { n.addEventListener('input', () => { pos[+n.dataset.i] = n.value; }); n.addEventListener('keydown', (e) => { if (e.key === 'Enter') add(); }); });
      P.querySelectorAll('[data-x]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); pos.splice(+b.dataset.x, 1); if (xy) xy.splice(+b.dataset.x, 1); paint(); }));
      M.querySelector('#spAdd').disabled = pos.length >= 12;
      if (focus) P.querySelector('input[data-i="' + (pos.length - 1) + '"]').focus();
    };
    const add = () => { if (pos.length < 12) { if (xy) xy.push(free()); pos.push(''); if (moving) board(); else paint(true); M.querySelector('#spAdd').disabled = pos.length >= 12; } };
    // Moving the cards: a small table where she drags each one where she'd like it. It snaps to quarters of a card.
    // A tap turns a card sideways
    const COLS = 7, ROWS = 4, E = M.querySelector('#spBoard'), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), snap = (v) => Math.round(v * 4) / 4;
    const taken = (x, y, but) => xy.some((p, k) => k !== but && Math.abs(p[0] - x) < 0.9 && Math.abs(p[1] - y) < 0.9);
    const free = () => { for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (!taken(x, y)) return [x, y, 0]; return [0, 0, 0]; };
    const inRows = () => {
      const L = TarotSpreads.lay(pos.length), w = Math.max(...L.map((p) => p[0])), h = Math.max(...L.map((p) => p[1]));
      return L.map((p) => [snap(p[0] + (COLS - 1 - w) / 2), snap(p[1] + (ROWS - 1 - h) / 2), 0]);
    };
    function board() {
      E.innerHTML = `<p class="sp-tip">Drag each card where you’d like it. Tap to turn one sideways.</p><div class="sp-table">${pos.map((p, i) => `<button class="sp-c" data-i="${i}" aria-label="${esc(p.trim() || `Card ${i + 1}`)}"><i>${i + 1}</i><span>${esc(p.trim() || `Card ${i + 1}`)}</span></button>`).join('')}</div><button class="tr-link" id="spRows">Put them back in rows</button>`;
      const T = E.querySelector('.sp-table'), els = [...T.children];
      const put1 = (i, x = xy[i][0], y = xy[i][1]) => { const n = els[i]; n.style.left = x / COLS * 100 + '%'; n.style.top = y / ROWS * 100 + '%'; n.classList.toggle('lies', !!xy[i][2]); };
      els.forEach((n, i) => {
        put1(i);
        let g = null;
        const turnIt = () => { xy[i][2] = xy[i][2] ? 0 : 1; put1(i); Sound.tarot('turn'); };
        n.addEventListener('pointerdown', (e) => { if (e.button) return; n.setPointerCapture(e.pointerId); els.forEach((o) => { o.style.zIndex = o === n ? 9 : ''; }); g = { x: e.clientX, y: e.clientY, at: xy[i].slice(), far: false }; });
        n.addEventListener('pointermove', (e) => {
          if (!g) return; const dx = e.clientX - g.x, dy = e.clientY - g.y;
          if (!g.far && Math.hypot(dx, dy) < 5) return;
          g.far = true; n.classList.add('held');
          g.now = [clamp(g.at[0] + dx / T.clientWidth * COLS, 0, COLS - 1), clamp(g.at[1] + dy / T.clientHeight * ROWS, 0, ROWS - 1)]; put1(i, ...g.now);
        });
        const end = (e) => {
          if (!g) return; const was = g; g = null; n.classList.remove('held');
          if (!was.far) { if (e.type === 'pointerup') turnIt(); return; }
          let [x, y] = was.now.map(snap);
          // never exactly on top of another card, or one of them would vanish
          if (xy.some((p, k) => k !== i && p[0] === x && p[1] === y && !p[2] === !xy[i][2])) x += x < COLS - 1 ? 0.25 : -0.25;
          xy[i][0] = x; xy[i][1] = y; put1(i); Sound.tarot('place');
        };
        n.addEventListener('pointerup', end); n.addEventListener('pointercancel', end);
        n.addEventListener('keydown', (e) => {
          const k = { ArrowLeft: [-0.25, 0], ArrowRight: [0.25, 0], ArrowUp: [0, -0.25], ArrowDown: [0, 0.25] }[e.key];
          if (k) { xy[i][0] = clamp(xy[i][0] + k[0], 0, COLS - 1); xy[i][1] = clamp(xy[i][1] + k[1], 0, ROWS - 1); put1(i); } else if (e.key === 'Enter' || e.key === ' ') turnIt(); else return;
          e.preventDefault(); e.stopPropagation();
        });
      });
      E.querySelector('#spRows').addEventListener('click', () => { xy = inRows(); xy.forEach((p, i) => put1(i)); Sound.tarot('swap'); });
    }
    const swap = (on) => {
      moving = on; if (on && !xy) xy = inRows();
      P.hidden = on; E.hidden = !on; M.querySelector('#spMove').innerHTML = on ? `${I('pencil')}Name the cards` : `${I('hand')}Move the cards`;
      if (on) board(); else paint();
    };
    swap(false);
    M.querySelector('#spMove').addEventListener('click', () => { Sound.tap(); swap(!moving); });
    M.querySelector('#spAdd').addEventListener('click', add);
    M.querySelector('#spSave').addEventListener('click', () => {
      const n = { id: s.id, name: M.querySelector('#spName').value.trim() || 'My spread', pos: pos.map((p, i) => p.trim() || `Card ${i + 1}`) };
      // the same as plain rows? Then leave it to follow the rows if she adds cards later
      if (xy && JSON.stringify(xy) !== JSON.stringify(inRows())) n.xy = xy;
      const l = Store.get('tarotSpreads', []), i = l.findIndex((x) => x.id === n.id); if (i < 0) l.push(n); else l[i] = n;
      Store.set('tarotSpreads', l); B.closeModal(); Sound.chime(1); body();
    });
    const del = M.querySelector('#spDel'); if (del) del.addEventListener('click', () => { Store.set('tarotSpreads', Store.get('tarotSpreads', []).filter((x) => x.id !== id)); B.closeModal(); Sound.soft(); body(); });
    if (!id) setTimeout(() => M.querySelector('#spName').focus(), 80);
  }

  // ---- decks ----
  function pageDecks(box) {
    const cur = deck().id;
    box.innerHTML = `${PACK.v < PACK_V && api && api.packs ? '<button class="glass tr-resume" id="trNewer"><span><b>There are new decks</b><span>Bring them in whenever you like.</span></span><span class="tr-chg">Get them</span></button>' : ''}<div class="tr-decks">${decks().map((d) => {
      const show = ['major-19', 'major-17', 'cups-02', 'major-18', 'major-03'].filter((c) => has(d, c)).slice(0, 3), n = d.missing === 'minors' ? 22 : 78 - d.missing.length;
      return `<div class="glass tr-dk ${d.id === cur ? 'on' : ''}"><button class="tr-dkpics" data-see="${d.id}" title="See every card" style="--ar:${d.ar}">${show.map((c) => mini(d, c)).join('')}</button>
        <div class="tr-dkh"><h3>${esc(d.name)}</h3>${infoBtn(d)}</div><div class="tr-dkby">${esc([d.by, d.year].filter(Boolean).join(', '))}</div><p>${esc((info(d) || {}).short || d.about)}</p>
        <div class="tr-dkb"><button class="btn small ${d.id === cur ? '' : 'ghost'}" data-use="${d.id}">${d.id === cur ? I('check') + 'Your deck' : 'Use this deck'}</button><button class="tr-link" data-see="${d.id}">See all ${n}</button></div>
        <div class="tr-credit">${esc(d.credit)}</div></div>`; }).join('')}</div>`;
    box.querySelectorAll('[data-use]').forEach((b) => b.addEventListener('click', () => { put('deck', b.dataset.use); Sound.tarot('swap'); pageDecks(box); }));
    box.querySelectorAll('[data-see]').forEach((b) => b.addEventListener('click', () => { Sound.tap(); lib = b.dataset.see; go('cards'); }));
    wireInfo(box);
    const nw = box.querySelector('#trNewer'); if (nw) nw.addEventListener('click', () => { Sound.tap(); download(); });
  }
  function go(t) { tab = t; render(); el.scrollTop = 0; }

  // ---- every card ----
  let lib = null;
  function pageCards(box) {
    box.innerHTML = `<div class="tr-bar"><label class="tr-search">${I('search')}<input id="trFind" placeholder="Search by name or feeling" value="${esc(find1)}" spellcheck="false"></label>
      <div class="tr-suits">${[['all', 'All'], ...Object.entries(SUITS).map(([k, s]) => [k, s.short])].map(([k, n]) => `<button data-suit="${k}" class="${k === suit ? 'on' : ''}">${n}</button>`).join('')}</div>
      <select id="trLib" class="tr-sel" aria-label="Deck">${decks().map((d) => `<option value="${d.id}" ${d.id === (lib || deck().id) ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}</select></div>
      <p class="tr-suitnote" id="trNote"></p><div class="tr-grid" id="trGrid"></div>`;
    const grid = () => {
      const d = deckOf(lib || set().deck), t = find1.trim().toLowerCase();
      const L = LIST.filter((c) => (suit === 'all' || c.suit === suit) && (!t || [c.name, c.rank, c.element, c.sky, ...c.kUp, ...c.kRev].join(' ').toLowerCase().includes(t)));
      box.querySelector('#trNote').textContent = suit === 'all' ? '' : `${SUITS[suit].name}: ${SUITS[suit].about}.`;
      box.querySelector('#trGrid').innerHTML = L.map((c) => { const n = seenOf(c.id); return `<button class="tr-cell" data-c="${c.id}">${mini(d, c.id)}<b>${esc(c.name)}</b>${n ? `<span>Drawn ${n === 1 ? 'once' : n === 2 ? 'twice' : n + ' times'}</span>` : ''}</button>`; }).join('') || '<p class="tr-none">No card by that name. Try a feeling, like hope or rest.</p>';
      box.querySelectorAll('[data-c]').forEach((b) => b.addEventListener('click', () => { Sound.tarot('swap'); showCard(b.dataset.c, { deck: d.id, list: L.map((c) => c.id) }); }));
    };
    grid();
    const f = box.querySelector('#trFind'); f.addEventListener('input', () => { find1 = f.value; grid(); });
    box.querySelectorAll('[data-suit]').forEach((b) => b.addEventListener('click', () => { suit = b.dataset.suit; Sound.tap(); box.querySelectorAll('[data-suit]').forEach((x) => x.classList.toggle('on', x === b)); grid(); }));
    box.querySelector('#trLib').addEventListener('change', (e) => { lib = e.target.value; grid(); });
  }

  // one card, up close: the picture, all it means, and the same card in every deck
  let close = null;
  function showCard(id, { r = 0, deck: dk, list, others = false } = {}) {
    if (close) close(true);
    const v = document.createElement('div'); v.className = 'tz'; document.body.appendChild(v); document.body.classList.add('tz-on');
    let d = deckOf(dk || set().deck), rev = !!r;
    const step = (n) => { if (!list || list.length < 2) return; id = list[(list.indexOf(id) + n + list.length) % list.length]; rev = false; Sound.tarot('swap'); paint(); };
    function paint() {
      const c = CARDS[id], n = seenOf(id);
      v.innerHTML = `<button class="mv-x" data-z="x" aria-label="Close">${I('x')}</button>
        ${list && list.length > 1 ? `<button class="tz-a l" data-z="-1" aria-label="Previous card">${I('chevron-left')}</button><button class="tz-a r" data-z="1" aria-label="Next card">${I('chevron-right')}</button>` : ''}
        <div class="tz-in"><button class="tz-art ${rev ? 'rev' : ''}" style="--ar:${d.ar}" title="See it full screen" aria-label="See ${esc(c.name)} full screen">${face(d, id)}<span class="tz-3d">${I('rotate-3d')}</span></button>
        <div class="tz-t"><div class="eyebrow">${esc(c.major ? `Major Arcana ${c.rank}` : SUITS[c.suit].name)}</div><h2>${esc(c.name)}</h2>
          <div class="tz-way"><button data-w="0" class="${rev ? '' : 'on'}">Upright</button><button data-w="1" class="${rev ? 'on' : ''}">Reversed</button></div>
          ${meaning(c, rev)}
          <div class="tz-facts">${facts(c)}</div>${n ? `<p class="tz-n">You’ve drawn this card ${n === 1 ? 'once' : n === 2 ? 'twice' : n + ' times'}.</p>` : ''}</div></div>
        <div class="tz-decks ${others ? 'open' : ''}"><div class="tz-dn"><b>${esc(d.name)}</b>${infoBtn(d)}<button class="btn ghost small tz-more" aria-expanded="${others}" aria-controls="tzRow">${I('layers')}<span>${others ? 'Hide other versions' : 'See other versions'}</span></button></div>
          <div class="tz-fold"><div class="tz-row" id="tzRow" ${others ? '' : 'inert'}>${decks().filter((x) => has(x, id)).map((x, i) => `<button style="--i:${i}" data-d="${x.id}" class="${x.id === d.id ? 'on' : ''}" title="${esc(x.name)}">${mini(x, id)}</button>`).join('')}</div></div></div>`;
      wireInfo(v);
      v.querySelector('.tz-more').addEventListener('click', toggle);
      v.querySelector('.tz-art').addEventListener('click', () => {
        const L = list && list.length > 1 ? list : [id];
        TarotView.show(L.map((x) => ({ c: x, r: x === id && rev ? 1 : 0, deck: d.id })), L.indexOf(id), { from: () => v.querySelector('.tz-art'), moved: (k) => { if (L[k] !== id) { id = L[k]; rev = false; paint(); } } });
      });
      v.querySelectorAll('[data-z]').forEach((b) => b.addEventListener('click', () => { if (b.dataset.z === 'x') shut(); else step(+b.dataset.z); }));
      v.querySelectorAll('[data-w]').forEach((b) => b.addEventListener('click', () => { rev = b.dataset.w === '1'; Sound.tap(); const y = v.querySelector('.tz-t').scrollTop; paint(); v.querySelector('.tz-t').scrollTop = y; }));
      v.querySelectorAll('[data-d]').forEach((b) => b.addEventListener('click', () => { d = deckOf(b.dataset.d); Sound.tarot('swap'); const x = v.querySelector('.tz-row').scrollLeft; paint(); v.querySelector('.tz-row').scrollLeft = x; }));
    }
    // the same card in the other decks: dealt out from the left when she asks, gathered up again when she's done
    function toggle() {
      others = !others;
      const D = v.querySelector('.tz-decks'), b = v.querySelector('.tz-more'), R = v.querySelector('.tz-row'), on = R.querySelector('.on');
      if (others && on) R.scrollLeft = on.offsetLeft - 200;
      D.classList.add('moving'); D.offsetWidth; D.classList.toggle('open', others); R.inert = !others;
      b.setAttribute('aria-expanded', others); b.querySelector('span').textContent = others ? 'Hide other versions' : 'See other versions';
      Sound.tarot(others ? 'fan' : 'swap'); setTimeout(() => { if (D.classList.contains('open') === others) D.classList.remove('moving'); }, 1100);
    }
    const key = (e) => { if (e.key === 'Escape') shut(); else if (e.key === 'ArrowRight') step(1); else if (e.key === 'ArrowLeft') step(-1); else return; e.stopPropagation(); e.preventDefault(); };
    function shut(now) { document.removeEventListener('keydown', key, true); close = null; document.body.classList.remove('tz-on'); v.classList.remove('show'); setTimeout(() => v.remove(), now ? 0 : 350); }
    close = shut;
    document.addEventListener('keydown', key, true);
    v.addEventListener('click', (e) => { if (e.target === v) shut(); });
    paint();
    const on = v.querySelector('.tz-row .on'); if (on) v.querySelector('.tz-row').scrollLeft = on.offsetLeft - 200;
    requestAnimationFrame(() => requestAnimationFrame(() => v.classList.add('show')));
  }
  // about a deck: its story, a few facts, and some cards worth finding
  let shutAbout = null;
  function aboutDeck(id) {
    const d = deckOf(id), x = info(d); if (!x || shutAbout) return;
    Sound.tarot('swap');
    const v = document.createElement('div'); v.className = 'da'; v.setAttribute('role', 'dialog'); v.setAttribute('aria-label', `About ${d.name}`);
    const look = (x.look || []).filter(([c]) => has(d, c)), fan = look.slice(0, 2).map(([c]) => c);
    v.innerHTML = `<div class="da-box"><button class="da-x" aria-label="Close">${I('x')}</button>
      <div class="da-top"><div class="da-fan">${fan[0] ? mini(d, fan[0]) : ''}<span class="tm" style="--ar:${d.ar}"><img src="${back(d)}" alt="" draggable="false"></span>${fan[1] ? mini(d, fan[1]) : ''}</div>
        <div class="da-h"><div class="eyebrow">About this deck</div><h2>${esc(d.name)}</h2><dl>${x.facts.map(([k, t]) => `<div><dt>${esc(k)}</dt><dd>${esc(t)}</dd></div>`).join('')}</dl></div></div>
      ${x.story.map((p) => `<p>${esc(p)}</p>`).join('')}
      ${look.length ? `<h3>Look out for</h3><div class="da-look">${look.map(([c, t]) => `<div>${mini(d, c)}<b>${esc(CARDS[c].name)}</b><span>${esc(t)}</span></div>`).join('')}</div>` : ''}
      <div class="tr-credit">${esc(d.credit)}</div></div>`;
    document.body.appendChild(v);
    const key = (e) => { e.stopImmediatePropagation(); if (e.key === 'Escape') { e.preventDefault(); shut(); } };
    const shut = () => { window.removeEventListener('keydown', key, true); shutAbout = null; v.classList.remove('show'); setTimeout(() => v.remove(), 300); };
    shutAbout = shut;
    window.addEventListener('keydown', key, true);   // on window, so Escape closes this and not the room behind it
    v.addEventListener('click', (e) => { if (e.target === v || e.target.closest('.da-x')) shut(); });
    requestAnimationFrame(() => requestAnimationFrame(() => v.classList.add('show')));
  }
  const meaning = (c, rev) => `<div class="tr-ks">${chips(rev ? c.kRev : c.kUp)}</div><p class="tr-say">${esc(rev ? c.rev : c.up)}</p>
    <dl class="tr-in2"><dt>In love</dt><dd>${esc(c.love)}</dd><dt>In work and daily life</dt><dd>${esc(c.work)}</dd></dl>
    <div class="tr-sit"><span>Something to sit with</span>${esc(c.ask)}</div>`;
  const facts = (c) => [['Element', c.element], ['In the sky', c.sky], c.num ? ['Number', c.num] : null].filter(Boolean).map(([k, t]) => `<span><i>${k}</i>${esc(t)}</span>`).join('');

  // ---- past readings ----
  const when = (r) => (r.d === Dates.today() ? 'today' : r.d === Dates.add(Dates.today(), -1) ? 'yesterday' : Dates.nice(r.d, { weekday: 'long', month: 'long', day: 'numeric' })) + ' at ' + new Date(r.id).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  function pagePast(box) {
    const st = stats();
    if (!log().length) { box.innerHTML = `<div class="glass tr-get"><div class="tr-get-ico">${I('history')}</div><h2>Nothing here yet</h2><p>Every reading is kept here by itself, with your question and your notes, so you can come back and see how it turned out.</p><div class="actions"><button class="btn" id="trGo">Choose a spread</button></div></div>`; box.querySelector('#trGo').addEventListener('click', () => { Sound.tap(); go('read'); }); return; }
    const d = deck(), max = Math.max(1, ...Object.values(st.su));
    box.innerHTML = `<div class="tr-past"><div>
        <div class="tr-bar"><label class="tr-search">${I('search')}<input id="trPast" placeholder="Search questions, notes and cards" value="${esc(past)}" spellcheck="false"></label><button class="tr-starf ${star ? 'on' : ''}" id="trStar" aria-pressed="${star}">${I('star')}Kept close</button></div>
        <div id="trList"></div></div>
      <aside class="glass tr-stats"><div class="eyebrow">So far</div><div class="tr-nums"><div><b>${st.readings}</b><span>reading${st.readings === 1 ? '' : 's'}</span></div><div><b>${st.total}</b><span>cards turned</span></div><div><b>${st.total ? Math.round((st.rev / st.total) * 100) : 0}%</b><span>reversed</span></div></div>
        <div class="tr-bars">${Object.entries(st.su).map(([k, n]) => `<div><span>${SUITS[k].short}</span><i><b style="width:${Math.round((n / max) * 100)}%;background:${SUITS[k].c}"></b></i><em>${n}</em></div>`).join('')}</div>
        ${st.top.length ? `<div class="eyebrow">Cards that keep coming back</div><div class="tr-topc">${st.top.map(([c, n]) => `<button data-c="${c}">${mini(d, c)}<b>${esc(CARDS[c].name)}</b><span>${n} times</span></button>`).join('')}</div>` : ''}</aside></div>`;
    const list = () => {
      const t = past.trim().toLowerCase();
      const L = log().filter((r) => (!star || r.star) && (!t || [r.q, r.note, r.name, ...r.cards.filter((x) => x.up).map((x) => CARDS[x.c].name)].join(' ').toLowerCase().includes(t)));
      box.querySelector('#trList').innerHTML = L.map((r) => { const dk = deckOf(r.deck); return `<div class="glass tr-r" data-r="${r.id}" role="button" tabindex="0"><div class="tr-rt"><span class="tr-when">${esc(when(r))}</span><b>${esc(r.q || r.name)}</b>${r.q ? `<span>${esc(r.name)}</span>` : ''}${r.note ? `<p>${esc(r.note.length > 140 ? r.note.slice(0, 140) + '…' : r.note)}</p>` : ''}</div>
        <div class="tr-rc">${r.cards.slice(0, 7).map((x) => (x.up ? mini(dk, x.c, x.r) : `<span class="tm" style="--ar:${dk.ar}"><img src="${back(dk, true)}" alt=""></span>`)).join('')}${r.cards.length > 7 ? `<em>+${r.cards.length - 7}</em>` : ''}</div>
        <div class="tr-rb">${r.cards.some((x) => x.up) ? `<button data-share="${r.id}" title="Share a picture">${I('share')}</button>` : ''}<button data-star="${r.id}" class="${r.star ? 'on' : ''}" title="Keep close">${I('star')}</button><button data-del="${r.id}" title="Delete">${I('trash-2')}</button></div></div>`; }).join('') || '<p class="tr-none">Nothing matches that.</p>';
      box.querySelectorAll('[data-r]').forEach((b) => { const o = () => TarotRoom.show(+b.dataset.r); b.addEventListener('click', o); b.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target === b) o(); }); });
      box.querySelectorAll('[data-star]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); const r = log().find((x) => x.id === +b.dataset.star); r.star = !r.star; save(r); Sound.tap(); list(); }));
      box.querySelectorAll('[data-share]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); Sound.tap(); TarotShare.open(log().find((x) => x.id === +b.dataset.share)); }));
      box.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', (e) => {
        e.stopPropagation(); const r = log().find((x) => x.id === +b.dataset.del);
        B.modal(`<h2>Delete this reading?</h2><p>${esc(r.q || r.name)}, ${esc(when(r))}. Your notes on it go too.</p><div class="actions"><button class="btn" id="trDelY">Delete it</button><button class="btn ghost" data-close>Keep it</button></div>`);
        document.getElementById('trDelY').addEventListener('click', () => { drop(r.id); B.closeModal(); Sound.soft(); pagePast(box); });
      }));
    };
    list();
    const f = box.querySelector('#trPast'); f.addEventListener('input', () => { past = f.value; list(); });
    box.querySelector('#trStar').addEventListener('click', (e) => { star = !star; e.currentTarget.classList.toggle('on', star); Sound.tap(); list(); });
    box.querySelectorAll('.tr-topc [data-c]').forEach((b) => b.addEventListener('click', () => { Sound.tarot('swap'); showCard(b.dataset.c); }));
  }

  document.addEventListener('tarot:pack', () => { if (el && el.classList.contains('active')) body(); });
  document.addEventListener('tarot:closed', () => { if (el && el.classList.contains('active')) body(); });

  // ---- "Would you like to add the tarot reader?" ----
  const isOn = () => Store.get('tarotOn', null) === true;
  function add(open = true) { Store.set('tarotOn', true); B.applyNav(); if (state !== 'ready') download(); if (open) { tab = 'read'; B.go('tarot'); } }
  function hide() { Store.set('tarotOn', false); B.applyNav(); }
  function ask() {
    if (Store.get('tarotOn', null) !== null) return;
    if (document.getElementById('modalBack').classList.contains('show') || document.querySelector('.breathview, .moonview, .welcome')) { setTimeout(ask, 4000); return; }
    if (state !== 'ready' && !(api && api.packs)) return;   // nothing to add yet
    B.modal(`<div class="tr-askfan" aria-hidden="true"><img src="img/tarot-back.svg" alt=""><img src="img/tarot-back.svg" alt=""><img src="img/tarot-back.svg" alt=""></div>
      <h2>Would you like to add the tarot reader?</h2>
      <p>A card for every day, readings for any question, and ${PACK ? decks().length : 'fourteen'} beautiful decks to choose from.${state === 'ready' ? '' : ' It’s an 80 MB download.'}</p>
      <div class="actions"><button class="btn" id="taYes">Yes, add it</button><button class="btn ghost" id="taNo">Not now</button></div>`, { dismiss: false });
    document.getElementById('taYes').onclick = () => { B.closeModal(); Sound.sparkle(); add(); };
    document.getElementById('taNo').onclick = () => { Store.set('tarotOn', false); B.closeModal(); Sound.soft(); B.toast('You can add it any time in Settings', 3200); };
  }

  B.views.tarot = {
    render,
    onShow() { if (state === 'none' && isOn()) find(); render(); },
    status() {
      const x = daily(), n = log().filter((r) => r.d === Dates.today()).length;
      return { done: !!x || n > 0, text: x ? CARDS[x.c].name : n ? 'Read today' : 'Turn over today’s card', extra: n ? `${n} reading${n === 1 ? '' : 's'} today` : '' };
    },
    onKey(e) { if (tab === 'read' && e.key === ' ' && !daily()) { const c = document.getElementById('trDayCard'); if (c) { e.preventDefault(); c.click(); } } },
  };
  window.Tarot = { set, put, decks, deckOf, deck, has, src, back, face, mini, rnd, shuffled, pool, daily, log, save, drop, meaning, facts, chips, showCard, aboutDeck, infoBtn, wireInfo, toPage, when, plan, openReading, add, hide, isOn, download,
    get state() { return state; }, get closeCard() { return close; } };
  find().then(() => setTimeout(ask, 900));
})();
