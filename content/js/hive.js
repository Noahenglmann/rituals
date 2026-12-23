/* Honeycomb: make words from seven letters. Every word must use the center letter. A puzzle a day, plus 1,000
   Honeycomb Levels from the puzzle bank (bank-hive.js): reaching Moonbeam opens the next one. */
(function () {
  const { Store, Dates, esc } = B;
  const START = HIVE.START;
  const puzzleFor = (k) => { const n = HIVE.P.length; const i = Dates.diff(k, START); return HIVE.P[((i % n) + n) % n]; };
  const all = () => Store.get('hive', {});
  const rec = (k) => all()[k] || { found: [] };
  const saveRec = (k, r) => { const a = all(); a[k] = r; Store.set('hive', a); };
  const RANKS = [['Stardust', 0], ['Spark', 0.05], ['Glimmer', 0.12], ['Comet', 0.22], ['Moonbeam', 0.35], ['Constellation', 0.5], ['Nova', 0.7], ['Galaxy', 0.85], ['Universe', 1]];

  const LV = (window.BANK && BANK.hive && BANK.hive.levels) || [];
  const OPENS = 4;   // the rank (Moonbeam) that opens the next level
  const allLv = () => Store.get('hiveLv', {});
  const recLv = (n) => allLv()[n] || { found: [] };
  let day = Dates.today(), el, P, outer = [], input = '', mode = 'day', lv = 1;
  const recC = () => (mode === 'day' ? rec(day) : recLv(lv));
  const saveC = (r) => { if (mode === 'day') saveRec(day, r); else { const a = allLv(); a[lv] = r; Store.set('hiveLv', a); } };
  const rankIn = (p, r) => { const save = P; P = p; const rk = rankOf(score(r)); P = save; return rk; };
  const lvDone = (n) => { const r = allLv()[n]; return !!(r && r.found.length && rankIn(LV[n - 1], r).i >= OPENS); };
  const lvOpen = (n) => n === 1 || lvDone(n - 1);
  const side = B.side('view-hive', { box: '#hvSide2', buttons: { cal: '#hvCalBtn', lv: '#hvLvBtn' }, paint(w, box) {
    if (w === 'cal') {
      box.innerHTML = B.calRows({ game: 'hive', start: START, sel: mode === 'day' ? day : null, info: (k) => { const x = all()[k]; if (!x || !x.found.length) return null; const rk = rankIn(puzzleFor(k), x); return { done: rk.i >= 5, right: `<span class="ws-n ${rk.i >= 5 ? '' : 'part'}">${rk.name}</span>`, sub: `${x.found.length} word${x.found.length === 1 ? '' : 's'}` }; } });
      box.querySelectorAll('[data-day]').forEach((b) => b.addEventListener('click', () => { Sound.tap(); mode = 'day'; day = b.dataset.day; side.reset(); render(); }));
      return;
    }
    const a = allLv();
    box.innerHTML = B.levelRows({ game: 'hive', count: LV.length, sel: mode === 'lv' ? lv : 0, solvedWord: 'past Moonbeam', info: (n) => {
      const r = a[n], rk = r && r.found.length ? rankIn(LV[n - 1], r) : null;
      return { open: lvOpen(n), done: !!(rk && rk.i >= OPENS), part: !!rk, sub: rk ? `${rk.name} · ${r.found.length} of ${LV[n - 1].w.length} words` : undefined,
        right: `<span class="ws-word">${LV[n - 1].c.toUpperCase()}</span>` };
    } });
    box.querySelectorAll('[data-lv]').forEach((b) => b.addEventListener('click', () => { if (b.disabled) return; Sound.tap(); mode = 'lv'; lv = +b.dataset.lv; side.reset(); render(); }));
  } });
  const isPangram = (w) => new Set(w).size === 7;
  const points = (w) => (w.length === 4 ? 1 : w.length) + (isPangram(w) ? 7 : 0);
  const maxScore = () => P.w.reduce((a, w) => a + points(w), 0);
  const score = (r) => r.found.reduce((a, w) => a + points(w), 0);
  function rankOf(sc) {
    const m = maxScore(); let cur = RANKS[0], i = 0;
    RANKS.forEach((rk, j) => { if (sc >= Math.ceil(rk[1] * m)) { cur = rk; i = j; } });
    return { name: cur[0], i, next: RANKS[i + 1] ? Math.ceil(RANKS[i + 1][1] * m) - sc : 0 };
  }

  function render() {
    el = document.getElementById('view-hive');
    P = mode === 'day' ? puzzleFor(day) : LV[lv - 1];
    outer = [...P.l];
    input = '';
    el.innerHTML = `
      <div class="hv">
        <div class="game-head">
          <div><div class="eyebrow">${mode === 'day' ? esc(Dates.nice(day)) : `Level ${lv} of ${LV.length}`}</div><h1>${mode === 'day' ? 'Honeycomb' : 'Honeycomb Levels'}</h1></div>
          <div class="tools"><button class="btn ghost small" id="hvCalBtn">${I('calendar')} Calendar</button>${LV.length ? `<button class="btn ghost small" id="hvLvBtn">${I('star')} Levels</button>` : ''}</div>
        </div>
        <div class="glass wd-side" id="hvSide2"></div>
        <div class="hv-wrap">
          <div class="glass hv-play">
            <div class="hv-input" id="hvIn"></div>
            <div class="hv-comb" id="hvComb"></div>
            <div class="hv-btns">
              <button class="btn ghost" id="hvDel">Delete</button>
              <button class="hv-shuf" id="hvShuf" title="Shuffle the letters" aria-label="Shuffle the letters"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M19.5 12a7.5 7.5 0 0 1-12.9 5.2"/><path d="M4.5 12a7.5 7.5 0 0 1 12.9-5.2"/><path d="M17.6 2.9v3.9h-3.9"/><path d="M6.4 21.1v-3.9h3.9"/></svg></button>
              <button class="btn" id="hvEnter">Enter</button>
            </div>
          </div>
          <div class="glass hv-side" id="hvSide"></div>
        </div>
      </div>`;
    el.querySelector('#hvDel').addEventListener('click', () => { input = input.slice(0, -1); Sound.key(); paintInput(); });
    el.querySelector('#hvShuf').addEventListener('click', shuffle);
    el.querySelector('#hvEnter').addEventListener('click', submit);
    { const b = el.querySelector('#hvLvBtn'); if (b) b.addEventListener('click', () => { Sound.tap(); side.toggle('lv'); }); }
    el.querySelector('#hvCalBtn').addEventListener('click', () => { Sound.tap(); side.toggle('cal'); });
    side.reset();   // never left open while she plays
    paintComb(); paintInput(); paintSide();
  }
  function paintComb() {
    const comb = el.querySelector('#hvComb');
    const cx = 150, cy = 150, dx = 76, dy = 44;
    const spots = [[0, -88], [dx, -dy], [dx, dy], [0, 88], [-dx, dy], [-dx, -dy]];
    comb.innerHTML = `<button class="hex center" data-l="${P.c}" style="left:${cx - 48}px;top:${cy - 42}px">${P.c}</button>` +
      outer.map((l, i) => `<button class="hex" data-l="${l}" style="left:${cx - 48 + spots[i][0]}px;top:${cy - 42 + spots[i][1]}px">${l}</button>`).join('');
    comb.querySelectorAll('.hex').forEach((h) => h.addEventListener('click', () => add(h.dataset.l)));
  }
  function paintInput() {
    const L = new Set([P.c, ...P.l]);
    el.querySelector('#hvIn').innerHTML = [...input].map((ch) => `<span class="${ch === P.c ? 'c' : L.has(ch) ? '' : 'x'}">${ch}</span>`).join('') + '<span class="caret"></span>';
  }
  function paintSide() {
    const r = recC(), sc = score(r), rk = rankOf(sc), m = maxScore();
    el.querySelector('#hvSide').innerHTML = `
      <div class="hv-rank"><h3>${rk.name}</h3><span>${sc} points</span></div>
      <div class="hv-track"><div class="line"></div><div class="fill" style="width:${Math.min(100, (sc / m) * 100)}%"></div>
        ${RANKS.map((x, i) => `<div class="dot ${i <= rk.i ? 'on' : ''}" style="left:${x[1] * 100}%" title="${x[0]}"></div>`).join('')}</div>
      <div class="hv-found"><h4>${r.found.length} of ${P.w.length} words found${rk.next ? ` · ${rk.next} to ${RANKS[rk.i + 1][0]}` : ''}</h4>
        <div class="hv-words">${r.found.slice().sort().map((w) => `<div class="${isPangram(w) ? 'pg' : ''}">${esc(w)}</div>`).join('')}</div></div>
      ${mode === 'lv' && lv < LV.length && rk.i >= OPENS ? `<button class="btn small hv-next" id="hvNext">Level ${lv + 1} ${I('arrow-right')}</button>` : ''}`;
    { const nb = el.querySelector('#hvNext'); if (nb) nb.addEventListener('click', () => { Sound.tap(); mode = 'lv'; lv = Math.min(LV.length, lv + 1); render(); }); }
  }
  function add(l) { if (input.length >= 19) return; input += l; Sound.key(); paintInput(); }
  function shuffle() {
    const hexes = el.querySelectorAll('.hex:not(.center)');
    hexes.forEach((h) => h.classList.add('out'));
    Sound.tap();
    setTimeout(() => { Cards.shuffle(outer); paintComb(); }, 200);
  }
  function fail(msg) {
    const i = el.querySelector('#hvIn'); i.classList.remove('shake'); void i.offsetWidth; i.classList.add('shake');
    B.toast(msg, 1400); Sound.soft();
    setTimeout(() => { input = ''; paintInput(); }, 500);
  }
  function submit() {
    const w = input.toLowerCase();
    const r = recC();
    if (!w) return;
    if (w.length < 4) return fail('Too short · four letters or more');
    if (!w.includes(P.c)) return fail('Use the center letter');
    if ([...w].some((ch) => ch !== P.c && !P.l.includes(ch))) return fail('Only use these letters');
    if (r.found.includes(w)) return fail('Already found');
    if (!P.w.includes(w)) return fail('Not in the word list');
    const before = rankOf(score(r)).i;
    r.found.push(w); saveC(r);
    input = ''; paintInput(); paintSide();
    const p = points(w);
    if (isPangram(w)) { B.toast(`Pangram! +${p} ✦`, 2200); Sound.sparkle(); B.burstAt(el.querySelector('#hvComb'), 30, 180); }
    else { B.toast(p === 1 ? 'Nice · +1' : p < 7 ? `Lovely · +${p}` : `Wonderful · +${p}`, 1300); Sound.chime(Math.min(4, p)); }
    const after = rankOf(score(r));
    if (after.i > before) setTimeout(() => { B.toast(mode === 'lv' && after.i === OPENS && lv < LV.length ? `You reached ${after.name} ✦ Level ${lv + 1} is open` : `You reached ${after.name} ✦`, 2400); if (after.i >= 5) B.burstAt(el.querySelector('.hv-rank'), 18, 90); }, 1300);
  }
  function help() {
    B.modal(`<div class="big-ico">⬡</div><h2>Honeycomb</h2>
      <p>Make words with the seven letters. Every word has to use the <b style="color:var(--mint2)">green center letter</b> and be at least four letters long. Letters can be used more than once.</p>
      <p>Four-letter words are 1 point, longer words get a point per letter, and a word using all seven letters is a pangram worth 7 extra.</p>
      <p>Type on your keyboard or click the letters. The round button in the middle shuffles them.</p>
      <div class="actions"><button class="btn" data-close>Let’s play</button></div>`);
  }
  function onKey(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'Enter') submit();
    else if (e.key === 'Backspace') { input = input.slice(0, -1); paintInput(); }
    else if (e.key === ' ') { e.preventDefault(); shuffle(); }
    else if (/^[a-zA-Z]$/.test(e.key)) add(e.key.toLowerCase());
  }
  function status() {
    const k = Dates.today(), r = rec(k); const save = P; P = puzzleFor(k);
    const out = r.found.length ? { text: `${rankOf(score(r)).name} · ${r.found.length} words`, done: rankOf(score(r)).i >= 5 } : { text: 'Today’s letters are ready' };
    P = save; return out;
  }
  B.views.hive = { render, // how far the other one got, from the words they found (marks.js)
    peer(k, isLv, found) { const p = isLv ? LV[k - 1] : puzzleFor(k); if (!p || !found.length) return null; const rk = rankIn(p, { found }); return { name: rk.name, done: rk.i >= (isLv ? OPENS : 5) }; },
    onShow() { if (Dates.diff(day, Dates.today()) > 0) day = Dates.today(); render(); }, onKey, status };
})();
