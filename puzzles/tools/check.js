// Checks every puzzle file. Exits with an error on the first problem, so a broken export is never pushed.
//   node puzzles/tools/check.js
'use strict';
const fs = require('fs');
const path = require('path');
const OUT = path.join(__dirname, '..');
const fail = (m) => { console.error('FAIL', m); process.exit(1); };
const ok = (c, m) => { if (!c) fail(m); };
const index = JSON.parse(fs.readFileSync(path.join(OUT, 'index.json'), 'utf8'));
const read = (files) => files.flatMap((f) => JSON.parse(fs.readFileSync(path.join(OUT, f), 'utf8')).puzzles);

const ids = new Set();
const all = {};
for (const [game, e] of Object.entries(index.games)) {
  const L = read(e.levels.files), D = read(e.daily.files);
  ok(L.length === e.levels.count && L.length === 1000, `${game}: ${L.length} levels`);
  L.forEach((p, i) => ok(p.level === i + 1, `${game}: level ${i + 1} out of order`));
  for (let i = 1; i < D.length; i++) ok(Date.parse(D[i].date) - Date.parse(D[i - 1].date) === 86400000, `${game}: gap after ${D[i - 1].date}`);
  ok(D.length === e.daily.count && D[0].date === e.daily.from && D[D.length - 1].date === e.daily.to, `${game}: daily range`);
  for (const p of [...L, ...D]) { ok(!ids.has(p.id), `duplicate id ${p.id}`); ids.add(p.id); }
  const lt = fs.readFileSync(path.join(OUT, e.levels.text), 'utf8').trimEnd().split('\n');
  const dt = fs.readFileSync(path.join(OUT, e.daily.text), 'utf8').trimEnd().split('\n');
  ok(lt.length === L.length && dt.length === D.length, `${game}: text files out of step`);
  dt.forEach((l, i) => ok(l.startsWith(D[i].date), `${game}: daily.txt line ${i + 1}`));
  all[game] = [...L, ...D];
}

// word
const allowed = new Set(fs.readFileSync(path.join(OUT, 'word/allowed.txt'), 'utf8').split('\n').filter(Boolean));
for (const p of all.word) ok(/^[A-Z]{5}$/.test(p.answer) && allowed.has(p.answer), `word ${p.id}`);

// crossword: every entry sits in the grid, every run of 2+ letters is an entry
for (const p of all.crossword) {
  const g = p.grid, H = p.height, W = p.width;
  ok(g.length === H && g.every((r) => r.length === W), `crossword ${p.id} size`);
  const cell = (r, c) => (r >= 0 && c >= 0 && r < H && c < W ? g[r][c] : '#');
  const seen = new Set();
  for (const e of p.entries) {
    const dr = e.dir === 'down' ? 1 : 0, dc = 1 - dr;
    for (let i = 0; i < e.answer.length; i++) ok(cell(e.row + dr * i, e.col + dc * i) === e.answer[i], `crossword ${p.id} ${e.answer}`);
    ok(cell(e.row - dr, e.col - dc) === '#' && cell(e.row + dr * e.answer.length, e.col + dc * e.answer.length) === '#', `crossword ${p.id} ${e.answer} ends`);
    ok(e.clue && e.clue.length > 1, `crossword ${p.id} ${e.answer} clue`);
    seen.add(`${e.dir} ${e.row} ${e.col}`);
  }
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    if (cell(r, c) === '#') continue;
    if (cell(r, c - 1) === '#' && cell(r, c + 1) !== '#') ok(seen.has(`across ${r} ${c}`), `crossword ${p.id} run at ${r},${c} has no clue`);
    if (cell(r - 1, c) === '#' && cell(r + 1, c) !== '#') ok(seen.has(`down ${r} ${c}`), `crossword ${p.id} run at ${r},${c} has no clue`);
  }
}

// honeycomb
for (const p of all.honeycomb) {
  const L = new Set((p.center + p.outer).split(''));
  ok(L.size === 7 && p.words.length >= 10 && p.pangrams.length >= 1, `honeycomb ${p.id}`);
  for (const w of p.words) ok(w.length >= 4 && w.includes(p.center) && [...w].every((c) => L.has(c)), `honeycomb ${p.id} ${w}`);
}

