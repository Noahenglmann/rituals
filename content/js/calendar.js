// The calendar on the Today page: a month under the moon. Each day shows its moon, and small coloured
// marks for the rituals she did. Streaks join neighbouring days. Hovering a day opens it on the right, and
// clicking keeps it open (click it again to let go):
// the moon that night, what she played, and the first lines of what she wrote.
(function () {
  'use strict';
  const { Store, Dates, esc } = B;

  const GAMES = [
    { id: 'wordle', name: 'Daily Word', c: '#8ff0c8', icon: 'sparkle' },
    { id: 'crossword', name: 'Mini Crossword', c: '#6fb4ff', icon: 'grid-3x3' },
    { id: 'hive', name: 'Honeycomb', c: '#ffd76a', icon: 'hexagon' },
    { id: 'sudoku', name: 'Sudoku', c: '#ffd27a', icon: 'hash' },
    { id: 'mines', name: 'Minesweeper', c: '#ff9ab6', icon: 'bomb' },
    { id: 'cribbage', name: 'Cribbage', c: '#c9a6ff', icon: 'peg' },
    { id: 'blackjack', name: 'Blackjack', c: '#ff9ab6', icon: 'spade' },
    { id: 'sets', name: 'Constellations', c: '#7fe0ff', icon: 'star' },
    { id: 'breathe', name: 'Breathing', c: '#a9e8ff', icon: 'waves' },
    { id: 'tarot', name: 'Tarot', c: '#e2b8ff', icon: 'tarot' },
    { id: 'writing', name: 'Daily Page', c: '#f3d89a', icon: 'pen-line' },
  ];
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

  let words = {};          // date -> words written
  let month = Dates.today().slice(0, 7), sel = null, box = null, kept = null;   // kept: the day she clicked, which stays open

  // what she did on a date: a list of { id, text }
  function dayOf(d) {
    const out = [];
    const w = (Store.get('wordle', {}))[d];
    if (w && w.guesses && w.guesses.length) out.push({ id: 'wordle', text: !w.done ? 'Started' : w.won ? `Solved in ${w.guesses.length}` : 'Not this time' });
    const c = (Store.get('cross', {}))[d];
    if (c && (c.done || Object.keys(c.fill || {}).length)) out.push({ id: 'crossword', text: c.done ? 'Solved' : 'Started' });
    const h = (Store.get('hive', {}))[d];
    if (h && h.found && h.found.length) out.push({ id: 'hive', text: plural(h.found.length, 'word') });
    const sd = (Store.get('sudoku', {}))[d];
    if (sd && (sd.done || /\d/.test(sd.v || ''))) out.push({ id: 'sudoku', text: sd.done ? 'Solved' : 'Started' });
    const ms = (Store.get('mines', {}))[d];
    if (ms && (ms.won || ms.done || (ms.open || []).length > 1)) out.push({ id: 'mines', text: ms.won ? 'Cleared' : 'Started' });
    const log = (Store.get('playLog', {}))[d] || {};
    if (log.cribbage) out.push({ id: 'cribbage', text: plural(log.cribbage, 'game') });
    if (log.blackjack) out.push({ id: 'blackjack', text: plural(log.blackjack, 'session') });
    if (log.sets) out.push({ id: 'sets', text: plural(log.sets, 'game') });
    const br = breathOf(d);
    if (br) out.push({ id: 'breathe', text: br.text });
    const tr = tarotOf(d);
    if (tr) out.push({ id: 'tarot', text: tr });
    if (words[d]) out.push({ id: 'writing', text: plural(words[d], 'word') });
    return out;
  }
  // her card of the day, and how many readings she did
  function tarotOf(d) {
    const x = (Store.get('tarotDaily', {}))[d], n = Store.get('tarotLog', []).filter((r) => r.d === d).length;
    const card = x && window.TarotCards && TarotCards.CARDS[x.c];
    return [card && card.name, n && plural(n, 'reading')].filter(Boolean).join(' · ');
  }
  // every reading that day, oldest first, each one opening its own spread
  const readings = (d) => Store.get('tarotLog', []).filter((r) => r.d === d && r.cards && r.cards.length).sort((a, b) => a.id - b.id);
  function tarotHtml(d) {
    const x = (Store.get('tarotDaily', {}))[d], L = readings(d);
    if (!window.Tarot || !Tarot.isOn() || (!x && !L.length)) return '';
    const pics = Tarot.state === 'ready', time = (r) => new Date(r.id).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    const fan = (r) => { const dk = Tarot.deckOf(r.deck); return `<span class="cal-fan">${r.cards.slice(0, 3).map((c) => (c.up ? Tarot.mini(dk, c.c, c.r) : `<span class="tm" style="--ar:${dk.ar}"><img src="${Tarot.back(dk, true)}" alt=""></span>`)).join('')}</span>`; };
    const row = (attr, img, t, sub) => `<button class="cal-read" ${attr}>${pics ? img : I('tarot')}<span class="cal-rt"><b>${esc(t)}</b><span>${esc(sub)}</span></span>${I('chevron-right')}</button>`;
    return `<div class="cal-tarot"><div class="eyebrow">Tarot</div>
      ${x ? row('data-daily', `<span class="cal-fan">${pics ? Tarot.mini(Tarot.deckOf(x.deck), x.c, x.r) : ''}</span>`, TarotCards.CARDS[x.c].name + (x.r ? ', reversed' : ''), 'Card of the day') : ''}
      ${L.map((r) => row(`data-read="${r.id}"`, pics ? fan(r) : '', r.q || r.name, `${r.q ? r.name + ' · ' : ''}${r.cards.length > 1 ? r.cards.length + ' cards · ' : ''}${time(r)}`)).join('')}</div>`;
  }
  const active = (d) => dayOf(d).length > 0;
  // her breathing that day: how long, how many breaths, which rhythms
  const hm = (t) => { const [h, m] = t.split(':').map(Number); return new Date(2000, 0, 1, h, m).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); };
  const mins = (s) => (s < 60 ? `${s} sec` : `${Math.round(s / 60)} min`);
  function breathOf(d) {
    const list = (Store.get('breaths', {}))[d];
    if (!list || !list.length) return null;
    const s = list.reduce((a, x) => a + x.s, 0), b = list.reduce((a, x) => a + x.b, 0);
    const R = (window.Breath && Breath.RHYTHMS) || {};
    const names = [...new Set(list.map((x) => (R[x.r] ? R[x.r].name : x.r)))];
    return { s, b, list, names, text: list.length > 1 ? `${list.length} times · ${mins(s)}` : mins(s) };
  }

  function streaks() {
    const cur = B.streak(active);
    // the longest run, over every day she has any record for
    const keys = new Set([...Object.keys(Store.get('wordle', {})), ...Object.keys(Store.get('cross', {})), ...Object.keys(Store.get('hive', {})), ...Object.keys(Store.get('sudoku', {})), ...Object.keys(Store.get('mines', {})),
      ...Object.keys(Store.get('playLog', {})), ...Object.keys(Store.get('breaths', {})), ...Object.keys(Store.get('tarotDaily', {})), ...Store.get('tarotLog', []).map((r) => r.d), ...Object.keys(words)].filter((k) => /^\d{4}-\d\d-\d\d$/.test(k) && active(k)));
    let best = 0;
    keys.forEach((k) => { if (keys.has(Dates.add(k, -1))) return; let n = 0, x = k; while (keys.has(x)) { n++; x = Dates.add(x, 1); } best = Math.max(best, n); });
    return { cur, best: Math.max(best, cur) };
  }

  const moonImg = (d, px, cls) => {
    const m = Sky.moon(Dates.parse(d));
    return (window.Moon && Moon.img && Moon.img(m.phase, px, cls)) || `<span class="cal-moon-dot ${cls || ''}" style="--lit:${m.illum.toFixed(2)}"></span>`;
  };

  // tarot gets little cards in the corner of the day instead of a dot: one for each reading, up to three
  function tarotMark(d, list) {
    if (!list.some((g) => g.id === 'tarot')) return '';
    const n = Math.min(3, Math.max(1, readings(d).length));
    return `<span class="cal-cards" aria-hidden="true">${'<i></i>'.repeat(n)}</span>`;
  }

  // the same day for the other one: which of the dailies they've done, and which they haven't
  function peerHtml(d) {
    const list = Marks.day(d); if (!list.length) return '';
    return `<div class="cal-peer"><div class="eyebrow">${Duo.peerName}’s puzzles</div><div>${list.map((x) => `<span class="${x.s > 1 ? 'did' : ''}" title="${x.say}"><i class="pm ${Marks.who} s${x.s}">${x.s === 2 ? I('check') : x.s === 3 ? I('x') : ''}</i>${x.name}</span>`).join('')}</div></div>`;
  }
  document.addEventListener('marks', () => { if (box && box.isConnected) paint(); });

  function cells() {
    const [y, mo] = month.split('-').map(Number);
    const first = `${month}-01`, start = new Date(y, mo - 1, 1).getDay();
    const days = new Date(y, mo, 0).getDate(), today = Dates.today();
    let html = ['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((w) => `<div class="cal-w">${w}</div>`).join('');
    for (let i = 0; i < start; i++) html += '<div class="cal-gap"></div>';
    for (let n = 1; n <= days; n++) {
      const d = Dates.add(first, n - 1), list = dayOf(d), m = Sky.moon(Dates.parse(d));
      const future = Dates.diff(d, today) > 0, on = list.length > 0;
      const col = (start + n - 1) % 7;
      const linkL = on && col > 0 && n > 1 && active(Dates.add(d, -1));
      const linkR = on && col < 6 && n < days && active(Dates.add(d, 1));
      const full = m.name === 'Full Moon', newm = m.name === 'New Moon', br = !future && !!breathOf(d);
      html += `<button class="cal-d ${on ? 'on' : ''} ${br ? 'br' : ''} ${future ? 'future' : ''} ${d === today ? 'today' : ''} ${full ? 'full' : ''} ${newm ? 'new' : ''} ${linkL ? 'll' : ''} ${linkR ? 'lr' : ''} ${d === sel ? 'sel' : ''} ${d === kept ? 'kept' : ''}"
        data-d="${d}" style="--i:${n}" ${future ? 'tabindex="-1"' : ''} aria-label="${esc(Dates.nice(d))}">
        <span class="cal-band"></span>${moonImg(d, 26, 'cal-moon')}<span class="cal-n">${n}</span>
        <span class="cal-dots">${list.filter((g) => g.id !== 'tarot').map((g) => `<i style="--c:${GAMES.find((x) => x.id === g.id).c}"></i>`).join('')}</span>${tarotMark(d, list)}${!future && Marks.day(d).some((x) => x.s > 1) ? `<i class="pm-day ${Marks.who}"></i>` : ''}</button>`;
    }
    return html;
  }

  function stats() {
    const { cur, best } = streaks();
    const [y, mo] = month.split('-').map(Number), days = new Date(y, mo, 0).getDate();
    let act = 0, wsum = 0;
    for (let n = 1; n <= days; n++) { const d = `${month}-${String(n).padStart(2, '0')}`; if (active(d)) act++; wsum += words[d] || 0; }
    const chip = (v, k, cls = '') => `<div class="cal-chip ${cls}"><b>${v}</b><span>${k}</span></div>`;
    return chip(cur, cur === 1 ? 'day streak' : 'day streak', cur ? 'hot' : '') + chip(best, 'longest') + chip(act, 'days this month') + chip(wsum.toLocaleString(), 'words this month');
  }

  function paint(fresh) {
    if (!box) return;
    const title = Dates.parse(`${month}-01`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    const atNow = month >= Dates.today().slice(0, 7);
    box.innerHTML = `<div class="cal-left">
        <div class="cal-head"><button class="cal-arr" data-m="-1" aria-label="Previous month">${I('arrow-right')}</button>
          <div class="cal-title">${esc(title)}</div>
          <button class="cal-arr next" data-m="1" aria-label="Next month" ${atNow ? 'disabled' : ''}>${I('arrow-right')}</button></div>
        <div class="cal-stats">${stats()}</div>
        <div class="cal-grid ${fresh ? 'fresh' : ''}">${cells()}</div>
        <div class="cal-key">${GAMES.filter((g) => g.id !== 'tarot' || (window.Tarot && Tarot.isOn())).map((g) => `<span>${g.id === 'tarot' ? '<span class="cal-cards"><i></i></span>' : `<i style="--c:${g.c}"></i>`}${esc(g.name)}</span>`).join('')}${Marks.day(Dates.today()).length ? `<span><i class="pm-key ${Marks.who}"></i>${Duo.peerName} did a puzzle</span>` : ''}</div>
      </div>
      <div class="cal-right" id="calDay"></div>`;
    box.querySelectorAll('.cal-arr').forEach((b) => b.addEventListener('click', () => {
      const [y, mo] = month.split('-').map(Number), dt = new Date(y, mo - 1 + Number(b.dataset.m), 1);
      month = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      if (window.Sound) Sound.tap();
      kept = null; paint(true);
    }));
    box.querySelectorAll('.cal-d:not(.future)').forEach((c) => {
      const d = c.dataset.d, peek = () => { if (!kept) show(d); };
      c.addEventListener('mouseenter', peek); c.addEventListener('focus', peek);
      c.addEventListener('click', () => { keep(kept === d ? null : d); if (window.Sound) Sound.tap(); });
    });
    const first = sel && sel.startsWith(month) ? sel : month === Dates.today().slice(0, 7) ? Dates.today() : null;
    if (first) show(first, true);
    else { const r = box.querySelector('#calDay'); r.innerHTML = `<div class="cal-in cal-empty">${moonImg(`${month}-15`, 120, 'cal-big')}<p>Hover over a day to see it again. Click to keep it open.</p></div>`; }
  }

  // click a day and it stays, wherever the pointer goes next
  function keep(d) {
    kept = d;
    box.querySelectorAll('.cal-d.kept').forEach((x) => x.classList.remove('kept'));
    if (d) { const c = box.querySelector(`.cal-d[data-d="${d}"]`); if (c) c.classList.add('kept'); show(d); }
    const b = box.querySelector('.cal-in:not(.out) .cal-keep'); if (b) b.hidden = !d;
  }

  // one day, opened on the right
  let shown = null, readTok = 0;
  function show(d, quiet) {
    if (!box || (shown === d && !quiet)) return;
    shown = d; sel = d;
    box.querySelectorAll('.cal-d.sel').forEach((x) => x.classList.remove('sel'));
    const c = box.querySelector(`.cal-d[data-d="${d}"]`); if (c) c.classList.add('sel');
    const m = Sky.moon(Dates.parse(d)), list = dayOf(d);
    // the stone she held longest that day
    const stone = window.Stones && Stones.mostHeld ? Stones.mostHeld(d) : null;
    const prompt = (Store.get('prompts', {}))[d];
    const br = breathOf(d), R = (window.Breath && Breath.RHYTHMS) || {};
    const cards = tarotHtml(d), rest = list.filter((g) => g.id !== 'breathe' && !(cards && g.id === 'tarot'));
    const r = box.querySelector('#calDay');
    // every panel still showing slides away (moving fast across days can leave more than one), so none pile up
    r.querySelectorAll('.cal-in:not(.out)').forEach((old) => { old.classList.add('out'); setTimeout(() => old.remove(), 380); });
    const el = document.createElement('div'); el.className = 'cal-in';
    el.innerHTML = `<div class="cal-dhead">${moonImg(d, 84, 'cal-big')}
        <div><div class="eyebrow">${esc(Dates.nice(d, { weekday: 'long' }))}</div><h3>${esc(Dates.nice(d, { month: 'long', day: 'numeric' }))}</h3>
        <div class="cal-mn">${esc(m.name)} · ${Math.round(m.illum * 100)}% lit</div></div>
        <button class="cal-keep" title="Stop keeping this day open" ${kept === d ? '' : 'hidden'}>${I('pin')}Kept open${I('x')}</button></div>
      ${stone ? `<div class="cal-stones"><div class="eyebrow">The stone you held</div><div class="cal-stone-row"><div class="cal-stone" style="--j:0">${Stones.pic(stone.id)}<div><b>${esc(stone.name)}</b><span>${esc(stone.intention || '')}</span></div></div></div></div>` : ''}
      ${br ? `<div class="cal-breath"><span class="cal-br-orb"><i></i></span><div><div class="eyebrow">You stopped to breathe</div>
        <b>${mins(br.s)} · ${br.b} breaths</b><span>${br.list.map((x) => `${esc(R[x.r] ? R[x.r].name : x.r)} at ${esc(hm(x.at))}`).join(' · ')}</span></div></div>` : ''}
      ${cards}
      <ul class="cal-list">${rest.length ? rest.map((g, i) => { const G = GAMES.find((x) => x.id === g.id); return `<li style="--c:${G.c};--j:${i}">${I(G.icon)}<span>${esc(G.name)}</span><b>${esc(g.text)}</b></li>`; }).join('')
        : br || cards ? '' : `<li class="none">${Dates.diff(d, Dates.today()) === 0 ? 'Nothing yet today. The day is still yours.' : 'A quiet day.'}</li>`}</ul>
      ${peerHtml(d)}
      <div class="cal-note" hidden></div>`;
    r.appendChild(el);
    el.querySelector('.cal-keep').addEventListener('click', () => { if (window.Sound) Sound.tap(); keep(null); });
    el.querySelectorAll('[data-read]').forEach((b) => b.addEventListener('click', () => { if (Tarot.state === 'ready') Tarot.openReading(+b.dataset.read); else B.go('tarot'); }));
    const day = el.querySelector('[data-daily]');
    if (day) day.addEventListener('click', () => { const x = (Store.get('tarotDaily', {}))[d]; if (Tarot.state === 'ready') TarotView.show([{ c: x.c, r: x.r, deck: x.deck, p: 'Card of the day' }], 0, { from: () => day.querySelector('.tm') }); else B.go('tarot'); });
    // the first lines of what she wrote that day, on a scrap of parchment
    if (words[d] && B.views.writing && B.views.writing.readDay) {
      const tok = ++readTok;
      B.views.writing.readDay(d).then((x) => {
        if (tok !== readTok || !x || !x.text) return;
        let t = x.text; const cut = t.indexOf('· · ·'); if (cut >= 0) t = t.slice(cut + 5);
        t = t.replace(/\n\v\n|\n\f\n/g, '\n').replace(/\s+/g, ' ').trim();
        if (!t) return;
        const n = el.querySelector('.cal-note');
        n.innerHTML = `${prompt && prompt.text ? `<div class="cal-np">${esc(prompt.text)}</div>` : ''}<p>${esc(t.length > 230 ? t.slice(0, 230).replace(/\s\S*$/, '') + '…' : t)}</p>
          <button class="cal-open">${I('book-open')}Open this page${x.entries > 1 ? ` <span>+${x.entries - 1} more</span>` : ''}</button>`;
        n.hidden = false;
        n.querySelector('.cal-open').addEventListener('click', () => B.views.writing.open(d));
      }).catch(() => {});
    }
  }

  async function mount(el) {
    box = el; shown = null; kept = null;
    paint(true);
    try { words = B.views.writing && B.views.writing.dayCounts ? await B.views.writing.dayCounts() : {}; } catch { words = {}; }
    if (box === el && el.isConnected) { shown = null; paint(false); }
  }
  document.addEventListener('tarot:pack', () => { if (box && box.isConnected) { shown = null; paint(false); } });
  document.addEventListener('moon:ready', () => { if (box && box.isConnected) { shown = null; paint(false); } });

  window.Calendar = { mount };
})();
