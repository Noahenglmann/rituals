"""Sudoku with exactly one solution, made by removing givens from a full grid while it stays unique."""

ROWS = [[r * 9 + c for c in range(9)] for r in range(9)]
COLS = [[r * 9 + c for r in range(9)] for c in range(9)]
BOXES = [[(br * 3 + r) * 9 + bc * 3 + c for r in range(3) for c in range(3)] for br in range(3) for bc in range(3)]
PEERS = []
for i in range(81):
    r, c = divmod(i, 9)
    b = (r // 3) * 3 + c // 3
    PEERS.append(sorted(set(ROWS[r] + COLS[c] + BOXES[b]) - {i}))
ALL = 0x3FE  # bits 1..9


def _count(cells, limit, rng=None):
    """Counts solutions up to limit. cells: list of 0..9. Returns (count, first solution)."""
    cells = cells[:]
    found = [0, None]

    def rec():
        best, best_opts = -1, None
        for i in range(81):
            if cells[i]:
                continue
            used = 0
            for p in PEERS[i]:
                used |= 1 << cells[p]
            opts = ALL & ~used
            if not opts:
                return
            if best_opts is None or bin(opts).count("1") < bin(best_opts).count("1"):
                best, best_opts = i, opts
                if bin(opts).count("1") == 1:
                    break
        if best < 0:
            found[0] += 1
            if found[1] is None:
                found[1] = cells[:]
            return
        digits = [d for d in range(1, 10) if best_opts >> d & 1]
        if rng:
            rng.shuffle(digits)
        for d in digits:
            cells[best] = d
            rec()
            if found[0] >= limit:
                return
        cells[best] = 0

    rec()
    return found[0], found[1]


def generate(rng, target):
    _, full = _count([0] * 81, 1, rng)
    cells = full[:]
    order = list(range(81))
    rng.shuffle(order)
    givens = 81
    for i in order:
        if givens <= target:
            break
        keep = cells[i]
        cells[i] = 0
        if _count(cells, 2)[0] != 1:
            cells[i] = keep
        else:
            givens -= 1
    puzzle = "".join(str(d) if d else "." for d in cells)
    return puzzle, "".join(map(str, full)), givens


def grade(givens):
    if givens >= 36:
        return "easy"
    if givens >= 30:
        return "medium"
    if givens >= 27:
        return "hard"
    return "expert"
