/* Soft synthesized sounds: chimes, singing bowls, card taps. No audio files needed. */
(function () {
  let ac = null, master = null, typeBus = null, bus = null;
  let on = B.Store.get('sound', true);
  let vol = B.Store.get('soundVol', 0.8), typeVol = B.Store.get('typeVol', 0.8), typeOn = B.Store.get('writeSounds', true);
  function ctx() {
    if (!ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      master = ac.createGain(); master.gain.value = 0.7 * vol; master.connect(ac.destination);
      typeBus = ac.createGain(); typeBus.gain.value = 0.7 * typeVol; typeBus.connect(ac.destination);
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
    o.connect(g); g.connect(bus || master); o.start(t); o.stop(t + dur + 0.05);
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
    s.connect(f); f.connect(g); g.connect(bus || master); s.start(t);
  }
  // Recorded sounds: content/sounds/<name>.mp3. Each one that exists replaces the built-in synth version.
  const BUF = {};
  const FILES = ['ui-tap', 'ui-soft', 'chime', 'sparkle', 'win', 'singing-bowl', 'key-tap', 'card-deal', 'card-flip', 'chip', 'peg',
    'type-key-1', 'type-key-2', 'type-key-3', 'type-space', 'type-enter', 'type-backspace', 'burn', 'stone-hold',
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
    src.buffer = b; g.gain.value = v; src.connect(g); g.connect(bus || master); src.start();
    return true;
  }
  setTimeout(() => { try { loadSamples(); } catch {} }, 600);
  const PENT = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5];
  const Sound = {
    get on() { return on; },
    toggle() { on = !on; B.Store.set('sound', on); return on; },
    // volume of the app's own sounds, and of the typewriter keys on the writing page (0..1)
    get vol() { return vol; },
    setVol(v) { vol = v; B.Store.set('soundVol', v); if (master) { master.gain.value = 0.7 * v; typeBus.gain.value = typeVol / Math.max(0.05, v); } },
    get typeOn() { return typeOn; },
    setTypeOn(b) { typeOn = !!b; B.Store.set('writeSounds', typeOn); document.dispatchEvent(new Event('sound:change')); },
    get typeVol() { return typeVol; },
    setTypeVol(v) { typeVol = v; B.Store.set('typeVol', v); if (typeBus) typeBus.gain.value = 0.7 * v; },
    tap() { if (sample('ui-tap')) return; noise({ dur: 0.04, vol: 0.12, freq: 3200, q: 0.8 }); },
    key() { if (sample('key-tap')) return; noise({ dur: 0.03, vol: 0.06, freq: 4200, q: 1.2 }); },
    card() { if (sample('card-deal')) return; noise({ dur: 0.07, vol: 0.16, freq: 1800, q: 0.6 }); tone(180, { dur: 0.08, vol: 0.05 }); },
    flip(i = 0) { if (sample('card-flip')) return; tone(PENT[i % PENT.length], { dur: 0.35, vol: 0.07, delay: 0, type: 'triangle' }); noise({ dur: 0.03, vol: 0.05, freq: 5000 }); },
    peg() { if (sample('peg')) return; tone(1400, { dur: 0.09, vol: 0.06, type: 'triangle' }); noise({ dur: 0.04, vol: 0.1, freq: 900, q: 2 }); },
    chime(n = 1) { if (sample('chime')) return; for (let i = 0; i < Math.min(n, 6); i++) tone(PENT[(i * 2) % PENT.length] * 1, { dur: 1.2, vol: 0.09, delay: i * 0.07 }); },
    sparkle() { if (sample('sparkle')) return; [0, 2, 4, 5, 7].forEach((p, i) => tone(PENT[p], { dur: 1.4, vol: 0.08, delay: i * 0.08 })); },
    win() { if (sample('win')) return; [0, 2, 4, 7, 5, 7].forEach((p, i) => { tone(PENT[p], { dur: 1.6, vol: 0.1, delay: i * 0.11 }); tone(PENT[p] / 2, { dur: 1.6, vol: 0.05, delay: i * 0.11 }); }); },
    soft() { if (sample('ui-soft')) return; tone(330, { dur: 0.25, vol: 0.07, type: 'triangle' }); tone(311, { dur: 0.3, vol: 0.05, delay: 0.08, type: 'triangle' }); },
    // soft typewriter keys for the writing page. These have their own switch there,
    // so they play even when the game sounds are off.
    typeKey(kind = 'key') { ctx(); bus = typeBus; try { this._typeKey(kind); } finally { bus = null; } },
    _typeKey(kind) {
      const f = true, r = Math.random();
      const file = kind === 'space' ? 'type-space' : kind === 'enter' ? 'type-enter' : kind === 'back' ? 'type-backspace' : 'type-key-' + (1 + Math.floor(r * 3));
      if (sample(file, { force: true, vol: 0.8 }) || (kind === 'key' && sample('type-key-1', { force: true, vol: 0.8 }))) return;
      if (kind === 'space') { noise({ dur: 0.06, vol: 0.07, freq: 900 + r * 200, q: 0.9, force: f }); tone(140, { dur: 0.05, vol: 0.03, force: f }); }
      else if (kind === 'enter') { noise({ dur: 0.09, vol: 0.08, freq: 700, q: 0.7, force: f }); tone(1568, { dur: 0.9, vol: 0.018, delay: 0.05, force: f }); tone(2093, { dur: 0.7, vol: 0.01, delay: 0.05, force: f }); }
      else if (kind === 'back') { noise({ dur: 0.035, vol: 0.05, freq: 1500, q: 1.4, force: f }); }
      else { noise({ dur: 0.028, vol: 0.055, freq: 2400 + r * 1400, q: 1.1, force: f }); tone(190 + r * 40, { dur: 0.035, vol: 0.022, force: f }); }
    },
    // a soft fire: a breathy whoosh and a few crackles. Plays even with game sounds off (she chose to burn).
    fire(ms = 3200) {
      if (sample('burn', { force: true })) return;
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
