/* Daily Word: one five-letter word a day (past days can be played, future days stay locked), plus
   1000 Word Levels that open one after another. Calendar and Levels each open a list down the left side. */
(function () {
  const { Store, Dates, esc } = B;
  const START = WORDS.START;
  const VALID = new Set();
  for (let i = 0; i < WORDS.VALID.length; i += 5) VALID.add(WORDS.VALID.slice(i, i + 5));
  WORDS.ANSWERS.forEach((w) => VALID.add(w));

  const answerFor = (k) => { const i = Dates.diff(k, START); const n = WORDS.ANSWERS.length; return WORDS.ANSWERS[((i % n) + n) % n]; };
  const all = () => Store.get('wordle', {});
  const rec = (k) => all()[k] || { guesses: [], done: false, won: false };
  const saveRec = (k, r) => { const a = all(); a[k] = r; Store.set('wordle', a); };
  // the levels: their own words and their own records
  // (from the shared puzzle bank, bank-word.js; the old in-app list kept its records under another key)
  const BW = (window.BANK && BANK.word) || { levels: '', allowed: '' };
  const LV = []; for (let i = 0; i < BW.levels.length; i += 5) LV.push(BW.levels.slice(i, i + 5));
  LV.forEach((w) => VALID.add(w));
  for (let i = 0; i < BW.allowed.length; i += 5) VALID.add(BW.allowed.slice(i, i + 5));
  const allLv = () => Store.get('wordLv', {});
  const recLv = (n) => allLv()[n] || { guesses: [], done: false, won: false };
  const lvOpen = (n) => n === 1 || !!recLv(n - 1).done;   // each level opens once the one before is finished
  const nextLv = () => { const a = allLv(); let n = 1; while (n < LV.length && a[n] && a[n].done) n++; return n; };

  function evaluate(guess, answer) {
    const res = Array(5).fill('absent');
    const left = {};
    for (let i = 0; i < 5; i++) { if (guess[i] === answer[i]) res[i] = 'correct'; else left[answer[i]] = (left[answer[i]] || 0) + 1; }
    for (let i = 0; i < 5; i++) { if (res[i] !== 'correct' && left[guess[i]]) { res[i] = 'present'; left[guess[i]]--; } }
    return res;
  }

  let day = Dates.today(), cur = '', busy = false, el, mode = 'day', lv = 1, side = null;
  // what's on the board now: a day or a level
  const recCur = () => (mode === 'day' ? rec(day) : recLv(lv));
  const saveCur = (r) => { if (mode === 'day') saveRec(day, r); else { const a = allLv(); a[lv] = r; Store.set('wordLv', a); } };
  const ans = () => (mode === 'day' ? answerFor(day) : LV[lv - 1]);
  // the list down the left side ('cal' or 'lv'); a click outside it or Escape closes it
  function setSide(which) {
    side = which;
    if (!el) return;
    el.querySelector('#wdCalBtn').classList.toggle('on', side === 'cal');
    el.querySelector('#wdLvBtn').classList.toggle('on', side === 'lv');
    const box = el.querySelector('#wdSide');
    if (side) paintSide(box);
    box.classList.toggle('open', !!side);
  }
  document.addEventListener('pointerdown', (e) => { if (side && !e.target.closest('#wdSide, #wdCalBtn, #wdLvBtn')) setSide(null); }, true);
  document.addEventListener('keydown', (e) => { if (side && e.key === 'Escape') { e.stopPropagation(); setSide(null); } }, true);
  // one line for a finished or started game: the word once it's done, and how many tries
  const tries = (r) => (!r || !r.guesses.length ? '' : !r.done ? `${r.guesses.length}/6 so far` : r.won ? `${r.guesses.length}/6` : 'X/6');
  function row(attrs, title, sub, r, word, cls) {
    const right = r && r.done ? `<span class="ws-word ${r.won ? '' : 'lost'}">${word}</span><span class="ws-n ${r.won ? '' : 'lost'}">${tries(r)}</span>`
      : r && r.guesses.length ? `<span class="ws-n part">${tries(r)}</span>` : '';
    return `<button class="ws-row ${cls}" ${attrs}><span class="ws-t"><b>${title}</b><span>${sub}</span></span><span class="ws-r">${right}</span></button>`;
  }
  function paintSide(box) {
    if (side === 'cal') {
      const days = []; for (let k = Dates.today(); Dates.diff(k, START) >= 0; k = Dates.add(k, -1)) days.push(k);
      const a = all();
      box.innerHTML = `<div class="ws-head"><div class="eyebrow">Every day so far</div><h3>Calendar</h3></div><div class="ws-list">${days.map((k) => {
        const r = a[k], n = Dates.diff(k, START) + 1, isToday = k === Dates.today();
        return row(`data-day="${k}"`, isToday ? 'Today' : esc(Dates.nice(k, { weekday: 'short', month: 'short', day: 'numeric' })), `No. ${n}`, r, r && r.done ? answerFor(k) : '', `${mode === 'day' && k === day ? 'sel' : ''} ${r && r.done ? (r.won ? 'won' : 'lost') : ''}`);
      }).join('')}</div>`;
    } else {
      const a = allLv(), open = nextLv();
      const solved = Object.values(a).filter((r) => r.done && r.won).length;
      box.innerHTML = `<div class="ws-head"><div class="eyebrow">${solved} of ${LV.length} solved</div><h3>Levels</h3></div><div class="ws-list">${LV.map((w, i) => {
        const n = i + 1, r = a[n], ok = lvOpen(n);
        const sub = r && r.done ? (r.won ? 'Solved' : 'Finished') : ok ? (n === open ? 'Up next' : 'Open') : 'Locked';
        return row(`data-lv="${n}" ${ok ? '' : 'disabled'}`, `Level ${n}`, sub, r, r && r.done ? w : '', `${mode === 'lv' && n === lv ? 'sel' : ''} ${ok ? '' : 'locked'} ${r && r.done ? (r.won ? 'won' : 'lost') : ''}`);
      }).join('')}</div>`;
    }
    box.querySelectorAll('[data-day]').forEach((b) => b.addEventListener('click', () => { Sound.tap(); mode = 'day'; day = b.dataset.day; cur = ''; side = null; render(); }));
    box.querySelectorAll('[data-lv]').forEach((b) => b.addEventListener('click', () => { if (b.disabled) return; Sound.tap(); mode = 'lv'; lv = +b.dataset.lv; cur = ''; side = null; render(); }));
    const sel = box.querySelector('.ws-row.sel') || box.querySelector('.ws-row:not(.won):not(.lost):not(.locked)');
    if (sel) requestAnimationFrame(() => { const l = box.querySelector('.ws-list'); l.scrollTop = sel.offsetTop - l.clientHeight / 2 + sel.offsetHeight / 2; });
  }
  const PRAISE = ['Written in the stars!', 'Magnificent', 'Radiant', 'Splendid', 'Lovely', 'Phew, just in time'];
  const ROWS = ['QWERTYUIOP', 'ASDFGHJKL', '⏎ZXCVBNM⌫'];

  function render() {
    el = document.getElementById('view-wordle');
    const r = recCur();
    const n = Dates.diff(day, START) + 1;
    const eyebrow = mode === 'day' ? `No. ${n} · ${esc(Dates.nice(day))}` : `Level ${lv} of ${LV.length}`;
    el.innerHTML = `
      <div class="wordle">
        <div class="game-head">
          <div><div class="eyebrow">${eyebrow}</div><h1>${mode === 'day' ? 'Daily Word' : 'Word Levels'}</h1></div>
          <div class="tools"><button class="btn ghost small" id="wdCalBtn">${I('calendar')} Calendar</button><button class="btn ghost small" id="wdLvBtn">${I('star')} Levels</button><button class="btn ghost small" id="wdStats">Stats</button></div>
        </div>
        <div class="glass wd-side" id="wdSide"></div>
        <div class="wd-board" id="wdBoard">
          ${Array.from({ length: 6 }, (_, i) => `<div class="wd-row" data-r="${i}">${Array.from({ length: 5 }, () => '<div class="tile"><div class="in"><div class="f"></div><div class="b"></div></div></div>').join('')}</div>`).join('')}
        </div>
        <div class="wd-note" id="wdNote"></div>
        <div class="kb" id="wdKb">
          ${ROWS.map((row) => `<div class="kb-row">${[...row].map((c) => `<button class="key ${c === '⏎' || c === '⌫' ? 'wide' : ''}" data-k="${c}">${c === '⏎' ? 'Enter' : c}</button>`).join('')}</div>`).join('')}
        </div>
      </div>`;
    el.querySelector('#wdCalBtn').addEventListener('click', () => { Sound.tap(); setSide(side === 'cal' ? null : 'cal'); });
    el.querySelector('#wdLvBtn').addEventListener('click', () => { Sound.tap(); setSide(side === 'lv' ? null : 'lv'); });
    side = null;   // never left open while she plays
    // fill in previous guesses
    const answer = ans();
    r.guesses.forEach((g, i) => paintRow(i, g, evaluate(g, answer), false));
    paintKeys();
    if (!r.done) paintRow(r.guesses.length, cur, null, false);
    if (r.done) note((r.won ? `Solved in ${r.guesses.length} ✦` : `The word was <b>${answer}</b>`) + nextBtn());
    el.querySelectorAll('.key').forEach((b) => b.addEventListener('click', () => press(b.dataset.k)));
    el.querySelector('#wdStats').addEventListener('click', showStats);
  }
  function note(html) {
    const n = el.querySelector('#wdNote'); if (!n) return;
    n.innerHTML = html;
    const nb = n.querySelector('#wdNext'); if (nb) nb.addEventListener('click', () => { Sound.tap(); mode = 'lv'; lv = Math.min(LV.length, lv + 1); cur = ''; render(); });
  }
  const nextBtn = () => (mode === 'lv' && lv < LV.length ? `<div><button class="btn small wd-next" id="wdNext">Level ${lv + 1} ${I('arrow-right')}</button></div>` : '');

  function rowEl(i) { return el.querySelector(`.wd-row[data-r="${i}"]`); }
  function paintRow(i, word, res, animate) {
    const tiles = rowEl(i).querySelectorAll('.tile');
    tiles.forEach((t, j) => {
      // letters she has already found in this spot show as faint hints until she types them
      const ghost = !res && !word[j] ? known()[j] : '';
      t.querySelector('.f').textContent = word[j] || ghost || '';
      t.classList.toggle('ghost', !!ghost);
      t.querySelector('.b').textContent = word[j] || '';
      t.classList.toggle('filled', !!word[j]);
      if (res) {
        const go = () => { t.classList.add(res[j], 'flip'); if (animate) Sound.flip(j); };
        if (animate) setTimeout(go, j * 280); else { t.querySelector('.in').style.transition = 'none'; go(); }
      }
    });
  }
  function known() {
    const r = recCur(), answer = ans(), k = Array(5).fill('');
    r.guesses.forEach((g) => evaluate(g, answer).forEach((s, j) => { if (s === 'correct') k[j] = g[j]; }));
    return k;
  }
  function paintKeys() {
    const r = recCur(), answer = ans(), best = {};
    const rank = { absent: 1, present: 2, correct: 3 };
    r.guesses.forEach((g) => evaluate(g, answer).forEach((s, j) => { if (!best[g[j]] || rank[s] > rank[best[g[j]]]) best[g[j]] = s; }));
    el.querySelectorAll('.key').forEach((k) => { k.classList.remove('correct', 'present', 'absent'); if (best[k.dataset.k]) k.classList.add(best[k.dataset.k]); });
  }

  function press(k) {
    const r = recCur();
    if (busy || r.done) return;
    if (k === '⌫' || k === 'Backspace') { cur = cur.slice(0, -1); Sound.key(); }
    else if (k === '⏎' || k === 'Enter') return submit();
    else if (/^[A-Z]$/.test(k) && cur.length < 5) { cur += k; Sound.key(); }
    paintRow(r.guesses.length, cur, null, false);
  }
  function submit() {
    const r = recCur(), row = rowEl(r.guesses.length);
    if (cur.length < 5) return shake(row, 'Not enough letters');
    if (!VALID.has(cur)) return shake(row, 'Not in the word list');
    const answer = ans(), res = evaluate(cur, answer);
    r.guesses.push(cur);
    const won = cur === answer;
    if (won || r.guesses.length === 6) { r.done = true; r.won = won; r.finishedOn = Dates.today(); }
    saveCur(r);
    busy = true;
    paintRow(r.guesses.length - 1, cur, res, true);
    const idx = r.guesses.length - 1;
    cur = '';
    setTimeout(() => {
      busy = false; paintKeys();
      if (!r.done) paintRow(r.guesses.length, cur, null, false);
      if (won) {
        rowEl(idx).classList.add('win');
        rowEl(idx).querySelectorAll('.tile').forEach((t, j) => (t.style.animationDelay = j * 0.08 + 's'));
        Sound.sparkle(); B.burstAt(rowEl(idx), 26, 160);
        B.toast(PRAISE[idx]); note(`Solved in ${idx + 1} ✦` + nextBtn());
        if (mode === 'day') setTimeout(showStats, 1800);
      } else if (r.done) {
        Sound.soft(); note(`The word was <b>${answer}</b>` + nextBtn());
        if (mode === 'day') setTimeout(showStats, 2200);
      }
    }, 5 * 280 + 350);
  }
  function shake(row, msg) {
    row.classList.remove('shake'); void row.offsetWidth; row.classList.add('shake');
    B.toast(msg, 1400); Sound.soft();
  }

  function stats() {
    const a = all();
    const done = Object.entries(a).filter(([, r]) => r.done);
    const won = done.filter(([, r]) => r.won);
    const dist = [0, 0, 0, 0, 0, 0];
    won.forEach(([, r]) => dist[r.guesses.length - 1]++);
    const streak = B.streak((k) => a[k] && a[k].won);
    return { played: done.length, pct: done.length ? Math.round((won.length / done.length) * 100) : 0, streak, dist };
  }
  function showStats() {
    const s = stats(), max = Math.max(1, ...s.dist), r = mode === 'day' ? rec(day) : { won: false };
    const hi = r.won ? r.guesses.length - 1 : -1;
    B.modal(`
      <div class="eyebrow">Your stars so far</div>
      <h2>Daily Word</h2>
      <div class="stats"><div>${s.played}<span>Played</span></div><div>${s.pct}<span>Win %</span></div><div>${s.streak}<span>Streak</span></div><div>${s.dist.reduce((a, b) => a + b, 0)}<span>Solved</span></div></div>
      <div class="dist">${s.dist.map((n, i) => `<div class="r"><span>${i + 1}</span><div class="bar ${i === hi ? 'hi' : ''}" style="width:${8 + (n / max) * 88}%">${n}</div></div>`).join('')}</div>
      <div class="actions"><button class="btn" data-close>Lovely</button></div>`);
  }
  function help() {
    B.modal(`
      <div class="big-ico">✦</div>
      <h2>How to play</h2>
      <p>Guess the five-letter word in six tries. Type a word and press <b>Enter</b>.</p>
      <p><span style="color:#6fdc8c">Green</span> means the letter is in the right spot.<br><span style="color:#f5cf4a">Yellow</span> means it’s in the word, but somewhere else.<br>Dim means it isn’t in the word. Letters you’ve already found show faintly in the next row as a reminder. You still type them in.</p>
      <p>There’s a new word every day. Open <b>Calendar</b> to play a day you missed, or <b>Levels</b> for a thousand more words.</p>
      <div class="actions"><button class="btn" data-close>Let’s play</button></div>`);
  }

  function onKey(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'Enter') press('Enter');
    else if (e.key === 'Backspace') press('Backspace');
    else if (/^[a-zA-Z]$/.test(e.key)) press(e.key.toUpperCase());
  }

  function status() {
    const r = rec(Dates.today());
    const s = B.streak((k) => all()[k] && all()[k].won);
    if (r.done) return { text: r.won ? `Solved in ${r.guesses.length} ✦` : 'Played today', done: true, extra: s ? `${s} day streak` : '' };
    if (r.guesses.length) return { text: `In progress · ${r.guesses.length}/6`, extra: s ? `${s} day streak` : '' };
    return { text: 'Today’s word is waiting', extra: s ? `${s} day streak` : '' };
  }

  B.views.wordle = { render, onShow() { side = null; if (Dates.diff(day, Dates.today()) > 0) day = Dates.today(); render(); }, onKey, status, _answerFor: answerFor,
    // today's colours only (never the letters), for the little preview on Today
    previewRows() { const r = rec(Dates.today()), a = answerFor(Dates.today()); return r.guesses.map((g) => evaluate(g, a)); } };
})();
