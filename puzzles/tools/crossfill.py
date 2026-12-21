"""Fills small crossword grids (4x4 and 5x5) in the shape Nook uses: every row and every column
holds exactly one entry of 3 or more letters, and black squares only sit at the ends."""
import random
from collections import defaultdict

# '.' is a letter square, '#' is black. Each shape is listed once; mirror images are added below.
SHAPES = {
    4: ["..../..../..../....", "#.../..../..../...#", "#.../..../..../....", "...#/..../..../#..."],
    5: [
        "##.../#..../...../....#/...##",
        "#..../#..../...../....#/....#",
        "##.../##.../...../...##/...##",
        "#..../...../...../...../....#",
        "#..../...../...../#..../....#",
        "..###/....#/...../#..../###..",
    ],
}


def _variants(shape):
    rows = shape.split("/")
    out = set()
    for r in (rows, rows[::-1]):
        out.add("/".join(r))
        out.add("/".join(x[::-1] for x in r))
        n = len(r)
        t = ["".join(r[i][c] for i in range(n)) for c in range(n)]
        out.add("/".join(t))
        out.add("/".join(x[::-1] for x in t))
    return out


def _ok(shape):
    rows = shape.split("/")
    n = len(rows)
    if any(len(r) != n for r in rows):
        return False
    cols = ["".join(r[c] for r in rows) for c in range(n)]
    for line in rows + cols:
        parts = [p for p in line.split("#") if p]
        if len(parts) != 1 or len(parts[0]) < 3:
            return False
    return True


def shapes(n):
    out = set()
    for s in SHAPES[n]:
        out |= _variants(s)
    return sorted(s for s in out if _ok(s))


class Filler:
    def __init__(self, words, rng):
        self.rng = rng
        self.by_len = defaultdict(list)
        self.index = defaultdict(set)
        for w in words:
            self.by_len[len(w)].append(w)
            for i, ch in enumerate(w):
                self.index[(len(w), i, ch)].add(w)
        self.uses = defaultdict(int)

    def _slots(self, shape):
        rows = shape.split("/")
        n = len(rows)
        slots = []
        for r in range(n):
            c0 = rows[r].index(".")
            L = len(rows[r].replace("#", ""))
            slots.append([(r, c) for c in range(c0, c0 + L)])
        for c in range(n):
            col = "".join(rows[r][c] for r in range(n))
            r0 = col.index(".")
            L = len(col.replace("#", ""))
            slots.append([(r, c) for r in range(r0, r0 + L)])
        return slots

    def _cands(self, slot, grid, used):
        L = len(slot)
        sets = [self.index[(L, i, grid[p])] for i, p in enumerate(slot) if p in grid]
        if not sets:
            pool = list(self.by_len[L])
        else:
            sets.sort(key=len)
            pool = [w for w in sets[0] if all(w in s for s in sets[1:])]
        return [w for w in pool if w not in used]

    def fill(self, shape, max_steps=4000):
        slots = self._slots(shape)
        grid, used, assign = {}, set(), {}
        steps = [0]

        def rec():
            steps[0] += 1
            if steps[0] > max_steps:
                return False
            open_slots = [i for i in range(len(slots)) if i not in assign]
            if not open_slots:
                return True
            best, best_c = None, None
            for i in open_slots:
                c = self._cands(slots[i], grid, used)
                if best_c is None or len(c) < len(best_c):
                    best, best_c = i, c
                    if not c:
                        return False
            # Least-used words first so the whole set stays varied; random among equals.
            self.rng.shuffle(best_c)
            best_c.sort(key=lambda w: self.uses[w])
            for w in best_c[:40]:
                placed = [p for p in slots[best] if p not in grid]
                for p, ch in zip(slots[best], w):
                    grid[p] = ch
                assign[best] = w
                used.add(w)
                if rec():
                    return True
                for p in placed:
                    del grid[p]
                del assign[best]
                used.discard(w)
            return False

        if not rec():
            return None
        n = len(shape.split("/"))
        rows = ["".join(grid.get((r, c), "#") for c in range(n)) for r in range(n)]
        across = [assign[i] for i in range(n)]
        down = [assign[n + i] for i in range(n)]
        for w in across + down:
            self.uses[w] += 1
        return rows, across, down
