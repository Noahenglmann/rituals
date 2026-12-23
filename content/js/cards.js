/* Playing cards shared by Cribbage and Blackjack. */
(function () {
  const SUITS = ['S', 'H', 'D', 'C'];
  const SYM = { S: '♠', H: '♥', D: '♦', C: '♣' };
  const RANK = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  function deck(n = 1) {
    const d = [];
    for (let k = 0; k < n; k++) for (const s of SUITS) for (let r = 1; r <= 13; r++) d.push({ r, s, id: `${r}${s}${k}` });
    return shuffle(d);
  }
  function shuffle(a) {
    const buf = new Uint32Array(a.length);
    crypto.getRandomValues(buf);
    for (let i = a.length - 1; i > 0; i--) { const j = buf[i] % (i + 1); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  // Suit shapes drawn on a 24-unit grid, each mirror-symmetric about its centre line.
  const SUIT_PATH = {
    H: '<path d="M12 21.4C5.2 16.5 1.6 12.7 1.6 8.5 1.6 5.3 4 2.9 7 2.9c2 0 3.9 1.1 5 2.9 1.1-1.8 3-2.9 5-2.9 3 0 5.4 2.4 5.4 5.6 0 4.2-3.6 8-10.4 12.9z"/>',
    D: '<path d="M12 1.4Q15.6 6.9 20.2 12 15.6 17.1 12 22.6 8.4 17.1 3.8 12 8.4 6.9 12 1.4z"/>',
    S: '<path d="M12 1.8c6.4 5.1 10 8.8 10 12.7 0 2.9-2.2 5-4.9 5-1.8 0-3.3-.9-4.2-2.4.3 2.1 1.2 3.8 2.9 4.9H8.2c1.7-1.1 2.6-2.8 2.9-4.9-.9 1.5-2.4 2.4-4.2 2.4-2.7 0-4.9-2.1-4.9-5 0-3.9 3.6-7.6 10-12.7z"/>',
    C: '<circle cx="12" cy="6.9" r="4.5"/><circle cx="6.9" cy="13.3" r="4.5"/><circle cx="17.1" cy="13.3" r="4.5"/><circle cx="12" cy="12" r="2.6"/><path d="M11.1 12h1.8c.2 4.3 1.2 7.3 3.4 9.9H7.7c2.2-2.6 3.2-5.6 3.4-9.9z"/>',
  };
  const pip = (s, cls = '', style = '') => `<svg class="pip ${cls}" viewBox="0 0 24 24" style="${style}" aria-hidden="true">${SUIT_PATH[s]}</svg>`;
  // Where the pips sit, as [column, row] in a box: columns 0/0.5/1, rows 0 (top) to 1 (bottom).
  const L = 0, M = 0.5, R = 1, T = 1 / 3, TT = 2 / 3;
  const LAYOUT = {
    2: [[M, 0], [M, 1]],
    3: [[M, 0], [M, 0.5], [M, 1]],
    4: [[L, 0], [R, 0], [L, 1], [R, 1]],
    5: [[L, 0], [R, 0], [M, 0.5], [L, 1], [R, 1]],
    6: [[L, 0], [R, 0], [L, 0.5], [R, 0.5], [L, 1], [R, 1]],
    7: [[L, 0], [R, 0], [M, 0.25], [L, 0.5], [R, 0.5], [L, 1], [R, 1]],
    8: [[L, 0], [R, 0], [M, 0.25], [L, 0.5], [R, 0.5], [M, 0.75], [L, 1], [R, 1]],
    9: [[L, 0], [R, 0], [L, T], [R, T], [M, 0.5], [L, TT], [R, TT], [L, 1], [R, 1]],
    10: [[L, 0], [R, 0], [M, 1 / 6], [L, T], [R, T], [L, TT], [R, TT], [M, 5 / 6], [L, 1], [R, 1]],
  };
  // Court cards: a star for the Jack, the moon for the Queen, the sun for the King.
  const FACE = { 11: 'sparkle', 12: 'moon', 13: 'sun' };

  // ---- the look of the deck: paper, the back, the court panels ----
  const AU = `<linearGradient id="au" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbeec6"/><stop offset=".45" stop-color="#d4ae62"/><stop offset=".7" stop-color="#f6dfa2"/><stop offset="1" stop-color="#b98f45"/></linearGradient>`;
  const uri = (svg) => `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}")`;
  function rnd(seed) { let x = seed; return () => { x = (x * 16807) % 2147483647; return x / 2147483647; }; }
  const PAPER = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160"><filter id="f"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="3" seed="3"/><feColorMatrix values="0 0 0 0 .45  0 0 0 0 .38  0 0 0 0 .28  0 0 0 .09 0"/></filter><filter id="g"><feTurbulence type="fractalNoise" baseFrequency=".035 .02" numOctaves="2" seed="9"/><feColorMatrix values="0 0 0 0 .5  0 0 0 0 .42  0 0 0 0 .3  0 0 0 .05 0"/></filter><rect width="160" height="160" filter="url(#g)"/><rect width="160" height="160" filter="url(#f)"/></svg>`;
  function backSvg() {
    const r = rnd(11); let rays = '', stars = '';
    for (let i = 0; i < 32; i++) { const a = i / 32 * Math.PI * 2, l = i % 2 ? 15.5 : 19.5, c = Math.cos(a), sn = Math.sin(a);
      rays += `<line x1="${(50 + c * 9.5).toFixed(2)}" y1="${(70 + sn * 9.5).toFixed(2)}" x2="${(50 + c * l).toFixed(2)}" y2="${(70 + sn * l).toFixed(2)}"/>`; }
    for (let i = 0; i < 70; i++) { const x = 8 + r() * 84, y = 8 + r() * 124; if (Math.hypot(x - 50, y - 70) < 30) continue; const z = r();
      stars += z > 0.86 ? `<path d="M${x.toFixed(1)} ${(y - 1.6).toFixed(1)}l.35 1.25 1.25.35-1.25.35-.35 1.25-.35-1.25-1.25-.35 1.25-.35z" fill="url(#au)" opacity=".8"/>` : `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(0.18 + z * 0.3).toFixed(2)}" fill="#fff" opacity="${(0.25 + z * 0.5).toFixed(2)}"/>`; }
    const moon = (x, y, k) => `<g transform="translate(${x} ${y}) rotate(${k})"><path d="M0-3.2a3.2 3.2 0 1 0 2.6 5.1 2.6 2.6 0 1 1-2.6-5.1z" fill="url(#au)"/></g>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 140" preserveAspectRatio="none"><defs>${AU}
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#17647c"/><stop offset=".5" stop-color="#0e3a55"/><stop offset="1" stop-color="#091f35"/></linearGradient>
      <radialGradient id="md"><stop offset="0" stop-color="#1b5d74"/><stop offset="1" stop-color="#0a2a40"/></radialGradient>
      <radialGradient id="gl"><stop offset="0" stop-color="#f6dfa2" stop-opacity=".35"/><stop offset="1" stop-color="#f6dfa2" stop-opacity="0"/></radialGradient></defs>
      <rect width="100" height="140" fill="url(#bg)"/>${stars}
      <rect x="4.5" y="4.5" width="91" height="131" rx="4.5" fill="none" stroke="url(#au)" stroke-width=".9"/>
      <rect x="7" y="7" width="86" height="126" rx="3" fill="none" stroke="url(#au)" stroke-width=".35" opacity=".7"/>
      <path d="M50 10v30M50 100v30" stroke="url(#au)" stroke-width=".35" stroke-dasharray=".5 1.6" opacity=".8"/>
      <circle cx="50" cy="70" r="40" fill="url(#gl)"/>
      <circle cx="50" cy="70" r="26" fill="url(#md)" stroke="url(#au)" stroke-width=".7"/>
      <circle cx="50" cy="70" r="23.2" fill="none" stroke="url(#au)" stroke-width=".3" stroke-dasharray=".5 1.1"/>
      <g stroke="url(#au)" stroke-width=".45" stroke-linecap="round">${rays}</g>
      <circle cx="50" cy="70" r="7" fill="url(#au)"/><circle cx="52.6" cy="68.3" r="6.1" fill="#0f3d56"/>
      ${moon(14, 15, -30)}${moon(86, 15, 30)}${moon(14, 125, -150)}${moon(86, 125, 150)}
      <path d="M50 41.5l1 2.6 2.6 1-2.6 1-1 2.6-1-2.6-2.6-1 2.6-1zM50 91l1 2.6 2.6 1-2.6 1-1 2.6-1-2.6-2.6-1 2.6-1z" fill="url(#au)"/></svg>`;
  }
  // a court panel: night sky, a gold frame, its emblem twice (the lower half turned round, like a real card)
  const courtCache = {};
  function courtSvg(c) {
    const key = c.r + c.s; if (courtCache[key]) return courtCache[key];
    const red = c.s === 'H' || c.s === 'D', suitC = red ? '#ff9ab6' : '#9fe8d2';
    const iconInner = (window.I ? I(FACE[c.r]) : '').replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
    const r = rnd(c.r * 31 + c.s.charCodeAt(0)); let stars = '';
    for (let i = 0; i < 16; i++) { const x = 5 + r() * 42, y = 5 + r() * 52; if (Math.hypot(x - 26, y - 31) < 13) continue; stars += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(0.2 + r() * 0.35).toFixed(2)}" fill="#fff" opacity="${(0.3 + r() * 0.5).toFixed(2)}"/>`; }
    let ring = ''; for (let i = 0; i < 7; i++) { const a = Math.PI * (1.1 + i * 0.8 / 6), x = 26 + Math.cos(a) * 17, y = 31 + Math.sin(a) * 17; ring += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${i === 3 ? 0.9 : 0.55}" fill="url(#au${key})"/>`; }
    const half = `<g>${stars}<circle cx="26" cy="31" r="15" fill="url(#gl${key})"/>${ring}
      <g transform="translate(14.5 19.5) scale(.96)" fill="none" stroke="url(#au${key})" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${iconInner}</g>
      <g transform="translate(5.5 6.5) scale(.36)" fill="${suitC}">${SUIT_PATH[c.s]}</g>
      <text x="26" y="54.5" text-anchor="middle" font-family="Cormorant Garamond, Georgia, serif" font-style="italic" font-size="6.2" fill="url(#au${key})" opacity=".9">${{ 11: 'Star', 12: 'Moon', 13: 'Sun' }[c.r]}</text></g>`;
    const svg = `<svg class="court" viewBox="0 0 52 123" preserveAspectRatio="none" aria-hidden="true"><defs>${AU.replace('id="au"', `id="au${key}"`)}
      <linearGradient id="nb${key}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#145a6c"/><stop offset=".5" stop-color="#0b2a40"/><stop offset="1" stop-color="#145a6c"/></linearGradient>
      <radialGradient id="gl${key}"><stop offset="0" stop-color="#f6dfa2" stop-opacity=".32"/><stop offset="1" stop-color="#f6dfa2" stop-opacity="0"/></radialGradient></defs>
      <rect x=".6" y=".6" width="50.8" height="121.8" rx="3.4" fill="url(#nb${key})" stroke="url(#au${key})" stroke-width="1.1"/>
      <rect x="2.6" y="2.6" width="46.8" height="117.8" rx="2.2" fill="none" stroke="url(#au${key})" stroke-width=".35" opacity=".75"/>
      ${half}<g transform="rotate(180 26 61.5)">${half}</g>
      <path d="M3 64.2 49 58.8" stroke="url(#au${key})" stroke-width=".45" opacity=".85"/>
      <circle cx="26" cy="61.5" r="1.3" fill="url(#au${key})"/></svg>`;
    return (courtCache[key] = svg);
  }
  // an ace: one big pip inside a fine celestial dial
  const ACE_RING = (() => { let t = ''; for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2, l = i % 4 ? 46.5 : 44; t += `<line x1="${(50 + Math.cos(a) * 48).toFixed(2)}" y1="${(50 + Math.sin(a) * 48).toFixed(2)}" x2="${(50 + Math.cos(a) * l).toFixed(2)}" y2="${(50 + Math.sin(a) * l).toFixed(2)}"/>`; }
    return `<svg class="ace-ring" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="48.5" fill="none" stroke="currentColor" stroke-width=".7"/><circle cx="50" cy="50" r="41" fill="none" stroke="currentColor" stroke-width=".4" stroke-dasharray="1 2.2"/><g stroke="currentColor" stroke-width=".6">${t}</g></svg>`; })();
  try {
    const root = document.documentElement.style;
    root.setProperty('--card-paper', uri(PAPER));
    root.setProperty('--card-back', uri(backSvg()));
  } catch (e) {}
  function html(c, { back = false, cls = '' } = {}) {
    if (back || !c) return `<div class="pcard back ${cls}"><div class="pback"></div></div>`;
    const red = c.s === 'H' || c.s === 'D';
    let center;
    if (c.r === 1) center = `<div class="pace ${c.s === 'S' ? 'grand' : ''}">${ACE_RING}${pip(c.s, 'ace')}</div>`;
    else if (FACE[c.r]) center = `<div class="pface">${courtSvg(c)}</div>`; else {
      center = `<div class="pips">${LAYOUT[c.r].map(([x, y]) => pip(c.s, y > 0.5 ? 'flip' : '', `left:${x * 100}%;top:${y * 100}%`)).join('')}</div>`;
    }
    const idx = (pos) => `<div class="corner ${pos}"><b class="${c.r === 10 ? 'ten' : ''}">${RANK[c.r]}</b>${pip(c.s, 'ci')}</div>`;
    return `<div class="pcard ${red ? 'red' : 'blk'} ${cls}" data-id="${c.id}">${idx('tl')}${center}${idx('br')}</div>`;
  }
  function name(c) { return RANK[c.r] + SYM[c.s]; }
  window.Cards = { deck, shuffle, html, name, SYM, RANK };
})();
