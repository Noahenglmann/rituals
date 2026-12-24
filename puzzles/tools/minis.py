#!/usr/bin/env python3
"""Builds crossword/minis.txt: 4x4 mini crosswords in which no word is used more than twice across the set
(Noah: the 4x4 levels repeated the same words). Words and clues: tools/clues/3.txt and 4.txt (hand-written)
plus auto3.txt and auto4.txt (WordNet definitions). Same line format as crossword/levels.txt."""
import os
import random
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import crossfill  # noqa: E402

CAP = 2


def main():
    clues = {}
    for name in ("3.txt", "auto3.txt", "4.txt", "auto4.txt"):
        for line in open(os.path.join(HERE, "clues", name)):
            if "|" in line:
                w, c = line.strip().split("|", 1)
                clues.setdefault(w.strip().upper(), c.strip())
    rng = random.Random(20261224)
    f = crossfill.Filler(sorted(clues), rng)
    base = f._cands
    f._cands = lambda slot, grid, used: [w for w in base(slot, grid, used) if f.uses[w] < CAP]
    shapes = crossfill.shapes(4)
    lines, seen, fails = [], set(), 0
    while fails < 3000:
        got = f.fill(rng.choice(shapes), 8000)
        if not got or "/".join(got[0]) in seen:
            fails += 1
            continue
        rows, across, down = got
        seen.add("/".join(rows))
        ents = []
        for r, w in enumerate(across):
            ents.append(f"A {r} {len(rows[r]) - len(rows[r].lstrip('#'))} {w} {clues[w]}")
        for c, w in enumerate(down):
            col = "".join(row[c] for row in rows)
            ents.append(f"D {len(col) - len(col.lstrip('#'))} {c} {w} {clues[w]}")
        lines.append(f"4 4 {'/'.join(rows)}\t" + "|".join(ents))
    open(os.path.join(HERE, "..", "crossword", "minis.txt"), "w").write("\n".join(lines) + "\n")
    print("minis:", len(lines))


if __name__ == "__main__":
    main()
