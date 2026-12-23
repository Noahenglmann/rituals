/* Soft synthesized sounds: chimes, singing bowls, card taps. No audio files needed. */
(function () {
  let ac = null, master = null;
  let on = B.Store.get('sound', true);
  let vol = B.Store.get('soundVol', 0.8);
  function ctx() {
    if (!ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      master = ac.createGain(); master.gain.value = 0.7 * vol; master.connect(ac.destination);
    }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }
  function tone(freq, { type = 'sine', dur = 0.6, vol = 0.2, attack = 0.005, delay = 0, detune = 0, force = false } = {}) {
    if (!on && !force) return;
    const a = ctx(), t = a.currentTime + delay;
    const o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.value = freq; o.detune.value = detune;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
  }
  function noise({ dur = 0.05, vol = 0.12, freq = 2500, q = 1, delay = 0, force = false } = {}) {
    if (!on && !force) return;
    const a = ctx(), t = a.currentTime + delay;
    const buf = a.createBuffer(1, Math.ceil(a.sampleRate * dur), a.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
    const s = a.createBufferSource(); s.buffer = buf;
    const f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    const g = a.createGain(); g.gain.value = vol;
    s.connect(f); f.connect(g); g.connect(master); s.start(t);
  }
  // Recorded sounds: content/sounds/<name>.mp3. Each one that exists replaces the built-in synth version.
  const BUF = {};
  const FILES = ['ui-tap', 'nav-wordle', 'nav-blackjack', 'nav-cribbage', 'nav-music', 'nav-music-close', 'nav-settings', 'stone-text-1', 'stone-text-2', 'stone-text-3', 'stone-text-4', 'stone-text-5', 'ui-soft', 'chime', 'sparkle', 'win', 'singing-bowl', 'key-1', 'key-2', 'key-3', 'key-4', 'key-5', 'pen-stroke', 'card-deal', 'card-flip', 'chip', 'peg',
    'burn', 'stone-hold', 'lighter-open', 'lighter-light', 'lighter-close', 'lighter-flick2', 'lighter-flick4', 'lighter-flick5', 'paper-magic', 'paper-rustle', 'moon-open',
    // tarot cards: recordings from Epidemic Sound; the shuffle and cut are Casino Audio by Kenney (CC0)
    'tarot-shuffle', 'tarot-cut', 'tarot-fan', 'tarot-place', 'tarot-reveal', 'tarot-complete',
    ...['turn', 'swap', 'deal'].flatMap((n) => [1, 2, 3, 4].map((i) => 'tarot-' + n + '-' + i)),
    'stone-clear-quartz', 'stone-rose-quartz', 'stone-amethyst', 'stone-citrine', 'stone-black-tourmaline', 'stone-green-aventurine',
    'stone-tigers-eye', 'stone-carnelian', 'stone-lapis-lazuli', 'stone-moonstone', 'stone-smoky-quartz', 'stone-hematite', 'stone-selenite',
    ...['clear-quartz', 'rose-quartz', 'amethyst', 'citrine', 'black-tourmaline', 'green-aventurine', 'tigers-eye', 'carnelian', 'lapis-lazuli', 'moonstone', 'smoky-quartz', 'hematite', 'selenite'].map((id) => 'stone-tone-' + id)];
  function loadSamples() {
    const a = ctx();
    FILES.forEach((f) => {
      const x = new XMLHttpRequest(); x.open('GET', 'sounds/' + f + '.mp3'); x.responseType = 'arraybuffer';
      x.onload = () => { if (x.response && x.response.byteLength) a.decodeAudioData(x.response, (b) => { BUF[f] = b; }, () => {}); };
      x.onerror = () => {}; x.send();
    });
  }
  // plays the recording if there is one; returns false so the caller can fall back to the synth
  function sample(name, { vol: v = 1, force = false } = {}) {
    const b = BUF[name]; if (!b) return false;
    if (!on && !force) return true;
    const a = ctx(), src = a.createBufferSource(), g = a.createGain();
    src.buffer = b; g.gain.value = v; src.connect(g); g.connect(master); src.start();
    return { src, g, a };
  }
  setTimeout(() => { try { loadSamples(); } catch {} }, 600);
  const TAKE = {};
  // C major pentatonic, C4 to C6
  const LEVEL = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
  const STEP = {};
  function levelNote(f, v) {
    tone(f, { dur: 0.55, vol: v, attack: 0.004 });
    tone(f * 2, { dur: 0.22, vol: v * 0.22, attack: 0.002 });
    tone(f * 5.4, { dur: 0.06, vol: v * 0.05, attack: 0.001 });   // the little tine 'tick' of a kalimba
  }
  let kNote = 3, kLast = 0;
  const PENT = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5];
  const Sound = {
    get on() { return on; },
    toggle() { on = !on; B.Store.set('sound', on); return on; },
    // volume of the app's own sounds (0..1)
    get vol() { return vol; },
    setVol(v) { vol = v; B.Store.set('soundVol', v); if (master) master.gain.value = 0.7 * v; },
    tap() { if (sample('ui-tap')) return; noise({ dur: 0.04, vol: 0.12, freq: 3200, q: 0.8 }); },
    // opening a game has its own sound: a card laid on the table, a peg pressed into the board.
    // The sound panel has a kalimba arpeggio (see panel()); settings has a soft switch (Kenney Interface Sounds, CC0).
    nav(view) {
      const f = { wordle: 'nav-wordle', blackjack: 'nav-blackjack', cribbage: 'nav-cribbage', music: 'nav-music', settings: 'nav-settings' }[view];
      if (view === 'writing') return;
      if (f && sample(f)) return;
      this.tap();
    },
    // typing in the word games: soft kalimba notes on a pentatonic scale, wandering by a step or two so it never repeats
    key() {
      kNote = Math.max(1, Math.min(5, kNote + [-2, -1, 1, 1, 2][Math.floor(Math.random() * 5)]));
      if (kNote === kLast && kNote < 5) kNote++;
      kLast = kNote;
      if (sample('key-' + kNote, { vol: 0.42 })) return; tone(PENT[kNote + 1], { dur: 0.5, vol: 0.04, type: 'triangle' });
    },
    // the stone's card fading in, line by line: soft rising glass tinks (Kenney Interface Sounds, CC0)
    glassLine(i) { sample('stone-text-' + (1 + (i % 5)), { vol: 0.55 }); },
    // the sound panel: the kalimba arpeggio, a fourth higher as it opens and at home pitch as it closes
    panel(open) { if (sample(open ? 'nav-music' : 'nav-music-close')) return; this.tap(); },
    // adjusting an effect or the Amount: a soft kalimba-like note that climbs a pentatonic scale with the
    // level, one note each time it crosses a step, so dragging feels like playing a little instrument
    stepTone(key, v) {
      const i = Math.round(Math.max(0, Math.min(1, v)) * (LEVEL.length - 1)), now = performance.now(), st = STEP[key] || (STEP[key] = { i: -1, t: 0 });
      if (i === st.i || now - st.t < 40) return;
      const up = i > st.i; st.i = i; st.t = now;
      levelNote(LEVEL[i], up ? 0.05 : 0.04);
    },
    // a tap turning an effect on (rising) or off (falling)
    stepToggle(key, on, v) {
      const i = Math.round(Math.max(0, Math.min(1, v)) * (LEVEL.length - 1));
      const a = Math.max(0, i - 2);
      (on ? [a, i] : [i, a]).forEach((k, n) => setTimeout(() => levelNote(LEVEL[k], 0.045), n * 70));
      STEP[key] = { i: on ? i : 0, t: performance.now() };
    },
    // opening Daily Writing: a pen moving across paper
    pen() { sample('pen-stroke', { vol: 0.8 }); },
    card() { if (sample('card-deal')) return; noise({ dur: 0.07, vol: 0.16, freq: 1800, q: 0.6 }); tone(180, { dur: 0.08, vol: 0.05 }); },
    // the tarot section's own sounds: 'turn' (a card turned face up), 'swap' (moving to another card or deck), 'deal',
    // 'fan', 'shuffle', 'cut', 'place', 'reveal' (a major card) and 'complete' (the whole spread is open).
    // The first three have four takes, never the same one twice in a row, each at a slightly different pitch
    tarot(name) {
      const many = name === 'turn' || name === 'swap' || name === 'deal';
      if (many) { TAKE[name] = ((TAKE[name] || 0) + 1 + Math.floor(Math.random() * 3)) % 4; name += '-' + (TAKE[name] + 1); }
      const p = sample('tarot-' + name);
      if (!p) return this.card();
      if (many && p.src) p.src.playbackRate.value = 0.95 + Math.random() * 0.09;
    },
    flip(i = 0) { if (sample('card-flip')) return; tone(PENT[i % PENT.length], { dur: 0.35, vol: 0.07, delay: 0, type: 'triangle' }); noise({ dur: 0.03, vol: 0.05, freq: 5000 }); },
    // a right letter in Daily Word: a small bell, one step higher for each spot along the row
    found(i = 0) { tone(PENT[2 + i], { dur: 0.9, vol: 0.07 }); tone(PENT[2 + i] * 2, { dur: 0.4, vol: 0.02 }); },
    peg() { if (sample('peg')) return; tone(1400, { dur: 0.09, vol: 0.06, type: 'triangle' }); noise({ dur: 0.04, vol: 0.1, freq: 900, q: 2 }); },
    chime(n = 1) { if (sample('chime')) return; for (let i = 0; i < Math.min(n, 6); i++) tone(PENT[(i * 2) % PENT.length] * 1, { dur: 1.2, vol: 0.09, delay: i * 0.07 }); },
    sparkle() { if (sample('sparkle')) return; [0, 2, 4, 5, 7].forEach((p, i) => tone(PENT[p], { dur: 1.4, vol: 0.08, delay: i * 0.08 })); },
    win() { if (sample('win')) return; [0, 2, 4, 7, 5, 7].forEach((p, i) => { tone(PENT[p], { dur: 1.6, vol: 0.1, delay: i * 0.11 }); tone(PENT[p] / 2, { dur: 1.6, vol: 0.05, delay: i * 0.11 }); }); },
    soft() { if (sample('ui-soft')) return; tone(330, { dur: 0.25, vol: 0.07, type: 'triangle' }); tone(311, { dur: 0.3, vol: 0.05, delay: 0.08, type: 'triangle' }); },
    // the burning ritual: the page turning to paper, and the lighter. These play even with game sounds off (she chose to burn).
    paperRustle() { sample('paper-rustle', { force: true, vol: 0.75 }); },
    paperMagic() { sample('paper-magic', { force: true, vol: 0.8 }); setTimeout(() => sample('paper-rustle', { force: true, vol: 0.9 }), 380); },
    lighterOpen() { if (!sample('lighter-open', { force: true })) tone(2600, { dur: 0.4, vol: 0.05, force: true }); },
    lighterFlick() { const k = ['lighter-flick2', 'lighter-flick4', 'lighter-flick5'][Math.floor(Math.random() * 3)]; if (!sample(k, { force: true, vol: 0.8 })) noise({ dur: 0.08, vol: 0.08, freq: 4000, q: 1, force: true }); },
    lighterLight() { if (!sample('lighter-light', { force: true })) noise({ dur: 0.6, vol: 0.06, freq: 500, q: 0.5, force: true }); },
    moon() { if (!sample('moon-open', { vol: 0.9 })) { [0, 4, 7].forEach((p, i) => tone(PENT[p] / 2, { dur: 3, vol: 0.04, attack: 0.6, delay: i * 0.12 })); } },
    lighterClose() { sample('lighter-close', { force: true, vol: 0.8 }); },
    // a soft fire: a breathy whoosh and a few crackles. Plays even with game sounds off (she chose to burn).
    fire(ms = 3200) {
      const h = sample('burn', { force: true });
      if (h) return h.src ? () => { try { h.g.gain.setTargetAtTime(0, h.a.currentTime, 0.4); h.src.stop(h.a.currentTime + 2); } catch {} } : null;
      noise({ dur: 1.6, vol: 0.05, freq: 380, q: 0.4, force: true });
      const n = Math.round(ms / 70);
      for (let i = 0; i < n; i++) if (Math.random() < 0.55) noise({ dur: 0.012 + Math.random() * 0.025, vol: 0.03 + Math.random() * 0.06, freq: 900 + Math.random() * 2600, q: 1.5, delay: i * 0.07 + Math.random() * 0.05, force: true });
    },
    // timer finished: a slow music-box phrase that eases in rather than starting loud
    jingle() {
      const notes = [[0, 0], [2, 0.45], [4, 0.9], [7, 1.35], [5, 2.0], [4, 2.45], [2, 2.9], [4, 3.6]];
      notes.forEach(([n, t], i) => {
        const v = 0.025 + 0.06 * Math.min(1, i / 4);
        tone(PENT[n % PENT.length], { dur: 2.6, vol: v, attack: 0.08, delay: t, type: 'sine', force: true });
        tone(PENT[n % PENT.length] * 2, { dur: 1.4, vol: v * 0.25, attack: 0.05, delay: t, force: true });
      });
      tone(PENT[0] / 2, { dur: 6, vol: 0.05, attack: 2.5, delay: 0.2, force: true });
    },
    bell() { tone(523.25, { dur: 3, vol: 0.08, force: true }); tone(784, { dur: 2.4, vol: 0.05, delay: 0.25, force: true }); tone(1046.5, { dur: 2, vol: 0.03, delay: 0.5, force: true }); },
    chip() { if (sample('chip')) return; noise({ dur: 0.05, vol: 0.1, freq: 2200, q: 1.2 }); tone(900, { dur: 0.08, vol: 0.04, type: 'triangle' }); },
    // each stone has its own sound; until the recordings arrive, a bowl tuned to the stone's chakra note
    stoneOf(id, hz) {
      if (sample('stone-' + id, { force: true })) return;
      if (sample('stone-hold', { force: true })) return;
      tone(hz, { dur: 4, vol: 0.09, attack: 0.03, force: true });
      tone(hz * 2.71, { dur: 2.6, vol: 0.03, attack: 0.03, detune: 4, force: true });
      tone(hz * 1.003, { dur: 4, vol: 0.06, attack: 0.03, force: true });
      [0, 2, 4, 7].forEach((p, i) => tone(PENT[p] * 2, { dur: 1.4, vol: 0.035, delay: 0.3 + i * 0.1, force: true }));
    },
    // tapping the stone she holds: its own short tone, or until the recording arrives, a small bowl on its chakra note
    stoneTone(id, hz) {
      if (sample('stone-tone-' + id, { force: true })) return;
      tone(hz, { dur: 3, vol: 0.08, attack: 0.01, force: true });
      tone(hz * 2.71, { dur: 1.8, vol: 0.025, attack: 0.01, detune: 4, force: true });
      tone(hz * 1.004, { dur: 3, vol: 0.05, attack: 0.01, force: true });
    },
    stone() { if (sample('stone-hold', { force: true })) return; [0, 2, 4, 7].forEach((p, i) => tone(PENT[p] * 2, { dur: 1.6, vol: 0.05, delay: 0.25 + i * 0.09, force: true })); noise({ dur: 0.9, vol: 0.04, freq: 1800, q: 0.5, force: true }); },
    bowl(f = 220) {
      if (sample('singing-bowl')) return;
      // singing bowl: a few inharmonic partials with a long, slow fade
      tone(f, { dur: 6, vol: 0.12, attack: 0.02 });
      tone(f * 2.71, { dur: 4.5, vol: 0.05, attack: 0.02, detune: 4 });
      tone(f * 5.1, { dur: 3, vol: 0.025, attack: 0.02 });
      tone(f * 1.003, { dur: 6, vol: 0.08, attack: 0.02 });
    },
  };
  window.Sound = Sound;
})();
