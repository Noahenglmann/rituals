"""Minesweeper boards that a player can clear by logic alone after opening the start cell."""


def _neighbours(rows, cols):
    nb = []
    for i in range(rows * cols):
        r, c = divmod(i, cols)
        nb.append([rr * cols + cc for rr in range(r - 1, r + 2) for cc in range(c - 1, c + 2)
                   if (rr, cc) != (r, c) and 0 <= rr < rows and 0 <= cc < cols])
    return nb


def solvable(rows, cols, mines, start):
    """True when simple deductions (single cells and pairs of cells) clear the board from start."""
    n = rows * cols
    nb = _neighbours(rows, cols)
    mine = [False] * n
    for m in mines:
        mine[m] = True
    num = [sum(mine[j] for j in nb[i]) for i in range(n)]
    opened, flagged = set(), set()

    def open_cell(i):
        stack = [i]
        while stack:
            k = stack.pop()
            if k in opened:
                continue
            opened.add(k)
            if num[k] == 0:
                stack.extend(j for j in nb[k] if j not in opened)

    open_cell(start)
    safe_total = n - len(mines)
    progress = True
    while progress and len(opened) < safe_total:
        progress = False
        frontier = []
        for i in list(opened):
            if num[i] == 0:
                continue
            unknown = [j for j in nb[i] if j not in opened and j not in flagged]
            if not unknown:
                continue
            left = num[i] - sum(1 for j in nb[i] if j in flagged)
            if left == 0:
                for j in unknown:
                    open_cell(j)
                progress = True
            elif left == len(unknown):
                flagged.update(unknown)
                progress = True
            else:
                frontier.append((frozenset(unknown), left))
        if progress:
            continue
        # Pairs: if A's unknowns sit inside B's, the difference holds B-A mines.
        for a, la in frontier:
            for b, lb in frontier:
                if a is b or not a < b:
                    continue
                diff = b - a
                if lb - la == 0:
                    for j in diff:
                        open_cell(j)
                    progress = True
                elif lb - la == len(diff):
                    flagged.update(diff)
                    progress = True
            if progress:
                break
    return len(opened) == safe_total


def generate(rng, rows, cols, count, tries=5000):
    n = rows * cols
    nb = _neighbours(rows, cols)
    for _ in range(tries):
        start = rng.randrange(n)
        banned = set(nb[start]) | {start}
        cells = [i for i in range(n) if i not in banned]
        mines = sorted(rng.sample(cells, count))
        if solvable(rows, cols, mines, start):
            return {"start": list(divmod(start, cols)), "mines": mines}
    raise RuntimeError(f"no solvable {rows}x{cols} board with {count} mines")
