/* Colour schemes: a few that work, picked in Settings. Each one swaps the app's accent colours, panels, aurora and
   night sky together. The first is the look the app was made with (its colours live in app.css). */
(function () {
  const { Store } = B;
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  // mint/mint2: main accent and its light; sky: the other end of button gradients; sea, teal: in between;
  // on: ink on bright buttons; panels: glass surfaces; au: aurora; night/day: [bottom, middle, top] of the sky
  const LIST = [
    { id: 'sea', name: 'Sea glass', c: { mint: '#8ff0c8', mint2: '#c6fbe4', sky: '#6fb4ff' }, night: ['#041019', '#0a2236', '#0d3a44'], day: ['#082232', '#0f3f55', '#1b6878'] },
    { id: 'lagoon', name: 'Lagoon', c: { mint: '#86d3ff', mint2: '#cdeeff', sky: '#7f9bff', sea: '#5bb8f0', teal: '#9ad8f5', lav: '#a5b8ff', lav2: '#d3dcff', on: '#071d3a', panel: '#0a2444', panel1: '#264c80', panel2: '#0a1f3c', panel3: '#0e2c52', au1: '#2f8fe0', au2: '#4a5cff', au3: '#2bb4e0' }, night: ['#040c1c', '#0a1c40', '#103462'], day: ['#0a2242', '#123e6e', '#1f6296'] },
    { id: 'forest', name: 'Forest', c: { mint: '#a6e88f', mint2: '#dcf8cd', sky: '#4fc79a', sea: '#74cf8b', teal: '#a4dfb4', lav: '#9fdcc0', lav2: '#d0f2e0', on: '#0d2a16', panel: '#0c2d20', panel1: '#2a5a42', panel2: '#0a251b', panel3: '#103526', au1: '#4fae3f', au2: '#1f9f7a', au3: '#8fbf3a' }, night: ['#04110c', '#0a261c', '#14402c'], day: ['#0a281c', '#144a34', '#24704c'] },
    { id: 'amethyst', name: 'Amethyst', c: { mint: '#ccb0ff', mint2: '#eadfff', sky: '#8fa4ff', sea: '#b08cf0', teal: '#cdbcf5', lav: '#a8b8ff', lav2: '#d9e0ff', on: '#22123f', panel: '#241a44', panel1: '#4c3d80', panel2: '#1d1539', panel3: '#2c2152', au1: '#8a4fe0', au2: '#4f63ff', au3: '#b04fd0' }, night: ['#0b0819', '#1b1438', '#2f2360'], day: ['#1c1640', '#33296a', '#514394'] },
    { id: 'rose', name: 'Rose quartz', c: { mint: '#ffb5cb', mint2: '#ffe0ea', sky: '#e39cf0', sea: '#f090b0', teal: '#f5bfd0', lav: '#e6b4f5', lav2: '#f5dcfb', rose: '#ffb48f', on: '#3d1128', panel: '#3a1a33', panel1: '#78415f', panel2: '#30152b', panel3: '#46203c', au1: '#d04f80', au2: '#9a4fd8', au3: '#e07a90' }, night: ['#140711', '#2e1229', '#4c2140'], day: ['#331730', '#5a2b4c', '#864468'] },
  ];
  const VARS = ['mint', 'mint2', 'sky', 'sea', 'teal', 'lav', 'lav2', 'rose', 'on', 'au1', 'au2', 'au3'], RGB = ['mint', 'mint2', 'sky', 'sea'], PANELS = ['panel', 'panel1', 'panel2', 'panel3'];
  const get = () => LIST.find((t) => t.id === Store.get('scheme', 'sea')) || LIST[0];
  function apply() {
    const t = get(), st = document.documentElement.style, plain = t === LIST[0];
    const put = (k, v) => (plain || !v ? st.removeProperty(k) : st.setProperty(k, v));
    for (const k of VARS) put('--' + k, t.c[k]);
    for (const k of RGB) put(`--${k}-rgb`, t.c[k] && hex(t.c[k]).join(', '));
    for (const k of PANELS) put('--' + k, t.c[k] && hex(t.c[k]).join(', '));
  }
  // by day a real sky is blue, whatever the scheme (kept deep enough to read white words on)
  const BLUE = ['#0c3454', '#17527c', '#2874a6'].map(hex);
  B.theme = {
    LIST, get, set(id) { Store.set('scheme', id); apply(); document.dispatchEvent(new Event('theme:change')); },
    sky(real) { const t = get(); return { night: t.night.map(hex), day: real ? BLUE : t.day.map(hex) }; },
  };
  apply();
})();
