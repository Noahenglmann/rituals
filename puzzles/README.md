# Puzzles

Every puzzle from Noah's apps in one place, so they all show the same puzzles: **Rituals** (this Mac app),
**Nook** (the reTerminal "Sticky") and any other app pointed here.

| Game | Daily puzzle | Levels |
|---|---|---|
| Word (Nook: Five) | Rituals' Word of the day | 1,000 |
| Crossword | Rituals' mini crossword of the day | 1,000 (4x4 and 5x5) |
| Honeycomb | Rituals' Honeycomb of the day | 1,000 |
| Sudoku | one a day, harder through the week | 1,000 |
| Minesweeper | one a day, no guessing needed | 1,000 |

Daily puzzles run from 1 Dec 2026 (Rituals' first day) to the end of next year. Levels start easy and get harder.

## Reading it

Start at [`index.json`](index.json): every game, every file, counts, the date range and a `version` that changes
whenever any puzzle changes. [`SCHEMA.md`](SCHEMA.md) explains every field and the plain-text lines.
Agents: read [`AGENTS.md`](AGENTS.md).

```
https://raw.githubusercontent.com/Noahenglmann/rituals/main/puzzles/index.json
https://raw.githubusercontent.com/Noahenglmann/rituals/main/puzzles/word/daily.txt
```

## Staying in step with Rituals

Rituals keeps its daily puzzles in `content/js/words.js`, `cross-data.js` and `hive-data.js`. When any of them
changes on `main`, the [Puzzles workflow](../.github/workflows/puzzles.yml) runs `tools/export.js`, checks every
puzzle with `tools/check.js` and commits the new files here. Devices compare `index.json`'s `version` with the one
they have and download again when it changes.

## Making new levels

The levels are made once by `tools/levels.py` (Word, Crossword, Sudoku, Minesweeper) and
`tools/honeycomb-levels.js`, then `tools/export.js` rebuilds the text files and the index. All are seeded, so they
give the same puzzles every time. Crossword level clues are hand-written in `tools/clues/`.

```
pip install wordfreq nltk && python -c "import nltk; nltk.download('wordnet')"
python puzzles/tools/levels.py
npm install --no-save wordlist-english && node puzzles/tools/honeycomb-levels.js
node puzzles/tools/export.js && node puzzles/tools/check.js
```

The puzzles and clues are original. `word/allowed.txt` includes words from wordfreq (CC BY-SA 4.0).
