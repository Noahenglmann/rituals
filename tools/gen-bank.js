// Turns the shared puzzle bank (puzzles/) into the files Rituals loads: content/js/bank-*.js.
//   node tools/gen-bank.js
// The daily Word, Crossword and Honeycomb stay in words.js, cross-data.js and hive-data.js (the bank's daily
// files are exported from those). Everything else comes from the bank: 1,000 levels of each game, plus the
// daily Sudoku and Minesweeper. Run it after the bank changes; the Puzzles workflow runs it too.
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const BANK = path.join(ROOT, 'puzzles');
const OUT = path.join(ROOT, 'content', 'js');
const lines = (rel) => fs.readFileSync(path.join(BANK, rel), 'utf8').split('\n').filter(Boolean);
const index = JSON.parse(fs.readFileSync(path.join(BANK, 'index.json'), 'utf8'));
function write(file, about, name, data) {
  const body = `/* ${about} Made by tools/gen-bank.js from puzzles/ (bank ${index.version}); do not edit. */\n` +
    `window.BANK=window.BANK||{};BANK.${name}=${JSON.stringify(data)};\n`;
  fs.writeFileSync(path.join(OUT, file), body);
  console.log(file, (body.length / 1024).toFixed(0) + ' KB');
}
// daily lines start with the date; keep them in date order with no gaps, so entry i is day (from + i)
function daily(game) {
  const ls = lines(`${game}/daily.txt`).sort();
  const from = ls[0].slice(0, 10);
  const day = (s) => Date.parse(s + 'T00:00:00Z') / 86400000;
  ls.forEach((l, i) => { if (day(l.slice(0, 10)) - day(from) !== i) throw new Error(`${game} daily has a gap at ${l.slice(0, 10)}`); });
  return { from, rows: ls.map((l) => l.slice(11)) };
}

// ---- word: level answers, and every guess the bank accepts
const wordLv = lines('word/levels.txt');
if (wordLv.length !== 1000 || wordLv.some((w) => !/^[A-Z]{5}$/.test(w))) throw new Error('word levels');
write('bank-word.js', 'Word Levels: 1,000 answers, then every accepted guess, five letters each.', 'word',
  { levels: wordLv.join(''), allowed: lines('word/allowed.txt').join('') });

// ---- crossword: the same shape as cross-data.js (g = rows with "." for a block, w = {w, q, r, x, d})
function cross(line) {
  const [head, ents] = line.split('\t');
  const [, , rows] = head.split(' ');
  const g = rows.split('/').map((r) => r.replace(/#/g, '.'));
  const w = ents.split('|').map((e) => {
    const m = /^([AD]) (\d+) (\d+) ([A-Z]+) (.+)$/.exec(e);
    if (!m) throw new Error('crossword entry ' + e);
    return { w: m[4], q: m[5], r: +m[2], x: +m[3], d: m[1] };
  });
  return { g, w };
}
write('bank-cross.js', 'Crossword Levels: 1,000 minis (4x4 and 5x5), easiest first.', 'cross',
  { levels: lines('crossword/levels.txt').map(cross) });

// ---- honeycomb: the same shape as hive-data.js (c = centre, l = outer letters, w = words), lower case
function hive(line) {
  const [c, l, w] = line.split(' ');
  return { c: c.toLowerCase(), l: l.toLowerCase(), w: w.toLowerCase().split(',') };
}
write('bank-hive.js', 'Honeycomb Levels: 1,000 sets of seven letters, easiest first.', 'hive',
  { levels: lines('honeycomb/levels.txt').map(hive) });

// ---- sudoku: [puzzle, solution, difficulty], 81 characters row by row, "." for empty
const sud = (l) => { const [p, s, d] = l.split(' '); return [p, s, d]; };
const sd = daily('sudoku');
write('bank-sudoku.js', 'Sudoku: a puzzle a day (Monday easiest, Sunday hardest) and 1,000 levels.', 'sudoku',
  { from: sd.from, daily: sd.rows.map(sud), levels: lines('sudoku/levels.txt').map(sud) });

// ---- minesweeper: [rows, cols, startRow, startCol, [mine cells, row * cols + col]]
const mine = (l) => { const [r, c, sr, sc, m] = l.split(' '); return [+r, +c, +sr, +sc, m.split(',').map(Number)]; };
const md = daily('minesweeper');
write('bank-mines.js', 'Minesweeper: a board a day and 1,000 levels, all solvable without guessing.', 'mines',
  { from: md.from, daily: md.rows.map(mine), levels: lines('minesweeper/levels.txt').map(mine) });
