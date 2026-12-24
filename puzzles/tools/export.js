// Rebuilds the shared puzzle files from Rituals itself, then the plain-text copies and index.json.
//   node puzzles/tools/export.js
// Runs by itself on GitHub (.github/workflows/puzzles.yml) whenever content/js/words.js, cross-data.js or
// hive-data.js change, so the Sticky and any other app always get what Rituals shows. No packages needed.
'use strict';
const fs = require('fs');
const path = require('path');

const OUT = path.join(__dirname, '..');
const APP = path.join(OUT, '..', 'content', 'js');
const BASE_URL = 'https://raw.githubusercontent.com/Noahenglmann/rituals/main/puzzles/';

function load(file, name) {
  const sandbox = {};
  new Function('window', fs.readFileSync(path.join(APP, file), 'utf8'))(sandbox);
  return sandbox[name];
}
const WORDS = load('words.js', 'WORDS');
const CROSS = load('cross-data.js', 'CROSS');
const HIVE = load('hive-data.js', 'HIVE');

// ---- dates, counted the way Rituals counts them (core.js Dates.diff on local calendar days)
const iso = (d) => d.toISOString().slice(0, 10);
const day = (s) => new Date(s + 'T00:00:00Z');
const diff = (a, b) => Math.round((day(a) - day(b)) / 86400000);
const start = [WORDS.START, CROSS.START, HIVE.START].sort()[0];
const to = `${new Date().getUTCFullYear() + 1}-12-31`;
const dates = [];
for (let d = day(start); iso(d) <= to; d = new Date(d.getTime() + 86400000)) dates.push(iso(d));
const pick = (list, from, date) => { const n = list.length; const i = diff(date, from); return list[((i % n) + n) % n]; };
const indexOf = (list, from, date) => { const n = list.length; const i = diff(date, from); return ((i % n) + n) % n; };

