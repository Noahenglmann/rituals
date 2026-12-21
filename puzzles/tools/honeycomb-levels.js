// Makes the 1,000 Honeycomb levels, with the same rules as tools/gen-hive.js (Rituals' daily Honeycomb):
// seven letters, words of four letters or more, no S, every word uses the centre letter, at least one
// pangram, 18 to 55 answers. The 110 letter sets Rituals uses for its daily puzzles are left out.
//   npm install --no-save wordlist-english && node puzzles/tools/honeycomb-levels.js
const fs = require('fs');
const path = require('path');
const W = require('wordlist-english');

const OUT = path.join(__dirname, '..');
const APP = path.join(OUT, '..', 'content', 'js');
global.window = {};
require(path.join(APP, 'hive-data.js'));
const daily = new Set(window.HIVE.P.map((p) => [...(p.c + p.l)].sort().join('')));

const keys = ['english/10', 'english/20', 'english/35', 'english/american/10', 'english/american/20',
  'english/american/35', 'english/40'];
const common = new Set([...W['english/10'], ...W['english/20'], ...W['english/american/10'], ...W['english/american/20']]);
const pool = new Set();
for (const k of keys) for (const w of W[k]) if (/^[a-z]{4,}$/.test(w) && !w.includes('s')) pool.add(w);
const bad = new Set(['nigger', 'nigga', 'fuck', 'shit', 'cunt', 'dick', 'cock', 'rape', 'raped', 'rapist', 'whore',
  'slut', 'penis', 'vagina', 'fart', 'damn', 'hell', 'kill', 'killed', 'dead', 'death', 'died', 'porn', 'bitch',
  'anal', 'anus', 'tits', 'titty', 'crap', 'piss', 'retard', 'retarded', 'fag', 'faggot', 'dildo', 'boob', 'boobs',
  'nazi', 'hitler', 'bomb', 'murder', 'corpse', 'gonna', 'lemme', 'gimme', 'kilning', 'dammed', 'wanna', 'gotta']);
const words = [...pool].filter((w) => !bad.has(w));
const letters = (w) => [...new Set(w)].sort().join('');
const sets = [...new Set(words.filter((w) => new Set(w).size === 7).map(letters))].filter((s) => !daily.has(s));
let seed = 20261220;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
for (let i = sets.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [sets[i], sets[j]] = [sets[j], sets[i]]; }

const found = [];
for (const set of sets) {
  const L = new Set(set);
  const cand = words.filter((w) => [...w].every((c) => L.has(c)));
  let best = null;
  for (const center of set) {
    const ans = cand.filter((w) => w.includes(center));
    if (ans.length < 18 || ans.length > 55) continue;
    // How easy: the share of answers that are everyday words.
    const ease = ans.filter((w) => common.has(w)).length / ans.length;
    const sc = Math.abs(ans.length - 32);
    if (!best || sc < best.sc) best = { center, ans, sc, ease };
  }
  if (best) found.push({ c: best.center, l: set.replace(best.center, ''), w: best.ans.sort(), ease: best.ease });
  if (found.length >= 3000) break;
}
if (found.length < 1000) throw new Error('only ' + found.length + ' honeycombs');
// Easiest first: most everyday words, in bands of 100 so neighbouring levels still vary.
const picked = found.sort((a, b) => b.ease - a.ease).slice(0, 1000);
const levels = [];
for (let i = 0; i < 1000; i += 100) {
  const band = picked.slice(i, i + 100);
  for (let k = band.length - 1; k > 0; k--) { const j = Math.floor(rnd() * (k + 1)); [band[k], band[j]] = [band[j], band[k]]; }
  levels.push(...band);
}
fs.mkdirSync(path.join(OUT, 'honeycomb', 'levels'), { recursive: true });
for (let i = 0; i < 1000; i += 100) {
  const part = levels.slice(i, i + 100).map((p, k) => {
    const pangrams = p.w.filter((w) => new Set(w).size === 7);
    return { id: 'honeycomb-L' + String(i + k + 1).padStart(4, '0'), level: i + k + 1, center: p.c.toUpperCase(),
      outer: p.l.toUpperCase(), words: p.w.map((w) => w.toUpperCase()), pangrams: pangrams.map((w) => w.toUpperCase()) };
  });
  const name = `${String(i + 1).padStart(4, '0')}-${String(i + 100).padStart(4, '0')}.json`;
  fs.writeFileSync(path.join(OUT, 'honeycomb', 'levels', name),
    JSON.stringify({ game: 'honeycomb', kind: 'levels', puzzles: part }, null, 1) + '\n');
}
console.log('honeycomb levels: 1000 from', found.length, 'candidate sets');
