#!/usr/bin/env python3
"""Builds crossword/classic/: real crosswords made by people, from Judge magazine, 1924-1930.

Source: the Every Puzzle Project's restored .xd files (https://github.com/EveryPuzzleProject/judge, xd/),
typed from archive.org's scans of Judge and checked against them. Only puzzles first published in 1930 or
earlier are used: those are in the public domain in the United States. Each puzzle keeps its title, maker,
date and scan link.

usage: classic.py <judge checkout>"""
import json
import os
import re
import sys
import unicodedata

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "crossword", "classic")
LAST_YEAR = 1930  # public domain in the US from 1 January 2026
MAX = 17          # the largest grid the Sticky draws


def plain(s):
    s = s.replace("\u2018", "'").replace("\u2019", "'").replace("\u201c", '"').replace("\u201d", '"')
    s = s.replace("\u2014", " - ").replace("\u2013", "-").replace("\u2026", "...")
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode()
    return re.sub(r"\s+", " ", s.replace("|", "/")).strip()


def read(path):
    text = open(path, encoding="utf-8").read().replace("\r", "")
    parts = re.split(r"\n\s*\n+", text.strip())
    head = {}
    for line in parts[0].split("\n"):
        if ":" in line:
            k, v = line.split(":", 1)
            head[k.strip().lower()] = v.strip()
    grid = parts[1].split("\n")
    clues = {}
    for block in parts[2:]:
        for line in block.split("\n"):
            m = re.match(r"^([AD])(\d+)\.\s*(.*?)\s*~\s*([A-Z]+)\s*$", line)
            if m:
                clues[(m.group(1), int(m.group(2)))] = (plain(m.group(3)), m.group(4))
    return head, grid, clues


def build(head, grid, clues):
    H, W = len(grid), len(grid[0]) if grid else 0
    if not (2 <= W <= MAX and 2 <= H <= MAX) or any(len(r) != W for r in grid):
        return None
    if any(ch not in "#" and not ("A" <= ch <= "Z") for r in grid for ch in r):
        return None  # rebus squares, circles or unreadable squares
    cell = lambda r, c: grid[r][c] if 0 <= r < H and 0 <= c < W else "#"
    num, n, entries = {}, 0, []
    for r in range(H):
        for c in range(W):
            if cell(r, c) == "#":
                continue
            a = cell(r, c - 1) == "#" and cell(r, c + 1) != "#"
            d = cell(r - 1, c) == "#" and cell(r + 1, c) != "#"
            if a or d:
                n += 1
                num[(r, c)] = n
                for dirn, on, dr, dc in (("across", a, 0, 1), ("down", d, 1, 0)):
                    if not on:
                        continue
                    word = ""
                    rr, cc = r, c
                    while cell(rr, cc) != "#":
                        word += cell(rr, cc)
                        rr, cc = rr + dr, cc + dc
                    got = clues.get(("A" if dirn == "across" else "D", n))
                    if not got or got[1] != word or len(got[0]) < 2:
                        return None  # every run needs its own clue, matching the grid
                    entries.append({"num": n, "dir": dirn, "row": r, "col": c, "answer": word, "clue": got[0]})
    if len(entries) != len(clues):
        return None
    entries.sort(key=lambda e: (e["dir"] != "across", e["num"]))
    title = plain(head.get("title", "Judge crossword"))
    return {"width": W, "height": H, "grid": grid, "entries": entries, "title": title,
            "author": plain(head.get("author", "")), "date": head.get("date", ""),
            "source": head.get("source", ""), "credit": "Judge magazine; restored by the Every Puzzle Project"}


def main():
    src = os.path.join(sys.argv[1], "xd")
    puzzles, skipped = [], []
    for name in sorted(os.listdir(src)):
        if not name.endswith(".xd"):
            continue
        head, grid, clues = read(os.path.join(src, name))
        year = int((head.get("date") or "9999")[:4])
        if year > LAST_YEAR:
            continue
        p = build(head, grid, clues)
        (puzzles if p else skipped).append(p or name)
    puzzles.sort(key=lambda p: p["date"])
    for i, p in enumerate(puzzles):
        p["id"] = f"crossword-C{i+1:04d}"
        p["level"] = i + 1
    for f in os.listdir(OUT):
        os.remove(os.path.join(OUT, f))
    for i in range(0, len(puzzles), 100):
        chunk = puzzles[i:i + 100]
        name = f"{i+1:04d}-{i+len(chunk):04d}.json"
        keys = ["id", "level", "title", "author", "date", "source", "credit", "width", "height", "grid", "entries"]
        with open(os.path.join(OUT, name), "w") as fh:
            json.dump({"game": "crossword", "kind": "classic", "puzzles": [{k: p[k] for k in keys} for p in chunk]},
                      fh, ensure_ascii=False, separators=(",", ":"))
    print(f"classic: {len(puzzles)} puzzles, {len(skipped)} skipped: {' '.join(skipped)}")


if __name__ == "__main__":
    main()
