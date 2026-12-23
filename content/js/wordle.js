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

  // the row she's typing: five spots, each a letter or ''. `at` is the spot the next letter goes in (5 = the row is
  // full); `picked` is true when she chose that spot herself; `trail` is the spots in the order she filled them. `run` changes with every new board, so a reveal
  // that is still going stops touching the page.
  let cur = blank(), at = 0, picked = false, trail = [], run = 0;
  function blank() { return ['', '', '', '', '']; }
  function clearRow() { cur = blank(); at = 0; picked = false; trail = []; }
  let day = Dates.today(), busy = false, el, mode = 'day', lv = 1, side = null;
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
  function row(key, attrs, title, sub, r, word, cls) {
    const right = r && r.done ? `<span class="ws-word ${r.won ? '' : 'lost'}">${word}</span><span class="ws-n ${r.won ? '' : 'lost'}">${tries(r)}</span>`
      : r && r.guesses.length ? `<span class="ws-n part">${tries(r)}</span>` : '';
    return `<button class="ws-row ${cls}" ${attrs}><span class="ws-t"><b>${title}</b><span>${sub}</span></span><span class="ws-r">${right}${side === 'cal' ? Marks.tag('wordle', key) : Marks.tag('wordle', key, true)}</span></button>`;
  }
  function paintSide(box) {
    if (side === 'cal') {
      const days = []; for (let k = Dates.today(); Dates.diff(k, START) >= 0; k = Dates.add(k, -1)) days.push(k);
      const a = all();
      box.innerHTML = `<div class="ws-head"><div class="eyebrow">Every day so far</div><h3>Calendar</h3>${Marks.head('wordle')}</div><div class="ws-list">${days.map((k) => {
        const r = a[k], n = Dates.diff(k, START) + 1, isToday = k === Dates.today();
        return row(k, `data-day="${k}"`, isToday ? 'Today' : esc(Dates.nice(k, { weekday: 'short', month: 'short', day: 'numeric' })), `No. ${n}`, r, r && r.done ? answerFor(k) : '', `${mode === 'day' && k === day ? 'sel' : ''} ${r && r.done ? (r.won ? 'won' : 'lost') : ''}`);
      }).join('')}</div>`;
    } else {
      const a = allLv(), open = nextLv();
      const solved = Object.values(a).filter((r) => r.done && r.won).length;
      box.innerHTML = `<div class="ws-head"><div class="eyebrow">${solved} of ${LV.length} solved</div><h3>Levels</h3>${Marks.head('wordle', true)}</div><div class="ws-list">${LV.map((w, i) => {
        const n = i + 1, r = a[n], ok = lvOpen(n);
        const sub = r && r.done ? (r.won ? 'Solved' : 'Finished') : ok ? (n === open ? 'Up next' : 'Open') : 'Locked';
        return row(n, `data-lv="${n}" ${ok ? '' : 'disabled'}`, `Level ${n}`, sub, r, r && r.done ? w : '', `${mode === 'lv' && n === lv ? 'sel' : ''} ${ok ? '' : 'locked'} ${r && r.done ? (r.won ? 'won' : 'lost') : ''}`);
      }).join('')}</div>`;
    }
    box.querySelectorAll('[data-day]').forEach((b) => b.addEventListener('click', () => { Sound.tap(); mode = 'day'; day = b.dataset.day; clearRow(); side = null; render(); }));
    box.querySelectorAll('[data-lv]').forEach((b) => b.addEventListener('click', () => { if (b.disabled) return; Sound.tap(); mode = 'lv'; lv = +b.dataset.lv; clearRow(); side = null; render(); }));
    const sel = box.querySelector('.ws-row.sel') || box.querySelector('.ws-row:not(.won):not(.lost):not(.locked)');
    if (sel) requestAnimationFrame(() => { const l = box.querySelector('.ws-list'); l.scrollTop = sel.offsetTop - l.clientHeight / 2 + sel.offsetHeight / 2; });
  }
  const PRAISE = ['Written in the stars!', 'Magnificent', 'Radiant', 'Splendid', 'Lovely', 'Phew, just in time'];
  const ROWS = ['QWERTYUIOP', 'ASDFGHJKL', '⏎ZXCVBNM⌫'];

  function render() {
    el = document.getElementById('view-wordle');
    run++; busy = false;
    const r = recCur();
    const n = Dates.diff(day, START) + 1;
    const eyebrow = mode === 'day' ? `No. ${n} · ${esc(Dates.nice(day))}` : `Level ${lv} of ${LV.length}`;
    el.innerHTML = `
      <div class="wordle">
        <div class="game-head">
          <div><div class="eyebrow">${eyebrow}</div><h1>${mode === 'day' ? 'Daily Word' : 'Word Levels'}</h1></div>
          <div class="tools"><button class="btn ghost small" id="wdCalBtn">${I('calendar')} Calendar</button><button class="btn ghost small" id="wdLvBtn">${I('star')} Levels</button><button class="btn ghost small" id="wdStats">Stats</button>${Duo.paired ? '<button class="btn ghost small" id="wdShare"></button>' : ''}</div>
        </div>
        <div class="glass wd-side" id="wdSide"></div>
        <div class="duo-board" id="wdDuo"></div>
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
    r.guesses.forEach((g, i) => paintRow(i, g, evaluate(g, answer)));
    paintKeys();
    paintCur();
    if (r.done) note((r.won ? `Solved in ${r.guesses.length} ✦` : `The word was <b>${answer}</b>`) + nextBtn());
    el.querySelectorAll('.key').forEach((b) => { b.addEventListener('mousedown', (e) => e.preventDefault()); b.addEventListener('click', () => press(b.dataset.k)); });   // no focus, or a real Enter would press it again
    el.querySelector('#wdStats').addEventListener('click', showStats);
    const sh = el.querySelector('#wdShare');
    if (sh) sh.addEventListener('mousedown', (e) => e.preventDefault());   // no focus, or Enter on a guess would flip it back
    if (sh) sh.addEventListener('click', () => { Sound.tap(); Duo.sharing = !Duo.sharing; B.toast(Duo.sharing ? `${Duo.peerName} can see your board` : `Your board is hidden from ${Duo.peerName}`, 1800); });
    paintDuo();
    // click a spot in the row she's on to put the next letter there
    el.querySelector('#wdBoard').addEventListener('click', (e) => {
      const t = e.target.closest('.wd-row.now .tile'); if (!t || busy) return;
      at = [...t.parentNode.children].indexOf(t); picked = true; Sound.tap(); paintCur();
    });
  }
  function note(html) {
    const n = el.querySelector('#wdNote'); if (!n) return;
    n.innerHTML = html;
    const nb = n.querySelector('#wdNext'); if (nb) nb.addEventListener('click', () => { Sound.tap(); mode = 'lv'; lv = Math.min(LV.length, lv + 1); clearRow(); render(); });
  }
  const nextBtn = () => (mode === 'lv' && lv < LV.length ? `<div><button class="btn small wd-next" id="wdNext">Level ${lv + 1} ${I('arrow-right')}</button></div>` : '');

  function rowEl(i) { return el.querySelector(`.wd-row[data-r="${i}"]`); }
  // ---- playing at the same time: the other one's board, on the right. It stays covered until it's clicked, or opens by
  // itself once she has finished the same puzzle and there's nothing left to give away. While it's open and they're on
  // the same puzzle, the other one's words also sit in the corners of her own tiles. Her own guesses are never touched. ----
  const BIT = { correct: 'c', present: 'p', absent: 'a' }, FULL = { c: 'correct', p: 'present', a: 'absent' };
  let peek = null, peekKey = '';   // null: nobody has clicked, so it follows the rule above
  const safe = (b) => !busy && !!(b.m === 'day' ? rec(b.k) : recLv(b.k)).done;
  function share() {
    const r = recCur(), answer = ans();
    Duo.board({ m: mode, k: mode === 'day' ? day : lv, g: r.guesses.map((g) => [g, evaluate(g, answer).map((s) => BIT[s]).join('')]), c: r.done ? blank() : cur.slice() });
  }
  function paintDuo() {
    if (!el || !el.querySelector('#wdDuo')) return;
    const sh = el.querySelector('#wdShare');
    if (sh) { const on = Duo.sharing; sh.innerHTML = `${I(on ? 'eye' : 'eye-off')} ${on ? 'Board shared' : 'Board hidden'}`; sh.classList.toggle('off', !on); sh.setAttribute('aria-pressed', on); }
    const box = el.querySelector('#wdDuo'), b = Duo.paired && Duo.peer.board, k = b ? b.m + b.k : '';
    if (k !== peekKey) { peek = null; peekKey = k; }   // a new puzzle, or a new visit: back to the rule
    const known = !!b && safe(b), open = !!b && (peek === null ? known : peek);
    box.classList.toggle('on', !!b); box.classList.toggle('peek', open); box.classList.toggle('safe', known);
    paintTheirs(open && b.m === mode && b.k === (mode === 'day' ? day : lv) ? b.g : []);
    if (!b) { box.innerHTML = ''; return; }
    if (!box.firstChild) {
      box.innerHTML = `<div class="duo-name"></div><button class="duo-frame"><span class="duo-grid">${'<i></i>'.repeat(30)}</span><span class="duo-cover">${I('eye')}<b>Click to peek</b><em>It might give letters away</em></span></button><div class="duo-sub"></div>`;
      box.querySelector('.duo-frame').addEventListener('mousedown', (e) => e.preventDefault());   // typing stays on her own board
      box.querySelector('.duo-frame').addEventListener('click', () => { peek = !box.classList.contains('peek'); Sound.tap(); paintDuo(); });
    }
    box.querySelector('.duo-name').textContent = Duo.peerName.toUpperCase();
    box.querySelector('.duo-frame').setAttribute('aria-label', `${open ? 'Hide' : 'Show'} ${Duo.peerName}’s board`);
    box.querySelector('.duo-sub').textContent = b.m === 'lv' ? `Level ${b.k}` : b.k === Dates.today() ? 'Today’s word' : Dates.nice(b.k, { month: 'short', day: 'numeric' });
    // while it's covered, nothing of it is on the page
    box.querySelectorAll('.duo-grid i').forEach((t, n) => {
      const i = Math.floor(n / 5), j = n % 5, g = open && b.g[i];
      t.textContent = g ? g[0][j] : open && i === b.g.length ? b.c[j] : '';
      t.className = g ? FULL[g[1][j]] : t.textContent ? 'typed' : '';
    });
  }
  // the other one's words, small, in the corner of each tile: row 1 is their first guess, and so on
  function paintTheirs(g) {
    el.querySelectorAll('.wd-row').forEach((x, i) => x.querySelectorAll('.tile').forEach((t, j) => {
      let c = t.querySelector('.their');
      if (!g[i]) { if (c) c.remove(); return; }
      if (!c) { c = document.createElement('span'); t.appendChild(c); }
      const cls = 'their ' + FULL[g[i][1][j]];
      if (c.className !== cls) c.className = cls;
      if (c.textContent !== g[i][0][j]) c.textContent = g[i][0][j];
    }));
  }
  const theirsOpen = () => !!el.querySelector('#wdDuo.on.peek');
  Duo.onChange(paintDuo);

  function paintCur() {
    const r = recCur();
    share();
    el.querySelectorAll('.wd-row').forEach((x, i) => {
      x.classList.toggle('now', !r.done && i === r.guesses.length);
      x.querySelectorAll('.tile').forEach((t, j) => t.classList.toggle('at', !r.done && i === r.guesses.length && j === at));
    });
    if (!r.done) paintRow(r.guesses.length, cur, null);
  }
  function paintRow(i, word, res) {
    const tiles = rowEl(i).querySelectorAll('.tile');
    tiles.forEach((t, j) => {
      // letters she has already found in this spot show as faint hints until she types them
      const ghost = !res && !word[j] ? known()[j] : '';
      t.querySelector('.f').textContent = word[j] || ghost || '';
      t.classList.toggle('ghost', !!ghost);
      t.querySelector('.b').textContent = word[j] || '';
      t.classList.toggle('filled', !!word[j]);
      if (res) {
        t.querySelector('.in').style.transition = 'none'; t.classList.add(res[j], 'flip');
      }
    });
  }
  // Enter: the letters turn over one at a time. Each finishes before the next begins, its key takes the
  // colour as it lands, and a letter in the right spot gets a little bounce and a chime that climbs along the row.
  const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const TURN = 460;
  async function reveal(i, word, res) {
    const mine = run, tiles = [...rowEl(i).querySelectorAll('.tile')], rank = { absent: 1, present: 2, correct: 3 };
    el.querySelectorAll('.tile.at').forEach((t) => t.classList.remove('at'));
    rowEl(i).classList.remove('now');
    for (let j = 0; j < 5; j++) {
      tiles[j].classList.add(res[j], 'flip'); Sound.flip(j);
      await wait(TURN); if (mine !== run) return false;
      if (res[j] !== 'absent') { tiles[j].classList.add('landed'); if (res[j] === 'correct') Sound.found(j); }
      const k = el.querySelector(`.key[data-k="${word[j]}"]`), had = ['correct', 'present', 'absent'].find((c) => k.classList.contains(c));
      if (!had || rank[res[j]] > rank[had]) { k.classList.remove('correct', 'present', 'absent'); k.classList.add(res[j]); }
    }
    await wait(260);
    return mine === run;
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
    if (k === '⏎' || k === 'Enter') return submit();
    if (k === 'ArrowLeft' || k === 'ArrowRight') { at = Math.max(0, Math.min(4, at + (k === 'ArrowLeft' ? -1 : 1))); picked = true; }
    else if (k === '⌫' || k === 'Backspace') { erase(); Sound.key(); }
    else if (/^[A-Z]$/.test(k) && at < 5) { type(k); Sound.key(); }
    paintCur();
  }
  function type(k) {
    const over = !!cur[at];
    cur[at] = k; picked = false; trail = trail.filter((j) => j !== at).concat(at);
    // over an old letter she carries on to the next spot; otherwise on to the next empty one
    if (over && at < 4) { at++; return; }
    const right = cur.findIndex((c, j) => j > at && !c), any = cur.indexOf('');
    at = right >= 0 ? right : any >= 0 ? any : 5;
  }
  // Backspace: the spot she picked; if that's empty, the letter to its left; otherwise the last letter she typed
  function erase() {
    let j = at;
    if (!picked) { while (trail.length && !cur[trail[trail.length - 1]]) trail.pop(); j = trail.length ? trail.pop() : -1; }
    else while (j >= 0 && !cur[j]) j--;
    if (j < 0) return;
    picked = picked && j === at; cur[j] = ''; at = j;
    if (!picked && !cur.some(Boolean)) at = 0;   // an empty row starts from the beginning again
  }
  async function submit() {
    const r = recCur(), idx = r.guesses.length, row = rowEl(idx), word = cur.join('');
    if (word.length < 5) return shake(row, 'Not enough letters');
    if (!VALID.has(word)) return shake(row, 'Not in the word list');
    const answer = ans(), res = evaluate(word, answer), today = mode === 'day';
    r.guesses.push(word);
    const won = word === answer;
    if (won || r.guesses.length === 6) { r.done = true; r.won = won; r.finishedOn = Dates.today(); }
    saveCur(r);
    busy = true; clearRow(); share();
    if (!(await reveal(idx, word, res))) return;   // she went somewhere else: the board is already up to date
    const mine = run;
    busy = false; paintKeys(); paintCur(); B.paintDone();
    if (r.done) { peek = null; paintDuo(); }   // finished: the other one's board opens
    // the stats would cover the other one's board, so they wait behind their button when it's open
    const later = (ms) => { if (today) setTimeout(() => { if (mine === run && B.current() === 'wordle' && !theirsOpen()) showStats(); }, ms); };
    if (won) {
      row.querySelectorAll('.tile').forEach((t, j) => { t.classList.remove('landed'); t.style.animationDelay = j * 0.08 + 's'; });
      row.classList.add('win');
      Sound.sparkle(); B.burstAt(row, 26, 160);
      B.toast(PRAISE[idx]); note(`Solved in ${idx + 1} ✦` + nextBtn()); later(1800);
    } else if (r.done) {
      Sound.soft(); note(`The word was <b>${answer}</b>` + nextBtn()); later(2200);
    }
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
      <p>Guess the five-letter word in six tries. Type a word and press <b>Enter</b>. Click a spot in the row to put a letter there.</p>
      <p><span style="color:#6fdc8c">Green</span> means the letter is in the right spot.<br><span style="color:#f5cf4a">Yellow</span> means it’s in the word, but somewhere else.<br>Dim means it isn’t in the word. Letters you’ve already found show faintly in the next row as a reminder. You still type them in.</p>
      <p>There’s a new word every day. Open <b>Calendar</b> to play a day you missed, or <b>Levels</b> for a thousand more words.</p>
      <div class="actions"><button class="btn" data-close>Let’s play</button></div>`);
  }

  function onKey(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'Enter') press('Enter');
    else if (e.key === 'Backspace' || e.key === 'ArrowLeft' || e.key === 'ArrowRight') press(e.key);
    else if (/^[a-zA-Z]$/.test(e.key)) press(e.key.toUpperCase());
  }

  function status() {
    // while the letters are still turning over, the top bar doesn't give the ending away
    if (busy && mode === 'day' && day === Dates.today()) return { text: 'In progress', extra: '' };
    const r = rec(Dates.today());
    const s = B.streak((k) => all()[k] && all()[k].won);
    if (r.done) return { text: r.won ? `Solved in ${r.guesses.length} ✦` : 'Played today', done: true, extra: s ? `${s} day streak` : '' };
    if (r.guesses.length) return { text: `In progress · ${r.guesses.length}/6`, extra: s ? `${s} day streak` : '' };
    return { text: 'Today’s word is waiting', extra: s ? `${s} day streak` : '' };
  }

  B.views.wordle = { render, onShow() { side = null; peek = null; if (Dates.diff(day, Dates.today()) > 0) day = Dates.today(); render(); }, onHide() { Duo.board(null); }, onKey, status, _answerFor: answerFor,
    // today's colours only (never the letters), for the little preview on Today
    previewRows() { const r = rec(Dates.today()), a = answerFor(Dates.today()); return r.guesses.map((g) => evaluate(g, a)); } };
})();
