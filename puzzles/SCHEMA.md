# Schema (version 1)

Every game has the same layout:

```
<game>/levels/0001-0100.json … 0901-1000.json   1,000 levels, 100 per file, easiest first
<game>/daily/2026-12.json …                      one puzzle per day, one file per month
<game>/levels.txt                                the levels, one per line: line N is level N
<game>/daily.txt                                 the daily puzzles, one per line, starting with the date
```

JSON files wrap a list: `{"game": "word", "kind": "levels", "puzzles": [ … ]}` (daily files add `"month"`).
Every puzzle has a stable `id` (`word-L0042` for a level, `word-2027-01-01` for a day), and `level` or `date`.
Daily puzzles from Rituals also carry `rituals_index`, their position in Rituals' own list.

## word

```json
{"id": "word-2026-12-01", "date": "2026-12-01", "answer": "LUNAR"}
```
Text: `LUNAR` (levels), `2026-12-01 LUNAR` (daily). `word/allowed.txt` lists every accepted guess; all answers are
in it. Level answers never repeat Rituals' daily words.

## crossword

```json
{"id": "crossword-2026-12-02", "date": "2026-12-02", "width": 6, "height": 7,
 "grid": ["PRICE#", "L##A#C", …],
 "entries": [{"num": 1, "dir": "across", "row": 0, "col": 0, "answer": "PRICE", "clue": "Cost"}, …]}
```
- `grid`: rows, `#` is a black square. Daily grids (from Rituals) are any shape up to 8x8; levels are 4x4 or 5x5.
- `entries`: across first, then down, each sorted by `num`, the printed number of its first square.
- Text: `width height rows/joined/by/slash`, a tab, then the entries joined by `|`, each
  `A|D row col ANSWER clue` (A = across, D = down; the clue is the rest of the entry). Daily lines start with the
  date and a tab.
- Classics (`crossword/classic/`, `crossword/classic.txt`): real crosswords made by people, from Judge magazine,
  1924-1930, public domain in the US, restored by the [Every Puzzle Project](https://github.com/EveryPuzzleProject/judge).
  Same fields as a level plus `title`, `author`, `date` (first printed), `source` (the archive.org scan) and `credit`.
  Grids are 13x13 to 17x17. A text line is a level line, a tab, then `title|author|date`.
  Built by `tools/classic.py <judge checkout>`; never edit by hand.
- Minis (`crossword/minis.txt`): 4x4 crosswords where no word appears more than twice across the set, in the
  level line format. Built by `tools/minis.py`.

## honeycomb

```json
{"id": "honeycomb-L0001", "level": 1, "center": "W", "outer": "DEIPRV", "words": ["DREW", …], "pangrams": ["PREVIEWED", …]}
```
Every word has 4+ letters, uses only the seven letters and always the centre one. A pangram uses all seven.
Text: `CENTER OUTER WORD,WORD,…`; daily lines start with the date and a space.

## sudoku

```json
{"id": "sudoku-L0001", "level": 1, "difficulty": "easy", "clues": 40, "puzzle": "53..7…", "solution": "534678…"}
```
`puzzle`: 81 characters row by row, `.` for empty; exactly one solution. Difficulty by givens: easy 36+,
medium 30-35, hard 27-29, expert 26 or fewer. Daily: Monday easiest to Sunday hardest.
Text: `puzzle solution difficulty`; daily lines start with the date and a space.

## minesweeper

```json
{"id": "minesweeper-L0001", "level": 1, "rows": 8, "cols": 8, "mine_count": 8, "start": [2, 1], "mines": [3, 17, …]}
```
`mines` are cells `row * cols + col`. Open `start` first: it is a 0, and the board then clears by logic with no
guessing. Levels grow from 8x8 to 16x16; daily boards are 10x10 with 12 (Monday) to 20 (Sunday) mines.
Text: `rows cols start_row start_col mine,mine,…`; daily lines start with the date and a space.

## Picking a puzzle

- Level N: line N of `levels.txt`, or the levels file holding N.
- Today: the entry with the local date (`YYYY-MM-DD`). After `daily.to`, wrap: entry
  `(days since daily.from) mod daily.count`. Rituals counts days the same way, so devices stay in step.
- Updates: keep `index.json`'s `version`; when the online one differs, download the files again.
