/* Playing cards shared by Cribbage and Blackjack. */
(function () {
  const SUITS = ['S', 'H', 'D', 'C'];
  const SYM = { S: '♠', H: '♥', D: '♦', C: '♣' };
  const RANK = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  const FACE = { 11: '✦', 12: '☾', 13: '☀' };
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
  function html(c, { back = false, cls = '' } = {}) {
    if (back || !c) return `<div class="pcard back ${cls}"><div class="pback"></div></div>`;
    const red = c.s === 'H' || c.s === 'D';
    const center = FACE[c.r]
      ? `<div class="pface"><span class="emb">${FACE[c.r]}</span><span class="fs">${SYM[c.s]}</span></div>`
      : `<div class="pcenter">${SYM[c.s]}</div>`;
    return `<div class="pcard ${red ? 'red' : 'blk'} ${cls}" data-id="${c.id}">
      <div class="pc tl"><b>${RANK[c.r]}</b><i>${SYM[c.s]}</i></div>${center}<div class="pc br"><b>${RANK[c.r]}</b><i>${SYM[c.s]}</i></div></div>`;
  }
  function name(c) { return RANK[c.r] + SYM[c.s]; }
  window.Cards = { deck, shuffle, html, name, SYM, RANK };
})();
