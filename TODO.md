# TODO

## Stone card: frequency button (paused)
noah asked: in the card that comes up from the stone badge, add a button that turns the held stone's frequency on and off. It must stay linked to Music > Frequencies (same player, so turning it on in either place shows as on in both). Also remove the "Tap the stone to hear it again" text from that card.

How to do it:
- content/js/stones.js, `paintBadge()`: in `.sb-foot`, replace the "Tap the stone…" span with a switch button `.sb-freq` showing the stone's Hz (from `window.STONE_FREQS[id]`).
- On click, call `Focus.Freqs.pick(file)` to turn it on or `Focus.Freqs.pick(null)` to turn it off, play `Sound.stepToggle('stoneFreq', on, 0.6)`, set `focusMusic`, and dispatch `sound:change` so the sound panel and the Daily Page mixer repaint.
- Keep the button's state in sync: on `sound:change` and on badge `mouseenter`, set `.on` when `Focus.Freqs.playing && Focus.Freqs.cur === file`.
- Style it in content/css/stones.css as a small pill with a sliding switch, lit in the stone's colour (`--sc`) when on.
- A tested version of all this (it passed a headless check) is in the project files at bubsy-daily/todo/stone-freq-and-chimes.patch. Apply it with `git apply`.

## Wind chimes: real recording (paused)
noah asked for a new Wind chimes effect from Epidemic Sound. The prepared file is Epidemic "Koshi Aria Chime, Free Improvisation Bell Wind Chimes": the first 100 s, looped with a 4 s equal-power crossfade, -25 LUFS, 128k MP3. It's in the project files at bubsy-daily/todo/chimes-koshi.mp3 and is also part of the patch above.
- To use it: copy it over content/effects/chimes.mp3, change the chimes note in content/music/tracks.js, and leave chimes out of the default run of tools/gen-effects.py so the synth version doesn't overwrite it.

## Before installing on noah's Mac
- Merge claude/project-thread-3gajoz (the tarot thread) and use content version 1.1.2.10 or later, or tarot will disappear. Leave that branch's decks/ folder out of content.
- Read active.json first and overlay into the active version.
