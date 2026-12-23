/* Which puzzles the other one has done. The scores each account already keeps are boiled down by the relay to "solved, started
   or not yet" for every day and level, and shown as a small mark in their colour in the calendars and level lists.
   Nothing is stored here: it is asked for when Rituals connects, and again when the other one saves something. */
(function () {
  const KEYS = { wordle: ['wordle', 'wordLv'], crossword: ['cross', 'crossLv'], hive: ['hive', 'hiveLv'], sudoku: ['sudoku', 'sudokuLv'], mines: ['mines', 'minesLv'], blackjack: ['bjDays'], cribbage: ['cribDays'] };
  const DAILY = { wordle: 'Daily Word', crossword: 'Mini Crossword', hive: 'Honeycomb', sudoku: 'Sudoku', mines: 'Minesweeper' };
  let data = null, t = 0;
  const who = () => (Duo.me === 'noah' ? 'bubsy' : 'noah'), many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const table = (game, lv) => (data && data[KEYS[game][lv ? 1 : 0]]) || {};

  // s: 0 not yet, 1 started, 2 done, 3 finished without solving it
  function look(game, k, lv) {
    const r = table(game, lv)[k], x = Array.isArray(r) ? r : null;
    if (!x) return { s: 0, say: 'Not yet' };
    if (game === 'hive') { const h = B.views.hive.peer(k, lv, x.slice(1)); return h ? { s: h.done ? 2 : 1, say: h.name } : { s: 0, say: 'Not yet' }; }
    if (game === 'blackjack') return { s: 2, say: many(x[1], 'hand') + ` · ${x[2]} won` };
    if (game === 'cribbage') return { s: 2, say: x[1] ? many(x[1], 'game') + ` · ${x[2]} won` : 'Started a game' };
    if (x[0] === 1) return { s: 1, say: 'Started' };
    if (game === 'wordle') return x[0] === 2 ? { s: 2, say: `Solved in ${x[1]}` } : { s: 3, say: 'Not this time' };
    return { s: 2, say: game === 'mines' ? 'Cleared' : 'Solved' };
  }
  const draw = (s) => (s === 2 ? I('check') : s === 3 ? I('x') : '');
  function fill(el) {
    const [game, lv, k] = el.dataset.pm.split('|'), m = look(game, k, lv === '1');
    el.className = `pm ${who()} s${m.s}`; el.title = `${Duo.peerName}: ${m.say}`; el.innerHTML = draw(m.s);
  }
  function count(el) {
    const [game, lv] = el.dataset.pmh.split('|'), n = Object.keys(table(game, lv === '1')).filter((k) => look(game, k, lv === '1').s === 2).length;
    el.className = `pmh ${who()}`; el.innerHTML = `<i class="pm ${who()} s2">${I('check')}</i>${Duo.peerName} has ${lv === '1' ? `done ${many(n, 'level')}` : game === 'blackjack' || game === 'cribbage' ? `played on ${many(n, 'day')}` : `done ${many(n, 'day')}`}`;
  }
  function paint() { document.querySelectorAll('[data-pm]').forEach(fill); document.querySelectorAll('[data-pmh]').forEach(count); }

  async function load() {
    clearTimeout(t); t = 0; if (!Duo.paired) return;
    try { const r = await Duo.marks(); data = r && r.marks && typeof r.marks === 'object' ? r.marks : null; } catch (e) { return; }   // it asks again the next time it connects
    paint(); document.dispatchEvent(new CustomEvent('marks'));
  }
  Duo.hear('hello', () => { load(); });
  Duo.hear('saved', () => { if (!t) t = setTimeout(load, 800); });
  Duo.onChange(() => { if (!Duo.paired && data) { data = null; document.querySelectorAll('[data-pm], [data-pmh]').forEach((x) => x.remove()); document.dispatchEvent(new CustomEvent('marks')); } });

  // lists are often drawn from a string of html, so these give back a string and fill themselves in straight after
  let soon = 0; const later = () => { if (!soon) soon = requestAnimationFrame(() => { soon = 0; paint(); }); };
  window.Marks = {
    tag(game, k, lv) { if (!window.Duo || !Duo.paired || !KEYS[game]) return ''; later(); return `<i class="pm" data-pm="${game}|${lv ? 1 : 0}|${k}"></i>`; },
    head(game, lv) { if (!window.Duo || !Duo.paired || !KEYS[game]) return ''; later(); return `<div class="pmh" data-pmh="${game}|${lv ? 1 : 0}"></div>`; },
    days: (game) => (Duo.paired ? Object.keys(table(game)).filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k)) : []),
    // the five dailies of one date, for the calendar on the Today page
    day: (d) => (Duo.paired && data ? Object.keys(DAILY).map((id) => ({ id, name: DAILY[id], ...look(id, d) })) : []),
    get who() { return who(); },
  };
})();
