"""Makes the 1,000 levels for each game, and the daily Sudoku and Minesweeper (Rituals has none of its own).

    python puzzles/tools/levels.py

Seeded, so it gives the same puzzles every time. Slow (a few minutes) and only needed when you want new levels.
The daily Word, Crossword and Honeycomb come from Rituals itself: see export.js, which also rebuilds index.json.
Needs: pip install wordfreq nltk, and the NLTK WordNet corpus (NLTK_DATA points at it).
"""
import datetime as dt
import json
import os
import random
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.dirname(HERE)  # puzzles/
APP = os.path.join(os.path.dirname(OUT), "content", "js")
sys.path.insert(0, HERE)

import crossfill  # noqa: E402
import minesweeper  # noqa: E402
import sudoku  # noqa: E402
import words  # noqa: E402

SEED = 20261220
LEVELS = 1000
CHUNK = 100
DAILY_FROM = dt.date(2026, 12, 1)  # Rituals' own START
DAILY_TO = dt.date(2027, 12, 31)

# Word: words that are mostly names, brands or slang even though WordNet lists them.
WORD_SKIP = set(
    """
    japan china henry harry peter jimmy maria billy terry perry bobby sandy trump welsh costa chuck burke molly
    jenny homer donna kylie erica benny malik hogan weber silva tesla congo leone monte brent piper patty sonny
    lance randy sally teddy holly poppy kinda yahoo gonna wanna india swiss dutch texas paris rocky jonah chevy
    gypsy lynch calif booty sperm urine bowel fetus mafia vodka moron idiot obese drunk dying widow tumor demon
    devil satan bible psalm rabbi pagan deity curse slain fatal toxic abuse cocky dummy nanny mommy daddy
    dolly mummy kitty
    """.split()
)


def days():
    d = DAILY_FROM
    while d <= DAILY_TO:
        yield d
        d += dt.timedelta(days=1)


def write_json(path, data):
    full = os.path.join(OUT, path)
    os.makedirs(os.path.dirname(full), exist_ok=True)
    with open(full, "w") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
        f.write("\n")


def write_lines(path, lines):
    full = os.path.join(OUT, path)
    os.makedirs(os.path.dirname(full), exist_ok=True)
    with open(full, "w") as f:
        for line in lines:
            f.write(line + "\n")


def save_levels(game, levels):
    for i in range(0, len(levels), CHUNK):
        part = levels[i : i + CHUNK]
        write_json(f"{game}/levels/{part[0]['level']:04d}-{part[-1]['level']:04d}.json",
                   {"game": game, "kind": "levels", "puzzles": part})


def save_daily(game, daily):
    months = {}
    for p in daily:
        months.setdefault(p["date"][:7], []).append(p)
    for m, part in sorted(months.items()):
        write_json(f"{game}/daily/{m}.json", {"game": game, "kind": "daily", "month": m, "puzzles": part})


def rituals_answers():
    src = open(os.path.join(APP, "words.js")).read()
    return set(re.findall(r'"([A-Z]{5})"', src.split("ANSWERS:[", 1)[1].split("]", 1)[0]))


# ----------------------------------------------------------------- Word


def make_word(rng):
    skip = rituals_answers()  # those are Rituals' daily words; levels use other words
    pool = []
    for w in words.common(40000):
        if len(w) != 5 or w in WORD_SKIP or w in words.BLOCK or w.upper() in skip:
            continue
        if words.zipf(w) < 3.2 or not words.is_lemma(w) or words.inflected(w):
            continue
        pool.append(w.upper())
    ramp = []
    for i in range(0, LEVELS, 100):
        band = pool[i : i + 100]
        rng.shuffle(band)
        ramp += band
    levels = [{"id": f"word-L{i+1:04d}", "level": i + 1, "answer": w} for i, w in enumerate(ramp)]
    save_levels("word", levels)


# ----------------------------------------------------------------- Crossword


def load_clues():
    clues = {}
    for n in ("3", "4", "5"):
        for line in open(os.path.join(HERE, "clues", n + ".txt")):
            line = line.strip()
            if "|" in line:
                w, c = line.split("|", 1)
                clues[w.strip().upper()] = c.strip()
    return clues


