# For agents

`puzzles/` is data shared by Rituals, Nook (the Sticky) and other apps.

1. Fetch `index.json`. `games.<game>` gives the level and daily files, the plain-text files, counts and the date
   range. Read `SCHEMA.md` for fields and text layouts; do not guess them from one example.
2. Use puzzle `id`s to save progress, so two apps agree on which puzzle was played.
3. Never edit files under `puzzles/<game>/` by hand.
   - Daily Word, Crossword and Honeycomb come from Rituals: change `content/js/words.js`, `cross-data.js` or
     `hive-data.js` and the Puzzles workflow rebuilds them (or run `node puzzles/tools/export.js`).
   - Levels, and the daily Sudoku and Minesweeper, come from `tools/levels.py` and `tools/honeycomb-levels.js`.
   - Always finish with `node puzzles/tools/export.js && node puzzles/tools/check.js`, then `node tools/gen-bank.js`
     so Rituals itself (content/js/bank-*.js) shows the same levels.
4. Only add puzzles made for these apps or free to republish. Nothing copied from other apps or newspapers.
5. Bump `schema_version` only if a field changes meaning, and say so in SCHEMA.md.