function writeJson(rel, data) {
  fs.mkdirSync(path.dirname(path.join(OUT, rel)), { recursive: true });
  fs.writeFileSync(path.join(OUT, rel), JSON.stringify(data, null, 1) + '\n');
}
function saveDaily(game, list) {
  const dir = path.join(OUT, game, 'daily');
  fs.rmSync(dir, { recursive: true, force: true });
  const months = {};
  for (const p of list) (months[p.date.slice(0, 7)] = months[p.date.slice(0, 7)] || []).push(p);
  for (const m of Object.keys(months).sort()) writeJson(`${game}/daily/${m}.json`, { game, kind: 'daily', month: m, puzzles: months[m] });
}
function readAll(game, kind) {
  const dir = path.join(OUT, game, kind);
  if (!fs.existsSync(dir)) return { files: [], puzzles: [] };
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
  return { files: files.map((f) => `${game}/${kind}/${f}`), puzzles: files.flatMap((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')).puzzles) };
}

// ---- crossword: Rituals' grids use "." for a black square and {w, q, r, x, d: "A"|"D"} for words
function numbered(grid, at) {
  const starts = [...new Set(at.map((e) => e.row * 100 + e.col))].sort((a, b) => a - b);
  const num = new Map(starts.map((k, i) => [k, i + 1]));
  return at.map((e) => ({ num: num.get(e.row * 100 + e.col), ...e }))
    .sort((a, b) => (a.dir === b.dir ? a.num - b.num : a.dir === 'across' ? -1 : 1));
}
function fromRituals(p) {
  const grid = p.g.map((r) => r.replace(/\./g, '#'));
  const at = p.w.map((w) => ({ dir: w.d === 'A' ? 'across' : 'down', row: w.r, col: w.x, answer: w.w, clue: w.q }));
  return { width: grid[0].length, height: grid.length, grid, entries: numbered(grid, at) };
}

// ---- daily puzzles: exactly what Rituals shows on each date
saveDaily('word', dates.map((date) => ({ id: `word-${date}`, date, answer: pick(WORDS.ANSWERS, WORDS.START, date),
  rituals_index: indexOf(WORDS.ANSWERS, WORDS.START, date) })));
saveDaily('crossword', dates.map((date) => ({ id: `crossword-${date}`, date, ...fromRituals(pick(CROSS.P, CROSS.START, date)),
  rituals_index: indexOf(CROSS.P, CROSS.START, date) })));
saveDaily('honeycomb', dates.map((date) => {
  const p = pick(HIVE.P, HIVE.START, date);
  return { id: `honeycomb-${date}`, date, center: p.c.toUpperCase(), outer: p.l.toUpperCase(),
    words: p.w.map((w) => w.toUpperCase()), pangrams: p.w.filter((w) => new Set(w).size === 7).map((w) => w.toUpperCase()),
    rituals_index: indexOf(HIVE.P, HIVE.START, date) };
}));

// ---- word: every accepted guess (Rituals' list plus the level answers)
const allowed = new Set(WORDS.ANSWERS);
for (let i = 0; i < WORDS.VALID.length; i += 5) allowed.add(WORDS.VALID.slice(i, i + 5));
for (const p of readAll('word', 'levels').puzzles) allowed.add(p.answer);
fs.writeFileSync(path.join(OUT, 'word', 'allowed.txt'), [...allowed].sort().join('\n') + '\n');

// ---- plain-text copies for small devices: line N of levels.txt is level N
const TEXT = {
  word: (p) => p.answer,
  crossword: (p) => `${p.width} ${p.height} ${p.grid.join('/')}\t` +
    p.entries.map((e) => `${e.dir === 'across' ? 'A' : 'D'} ${e.row} ${e.col} ${e.answer} ${e.clue.replace(/[|\t\n]/g, ' ')}`).join('|'),
  honeycomb: (p) => `${p.center} ${p.outer} ${p.words.join(',')}`,
  sudoku: (p) => `${p.puzzle} ${p.solution} ${p.difficulty}`,
  minesweeper: (p) => `${p.rows} ${p.cols} ${p.start[0]} ${p.start[1]} ${p.mines.join(',')}`,
};
const sep = { crossword: '\t' };
const ABOUT = {
  word: ['Word', 'Guess the five-letter word in six tries. Daily = Rituals\' Word. Nook calls it Five.'],
  crossword: ['Crossword', 'Daily = Rituals\' mini crossword (up to 8x8, any shape). Levels are 4x4 and 5x5.'],
  honeycomb: ['Honeycomb', 'Make words of 4+ letters from seven letters; every word uses the centre letter.'],
  sudoku: ['Sudoku', 'Classic 9x9 with one solution. Daily gets harder through the week.'],
  minesweeper: ['Minesweeper', 'Clear the board from the start cell without guessing.'],
};

const games = {};
for (const game of Object.keys(TEXT)) {
  const levels = readAll(game, 'levels');
  const daily = readAll(game, 'daily');
  const line = TEXT[game];
  fs.writeFileSync(path.join(OUT, game, 'levels.txt'), levels.puzzles.map(line).join('\n') + '\n');
  fs.writeFileSync(path.join(OUT, game, 'daily.txt'), daily.puzzles.map((p) => p.date + (sep[game] || ' ') + line(p)).join('\n') + '\n');
  const d = daily.puzzles;
  games[game] = {
    title: ABOUT[game][0], about: ABOUT[game][1],
    levels: { count: levels.puzzles.length, per_file: 100, files: levels.files, text: `${game}/levels.txt` },
    daily: { from: d[0].date, to: d[d.length - 1].date, count: d.length, files: daily.files, text: `${game}/daily.txt`,
      source: ['word', 'crossword', 'honeycomb'].includes(game) ? 'rituals' : 'generated' },
  };
}
// Crossword classics: real crosswords made by people (tools/classic.py builds crossword/classic/). Kept apart from
// the levels, so Rituals' own level bank (tools/gen-bank.js) is unchanged.
let classicText = '';
if (fs.existsSync(path.join(OUT, 'crossword', 'classic'))) {
  const classic = readAll('crossword', 'classic');
  classicText = classic.puzzles.map((p) => TEXT.crossword(p) + '\t' +
    [p.title, p.author, p.date].map((v) => String(v || '').replace(/[\t|]/g, ' ')).join('|')).join('\n') + '\n';
  fs.writeFileSync(path.join(OUT, 'crossword', 'classic.txt'), classicText);
  games.crossword.classic = { count: classic.puzzles.length, per_file: 100, files: classic.files, text: 'crossword/classic.txt',
    about: 'Real crosswords made by people: Judge magazine, 1924-1930 (public domain in the US), restored by the Every Puzzle Project. Up to 17x17.',
    line: 'Like a level line, then a tab and "title|author|date".' };
}
games.word.allowed = { file: 'word/allowed.txt', count: allowed.size };
games.word.rituals = { file: 'content/js/words.js', start: WORDS.START, answers: WORDS.ANSWERS.length };
games.crossword.rituals = { file: 'content/js/cross-data.js', start: CROSS.START, puzzles: CROSS.P.length };
games.honeycomb.rituals = { file: 'content/js/hive-data.js', start: HIVE.START, puzzles: HIVE.P.length };

writeJson('index.json', {
  name: 'Rituals and Nook puzzles',
  about: 'Every puzzle from Noah\'s apps in one place: Rituals (Mac), Nook (the Sticky) and any other app. Read SCHEMA.md.',
  schema_version: 1,
  base_url: BASE_URL,
  how_to_pick: {
    level: 'Level N is line N of <game>/levels.txt, or entry N of the levels files (100 per file).',
    daily: 'Use the local date: <game>/daily/YYYY-MM.json, the entry with that date, or the daily.txt line starting with it.',
    after_the_last_day: 'Wrap: entry (days since daily.from) mod daily.count. Rituals itself wraps its lists the same way.',
    check_for_changes: 'Compare index.json "version" with the one you saved; download again when it changes.',
  },
  version: require('crypto').createHash('sha1').update(JSON.stringify(games) +
    Object.keys(TEXT).map((g) => fs.readFileSync(path.join(OUT, g, 'daily.txt'), 'utf8') + fs.readFileSync(path.join(OUT, g, 'levels.txt'), 'utf8')).join('') + classicText).digest('hex').slice(0, 12),
  games,
});
console.log('exported', Object.entries(games).map(([g, e]) => `${g} ${e.levels.count}+${e.daily.count}`).join(', '));
