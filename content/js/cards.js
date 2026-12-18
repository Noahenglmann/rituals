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
  function html(c, { back = false, cls = '' } = {}) {
    if (back || !c) return `<div class="pcard back ${cls}"><div class="pback"></div></div>`;
    const red = c.s === 'H' || c.s === 'D';
    let center;
    if (c.r === 1) center = `<div class="pace">${pip(c.s, 'ace')}</div>`;
    else if (FACE[c.r]) {
      const emb = window.I ? I(FACE[c.r]) : '';
      center = `<div class="pface"><div class="pf-in">${pip(c.s, 'pf-top')}<span class="emb">${emb}</span>${pip(c.s, 'pf-bot')}</div></div>`;
    } else {
      center = `<div class="pips">${LAYOUT[c.r].map(([x, y]) => pip(c.s, y > 0.5 ? 'flip' : '', `left:${x * 100}%;top:${y * 100}%`)).join('')}</div>`;
    }
    const idx = (pos) => `<div class="pc ${pos}"><b class="${c.r === 10 ? 'ten' : ''}">${RANK[c.r]}</b>${pip(c.s, 'ci')}</div>`;
    return `<div class="pcard ${red ? 'red' : 'blk'} ${cls}" data-id="${c.id}">${idx('tl')}${center}${idx('br')}</div>`;
  }
  function name(c) { return RANK[c.r] + SYM[c.s]; }
  window.Cards = { deck, shuffle, html, name, SYM, RANK };
})();