// sudoku: solution is a valid grid, puzzle agrees with it, and has exactly one solution
const PEERS = [];
for (let i = 0; i < 81; i++) {
  const r = Math.floor(i / 9), c = i % 9, s = new Set();
  for (let k = 0; k < 9; k++) { s.add(r * 9 + k); s.add(k * 9 + c); }
  const br = r - (r % 3), bc = c - (c % 3);
  for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) s.add((br + a) * 9 + bc + b);
  s.delete(i); PEERS.push([...s]);
}
function count(cells, limit) {
  let n = 0;
  (function rec() {
    let best = -1, bestOpts = 0, bestN = 10;
    for (let i = 0; i < 81; i++) {
      if (cells[i]) continue;
      let used = 0; for (const p of PEERS[i]) used |= 1 << cells[p];
      const opts = 0x3fe & ~used; let k = 0; for (let d = 1; d <= 9; d++) if (opts >> d & 1) k++;
      if (!k) return;
      if (k < bestN) { best = i; bestOpts = opts; bestN = k; if (k === 1) break; }
    }
    if (best < 0) { n++; return; }
    for (let d = 1; d <= 9 && n < limit; d++) if (bestOpts >> d & 1) { cells[best] = d; rec(); }
    cells[best] = 0;
  })();
  return n;
}
for (const p of all.sudoku) {
  const s = p.solution;
  ok(/^[1-9]{81}$/.test(s) && /^[1-9.]{81}$/.test(p.puzzle), `sudoku ${p.id} format`);
  for (let i = 0; i < 81; i++) { ok(p.puzzle[i] === '.' || p.puzzle[i] === s[i], `sudoku ${p.id} disagrees`); for (const q of PEERS[i]) ok(s[q] !== s[i], `sudoku ${p.id} bad solution`); }
  ok(count([...p.puzzle].map((ch) => (ch === '.' ? 0 : +ch)), 2) === 1, `sudoku ${p.id} not unique`);
}

// minesweeper: start is a 0 and the board clears by logic from there
function solvable(R, C, mines, start) {
  const n = R * C, nb = [];
  for (let i = 0; i < n; i++) { const r = Math.floor(i / C), c = i % C, a = []; for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) { const rr = r + dr, cc = c + dc; if ((dr || dc) && rr >= 0 && cc >= 0 && rr < R && cc < C) a.push(rr * C + cc); } nb.push(a); }
  const mine = new Set(mines), num = nb.map((a) => a.filter((j) => mine.has(j)).length);
  if (mine.has(start) || num[start] !== 0) return false;
  const open = new Set(), flag = new Set();
  const reveal = (i) => { const st = [i]; while (st.length) { const k = st.pop(); if (open.has(k)) continue; if (mine.has(k)) throw new Error('opened a mine'); open.add(k); if (!num[k]) st.push(...nb[k].filter((j) => !open.has(j))); } };
  reveal(start);
  for (let moved = true; moved && open.size < n - mine.size;) {
    moved = false; const front = [];
    for (const i of [...open]) {
      if (!num[i]) continue;
      const unk = nb[i].filter((j) => !open.has(j) && !flag.has(j)); if (!unk.length) continue;
      const left = num[i] - nb[i].filter((j) => flag.has(j)).length;
      if (left === 0) { unk.forEach(reveal); moved = true; } else if (left === unk.length) { unk.forEach((j) => flag.add(j)); moved = true; } else front.push([new Set(unk), left]);
    }
    if (moved) continue;
    outer: for (const [a, la] of front) for (const [b, lb] of front) {
      if (a === b || a.size >= b.size || ![...a].every((x) => b.has(x))) continue;
      const d = [...b].filter((x) => !a.has(x));
      if (lb === la) { d.forEach(reveal); moved = true; break outer; }
      if (lb - la === d.length) { d.forEach((j) => flag.add(j)); moved = true; break outer; }
    }
  }
  return open.size === n - mine.size;
}
for (const p of all.minesweeper) {
  ok(p.mines.length === p.mine_count && new Set(p.mines).size === p.mine_count, `minesweeper ${p.id} count`);
  ok(solvable(p.rows, p.cols, p.mines, p.start[0] * p.cols + p.start[1]), `minesweeper ${p.id} needs a guess`);
}
console.log('all puzzles ok:', Object.entries(all).map(([g, l]) => `${g} ${l.length}`).join(', '));
