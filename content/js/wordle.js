/* Daily Word: one five-letter word a day. Past days can be played, future days stay locked. */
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

  function evaluate(guess, answer) {
    const res = Array(5).fill('absent');
    const left = {};
    for (let i = 0; i < 5; i++) { if (guess[i] === answer[i]) res[i] = 'correct'; else left[answer[i]] = (left[answer[i]] || 0) + 1; }
    for (let i = 0; i < 5; i++) { if (res[i] !== 'correct' && left[guess[i]]) { res[i] = 'present'; left[guess[i]]--; } }
    return res;
  }

  let day = Dates.today(), cur = '', busy = false, el, calOpen = false;
  // the calendar pops over the board; a click anywhere else or Escape closes it
  const setCal = (open) => { calOpen = open; if (!el) return; const w = el.querySelector('#wdCalWrap'), b = el.querySelector('#wdCalBtn'); if (w) w.classList.toggle('open', open); if (b) b.classList.toggle('on', open); };
  document.addEventListener('pointerdown', (e) => { if (calOpen && !e.target.closest('#wdCalWrap, #wdCalBtn')) setCal(false); }, true);
  document.addEventListener('keydown', (e) => { if (calOpen && e.key === 'Escape') { e.stopPropagation(); setCal(false); } }, true);
  const PRAISE = ['Written in the stars!', 'Magnificent', 'Radiant', 'Splendid', 'Lovely', 'Phew, just in time'];
  const ROWS = ['QWERTYUIOP', 'ASDFGHJKL', '⏎ZXCVBNM⌫'];

  function render() {
    el = document.getElementById('view-wordle');
    const r = rec(day);
    const n = Dates.diff(day, START) + 1;
    el.innerHTML = `
      <div class="wordle">
        <div class="game-head">
          <div><div class="eyebrow">No. ${n} · ${esc(Dates.nice(day))}</div><h1>Daily Word</h1></div>
          <div class="tools"><button class="btn ghost small ${calOpen ? 'on' : ''}" id="wdCalBtn">${I('calendar')} Calendar</button><button class="btn ghost small" id="wdStats">Stats</button></div>
        </div>
        <div class="mp-wrap ${calOpen ? 'open' : ''}" id="wdCalWrap"><div class="mp-in"><div class="glass mp-box" id="wdCal"></div></div></div>
        <div class="days" id="wdDays"></div>
        <div class="wd-board" id="wdBoard">
          ${Array.from({ length: 6 }, (_, i) => `<div class="wd-row" data-r="${i}">${Array.from({ length: 5 }, () => '<div class="tile"><div class="in"><div class="f"></div><div class="b"></div></div></div>').join('')}</div>`).join('')}
        </div>
        <div class="wd-legend"><span><i class="lg-g"></i>Right letter, right spot</span><span><i class="lg-y"></i>Right letter, wrong spot</span><span><i class="lg-x"></i>Not in the word</span></div>
        <div class="wd-note" id="wdNote"></div>
        <div class="kb" id="wdKb">
          ${ROWS.map((row) => `<div class="kb-row">${[...row].map((c) => `<button class="key ${c === '⏎' || c === '⌫' ? 'wide' : ''}" data-k="${c}">${c === '⏎' ? 'Enter' : c}</button>`).join('')}</div>`).join('')}
        </div>
      </div>`;
    B.dayStrip(el.querySelector('#wdDays'), {
      start: START, selected: day,
      statusOf: (k) => { const x = all()[k]; if (!x || !x.guesses.length) return null; if (!x.done) return { mark: '•' }; return x.won ? { mark: '✦' } : { mark: '○', cls: 'lost' }; },
      onPick: (k) => { day = k; cur = ''; render(); },
    });
    // the month calendar, behind the Calendar button
    B.monthPick(el.querySelector('#wdCal'), {
      start: START, selected: day,
      statusOf: (k) => { const x = all()[k]; if (!x || !x.guesses.length) return null; if (!x.done) return { cls: 'started' }; return x.won ? { cls: 'won', n: x.guesses.length } : { cls: 'lost' }; },
      onPick: (k) => { calOpen = false; day = k; cur = ''; render(); },
    });
    el.querySelector('#wdCalBtn').addEventListener('click', (e) => {
      setCal(!calOpen);
      Sound.tap();
    });
    // fill in previous guesses
    const answer = answerFor(day);
    r.guesses.forEach((g, i) => paintRow(i, g, evaluate(g, answer), false));
    paintKeys();
    if (!r.done) paintRow(r.guesses.length, cur, null, false);
    if (r.done) note(r.won ? `Solved in ${r.guesses.length} ✦` : `The word was <b>${answer}</b>`);
    el.querySelectorAll('.key').forEach((b) => b.addEventListener('click', () => press(b.dataset.k)));
    el.querySelector('#wdStats').addEventListener('click', showStats);
  }
  function note(html) { const n = el.querySelector('#wdNote'); if (n) n.innerHTML = html; }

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
    const r = rec(day), answer = answerFor(day), k = Array(5).fill('');
    r.guesses.forEach((g) => evaluate(g, answer).forEach((s, j) => { if (s === 'correct') k[j] = g[j]; }));
    return k;
  }
  function paintKeys() {
    const r = rec(day), answer = answerFor(day), best = {};
    const rank = { absent: 1, present: 2, correct: 3 };
    r.guesses.forEach((g) => evaluate(g, answer).forEach((s, j) => { if (!best[g[j]] || rank[s] > rank[best[g[j]]]) best[g[j]] = s; }));
    el.querySelectorAll('.key').forEach((k) => { k.classList.remove('correct', 'present', 'absent'); if (best[k.dataset.k]) k.classList.add(best[k.dataset.k]); });
  }

  function press(k) {
    const r = rec(day);
    if (busy || r.done) return;
    if (k === '⌫' || k === 'Backspace') { cur = cur.slice(0, -1); Sound.key(); }
    else if (k === '⏎' || k === 'Enter') return submit();
    else if (/^[A-Z]$/.test(k) && cur.length < 5) { cur += k; Sound.key(); }
    paintRow(r.guesses.length, cur, null, false);
  }
  function submit() {
    const r = rec(day), row = rowEl(r.guesses.length);
    if (cur.length < 5) return shake(row, 'Not enough letters');
    if (!VALID.has(cur)) return shake(row, 'Not in the word list');
    const answer = answerFor(day), res = evaluate(cur, answer);
    r.guesses.push(cur);
    const won = cur === answer;
    if (won || r.guesses.length === 6) { r.done = true; r.won = won; r.finishedOn = Dates.today(); }
    saveRec(day, r);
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
        B.toast(PRAISE[idx]); note(`Solved in ${idx + 1} ✦`);
        setTimeout(showStats, 1800);
      } else if (r.done) {
        Sound.soft(); note(`The word was <b>${answer}</b>`);
        setTimeout(showStats, 2200);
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
    const s = stats(), max = Math.max(1, ...s.dist), r = rec(day);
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
      <p>There’s a new word every day. Tap an earlier day at the top to play one you missed.</p>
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

  B.views.wordle = { render, onShow() { calOpen = false; if (Dates.diff(day, Dates.today()) > 0) day = Dates.today(); render(); }, onKey, status, _answerFor: answerFor,
    // today's colours only (never the letters), for the little preview on Today
    previewRows() { const r = rec(Dates.today()), a = answerFor(Dates.today()); return r.guesses.map((g) => evaluate(g, a)); } };
})();
