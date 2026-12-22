/* Touch Bar: the stone she's holding on the left, the controls for whatever page she's on, then a small button for each part of the app. */
(function () {
  const tb = B.api && B.api.touchbar;
  if (!tb) return;
  const ICON = { home: 'sun', wordle: 'sparkle', crossword: 'grid-3x3', hive: 'hexagon', sudoku: 'hash', mines: 'bomb', cribbage: 'peg', blackjack: 'spade', sets: 'sparkles', writing: 'pen-line', tarot: 'tarot', breathe: 'waves' };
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
  // Each page's own controls. They press the real buttons on the page, so they always do exactly the same thing.
  const WARM = '#8a3b1c', GO = '#1f7a62';
  const ACTIONS = {
    home: [['#breatheBtn', 'Breathe', 'waves']],
    writing: [['.lt-peek.on', 'Burn', 'flame', WARM], ['#wrPromptBtn', null, 'sparkle'], ['#wrTBtn', 'Timer', 'timer'], ['#wrFs', 'Full screen', 'maximize-2'], ['#wrPages', 'Pages', 'pen-line']],
    tarot: [['#rmShuf', 'Shuffle', 'shuffle'], ['#rmCut', 'Cut', 'scissors'], ['#rmGo', null, 'sparkles', GO], ['#rmDeal', null, 'hand', GO], ['#rmAll', 'Turn them all', 'refresh-cw', GO], ['#rmMore', 'Draw one more', 'plus'], ['.br-m-play', 'Music', 'music']],
    blackjack: [['#bjDeal', 'Deal', 'play', GO], ['#bjClear', 'Clear', 'x'], ['#bjHit', 'Hit', 'hand', GO], ['#bjStand', 'Stand', 'square'], ['#bjDouble', 'Double', 'coins'], ['#bjSplit', 'Split', 'arrow-left-right'], ['#bjAgain', 'Next hand', 'refresh-cw', GO], ['#bjHint', 'Tip', 'wand-sparkles']],
    cribbage: [['#toCrib', 'Send to crib', 'check', GO], ['#again2', 'Play again', 'refresh-cw', GO]],
    crossword: [['#cwCheck', 'Check', 'check'], ['#cwReveal', 'Reveal', 'wand-sparkles']],
    hive: [['#hvShuf', 'Shuffle', 'shuffle'], ['#hvDel', 'Delete', 'delete'], ['#hvEnter', 'Enter', 'corner-down-left', GO]],
    sudoku: [['#sdNotes', 'Notes', 'pencil'], ['#sdErase', 'Erase', 'eraser'], ['#sdCheck', 'Check', 'check'], ['#sdHint', 'Hint', 'wand-sparkles']],
    mines: [['#msFlag', 'Flag mode', 'flag'], ['#msAgain', 'Start over', 'refresh-cw']],
    sets: [['#stEnd', 'End turn', 'arrow-right', GO]],
  };
  let current = []; // the elements behind the action buttons now showing
  const visible = (b) => b && b.offsetParent !== null && getComputedStyle(b).visibility !== 'hidden';
  // the burn ritual: only its own steps, and nothing that leaves the page mid-ritual
  const burnMode = () => document.body.classList.contains('burn-focus') || !!document.querySelector('.burn-again') || !!document.querySelector('.lighter:not(.lt-peek)');
  function burnActions() {
    const lt = document.querySelector('.lighter:not(.lt-peek)');
    const st = lt && lt.dataset.state;
    const act = (label, icon, color) => ({ el: lt, run: () => lt._act && lt._act(), label, icon, color, enabled: true });
    if (st === 'closed') return [act('Open lighter', 'flame', WARM)];
    if (st === 'open') return [act('Flick lighter', 'flame', WARM)];
    if (st === 'touch') return [act('Burn page', 'flame', WARM)];
    const again = document.querySelector('.burn-again.show');
    if (again) return [{ el: again, label: 'New page', icon: 'plus', color: GO, enabled: true }];
    return [];
  }
  function collectActions(view) {
    // a pop-up is open: its buttons come first (like "Yes, burn it")
    const back = document.getElementById('modalBack');
    if (back && back.classList.contains('show')) {
      const btns = [...document.querySelectorAll('#modal .actions .btn, #modal .sheet-opts .btn')].filter(visible).slice(0, 4);
      return btns.map((b) => ({ el: b, label: b.textContent.trim().slice(0, 22), icon: /burn/i.test(b.textContent) ? 'flame' : null,
        color: /burn/i.test(b.textContent) ? WARM : b.classList.contains('ghost') ? null : GO, enabled: !b.disabled }));
    }
    return (ACTIONS[view] || []).map(([sel, label, icon, color]) => { const b = document.querySelector(sel); return visible(b) ? { el: b, label: label || b.textContent.trim().slice(0, 22), icon, color, enabled: !b.disabled } : null; }).filter(Boolean);
  }
  let last = '', burning = false;
  async function push() {
    const active = (document.querySelector('.view.active') || {}).id || '';
    const view = active.replace('view-', '');
    const nav = [...document.querySelectorAll('#nav button[data-view]')].filter((b) => !b.classList.contains('hidden')).map((b) => b.dataset.view);
    const s = window.Stones ? Stones.held() : null;
    const modalOpen = document.getElementById('modalBack').classList.contains('show');
    burning = !modalOpen && burnMode();
    const acts = burning ? burnActions() : collectActions(view);
    const key = [burning, view, nav.join(','), s ? s.id + Stones.hasPic(s.id) : '', acts.map((a) => a.label + a.enabled).join(',')].join('|');
    if (key === last) return;
    last = key;
    const LABEL = {};
    document.querySelectorAll('#nav button[data-view]').forEach((b) => { LABEL[b.dataset.view] = b.textContent.trim(); });
    const items = await Promise.all(nav.map(async (id) => ({ id, label: id === view && !acts.length ? LABEL[id] : '', png: await iconPng(ICON[id] || 'sparkle') })));
    current = acts.map((a) => a.run || a.el);
    if (burning) {
      // no tabs while the page burns: the left button only says what is happening
      tb.set({ active: view, nav: [], stone: { name: 'Letting go', label: 'Letting go', color: '#4a2412', png: await iconPng('flame') },
        actions: await Promise.all(acts.map(async (a, i) => ({ id: 'act:' + i, label: a.label, color: a.color, enabled: a.enabled, png: a.icon ? await iconPng(a.icon) : null }))) });
      return;
    }
    const actions = await Promise.all(acts.map(async (a, i) => ({ id: 'act:' + i, label: a.label, color: a.color, enabled: a.enabled, png: a.icon ? await iconPng(a.icon) : null })));
    const stone = s ? { name: s.name, label: s.intention, color: shade(s.c[1]), png: await stonePng(s) } : null;
    tb.set({ active: view, nav: items, stone, actions });
  }
  tb.onClick((id) => {
    if (id.startsWith('act:')) {
      const b = current[+id.slice(4)];
      if (typeof b === 'function') b();
      else if (b && b.isConnected && !b.disabled) b.click();
      last = ''; setTimeout(push, 60); // show the new state straight away
      return;
    }
    if (burning) return;   // tabs and the stone wait until the ritual is over
    if (id === 'stone') {
      const s = window.Stones && Stones.held();
      if (s) Stones.open(s.id);
      else { B.go('home'); setTimeout(() => { const el = document.getElementById('stoneSection'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 300); }
      return;
    }
    if (id === 'breathe') { if (window.Breath) Breath.open(); return; }
    B.go(id);
  });
  setTimeout(push, 800);
  // the Touch Bar only shows for the app in front, so there's nothing to keep up to date while it's away
  setInterval(() => { if (!(B.power && B.power.away)) push(); }, 700);
  if (B.power) B.power.onChange((st) => { if (!st.away) push(); });
})();
