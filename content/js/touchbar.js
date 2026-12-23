/* The Touch Bar. What's on it follows what she's doing:
   - most pages: her stone, a music button, the page's one or two main buttons, then one long strip to swipe along with
     everything else (the page's other buttons, bets, numbers, spreads, then every part of the app)
   - the music panel open: Music, Frequencies, Effects and App sounds, each with its options to swipe through and its volume
   - a list open (Calendar, Levels, fonts, the timer): that list
   - an update: what's new to swipe through, and how far along it is
   - the burn ritual: only its own steps
   shell/touchbar.js draws what this sends. */
(function () {
  const tb = B.api && B.api.touchbar;
  if (!tb || !tb.show) return;
  const ICON = { home: 'sun', wordle: 'sparkle', crossword: 'grid-3x3', hive: 'hexagon', sudoku: 'hash', mines: 'bomb', cribbage: 'peg', blackjack: 'spade', sets: 'sparkles', writing: 'pen-line', tarot: 'tarot', breathe: 'waves' };
  const WARM = '#8a3b1c', GO = '#1f7a62', PLAIN = '#1b4b5a', TAB = '#123a48', ON = '#2b9d78';
  const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
  const visible = (b) => b && b.offsetParent !== null && getComputedStyle(b).visibility !== 'hidden';
  const cut = (s, n) => { s = String(s).replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).trim() + '…' : s; };

  // ---------- drawing (everything at twice its size, for the sharp screen) ----------
  const pics = {}, drawn = new Map();
  function load(src) {
    return pics[src] || (pics[src] = new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; }));
  }
  const svgUrl = (svg, size) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace('<svg ', `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" `));
  const iconPic = (name) => load(svgUrl(I(name).replace(/currentColor/g, '#ffffff').replace(/class="[^"]*"/, ''), 48));
  const stonePic = (s) => load(Stones.hasPic(s.id) ? `stones/${s.id}.png` : svgUrl(Stones.gemSvg(s.id).replace('class="gem"', ''), 96));
  function canvas(w, h) { const c = document.createElement('canvas'); c.width = Math.ceil(w) * 2; c.height = h * 2; const x = c.getContext('2d'); x.scale(2, 2); return [c, x]; }
  async function once(key, draw) {
    if (!drawn.has(key)) { if (drawn.size > 800) drawn.clear(); drawn.set(key, await draw()); }
    return drawn.get(key);
  }
  const square = (key, pic, size) => once(key, async () => { const im = await pic; if (!im) return null; const [c, x] = canvas(size, size); x.drawImage(im, 0, 0, size, size); return c.toDataURL(); });
  const FONT = '500 14px -apple-system, "Helvetica Neue", sans-serif';
  const ruler = document.createElement('canvas').getContext('2d');
  // one chip on a strip: a rounded button with an icon and words, and room after it. level fills it part of the way.
  const chip = (o) => once(JSON.stringify([o.label, o.icon, o.color, o.on, o.off, o.level]), async () => {
    const im = o.icon ? await iconPic(o.icon) : null;
    ruler.font = FONT;
    const tw = o.label ? Math.ceil(ruler.measureText(o.label).width) : 0, iw = im ? 17 : 0, gap = im && tw ? 6 : 0;
    const w = Math.max(44, tw + iw + gap + 24);
    const [c, x] = canvas(w + 6, 30);
    x.beginPath(); x.roundRect(0, 0, w, 30, 7);
    x.save(); x.clip();
    x.fillStyle = o.on && o.level == null ? ON : o.color && o.level == null ? o.color : TAB; x.fillRect(0, 0, w, 30);
    if (o.level > 0) { x.globalAlpha = 0.62; x.fillStyle = o.color || ON; x.fillRect(0, 0, w * o.level, 30); }
    x.restore();
    if (o.on) { x.strokeStyle = 'rgba(255,255,255,.55)'; x.lineWidth = 1.5; x.beginPath(); x.roundRect(0.75, 0.75, w - 1.5, 28.5, 6.3); x.stroke(); }
    x.globalAlpha = o.off ? 0.4 : 1;
    let at = (w - tw - iw - gap) / 2;
    if (im) { x.drawImage(im, at, 6.5, 17, 17); at += 17 + gap; }
    x.font = FONT; x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.fillText(o.label || '', at, 15.5);
    return c.toDataURL();
  });
  const barPic = (pct) => once('bar' + pct, () => {
    const [c, x] = canvas(200, 18);
    x.fillStyle = 'rgba(255,255,255,.18)'; x.beginPath(); x.roundRect(0, 5, 200, 8, 4); x.fill();
    if (pct) { x.fillStyle = '#7ff0c4'; x.beginPath(); x.roundRect(0, 5, Math.max(8, pct * 2), 8, 4); x.fill(); }
    return c.toDataURL();
  });
  // darker version of the stone colour, so white text stays readable
  function shade(hex) {
    const n = parseInt(hex.slice(1), 16), f = 0.45;
    const r = Math.round(((n >> 16) & 255) * f), g = Math.round(((n >> 8) & 255) * f), b = Math.round((n & 255) * f);
    return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
  }

  // ---------- each page's own buttons ----------
  // They press the real buttons on the page, so they always do exactly the same thing. The first two showing are proper
  // Touch Bar buttons; the rest start the strip.
  const lists = (a, b) => [[a, 'Calendar', 'calendar'], [b, 'Levels', 'star']];
  const ACTIONS = {
    home: [['#breatheBtn', 'Breathe', 'waves']],
    writing: [['.lt-peek.on', 'Burn', 'flame', WARM], ['#wrPromptBtn', null, 'sparkle'], ['#wrTPause', 'Pause or go on', 'timer'], ['#wrTBtn', 'Timer', 'timer'], ['#wrFs', 'Full screen', 'maximize-2'], ['#zenExit', 'Leave full screen', 'minimize-2'],
      ['#wrBreathe', 'Breathe first', 'waves'], ['#wrFont', 'Handwriting', 'type'], ['#wrCalBtn', 'Calendar', 'calendar'], ['#wrPages', 'Pages', 'book-open'], ['#wrNew', 'New entry', 'plus']],
    tarot: [['#rmShuf', 'Shuffle', 'shuffle'], ['#rmGo', null, 'sparkles', GO], ['#rmCut', 'Cut', 'scissors'], ['#rmDeal', null, 'hand', GO], ['#rmAll', 'Turn them all', 'refresh-cw', GO], ['#rmMore', 'Draw one more', 'plus'], ['#rmShare', 'Share', 'download'], ['#rmDeck', 'Decks', 'layers']],
    wordle: [['#wdNext', null, 'arrow-right', GO], ...lists('#wdCalBtn', '#wdLvBtn'), ['#wdStats', 'Stats', 'history']],
    blackjack: [['#bjDeal', 'Deal', 'play', GO], ['#bjHit', 'Hit', 'hand', GO], ['#bjStand', 'Stand', 'square'], ['#bjAgain', 'Next hand', 'refresh-cw', GO], ['#bjDouble', 'Double', 'coins'], ['#bjSplit', 'Split', 'arrow-left-right'], ['#bjClear', 'Clear', 'x'], ['#bjHint', 'Tip', 'wand-sparkles'], ['#bjCalBtn', 'Calendar', 'calendar']],
    cribbage: [['#cbStart', null, 'play', GO], ['#toCrib', 'Send to crib', 'check', GO], ['#again2', 'Play again', 'refresh-cw', GO], ['#cbCalBtn', 'Calendar', 'calendar']],
    crossword: [['#cwNext', null, 'arrow-right', GO], ['#cwCheck', 'Check', 'check'], ['#cwReveal', 'Reveal', 'wand-sparkles'], ...lists('#cwCalBtn', '#cwLvBtn')],
    hive: [['#hvNext', null, 'arrow-right', GO], ['#hvEnter', 'Enter', 'corner-down-left', GO], ['#hvShuf', 'Shuffle', 'shuffle'], ['#hvDel', 'Delete', 'delete'], ...lists('#hvCalBtn', '#hvLvBtn')],
    sudoku: [['#sdNext', null, 'arrow-right', GO], ['#sdNotes', 'Notes', 'pencil'], ['#sdErase', 'Erase', 'eraser'], ['#sdCheck', 'Check', 'check'], ['#sdHint', 'Hint', 'wand-sparkles'], ...lists('#sdCalBtn', '#sdLvBtn')],
    mines: [['#msNext', null, 'arrow-right', GO], ['#msRetry', null, 'refresh-cw', GO], ['#msFlag', 'Flag mode', 'flag'], ['#msAgain', 'Start over', 'refresh-cw'], ...lists('#msCalBtn', '#msLvBtn')],
    sets: [['#stStart', null, 'play', GO], ['#stEnd', 'End turn', 'arrow-right', GO]],
  };
  // things on the page she can swipe through, straight after the main buttons
  const words = (b) => cut((b.querySelector('b') || b).textContent, 26);
  const ROWS = {
    blackjack: () => from('[data-chip]', (b) => 'Bet ' + b.dataset.chip, 'coins'),
    sudoku: () => from('.sd-k', (b) => b.dataset.d),
    writing: () => from('.wr-note', words),
    tarot: () => (document.body.classList.contains('in-room') ? from('.rm-tabs [data-p], #rmPanel [data-go]', words) : from('.tr-sp[data-s]', words, 'tarot')),
    settings: () => B.theme.LIST.map((t) => ({ id: 'th:' + t.id, label: t.name, on: B.theme.get().id === t.id, run: () => B.theme.set(t.id) })),
  };
  const press = (el) => () => { if (el.isConnected && !el.disabled) el.click(); };
  const from = (sel, name, icon) => $$(sel).filter(visible).map((b, i) => ({ id: 'row:' + i, label: name(b), icon, on: b.classList.contains('on'), off: b.disabled, run: press(b) }));
  const actions = (view) => (ACTIONS[view] || []).map(([sel, label, icon, color]) => {
    const b = $(sel);
    return visible(b) ? { id: 'act:' + sel, label: label || cut(b.textContent, 22), icon, color: color || PLAIN, off: !!b.disabled, on: b.classList.contains('on'), run: press(b) } : null;
  }).filter(Boolean);

  // ---------- the layouts: each gives a list of items ----------
  const button = (o) => ({ type: 'button', color: PLAIN, ...o });
  const strip = (id, items) => ({ type: 'strip', id, items });
  const closeBtn = (run) => button({ id: 'close', icon: 'x', name: 'Close', color: '#3a4a55', run });
  // up to two real buttons, then the strip: what's on the page, its other buttons, the tabs
  const spread = (list, rows, tabs = []) => { const live = list.filter((a) => !a.off), main = live.slice(0, 2); return [...main.map(button), strip('strip', [...rows, ...list.filter((a) => !main.includes(a)), ...tabs])]; };

  // the burn ritual: only its own steps, and nothing that leaves the page mid-ritual
  const burning = () => document.body.classList.contains('burn-focus') || !!$('.burn-again') || !!$('.lighter:not(.lt-peek)');
  function burnBar() {
    const lt = $('.lighter:not(.lt-peek)'), st = lt && lt.dataset.state, again = $('.burn-again.show');
    const label = { closed: 'Open lighter', open: 'Flick lighter', touch: 'Burn page' }[st];
    return [button({ id: 'letgo', label: 'Letting go', icon: 'flame', color: '#4a2412', run() {} }), { type: 'space', id: 's1', size: 'large' },
      label ? button({ id: 'burn', label, icon: 'flame', color: WARM, run: () => lt._act && lt._act() }) : again ? button({ id: 'again', label: 'New page', icon: 'plus', color: GO, run: press(again) }) : null].filter(Boolean);
  }

  // "Noah added new features": read what's new by swiping, then watch it go in
  function updateBar(u) {
    const notes = strip('notes', u.notes.split(/\r?\n/).map((t) => t.replace(/^\s*[•\-*]\s*/, '').trim()).filter(Boolean).map((t, i) => ({ id: 'n' + i, label: cut(t, 90), run() {} })));
    if (!notes.items.length) notes.items.push({ id: 'n0', label: 'A little update for Rituals', run() {} });
    if (u.state === 'ask') return [button({ id: 'upYes', label: 'Update now', icon: 'download', color: GO, run: () => press($('#upYes'))() }), button({ id: 'upNo', label: 'Later', run: () => press($('#upNo'))() }), notes];
    const pct = Math.round(u.p * 100);
    return [button({ id: 'prog', label: u.state === 'done' ? 'All set' : pct + '%', bar: pct, name: `Updating, ${pct} percent`, color: TAB, run() {} }), notes];
  }

  // a pop-up is open: its buttons (like "Yes, burn it")
  function modalBar() {
    const btns = $$('#modal .actions .btn, #modal .sheet-opts .btn').filter(visible);
    if (!btns.length) return null;
    const list = btns.map((b, i) => { const burn = /burn/i.test(b.textContent); return { id: 'm' + i, label: cut(b.textContent, 24), icon: burn ? 'flame' : null, color: burn ? WARM : b.classList.contains('ghost') ? PLAIN : GO, off: b.disabled, run: press(b) }; });
    return list.length > 2 ? [strip('modal', list)] : list.map((a) => button({ ...a, enabled: !a.off }));
  }

  // a list is open on the page: swipe through it
  function listBar() {
    const rows = $$('.view.active .open .ws-list button.ws-row:not([disabled])').filter(visible);
    if (rows.length) {
      const toggle = $$('.view.active .game-head .btn.on, .view.active .tools .btn.on').find(visible);
      let list = rows;
      // levels: the one she's on or up to first, then back through the earlier ones. Days are already newest first.
      if (rows[0].dataset.lv) { const at = rows.findIndex((r) => r.classList.contains('sel')); const from = at < 0 ? rows.length - 1 : at; list = [...rows.slice(from, from + 12), ...rows.slice(0, from).reverse()]; }
      return [closeBtn(() => (toggle ? toggle.click() : document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })))),
        strip('list', list.slice(0, 80).map((r) => ({ id: 'r' + (r.dataset.lv || r.dataset.day), label: words(r), icon: r.classList.contains('won') ? 'check' : null, on: r.classList.contains('sel'), run: press(r) })))];
    }
    const pick = (sel, close, name) => { const b = $$(sel).filter(visible); return b.length ? [closeBtn(close), strip('list', b.map((x, i) => ({ id: 'p' + i, label: name(x), on: x.classList.contains('on'), run: press(x) })))] : null; };
    return pick('.wr-fontpop [data-f]', () => press($('#wrFont'))(), words)
      || pick('.wr-tmenu [data-min]', () => press($('#wrTBtn'))(), (b) => b.dataset.min + ' min')
      || pick('#rmPop.show [data-d]', () => $('#rmPop').classList.remove('show'), words);
  }

  // ---------- music ----------
  let tab = 0, musicHere = '', lastFx = null, wasMusic = false;
  const place = () => (document.body.classList.contains('breathing') ? 'breathing' : document.body.classList.contains('in-room') ? 'room' : B.current());
  const musicOpen = () => (window.SoundPanel && SoundPanel.open) || !!$('.wr-mix') || (musicHere && musicHere === place());
  function openMusic() {
    const more = place() === 'room' && $('#rmMusic [data-more]'), rail = $('#wrMusicBtn');
    if (place() !== 'breathing') {
      if (visible(more)) return more.click();
      if (visible(rail)) return rail.click();
      if (place() !== 'room' && visible($('#soundToggle'))) return $('#soundToggle').click();
    }
    musicHere = place();   // no panel to open here (the breathing room): the Touch Bar has it all anyway
  }
  function closeMusic() {
    musicHere = '';
    if (SoundPanel.open) SoundPanel.close();
    if ($('.wr-mix')) press($('#wrMusicBtn'))();
  }
  // the sliders on the screen follow the Touch Bar
  const showVol = (sel, v) => $$(sel).forEach((r) => { r.value = v; r.style.setProperty('--p', Math.round(v * 100) + '%'); });
  let laterT = 0;
  const repaintSoon = () => { clearTimeout(laterT); laterT = setTimeout(() => document.dispatchEvent(new Event('sound:change')), 200); };
  const pop = (id, label, icon, slider) => ({ type: 'pop', id, label, icon, slider });
  function musicBar() {
    const F = window.Focus;
    const X = [F.Tracks, F.Freqs, F.Fx, null][tab];
    const tabs = { type: 'tabs', id: 'tabs', items: ['Music', 'Tones', 'Effects', 'App'], sel: tab, run: (i) => { tab = i; } };
    const vol = (get, set, sel, after) => ({ id: 'vol', label: 'Volume', value: Math.round(get * 100), run: (v) => { set(v / 100); showVol(sel, v / 100); if (after) after(v / 100); } });
    if (!X) {
      return [closeBtn(closeMusic), tabs, pop('volA', '', 'volume-2', vol(Sound.vol, (v) => Sound.setVol(v), '#spVol')),
        strip('optA', [['On', true], ['Off', false]].map(([label, on]) => ({ id: label, label: 'App sounds ' + label.toLowerCase(), icon: on ? 'volume-2' : 'volume-x', on: Sound.on === on, run() { if (Sound.on !== on) { Sound.toggle(); SoundPanel.paintBtn(); document.dispatchEvent(new Event('sound:change')); if (on) Sound.chime(2); } } })))];
    }
    const isFx = X === F.Fx, isOn = (t) => X.playing && (isFx ? X.has(t.id) : X.cur === t.file);
    const now = X.list.filter(isOn);
    const play = button({ id: 'play', icon: X.playing ? 'pause' : 'play', color: X.playing ? ON : PLAIN, name: X.playing ? 'Pause' : 'Play',
      label: X.playing && now.length ? (isFx ? `${now.length} on` : cut(now[0].title.replace(/ · .*/, ''), 18)) : 'Play', run: () => SoundPanel.flip(X) });
    // whatever is playing comes first, so it's always in reach
    const opts = [...now, ...X.list.filter((t) => !now.includes(t))].map((t) => ({
      id: t.id || t.file, label: t.title, on: isOn(t), color: isFx ? t.c : t.stone ? shade(t.stone.c[1]) : null, level: isFx ? (isOn(t) ? Math.round(X.level(t.id) * 20) / 20 : 0) : null,
      run() {
        if (isFx) { X.toggle(t.id); if (X.has(t.id)) lastFx = t.id; if (Sound.stepToggle) Sound.stepToggle(t.id, X.has(t.id), X.level(t.id) || 0.6); } else if (isOn(t)) X.stop(); else X.pick(t.file);
        SoundPanel.changed();
      },
    }));
    const items = [closeBtn(closeMusic), tabs, play];
    if (isFx) {
      // how much of one effect: the last one she turned on
      const one = now.find((t) => t.id === lastFx) || now[0];
      if (one) items.push(pop('lvl', one.title, 'sliders-horizontal', { id: 'lvlS', label: one.title, value: Math.round(X.level(one.id) * 100), run: (v) => { X.setLevel(one.id, Math.max(0.02, v / 100)); if (Sound.stepTone) Sound.stepTone(one.id, v / 100); repaintSoon(); } }));
    }
    items.push(pop('vol' + tab, '', 'volume-2', vol(X.vol, (v) => X.setVol(v), isFx ? '[data-fxvol]' : tab ? '[data-vol="f"]' : '[data-vol="t"], .br-m-vol', isFx && Sound.stepTone ? (v) => Sound.stepTone('fxAmount', v) : null)));
    items.push(strip('opt' + tab, opts));
    return items;
  }

  // ---------- an ordinary page, or a full-screen room ----------
  function pageBar() {
    const where = place(), room = where === 'breathing' || where === 'room';
    const view = where === 'room' ? 'tarot' : where;
    const music = window.Focus ? button({ id: 'music', icon: 'music', name: 'Music and sounds', color: Focus.Tracks.playing || Focus.Freqs.playing || Focus.Fx.playing ? ON : PLAIN, run: openMusic }) : null;
    const flip = $('#tvFlip');
    if (visible(flip)) return [button({ id: 'tvFlip', label: 'Turn it over', icon: 'refresh-cw', color: GO, run: press(flip) }), music].filter(Boolean);
    if (where === 'breathing') return [closeBtn(() => Breath.close()), music, strip('strip', from('.br-r', words, 'waves'))].filter(Boolean);
    const acts = actions(view), rows = ROWS[view] ? ROWS[view]() : [];
    if (room) return [closeBtn(press($('#rmX'))), music, ...spread(acts, rows)].filter(Boolean);
    const tabs = $$('#nav button[data-view]').filter((b) => !b.classList.contains('hidden')).map((b) => ({ id: 'tab:' + b.dataset.view, label: b.title || b.textContent.trim(), icon: ICON[b.dataset.view] || 'sparkle', on: b.dataset.view === view, run: press(b) }));
    tabs.push({ id: 'tab:settings', label: 'Settings', icon: 'settings', on: view === 'settings', run: () => { if (B.current() !== 'settings') $('#settingsBtn').click(); } });
    const s = window.Stones ? Stones.held() : null, roomy = !acts.length || view === 'home';
    const stone = s ? button({ id: 'stone', label: roomy ? s.intention : '', name: s.name, stone: s, color: shade(s.c[1]), run: () => Stones.open(s.id) })
      : button({ id: 'stone', label: roomy ? 'Hold a stone' : '', name: 'Hold a stone', icon: 'sparkle', color: TAB, run() { B.go('home'); setTimeout(() => { const el = document.getElementById('stoneSection'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 300); } });
    return [stone, music, ...spread(acts, rows, tabs)].filter(Boolean);
  }

  function layout() {
    const modal = $('#modalBack').classList.contains('show');
    if (modal && B.updating) return updateBar(B.updating);
    const m = modal && modalBar(); if (m) return m;
    if (burning()) return burnBar();
    const music = !!window.Focus && !!musicOpen();
    if (music && !wasMusic) tab = 0;   // it opens on Music each time
    wasMusic = music;
    if (music) return musicBar();
    return listBar() || pageBar();
  }

  // ---------- sending it, and hearing back ----------
  let last = '', turn = 0, runs = {};
  async function push() {
    let items; try { items = layout(); } catch (e) { console.error('Touch Bar', e); return; }
    // what her touches do is always up to date, even when nothing looks different
    const r = {};
    for (const p of items) { if (p.type === 'strip') r[p.id] = Object.fromEntries(p.items.map((x) => [x.id, x])); else if (p.type === 'pop') r[p.slider.id] = p.slider; else r[p.id] = p; }
    const key = JSON.stringify(items);
    if (key === last) { if (key === sent) runs = r; return; }
    last = key;
    const mine = ++turn;
    const out = await Promise.all(items.map(async (p) => {
      if (p.type === 'strip') return { type: 'strip', id: p.id, items: await Promise.all(p.items.map(async (x) => ({ id: x.id, png: await chip(x) }))) };
      if (p.type === 'pop') return { type: 'pop', id: p.id, label: p.label, png: await square('i-' + p.icon, iconPic(p.icon), 18), slider: { id: p.slider.id, label: p.slider.label, value: p.slider.value } };
      if (p.type === 'tabs') return { type: 'tabs', id: p.id, items: p.items, sel: p.sel };
      if (p.type === 'space') return { type: 'space', id: p.id, size: p.size };
      const png = p.bar != null ? await barPic(p.bar) : p.stone ? await square('s-' + p.stone.id + Stones.hasPic(p.stone.id), stonePic(p.stone), 24) : p.icon ? await square('i-' + p.icon, iconPic(p.icon), 18) : null;
      return { type: 'button', id: p.id, label: p.label || '', name: p.name, png, color: p.color, enabled: p.enabled !== false };
    }));
    if (mine !== turn) return;   // something newer is on its way
    runs = r; sent = key;
    tb.show(out);
  }
  let sent = '';
  tb.onTouch((id, value) => {
    if (B.power) B.power.wake();
    let hit = runs[id];
    if (hit && !hit.run) hit = hit[value];   // a chip on a strip
    if (!hit || hit.off) return;
    hit.run(value);
    if (hit.value == null) setTimeout(push, 60);   // show the new state straight away
  });
  const soon = (ms) => () => { if (!(B.power && B.power.away)) setTimeout(push, ms); };
  setTimeout(push, 800);
  // the Touch Bar only shows for the app in front, so there's nothing to keep up to date while it's away
  setInterval(() => { if (!(B.power && B.power.away)) push(); }, 700);
  document.addEventListener('click', soon(60));
  document.addEventListener('sound:change', soon(80));
  document.addEventListener('update:change', soon(0));
  if (B.power) B.power.onChange((st) => { if (!st.away) push(); });
})();
