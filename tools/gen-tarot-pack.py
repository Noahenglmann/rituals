#!/usr/bin/env python3
"""Writes decks/pack.js: what each deck is, its shape, and which cards it has.
Each deck folder holds <card>.webp (up to 1000 px) and t/<card>.webp (300 px).
Run: python3 tools/gen-tarot-pack.py <folder with decks.json and the deck folders> [more folders...] [--out DIR]
Raise "v" in decks.json when decks are added or changed, and TAROT_PACK in content/js/tarot.js with it."""
import json, os, struct, sys

def size(path):
    b = open(path, 'rb').read(40)
    kind = b[12:16]
    if kind == b'VP8 ':
        w, h = struct.unpack('<HH', b[26:30]); return w & 0x3fff, h & 0x3fff
    if kind == b'VP8L':
        n = struct.unpack('<I', b[21:25])[0]; return (n & 0x3fff) + 1, ((n >> 14) & 0x3fff) + 1
    return 1 + int.from_bytes(b[24:27], 'little'), 1 + int.from_bytes(b[27:30], 'little')

args = sys.argv[1:]
out = args[0]
if '--out' in args: i = args.index('--out'); out = args[i + 1]; del args[i:i + 2]
IDS = ['major-%02d' % n for n in range(22)] + ['%s-%02d' % (s, n) for s in ('wands', 'cups', 'swords', 'pentacles') for n in range(1, 15)]
decks, v = [], 1
for folder in args:
    info = json.load(open(os.path.join(folder, 'decks.json')))
    v = max(v, info.get('v', 1))
    for d in info['decks']:
        have = {f[:-5] for f in os.listdir(os.path.join(folder, d['id'])) if f.endswith('.webp')}
        ratios = sorted(w / h for w, h in (size(os.path.join(folder, d['id'], c + '.webp')) for c in have & set(IDS)))
        d['ar'] = round(ratios[len(ratios) // 2], 3)
        d['back'] = 'back' in have
        d['missing'] = [c for c in IDS if c not in have]
        if len(d['missing']) == 56: d['missing'] = 'minors'
        decks.append(d)
with open(os.path.join(out, 'pack.js'), 'w') as f:
    f.write('window.TAROT_PACK=' + json.dumps({'v': v, 'decks': decks}, ensure_ascii=False, indent=1) + ';\n')
print(len(decks), 'decks')
