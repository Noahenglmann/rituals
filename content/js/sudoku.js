/* Sudoku: a puzzle a day (Monday easiest, Sunday hardest) and 1,000 Sudoku Levels that open one after another.
   The puzzles come from the shared bank (bank-sudoku.js); every one has exactly one answer. */
(function () {
  const { Store, Dates, esc } = B;
  const S = (window.BANK && BANK.sudoku) || { from: Dates.today(), daily: [], levels: [] };
  const START = S.from, LV = S.levels;
  const dailyFor = (k) => { const n = S.daily.length, i = Dates.diff(k, START); return S.daily[((i % n) + n) % n]; };
  const all = () => Store.get('sudoku', {});
  const allLv = () => Store.get('sudokuLv', {});
  const blank = () => ({ v: '', notes: {}, done: false, helped: 0 });
  const rec = (k) => all()[k] || blank();
  const recLv = (n) => allLv()[n] || blank();
  const lvOpen = (n) => n === 1 || !!recLv(n - 1).done;
  const NAME = { easy: 'Easy', medium: 'Medium', hard: 'Hard', expert: 'Expert' };

  let day = Dates.today(), mode = 'day', lv = 1, el, P, sel = -1, notesOn = false, wrong = new Set();
  const recC = () => (mode === 'day' ? rec(day) : recLv(lv));
  const saveC = (r) => { if (mode === 'day') { const a = all(); a[day] = r; Store.set('sudoku', a); } else { const a = allLv(); a[lv] = r; Store.set('sudokuLv', a); } };
  // the board she has now: givens, plus what she has written in
  const given = (i) => P[0][i] !== '.';
  const valAt = (r, i) => (given(i) ? P[0][i] : (r.v[i] && r.v[i] !== '.' ? r.v[i] : ''));
  const setVal = (r, i, d) => { const v = (r.v || '.'.repeat(81)).padEnd(81, '.').split(''); v[i] = d || '.'; r.v = v.join(''); };
  const peers = (i) => { const r = Math.floor(i / 9), c = i % 9, br = r - (r % 3), bc = c - (c % 3), out = [];
    for (let j = 0; j < 81; j++) { const rr = Math.floor(j / 9), cc = j % 9; if (j !== i && (rr === r || cc === c || (rr - (rr % 3) === br && cc - (cc % 3) === bc))) out.push(j); }
    return out; };
  const PEERS = Array.from({ length: 81 }, (_, i) => peers(i));

  const side = B.side('view-sudoku', { box: '#sdSide', buttons: { cal: '#sdCalBtn', lv: '#sdLvBtn' }, paint(w, box) {
    if (w === 'cal') {
      box.innerHTML = B.calRows({ game: 'sudoku', start: START, sel: mode === 'day' ? day : null, info: (k) => { const x = all()[k], p = dailyFor(k), d = p ? NAME[p[2]] : ''; return x && (x.done || /\d/.test(x.v)) ? { done: x.done, sub: d, right: x.done ? `<span class="ws-n">${x.helped ? 'With hints' : 'Solved'}</span>` : '<span class="ws-n part">Started</span>' } : { sub: d }; } });
      box.querySelectorAll('[data-day]').forEach((b) => b.addEventListener('click', () => { Sound.tap(); mode = 'day'; day = b.dataset.day; sel = -1; side.reset(); render(); }));
      return;
    }
    const a = allLv();
    box.innerHTML = B.levelRows({ game: 'sudoku', count: LV.length, sel: mode === 'lv' ? lv : 0, info: (n) => {
      const r = a[n], d = NAME[LV[n - 1][2]] || '';
      return { open: lvOpen(n), done: !!(r && r.done), part: !!(r && !r.done && /\d/.test(r.v)), sub: r && r.done ? `Solved · ${d}` : r && /\d/.test(r.v) ? `Started · ${d}` : undefined,
        right: `<span class="ws-n ${r && r.done ? '' : 'part'}">${d}</span>` };
    } });
    box.querySelectorAll('[data-lv]').forEach((b) => b.addEventListener('click', () => { if (b.disabled) return; Sound.tap(); mode = 'lv'; lv = +b.dataset.lv; side.reset(); render(); }));
  } });

  function render() {
    el = document.getElementById('view-sudoku');
    P = mode === 'day' ? dailyFor(day) : LV[lv - 1];
    if (!P) { el.innerHTML = '<div class="sd"><div class="game-head"><h1>Sudoku</h1></div></div>'; return; }
    wrong = new Set();
    const r = recC();
    if (sel < 0 || given(sel)) sel = [...Array(81).keys()].find((i) => !given(i) && !valAt(r, i));
    const eyebrow = mode === 'day' ? `${esc(Dates.nice(day))} · ${NAME[P[2]]}` : `Level ${lv} of ${LV.length} · ${NAME[P[2]]}`;
    el.innerHTML = `
      <div class="sd">
        <div class="game-head">
          <div><div class="eyebrow">${eyebrow}</div><h1>${mode === 'day' ? 'Sudoku' : 'Sudoku Levels'}</h1></div>
          <div class="tools"><button class="btn ghost small" id="sdCalBtn">${I('calendar')} Calendar</button>${LV.length ? `<button class="btn ghost small" id="sdLvBtn">${I('star')} Levels</button>` : ''}<button class="btn ghost small" id="sdHelp">How to play</button></div>
        </div>
        <div class="glass wd-side" id="sdSide"></div>
        <div class="sd-wrap">
          <div class="glass sd-play">
            <div class="sd-grid ${r.done ? 'solved' : ''}" id="sdGrid">${Array.from({ length: 81 }, (_, i) => `<div class="sd-cell ${given(i) ? 'given' : ''}" data-i="${i}"></div>`).join('')}</div>
          </div>
          <div class="glass sd-side">
            <div class="sd-note" id="sdNote"></div>
            <div class="sd-pad" id="sdPad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => `<button class="sd-k" data-d="${d}">${d}<span></span></button>`).join('')}</div>
            <div class="sd-tools">
              <button class="btn ghost small ${notesOn ? 'on' : ''}" id="sdNotes">${I('pencil')} Notes</button>
              <button class="btn ghost small" id="sdErase">${I('eraser')} Erase</button>
              <button class="btn ghost small" id="sdCheck">${I('check')} Check</button>
              <button class="btn ghost small" id="sdHint">${I('wand-sparkles')} Hint</button>
            </div>
          </div>
        </div>
      </div>`;
    el.querySelectorAll('.sd-cell').forEach((c) => c.addEventListener('pointerdown', () => { sel = +c.dataset.i; Sound.tap(); paint(); }));
    el.querySelectorAll('.sd-k').forEach((b) => b.addEventListener('click', () => put(b.dataset.d)));
    el.querySelector('#sdNotes').addEventListener('click', toggleNotes);
    el.querySelector('#sdErase').addEventListener('click', () => put(''));
    el.querySelector('#sdCheck').addEventListener('click', check);
    el.querySelector('#sdHint').addEventListener('click', hint);
    el.querySelector('#sdHelp').addEventListener('click', help);
    { const b = el.querySelector('#sdLvBtn'); if (b) b.addEventListener('click', () => { Sound.tap(); side.toggle('lv'); }); }
    el.querySelector('#sdCalBtn').addEventListener('click', () => { Sound.tap(); side.toggle('cal'); });
    side.reset();   // never left open while she plays
    paint();
  }

  function paint() {
    const r = recC(), cur = sel >= 0 ? valAt(r, sel) : '';
    const near = new Set(sel >= 0 ? PEERS[sel] : []);
    const counts = {};
    el.querySelectorAll('.sd-cell').forEach((c) => {
      const i = +c.dataset.i, v = valAt(r, i), notes = !v && r.notes[i] ? r.notes[i] : '';
      if (v) counts[v] = (counts[v] || 0) + 1;
      const clash = v && !given(i) && PEERS[i].some((j) => valAt(r, j) === v);
      c.innerHTML = v ? `<span class="v">${v}</span>` : notes ? `<span class="ns">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => `<i>${notes.includes(d) ? d : ''}</i>`).join('')}</span>` : '';
      c.classList.toggle('sel', i === sel && !r.done);
      c.classList.toggle('near', near.has(i) && !r.done);
      c.classList.toggle('same', !!cur && v === cur && i !== sel && !r.done);
      c.classList.toggle('clash', !!clash);
      c.classList.toggle('wrong', wrong.has(i));
    });
    el.querySelectorAll('.sd-k').forEach((b) => { const left = 9 - (counts[b.dataset.d] || 0); b.querySelector('span').textContent = left > 0 ? left : ''; b.classList.toggle('used', left <= 0); });
    el.querySelector('#sdNotes').classList.toggle('on', notesOn);
    const note = el.querySelector('#sdNote');
    note.innerHTML = r.done ? `<b>✦ Solved</b><span>${r.helped ? `With ${r.helped} hint${r.helped > 1 ? 's' : ''}.` : 'All on your own.'}</span>${mode === 'lv' && lv < LV.length ? `<button class="btn small" id="sdNext">Level ${lv + 1} ${I('arrow-right')}</button>` : ''}`
      : notesOn ? '<b>Notes</b><span>Numbers you type now are small reminders.</span>' : `<b>${81 - Object.values(counts).reduce((a, b) => a + b, 0)}</b><span>squares left to fill</span>`;
    const nb = note.querySelector('#sdNext'); if (nb) nb.addEventListener('click', () => { Sound.tap(); lv = Math.min(LV.length, lv + 1); sel = -1; render(); });
  }

  function put(d) {
    const r = recC();
    if (r.done || sel < 0 || given(sel)) { if (sel >= 0 && given(sel) && d) Sound.soft(); return; }
    wrong.delete(sel);
    if (notesOn && d) {
      if (valAt(r, sel)) return;
      const n = r.notes[sel] || '';
      r.notes[sel] = n.includes(d) ? n.replace(d, '') : [...n + d].sort().join('');
      if (!r.notes[sel]) delete r.notes[sel];
      Sound.key();
    } else {
      setVal(r, sel, valAt(r, sel) === d ? '' : d);
      if (d) PEERS[sel].forEach((j) => { if (r.notes[j]) { r.notes[j] = r.notes[j].replace(d, ''); if (!r.notes[j]) delete r.notes[j]; } });
      delete r.notes[sel];
      Sound.key();
    }
    saveC(r); paint(); if (!notesOn && d) checkDone();
  }
  function checkDone() {
    const r = recC();
    let full = true, right = true;
    for (let i = 0; i < 81; i++) { const v = valAt(r, i); if (!v) full = false; else if (v !== P[1][i]) right = false; }
    if (!full) return;
    if (!right) { B.toast('Almost! Something isn’t quite right. Try Check.', 2600); Sound.soft(); return; }
    r.done = true; r.doneOn = Dates.today(); saveC(r); B.played('sudoku');
    el.querySelector('#sdGrid').classList.add('solved');
    el.querySelectorAll('.sd-cell').forEach((c, i) => (c.style.animationDelay = ((Math.floor(i / 9) + (i % 9)) * 0.035) + 's'));
    paint(); Sound.sparkle(); B.burstAt(el.querySelector('#sdGrid'), 30, 220);
    B.toast(mode === 'lv' && lv < LV.length ? `Solved! ✦ Level ${lv + 1} is open` : 'Solved! ✦', 2400);
  }
  function check() {
    const r = recC(); wrong = new Set();
    for (let i = 0; i < 81; i++) { const v = valAt(r, i); if (v && !given(i) && v !== P[1][i]) wrong.add(i); }
    paint(); B.toast(wrong.size ? `${wrong.size} number${wrong.size > 1 ? 's' : ''} to fix` : 'Everything so far is right ✦'); if (wrong.size) Sound.soft(); else Sound.chime(2);
  }
  function hint() {
    const r = recC(); if (r.done) return;
    // the chosen square if it's empty or wrong, otherwise the empty square with the fewest options
    let i = sel >= 0 && !given(sel) && valAt(r, sel) !== P[1][sel] ? sel : -1;
    if (i < 0) {
      let best = 10;
      for (let j = 0; j < 81; j++) if (!valAt(r, j)) {
        const seen = new Set(PEERS[j].map((k) => valAt(r, k)).filter(Boolean)); const n = 9 - seen.size;
        if (n < best) { best = n; i = j; }
      }
    }
    if (i < 0) return check();
    setVal(r, i, P[1][i]); delete r.notes[i]; r.helped = (r.helped || 0) + 1; wrong.delete(i);
    sel = i; saveC(r); Sound.flip(1); paint(); checkDone();
  }
  function toggleNotes() { notesOn = !notesOn; Sound.tap(); paint(); }
  function move(dr, dc) {
    if (sel < 0) sel = 0;
    const r = Math.floor(sel / 9), c = sel % 9;
    sel = ((r + dr + 9) % 9) * 9 + ((c + dc + 9) % 9); paint();
  }
  function help() {
    B.modal(`<div class="big-ico">⊞</div><h2>Sudoku</h2>
      <p>Fill every row, every column and every 3×3 box with the numbers 1 to 9, each one once.</p>
      <p>Click a square and type a number. <b>Notes</b> (or the N key) lets you pencil in small reminders. A number that clashes with another in its row, column or box turns pink.</p>
      <p>Every puzzle has exactly one answer. Monday’s is the gentlest and Sunday’s the hardest, and <b>Levels</b> has a thousand more.</p>
      <div class="actions"><button class="btn" data-close>Let’s play</button></div>`);
  }
  function onKey(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key;
    if (/^[1-9]$/.test(k)) put(k);
    else if (k === 'Backspace' || k === 'Delete' || k === '0') put('');
    else if (k === 'n' || k === 'N') toggleNotes();
    else if (k === 'ArrowRight') { e.preventDefault(); move(0, 1); }
    else if (k === 'ArrowLeft') { e.preventDefault(); move(0, -1); }
    else if (k === 'ArrowDown') { e.preventDefault(); move(1, 0); }
    else if (k === 'ArrowUp') { e.preventDefault(); move(-1, 0); }
  }
  function status() {
    const r = rec(Dates.today()), p = dailyFor(Dates.today());
    const s = B.streak((k) => all()[k] && all()[k].done);
    const d = p ? NAME[p[2]] : '';
    return { text: r.done ? 'Solved today ✦' : /\d/.test(r.v) ? 'In progress' : `Today’s is ${d.toLowerCase()}`, done: r.done, extra: s ? `${s} day streak` : '' };
  }
  B.views.sudoku = { render, onShow() { if (Dates.diff(day, Dates.today()) > 0) day = Dates.today(); render(); }, onKey, status };
})();
