/* Focus sound for the writing page.
   MUSIC: songs in content/music.  FREQUENCIES: background frequencies in content/frequencies.
   STONE_FREQS (below): a frequency for each stone.
   Each entry: { file: 'name.mp3', title: 'Shown name', note: 'optional short description' } */
window.MUSIC = [
  { file: 'moonlit-thoughts.mp3', title: 'Moonlit Thoughts', note: 'Felt piano and soft chimes, for reflective, late-night writing' },
  { file: 'morning-ritual.mp3', title: 'Morning Ritual', note: 'Soft piano and warm strings, for morning pages and gratitude' },
  { file: 'between-the-stars.mp3', title: 'Between the Stars', note: 'Slow pads and distant chimes, for wonder and imagination' },
  { file: 'flow-state.mp3', title: 'Flow State', note: 'Mellow electric piano, for focus and momentum' },
  { file: 'the-quiet-within.mp3', title: 'The Quiet Within', note: 'Deep drones and bowl tones, for stillness' },
];
window.FREQUENCIES = [
  { file: 'rooted-396hz.mp3', title: 'Rooted · 396 Hz', note: 'Grounding and release' },
  { file: 'new-beginnings-417hz.mp3', title: 'New Beginnings · 417 Hz', note: 'Change and renewal' },
  { file: 'inner-light-528hz.mp3', title: 'Inner Light · 528 Hz', note: 'Self-love and transformation' },
  { file: 'heartspace-639hz.mp3', title: 'Heartspace · 639 Hz', note: 'Connection and compassion' },
  { file: 'clarity-741hz.mp3', title: 'Clarity · 741 Hz', note: 'Creative expression and insight' },
  { file: 'higher-self-852hz.mp3', title: 'Higher Self · 852 Hz', note: 'Intuition and awareness' },
  { file: 'cosmic-connection-963hz.mp3', title: 'Cosmic Connection · 963 Hz', note: 'Unity and contemplation' },
];
// One frequency per stone. Whichever stone she's holding today shows at the top of Frequencies, in its colours.
// Made with tools/gen-freq.py. Solfeggio tones follow each stone's chakra; a few use Hans Cousto's
// "cosmic octave" tones for the planet or moon the stone is tied to.
window.STONE_FREQS = {
  'clear-quartz': { file: 'stone-clear-quartz.mp3', hz: 963, note: 'Crown, the master healer' },
  'rose-quartz': { file: 'heartspace-639hz.mp3', hz: 639, note: 'Heart, love and compassion' },
  'amethyst': { file: 'stone-amethyst.mp3', hz: 852, note: 'Third eye, a quiet mind' },
  'citrine': { file: 'stone-citrine.mp3', hz: 528, note: 'Solar plexus, sunshine and plenty' },
  'black-tourmaline': { file: 'stone-black-tourmaline.mp3', hz: 174, note: 'The deepest solfeggio tone, safety and foundation' },
  'green-aventurine': { file: 'stone-green-aventurine.mp3', hz: 183.58, note: 'Jupiter, the planet of luck' },
  'tigers-eye': { file: 'stone-tigers-eye.mp3', hz: 144.72, note: 'Mars, the planet of courage' },
  'carnelian': { file: 'stone-carnelian.mp3', hz: 417, note: 'Sacral, creativity and change' },
  'lapis-lazuli': { file: 'clarity-741hz.mp3', hz: 741, note: 'Throat, speaking your truth' },
  'moonstone': { file: 'stone-moonstone.mp3', hz: 210.42, note: 'The new moon, fresh starts' },
  'smoky-quartz': { file: 'stone-smoky-quartz.mp3', hz: 396, note: 'Root, releasing fear and letting go' },
  'hematite': { file: 'stone-hematite.mp3', hz: 136.1, note: 'The Earth tone (Om), grounding' },
  'selenite': { file: 'stone-selenite.mp3', hz: 285, note: 'Renewal, cleansing and reset' },
};
// Effects: soft sounds that play over the music (content/effects, made with tools/gen-effects.py).
// She can stack any of them; each has its own level, and one Amount slider sets how loud they all are.
// Record is a real vinyl recording (Epidemic Sound, "Vinyl Crackle 02", looped); the rest are made from scratch.
window.EFFECTS = [
  { id: 'vinyl', c: '#f0b37a', file: 'vinyl.mp3', title: 'Record', note: 'The warm crackle and hiss of a record' },
  { id: 'rain', c: '#8fb8ff', file: 'rain.mp3', title: 'Rain', note: 'Soft, steady rain' },
  { id: 'fireplace', c: '#ff9a5a', file: 'fireplace.mp3', title: 'Fireplace', note: 'A crackling wood fire' },
  { id: 'ocean', c: '#5fd4d0', file: 'ocean.mp3', title: 'Ocean', note: 'Slow waves rolling in' },
  { id: 'night', c: '#a99bff', file: 'night.mp3', title: 'Night', note: 'Warm night air and distant crickets' },
  { id: 'chimes', c: '#f6d27b', file: 'chimes.mp3', title: 'Wind chimes', note: 'Chimes far off in a light breeze' },
  { id: 'wind', c: '#9fe8c4', file: 'wind.mp3', title: 'Breeze', note: 'A soft breeze through the trees' },
  { id: 'stream', c: '#7fd8f0', file: 'stream.mp3', title: 'Stream', note: 'A little brook over stones' },
  { id: 'thunder', c: '#b6a8e8', file: 'thunder.mp3', title: 'Thunder', note: 'Gentle rain with thunder far away, and now and then a big strike',
    // now and then (every few minutes, at random) one of these real recorded strikes (Epidemic Sound) plays over the loop
    rare: { files: ['thunder-strike-1.mp3', 'thunder-strike-2.mp3', 'thunder-strike-3.mp3'], every: [100, 420] } },
  { id: 'birdsong', c: '#b8e07a', file: 'birdsong.mp3', title: 'Birdsong', note: 'A few birds in the morning' },
  { id: 'purr', c: '#f5a9c0', file: 'purr.mp3', title: 'Purring cat', note: 'A cat purring on your lap' },
  { id: 'bowl', c: '#e8c06a', file: 'bowl.mp3', title: 'Singing bowl', note: 'A bowl struck softly and left to ring' },
  { id: 'clock', c: '#d9a77a', file: 'clock.mp3', title: 'Clock', note: 'An old wooden clock on the wall' },
  { id: 'hush', c: '#c9b8a8', file: 'hush.mp3', title: 'Hush', note: 'A deep, soft hush that covers other sounds' },
];
