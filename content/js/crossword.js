/* Mini Crossword: a small puzzle for every day, plus 1,000 Crossword Levels from the puzzle bank (bank-cross.js)
   that open one after another. */
(function () {
  const { Store, Dates, esc } = B;
  const START = CROSS.START;
  const puzzleFor = (k) => { const n = CROSS.P.length; const i = Dates.diff(k, START); return CROSS.P[((i % n) + n) % n]; };
  const all = () => Store.get('cross', {});
  const rec = (k) => all()[k] || { fill: {}, done: false, revealed: {} };
  const saveRec = (k, r) => { const a = all(); a[k] = r; Store.set('cross', a); };
  const LV = (window.BANK && BANK.cross && BANK.cross.levels) || [];
  const allLv = () => Store.get('crossLv', {});
  const recLv = (n) => allLv()[n] || { fill: {}, done: false, revealed: {} };
  const lvOpen = (n) => n === 1 || !!recLv(n - 1).done;

  let day = Dates.today(), el, P, words, cur = { r: 0, c: 0, d: 'A' }, wrong = {}, mode = 'day', lv = 1;
  // what's on the board now: a day or a level
  const recC = () => (mode === 'day' ? rec(day) : recLv(lv));
  const saveC = (r) => { if (mode === 'day') saveRec(day, r); else { const a = allLv(); a[lv] = r; Store.set('crossLv', a); } };
  const side = B.side('view-crossword', { box: '#cwSide', buttons: { cal: '#cwCalBtn', lv: '#cwLvBtn' }, paint(w, box) {
    if (w === 'cal') {
      box.innerHTML = B.calRows({ game: 'crossword', start: START, sel: mode === 'day' ? day : null, info: (k) => { const x = all()[k]; return x && (x.done || Object.keys(x.fill).length) ? { done: x.done, part: !x.done, right: x.done ? `<span class="ws-n">${Object.keys(x.revealed || {}).length ? 'With help' : 'Solved'}</span>` : '<span class="ws-n part">Started</span>' } : null; } });
      box.querySelectorAll('[data-day]').forEach((b) => b.addEventListener('click', () => { Sound.tap(); mode = 'day'; day = b.dataset.day; side.reset(); render(); }));
      return;
    }
    const a = allLv();
    box.innerHTML = B.levelRows({ game: 'crossword', count: LV.length, sel: mode === 'lv' ? lv : 0, info: (n) => {
      const r = a[n], cells = LV[n - 1].g.length + '×' + LV[n - 1].g[0].length;
      return { open: lvOpen(n), done: !!(r && r.done), part: !!(r && !r.done && Object.keys(r.fill).length), sub: r && r.done ? `Solved · ${cells}` : undefined,
        right: r && r.done ? `<span class="ws-n">${Object.keys(r.revealed || {}).length ? 'With help' : 'Clean'}</span>` : '' };
    } });
    box.querySelectorAll('[data-lv]').forEach((b) => b.addEventListener('click', () => { if (b.disabled) return; Sound.tap(); mode = 'lv'; lv = +b.dataset.lv; side.reset(); render(); }));
  } });

  function setup() {
    P = mode === 'day' ? puzzleFor(day) : LV[lv - 1];
    // number the words like a newspaper crossword
    const starts = {};
    P.w.forEach((w) => { starts[w.r + ',' + w.x] = true; });
    const order = Object.keys(starts).map((s) => s.split(',').map(Number)).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const num = {}; order.forEach(([r, c], i) => (num[r + ',' + c] = i + 1));
    words = P.w.map((w) => ({ ...w, n: num[w.r + ',' + w.x], cells: Array.from({ length: w.w.length }, (_, i) => (w.d === 'A' ? [w.r, w.x + i] : [w.r + i, w.x])) }));
    P.num = num;
    const first = words.slice().sort((a, b) => a.n - b.n)[0];
    cur = { r: first.r, c: first.x, d: first.d };
    wrong = {};
  }
  const isLetter = (r, c) => P.g[r] && P.g[r][c] && P.g[r][c] !== '.';
  const wordAt = (r, c, d) => words.find((w) => w.d === d && w.cells.some(([a, b]) => a === r && b === c));
  const curWord = () => wordAt(cur.r, cur.c, cur.d) || wordAt(cur.r, cur.c, cur.d === 'A' ? 'D' : 'A');

  function render() {
    el = document.getElementById('view-crossword');
    setup();
    const r = recC();
    const rows = P.g.length, cols = P.g[0].length;
    el.innerHTML = `
      <div class="cw">
        <div class="game-head">
          <div><div class="eyebrow">${mode === 'day' ? esc(Dates.nice(day)) : `Level ${lv} of ${LV.length}`}</div><h1>${mode === 'day' ? 'Mini Crossword' : 'Crossword Levels'}</h1></div>
          <div class="tools"><button class="btn ghost small" id="cwCalBtn">${I('calendar')} Calendar</button>${LV.length ? `<button class="btn ghost small" id="cwLvBtn">${I('star')} Levels</button>` : ''}</div>
        </div>
        <div class="glass wd-side" id="cwSide"></div>
        <div class="cw-wrap">
          <div class="glass cw-left">
            <div class="cw-clue-bar" id="cwBar"></div>
            <div class="cw-grid ${r.done ? 'solved' : ''}" id="cwGrid" style="grid-template-columns:repeat(${cols},54px)">
              ${P.g.map((row, i) => [...row].map((ch, j) => ch === '.' ? '<div class="cw-cell block"></div>' :
                `<div class="cw-cell" data-r="${i}" data-c="${j}">${P.num[i + ',' + j] ? `<span class="num">${P.num[i + ',' + j]}</span>` : ''}<span class="l"></span></div>`).join('')).join('')}
            </div>
            <div class="cw-tools"><button class="btn ghost small" id="cwCheck">Check</button><button class="btn ghost small" id="cwReveal">Reveal a letter</button></div>
          </div>
          <div class="glass cw-clues">
            ${['A', 'D'].map((d) => `<div><h3>${d === 'A' ? 'Across' : 'Down'}</h3>${words.filter((w) => w.d === d).sort((a, b) => a.n - b.n).map((w) => `<div class="cw-clue" data-n="${w.n}" data-d="${d}"><b>${w.n}</b><span>${esc(w.q)}</span></div>`).join('')}</div>`).join('')}
          </div>
        </div>
      </div>`;
    el.querySelectorAll('.cw-cell:not(.block)').forEach((c) => c.addEventListener('click', () => {
      const rr = +c.dataset.r, cc = +c.dataset.c;
      if (rr === cur.r && cc === cur.c) cur.d = cur.d === 'A' ? 'D' : 'A';
      else { cur.r = rr; cur.c = cc; if (!wordAt(rr, cc, cur.d)) cur.d = cur.d === 'A' ? 'D' : 'A'; }
      Sound.tap(); paint();
    }));
    el.querySelectorAll('.cw-clue').forEach((c) => c.addEventListener('click', () => {
      const w = words.find((x) => x.n === +c.dataset.n && x.d === c.dataset.d);
      const fill = recC().fill;
      const empty = w.cells.find(([a, b]) => !fill[a + ',' + b]) || w.cells[0];
      cur = { r: empty[0], c: empty[1], d: w.d }; Sound.tap(); paint();
    }));
    el.querySelector('#cwCheck').addEventListener('click', check);
    { const b = el.querySelector('#cwLvBtn'); if (b) b.addEventListener('click', () => { Sound.tap(); side.toggle('lv'); }); }
    el.querySelector('#cwCalBtn').addEventListener('click', () => { Sound.tap(); side.toggle('cal'); });
    side.reset();   // never left open while she plays
    el.querySelector('#cwReveal').addEventListener('click', reveal);
    paint();
  }

  function paint() {
    const r = recC(), w = curWord();
    if (w) cur.d = w.d;
    const inWord = new Set((w ? w.cells : []).map(([a, b]) => a + ',' + b));
    el.querySelectorAll('.cw-cell:not(.block)').forEach((c) => {
      const k = c.dataset.r + ',' + c.dataset.c;
      c.querySelector('.l').textContent = r.fill[k] || '';
      c.classList.toggle('word', inWord.has(k) && !r.done);
      c.classList.toggle('cur', +c.dataset.r === cur.r && +c.dataset.c === cur.c && !r.done);
      c.classList.toggle('wrong', !!wrong[k]);
      c.classList.toggle('revealed', !!r.revealed[k]);
    });
    el.querySelectorAll('.cw-clue').forEach((c) => {
      const ww = words.find((x) => x.n === +c.dataset.n && x.d === c.dataset.d);
      c.classList.toggle('on', ww === w);
      c.classList.toggle('done', ww.cells.every(([a, b]) => r.fill[a + ',' + b]));
    });
    el.querySelector('#cwBar').innerHTML = r.done ? `<b>✦ Solved</b><span>Beautifully done.</span>${mode === 'lv' && lv < LV.length ? `<button class="btn small cw-next" id="cwNext">Level ${lv + 1} ${I('arrow-right')}</button>` : ''}` : w ? `<b>${w.n} ${w.d === 'A' ? 'Across' : 'Down'}</b><span>${esc(w.q)}</span>` : '';
    { const nb = el.querySelector('#cwNext'); if (nb) nb.addEventListener('click', () => { Sound.tap(); mode = 'lv'; lv = Math.min(LV.length, lv + 1); render(); }); }
  }

  function move(dr, dc) {
    let r = cur.r + dr, c = cur.c + dc;
    while (r >= 0 && c >= 0 && r < P.g.length && c < P.g[0].length) {
      if (isLetter(r, c)) { cur.r = r; cur.c = c; return true; }
      r += dr; c += dc;
    }
    return false;
  }
  function advance() {
    const w = curWord(); if (!w) return;
    const i = w.cells.findIndex(([a, b]) => a === cur.r && b === cur.c);
    const fill = recC().fill;
    for (let j = i + 1; j < w.cells.length; j++) if (!fill[w.cells[j].join(',')]) { [cur.r, cur.c] = w.cells[j]; return; }
    if (i + 1 < w.cells.length) { [cur.r, cur.c] = w.cells[i + 1]; return; }
    // jump to the next unfinished word
    const list = words.slice().sort((a, b) => (a.d === b.d ? a.n - b.n : a.d === 'A' ? -1 : 1));
    const k = list.indexOf(w);
    for (let s = 1; s <= list.length; s++) {
      const nw = list[(k + s) % list.length];
      const e = nw.cells.find(([a, b]) => !fill[a + ',' + b]);
      if (e) { cur = { r: e[0], c: e[1], d: nw.d }; return; }
    }
  }
  function type(ch) {
    const r = recC(); if (r.done) return;
    const k = cur.r + ',' + cur.c;
    r.fill[k] = ch; delete wrong[k];
    saveC(r); Sound.key();
    advance(); paint(); checkDone();
  }
  function back() {
    const r = recC(); if (r.done) return;
    const k = cur.r + ',' + cur.c;
    if (r.fill[k]) { delete r.fill[k]; }
    else {
      const w = curWord(); const i = w.cells.findIndex(([a, b]) => a === cur.r && b === cur.c);
      if (i > 0) { [cur.r, cur.c] = w.cells[i - 1]; delete r.fill[cur.r + ',' + cur.c]; }
    }
    saveC(r); Sound.key(); paint();
  }
  function checkDone() {
    const r = recC();
    let full = true, right = true;
    for (let i = 0; i < P.g.length; i++) for (let j = 0; j < P.g[0].length; j++) if (isLetter(i, j)) {
      const f = r.fill[i + ',' + j]; if (!f) full = false; else if (f !== P.g[i][j]) right = false;
    }
    if (full && right) {
      r.done = true; r.doneOn = Dates.today(); saveC(r);
      el.querySelector('#cwGrid').classList.add('solved');
      el.querySelectorAll('.cw-cell:not(.block)').forEach((c, i) => (c.style.animationDelay = i * 0.025 + 's'));
      paint(); Sound.sparkle(); B.burstAt(el.querySelector('#cwGrid'), 30, 200);
      B.toast('Solved! ✦');
    } else if (full) B.toast('Almost! Something isn’t quite right. Try Check.', 2600);
  }
  function check() {
    const r = recC(); let n = 0;
    for (const [k, v] of Object.entries(r.fill)) { const [i, j] = k.split(',').map(Number); if (P.g[i][j] !== v) { wrong[k] = true; n++; } }
    paint(); B.toast(n ? `${n} letter${n > 1 ? 's' : ''} to fix` : 'Everything so far is right ✦'); if (n) Sound.soft(); else Sound.chime(2);
  }
  function reveal() {
    const r = recC(); if (r.done) return;
    const k = cur.r + ',' + cur.c;
    r.fill[k] = P.g[cur.r][cur.c]; r.revealed[k] = true; delete wrong[k];
    saveC(r); Sound.flip(1); advance(); paint(); checkDone();
  }
  function help() {
    B.modal(`<div class="big-ico">✚</div><h2>Mini Crossword</h2>
      <p>Click a square and type. Click the same square again to switch between across and down. You can also click any clue.</p>
      <p>Arrow keys move around and Delete erases. <b>Check</b> shows letters that are wrong, and <b>Reveal</b> fills in the square you’re on.</p>
      <div class="actions"><button class="btn" data-close>Let’s go</button></div>`);
  }
  function onKey(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key;
    if (/^[a-zA-Z]$/.test(k)) type(k.toUpperCase());
    else if (k === 'Backspace' || k === 'Delete') back();
    else if (k === 'ArrowRight') { e.preventDefault(); if (cur.d !== 'A' && wordAt(cur.r, cur.c, 'A')) cur.d = 'A'; else move(0, 1); paint(); }
    else if (k === 'ArrowLeft') { e.preventDefault(); if (cur.d !== 'A' && wordAt(cur.r, cur.c, 'A')) cur.d = 'A'; else move(0, -1); paint(); }
    else if (k === 'ArrowDown') { e.preventDefault(); if (cur.d !== 'D' && wordAt(cur.r, cur.c, 'D')) cur.d = 'D'; else move(1, 0); paint(); }
    else if (k === 'ArrowUp') { e.preventDefault(); if (cur.d !== 'D' && wordAt(cur.r, cur.c, 'D')) cur.d = 'D'; else move(-1, 0); paint(); }
    else if (k === 'Tab' || k === 'Enter') { e.preventDefault(); const w = curWord(); const [a, b] = w.cells[w.cells.length - 1]; cur.r = a; cur.c = b; advance(); paint(); }
    else if (k === ' ') { e.preventDefault(); cur.d = cur.d === 'A' ? 'D' : 'A'; paint(); }
  }
  function status() {
    const r = rec(Dates.today());
    const s = B.streak((k) => all()[k] && all()[k].done);
    return { text: r.done ? 'Solved today ✦' : Object.keys(r.fill).length ? 'In progress' : 'Today’s puzzle is ready', done: r.done, extra: s ? `${s} day streak` : '' };
  }
  B.views.crossword = { render, onShow() { if (Dates.diff(day, Dates.today()) > 0) day = Dates.today(); render(); }, onKey, status };
})();