def entries(rows, words_at):
    """Numbered entries for a grid. words_at: list of (dir, row, col, answer, clue)."""
    starts = sorted({(r, c) for _, r, c, _, _ in words_at})
    num = {rc: i + 1 for i, rc in enumerate(starts)}
    out = [{"num": num[(r, c)], "dir": d, "row": r, "col": c, "answer": a, "clue": q} for d, r, c, a, q in words_at]
    out.sort(key=lambda e: (e["dir"] != "across", e["num"]))
    return out


def make_crossword(rng):
    clues = load_clues()
    filler = crossfill.Filler(sorted(clues), rng)
    shapes4 = crossfill.shapes(4)
    shapes5 = [s for s in crossfill.shapes(5) if s.count("#") >= 6]
    seen = set()

    def one(size):
        for _ in range(200):
            got = filler.fill(rng.choice(shapes4 if size == 4 else shapes5), 3000)
            if not got:
                continue
            rows, across, down = got
            if "/".join(rows) in seen:
                continue
            seen.add("/".join(rows))
            at = []
            for r, w in enumerate(across):
                at.append(("across", r, len(rows[r]) - len(rows[r].lstrip("#")), w, clues[w]))
            for c, w in enumerate(down):
                col = "".join(row[c] for row in rows)
                at.append(("down", len(col) - len(col.lstrip("#")), c, w, clues[w]))
            return {"width": size, "height": size, "grid": rows, "entries": entries(rows, at)}
        raise SystemExit("crossword: could not fill a grid")

    levels = []
    for i in range(LEVELS):
        p5 = 0 if i < 200 else min(0.85, 0.3 + (i - 200) / 1000)
        levels.append({"id": f"crossword-L{i+1:04d}", "level": i + 1, **one(5 if rng.random() < p5 else 4)})
    save_levels("crossword", levels)


# ----------------------------------------------------------------- Sudoku


def make_sudoku(rng):
    def one(target):
        grid, sol, givens = sudoku.generate(rng, target)
        return {"difficulty": sudoku.grade(givens), "clues": givens, "puzzle": grid, "solution": sol}

    levels = []
    for i in range(LEVELS):
        levels.append({"id": f"sudoku-L{i+1:04d}", "level": i + 1, **one(round(40 - 16 * i / (LEVELS - 1)))})
    week = {0: 38, 1: 35, 2: 33, 3: 31, 4: 29, 5: 27, 6: 25}
    save_levels("sudoku", levels)
    save_daily("sudoku", [{"id": f"sudoku-{d}", "date": d.isoformat(), **one(week[d.weekday()])} for d in days()])


# ----------------------------------------------------------------- Minesweeper


def mine_size(i):
    if i < 100:
        return 8, 8, 8 + i * 3 // 100
    if i < 300:
        return 9, 9, 10 + (i - 100) * 5 // 200
    if i < 600:
        return 12, 12, 20 + (i - 300) * 9 // 300
    if i < 850:
        return 14, 14, 30 + (i - 600) * 11 // 250
    return 16, 16, 40 + (i - 850) * 11 // 150


def make_minesweeper(rng):
    def one(rows, cols, count):
        b = minesweeper.generate(rng, rows, cols, count)
        return {"rows": rows, "cols": cols, "mine_count": count, "start": b["start"], "mines": b["mines"]}

    save_levels("minesweeper", [{"id": f"minesweeper-L{i+1:04d}", "level": i + 1, **one(*mine_size(i))}
                                for i in range(LEVELS)])
    week = {0: 12, 1: 13, 2: 14, 3: 15, 4: 16, 5: 18, 6: 20}
    save_daily("minesweeper", [{"id": f"minesweeper-{d}", "date": d.isoformat(), **one(10, 10, week[d.weekday()])}
                               for d in days()])


def main():
    rng = random.Random(SEED)
    for name, fn in (("word", make_word), ("crossword", make_crossword), ("minesweeper", make_minesweeper),
                     ("sudoku", make_sudoku)):
        fn(random.Random(rng.random()))
        print(name, "done", file=sys.stderr, flush=True)
    print("now run: node puzzles/tools/export.js", file=sys.stderr)


if __name__ == "__main__":
    main()
