/* Minesweeper: a board a day and 1,000 Minesweeper Levels that open one after another, from the shared bank
   (bank-mines.js). Each board starts already opened at its safe square, and from there it clears by logic alone:
   no guessing is ever needed. */
(function () {
  const { Store, Dates, esc } = B;
  const M = (window.BANK && BANK.mines) || { from: Dates.today(), daily: [], levels: [] };
  const START = M.from, LV = M.levels;
  const dailyFor = (k) => { const n = M.daily.length, i = Dates.diff(k, START); return M.daily[((i % n) + n) % n]; };
  const all = () => Store.get('mines', {});
  const allLv = () => Store.get('minesLv', {});
  const blank = () => ({ open: [], flags: [], done: false, won: false, tries: 1 });
  const rec = (k) => all()[k] || blank();
  const recLv = (n) => allLv()[n] || blank();
  const lvOpen = (n) => n === 1 || !!recLv(n - 1).won;

  let day = Dates.today(), mode = 'day', lv = 1, el, B0, flagMode = false;
  const recC = () => (mode === 'day' ? rec(day) : recLv(lv));
  const saveC = (r) => { if (mode === 'day') { const a = all(); a[day] = r; Store.set('mines', a); } else { const a = allLv(); a[lv] = r; Store.set('minesLv', a); } };

  // the board: rows, cols, the safe start, mines, and each square's count
  function board(p) {
    const [rows, cols, sr, sc, mines] = p, mine = new Set(mines), n = rows * cols;
    const nb = (i) => { const r = Math.floor(i / cols), c = i % cols, out = [];
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) { if (!dr && !dc) continue; const rr = r + dr, cc = c + dc; if (rr >= 0 && cc >= 0 && rr < rows && cc < cols) out.push(rr * cols + cc); }
      return out; };
    const NB = Array.from({ length: n }, (_, i) => nb(i));
    const count = NB.map((l) => l.filter((j) => mine.has(j)).length);
    return { rows, cols, start: sr * cols + sc, mine, n, NB, count, safe: n - mine.size };
  }
  // open a square, and the whole clearing around it if it's a 0
  function flood(r, i) {
    const open = new Set(r.open), flags = new Set(r.flags), stack = [i];
    while (stack.length) {
      const j = stack.pop(); if (open.has(j) || flags.has(j)) continue;
      open.add(j);
      if (!B0.mine.has(j) && B0.count[j] === 0) B0.NB[j].forEach((k) => { if (!open.has(k)) stack.push(k); });
    }
    r.open = [...open];
  }

  const side = B.side('view-mines', { box: '#msSide', buttons: { cal: '#msCalBtn', lv: '#msLvBtn' }, paint(w, box) {
    if (w === 'cal') {
      box.innerHTML = B.calRows({ game: 'mines', start: START, sel: mode === 'day' ? day : null, info: (k) => { const x = all()[k]; if (!x || (!x.done && x.open.length <= 1 && (x.tries || 1) === 1)) return null; return { done: x.won, right: x.won ? `<span class="ws-n">${x.tries === 1 ? 'First try' : `${x.tries} tries`}</span>` : '<span class="ws-n part">Started</span>' }; } });
      box.querySelectorAll('[data-day]').forEach((b) => b.addEventListener('click', () => { Sound.tap(); mode = 'day'; day = b.dataset.day; side.reset(); render(); }));
      return;
    }
    const a = allLv();
    box.innerHTML = B.levelRows({ game: 'mines', count: LV.length, sel: mode === 'lv' ? lv : 0, solvedWord: 'cleared', info: (n) => {
      const r = a[n], p = LV[n - 1], size = `${p[0]}×${p[1]} · ${p[4].length} mines`;
      return { open: lvOpen(n), done: !!(r && r.won), part: !!(r && !r.won && (r.open.length > 1 || r.tries > 1)), sub: r && r.won ? `Cleared · ${size}` : size,
        right: r && r.won ? `<span class="ws-n">${r.tries === 1 ? 'First try' : `${r.tries} tries`}</span>` : '' };
    } });
    box.querySelectorAll('[data-lv]').forEach((b) => b.addEventListener('click', () => { if (b.disabled) return; Sound.tap(); mode = 'lv'; lv = +b.dataset.lv; side.reset(); render(); }));
  } });

  function render() {
    el = document.getElementById('view-mines');
    const p = mode === 'day' ? dailyFor(day) : LV[lv - 1];
    if (!p) { el.innerHTML = '<div class="ms"><div class="game-head"><h1>Minesweeper</h1></div></div>'; return; }
    B0 = board(p);
    const r = recC();
    if (!r.open.length) { flood(r, B0.start); saveC(r); }   // every board begins opened at its safe square
    const room = Math.min(600, (el.clientHeight || innerHeight) - 400);   // under the title, days and bar, above the buttons
    const cell = Math.max(24, Math.min(46, Math.floor(620 / B0.cols), Math.floor(room / B0.rows)));
    el.innerHTML = `
      <div class="ms">
        <div class="game-head">
          <div><div class="eyebrow">${mode === 'day' ? esc(Dates.nice(day)) : `Level ${lv} of ${LV.length}`} · ${B0.rows}×${B0.cols}</div><h1>${mode === 'day' ? 'Minesweeper' : 'Minesweeper Levels'}</h1></div>
          <div class="tools"><button class="btn ghost small" id="msCalBtn">${I('calendar')} Calendar</button>${LV.length ? `<button class="btn ghost small" id="msLvBtn">${I('star')} Levels</button>` : ''}<button class="btn ghost small" id="msHelp">How to play</button></div>
        </div>
        <div class="glass wd-side" id="msSide"></div>
        <div class="ms-wrap">
          <div class="glass ms-play">
            <div class="ms-bar" id="msBar"></div>
            <div class="ms-grid" id="msGrid" style="--cell:${cell}px;grid-template-columns:repeat(${B0.cols},var(--cell))">${Array.from({ length: B0.n }, (_, i) => `<button class="ms-c" data-i="${i}"></button>`).join('')}</div>
            <div class="ms-tools">
              <button class="btn ghost small" id="msFlag">${I('flag')} Flag mode</button>
              <button class="btn ghost small" id="msAgain">${I('refresh-cw')} Start over</button>
            </div>
          </div>
        </div>
      </div>`;
    const grid = el.querySelector('#msGrid');
    grid.addEventListener('contextmenu', (e) => { e.preventDefault(); const c = e.target.closest('.ms-c'); if (c) flag(+c.dataset.i); });
    grid.addEventListener('click', (e) => { const c = e.target.closest('.ms-c'); if (!c) return; const i = +c.dataset.i; if (flagMode || e.ctrlKey || e.altKey) flag(i); else dig(i); });
    el.querySelector('#msFlag').addEventListener('click', () => { flagMode = !flagMode; Sound.tap(); paint(); });
    el.querySelector('#msAgain').addEventListener('click', again);
    el.querySelector('#msHelp').addEventListener('click', help);
    { const b = el.querySelector('#msLvBtn'); if (b) b.addEventListener('click', () => { Sound.tap(); side.toggle('lv'); }); }
    el.querySelector('#msCalBtn').addEventListener('click', () => { Sound.tap(); side.toggle('cal'); });
    side.reset();   // never left open while she plays
    paint();
  }

  function paint(boom) {
    const r = recC(), open = new Set(r.open), flags = new Set(r.flags), over = r.done;
    el.querySelectorAll('.ms-c').forEach((c) => {
      const i = +c.dataset.i, isOpen = open.has(i), isMine = B0.mine.has(i), n = B0.count[i];
      let cls = 'ms-c', html = '';
      if (isOpen && !isMine) { cls += ' open n' + n; html = n ? n : ''; }
      else if (over && isMine) { cls += ' mine' + (i === boom || (r.boom === i) ? ' boom' : '') + (r.won ? ' calm' : ''); html = r.won ? I('sparkle') : I('bomb'); }
      else if (flags.has(i)) { cls += ' flag' + (over && !isMine ? ' bad' : ''); html = I('flag'); }
      if (i === B0.start && isOpen) cls += ' start';
      c.className = cls; c.innerHTML = html;
    });
    el.querySelector('#msFlag').classList.toggle('on', flagMode);
    const left = B0.mine.size - flags.size;
    const bar = el.querySelector('#msBar');
    bar.innerHTML = r.won ? `<b>✦ Cleared</b><span>${r.tries === 1 ? 'First try. Beautiful.' : `On try ${r.tries}.`}</span>${mode === 'lv' && lv < LV.length ? `<button class="btn small" id="msNext">Level ${lv + 1} ${I('arrow-right')}</button>` : ''}`
      : r.done ? `<b>Oh, a mine</b><span>Every board can be solved without guessing. Have another go.</span><button class="btn small" id="msRetry">${I('refresh-cw')} Try again</button>`
      : `<b>${left}</b><span>mine${left === 1 ? '' : 's'} left to find</span><span class="ms-hint">${flagMode ? 'Flag mode: clicks place flags' : 'Right-click to flag'}</span>`;
    const nb = bar.querySelector('#msNext'); if (nb) nb.addEventListener('click', () => { Sound.tap(); lv = Math.min(LV.length, lv + 1); render(); });
    const rb = bar.querySelector('#msRetry'); if (rb) rb.addEventListener('click', again);
  }

  function dig(i) {
    const r = recC(); if (r.done) return;
    const open = new Set(r.open);
    if (r.flags.includes(i)) return;
    if (open.has(i)) {
      // a number with all its mines flagged: open everything else around it
      const n = B0.count[i]; if (!n) return;
      const around = B0.NB[i], fl = around.filter((j) => r.flags.includes(j)).length;
      if (fl !== n) return;
      const shut = around.filter((j) => !open.has(j) && !r.flags.includes(j)); if (!shut.length) return;
      const hit = shut.find((j) => B0.mine.has(j));
      if (hit !== undefined) return lose(r, hit);
      shut.forEach((j) => flood(r, j));
    } else {
      if (B0.mine.has(i)) return lose(r, i);
      flood(r, i);
    }
    Sound.key(); saveC(r); paint(); checkWin(r);
  }
  function flag(i) {
    const r = recC(); if (r.done || r.open.includes(i)) return;
    r.flags = r.flags.includes(i) ? r.flags.filter((j) => j !== i) : r.flags.concat(i);
    Sound.tap(); saveC(r); paint();
  }
  function lose(r, i) {
    r.done = true; r.won = false; r.boom = i; saveC(r);
    Sound.soft(); paint(i);
    const c = el.querySelector(`.ms-c[data-i="${i}"]`); if (c) { el.querySelector('#msGrid').classList.add('shake'); }
  }
  function checkWin(r) {
    const open = new Set(r.open); let n = 0; open.forEach((j) => { if (!B0.mine.has(j)) n++; });
    if (n < B0.safe) return;
    r.done = true; r.won = true; r.flags = [...B0.mine]; r.doneOn = Dates.today(); saveC(r); B.played('mines');
    paint(); Sound.sparkle(); B.burstAt(el.querySelector('#msGrid'), 30, 220);
    B.toast(mode === 'lv' && lv < LV.length ? `Cleared! ✦ Level ${lv + 1} is open` : 'Cleared! ✦', 2400);
  }
  function again() {
    const r = recC(); if (r.won) return B.toast('Already cleared ✦');
    const n = blank(); n.tries = (r.tries || 1) + (r.done ? 1 : 0); saveC(n);
    Sound.tap(); render();
  }
  function help() {
    B.modal(`<div class="big-ico">✸</div><h2>Minesweeper</h2>
      <p>Open every square that isn’t a mine. A number tells you how many mines touch that square, including corners.</p>
      <p>Click to open a square. Right-click (or turn on <b>Flag mode</b>) to plant a flag where you know a mine is. Click a number whose mines are all flagged to open the rest around it.</p>
      <p>Each board starts open at a safe spot, and from there you never have to guess. A new board comes every day, and <b>Levels</b> has a thousand more, from small to big.</p>
      <div class="actions"><button class="btn" data-close>Let’s play</button></div>`);
  }
  function onKey(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'f' || e.key === 'F') { flagMode = !flagMode; paint(); }
  }
  function status() {
    const r = rec(Dates.today());
    const s = B.streak((k) => all()[k] && all()[k].won);
    return { text: r.won ? 'Cleared today ✦' : r.done ? 'One more try?' : r.open.length > 1 ? 'In progress' : 'Today’s board is ready', done: r.won, extra: s ? `${s} day streak` : '' };
  }
  B.views.mines = { render, onShow() { if (Dates.diff(day, Dates.today()) > 0) day = Dates.today(); render(); }, onKey, status };
})();
