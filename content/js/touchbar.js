/* Touch Bar: the stone she's holding on the left, and a themed button for each part of the app. */
(function () {
  const tb = B.api && B.api.touchbar;
  if (!tb) return;
  const ICON = { home: 'sun', wordle: 'sparkle', crossword: 'grid-3x3', hive: 'hexagon', cribbage: 'moon', blackjack: 'spade', sets: 'sparkles', writing: 'pen-line' };
  const cache = {};
  // draw an SVG (or image file) into a PNG the Touch Bar can show
  function toPng(src, size, key) {
    if (cache[key]) return Promise.resolve(cache[key]);
    return new Promise((res) => {
      const im = new Image();
      im.onload = () => {
        const c = document.createElement('canvas'); c.width = c.height = size;
        const x = c.getContext('2d'); x.drawImage(im, 0, 0, size, size);
        try { res((cache[key] = c.toDataURL('image/png'))); } catch { res(null); }
      };
      im.onerror = () => res(null);
      im.src = src;
    });
  }
  const svgUrl = (svg) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '));
  function iconPng(name) {
    const svg = I(name).replace(/currentColor/g, '#ffffff').replace(/class="[^"]*"/, 'width="36" height="36"');
    return toPng(svgUrl(svg), 36, 'i-' + name);
  }
  function stonePng(s) {
    if (Stones.hasPic(s.id)) return toPng(`stones/${s.id}.png`, 72, 'sp-' + s.id);
    return toPng(svgUrl(Stones.gemSvg(s.id).replace('class="gem"', 'width="72" height="72"')), 72, 'sg-' + s.id);
  }
  // darker version of the stone colour, so white text stays readable
  function shade(hex) {
    const n = parseInt(hex.slice(1), 16), f = 0.45;
    const r = Math.round(((n >> 16) & 255) * f), g = Math.round(((n >> 8) & 255) * f), b = Math.round((n & 255) * f);
    return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
  }
  let last = '';
  async function push() {
    const active = (document.querySelector('.view.active') || {}).id || '';
    const view = active.replace('view-', '');
    const nav = [...document.querySelectorAll('#nav button[data-view]')].filter((b) => !b.classList.contains('hidden')).map((b) => b.dataset.view);
    const s = window.Stones ? Stones.held() : null;
    const key = [view, nav.join(','), s ? s.id + Stones.hasPic(s.id) : ''].join('|');
    if (key === last) return;
    last = key;
    const LABEL = {};
    document.querySelectorAll('#nav button[data-view]').forEach((b) => { LABEL[b.dataset.view] = b.textContent.trim(); });
    const items = await Promise.all(nav.map(async (id) => ({ id, label: id === view ? LABEL[id] : '', png: await iconPng(ICON[id] || 'sparkle') })));
    const stone = s ? { name: s.name, label: s.intention, color: shade(s.c[1]), png: await stonePng(s) } : null;
    tb.set({ active: view, nav: items, stone });
  }
  tb.onClick((id) => {
    if (id === 'stone') {
      const s = window.Stones && Stones.held();
      if (s) Stones.open(s.id);
      else { B.go('home'); setTimeout(() => { const el = document.getElementById('stoneSection'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 300); }
      return;
    }
    B.go(id);
  });
  setTimeout(push, 800);
  setInterval(push, 700);
})();
