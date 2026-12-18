/* Cribbage rules and the computer player. No screen code here. */
(function (root) {
  const val = (c) => Math.min(10, c.r);
  const SUITNAME = { S: '♠', H: '♥', D: '♦', C: '♣' };

  function subsets(arr) {
    const out = [];
    for (let m = 1; m < 1 << arr.length; m++) { const s = []; for (let i = 0; i < arr.length; i++) if (m & (1 << i)) s.push(arr[i]); out.push(s); }
    return out;
  }

  // Score a 4-card hand plus the starter. Returns { total, items: [{label, pts, cards}] }.
  function scoreHand(hand, starter, isCrib = false) {
    const all = starter ? hand.concat([starter]) : hand.slice();
    const items = [];
    // fifteens
    for (const s of subsets(all)) if (s.length >= 2 && s.reduce((a, c) => a + val(c), 0) === 15) items.push({ label: 'Fifteen', pts: 2, cards: s });
    // pairs
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) if (all[i].r === all[j].r) items.push({ label: 'Pair', pts: 2, cards: [all[i], all[j]] });
    // runs: find the longest run length, count every combination of that length
    for (let len = all.length; len >= 3; len--) {
      const runs = subsets(all).filter((s) => s.length === len && isRun(s));
      if (runs.length) { runs.forEach((s) => items.push({ label: `Run of ${len}`, pts: len, cards: s })); break; }
    }
    // flush
    if (hand.length === 4 && hand.every((c) => c.s === hand[0].s)) {
      if (starter && starter.s === hand[0].s) items.push({ label: 'Flush of 5', pts: 5, cards: all });
      else if (!isCrib) items.push({ label: 'Flush', pts: 4, cards: hand });
    }
    // nobs
    if (starter) for (const c of hand) if (c.r === 11 && c.s === starter.s) items.push({ label: 'His nobs', pts: 1, cards: [c] });
    return { total: items.reduce((a, b) => a + b.pts, 0), items };
  }
  function isRun(s) {
    const r = s.map((c) => c.r).sort((a, b) => a - b);
    for (let i = 1; i < r.length; i++) if (r[i] !== r[i - 1] + 1) return false;
    return true;
  }

  // Points for playing `card` onto the current pegging pile.
  function pegPoints(pile, card) {
    const seq = pile.concat([card]);
    const count = seq.reduce((a, c) => a + val(c), 0);
    const items = [];
    if (count === 15) items.push({ label: 'Fifteen', pts: 2 });
    if (count === 31) items.push({ label: 'Thirty-one', pts: 2 });
    let same = 1;
    for (let i = seq.length - 2; i >= 0 && seq[i].r === card.r; i--) same++;
    if (same === 2) items.push({ label: 'Pair', pts: 2 });
    if (same === 3) items.push({ label: 'Three of a kind', pts: 6 });
    if (same === 4) items.push({ label: 'Four of a kind', pts: 12 });
    for (let len = seq.length; len >= 3; len--) {
      if (isRun(seq.slice(-len))) { items.push({ label: `Run of ${len}`, pts: len }); break; }
    }
    return { count, items, total: items.reduce((a, b) => a + b.pts, 0) };
  }
  const pileCount = (pile) => pile.reduce((a, c) => a + val(c), 0);
  const canPlay = (hand, pile) => hand.some((c) => pileCount(pile) + val(c) <= 31);

  // ---- computer player ----
  function fullDeckMinus(cards) {
    const ids = new Set(cards.map((c) => c.r + c.s));
    const d = [];
    for (const s of ['S', 'H', 'D', 'C']) for (let r = 1; r <= 13; r++) if (!ids.has(r + s)) d.push({ r, s });
    return d;
  }
  function cribGuess(two) {
    // rough value two cards add to a crib
    let v = 0;
    const [a, b] = two;
    if (a.r === b.r) v += 2;
    if (val(a) + val(b) === 15) v += 2;
    if (Math.abs(a.r - b.r) === 1) v += 1;
    if (Math.abs(a.r - b.r) === 2) v += 0.5;
    if (a.r === 5) v += 1.5;
    if (b.r === 5) v += 1.5;
    if (a.s === b.s) v += 0.2;
    return v + 3.5; // other cards in the crib add something on average
  }
  function chooseDiscard(six, isDealer) {
    let best = null;
    const rest = fullDeckMinus(six);
    for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) {
      const keep = six.filter((_, k) => k !== i && k !== j);
      const toss = [six[i], six[j]];
      let sum = 0;
      for (const st of rest) sum += scoreHand(keep, st).total;
      const avg = sum / rest.length;
      const crib = cribGuess(toss);
      const v = avg + (isDealer ? crib : -crib);
      if (!best || v > best.v) best = { v, toss };
    }
    return best.toss;
  }
  function choosePeg(hand, pile) {
    const count = pileCount(pile);
    const legal = hand.filter((c) => count + val(c) <= 31);
    if (!legal.length) return null;
    let best = null;
    for (const c of legal) {
      const p = pegPoints(pile, c);
      let v = p.total * 10;
      const n = p.count;
      if (n === 5 || n === 21) v -= 6; // easy fifteen / thirty-one for her
      if (n < 15 && 15 - n <= 10 && pile.length === 0) v -= 1;
      if (pile.length === 0 && c.r === 5) v -= 5; // don't lead a five
      if (pile.length === 0 && val(c) < 5) v += 1.5; // low leads are safer
      v -= val(c) * 0.15; // keep low cards when it doesn't matter... slightly prefer playing high
      v += (Math.random() - 0.5) * 0.6; // a little personality
      if (!best || v > best.v) best = { v, c };
    }
    return best.c;
  }

  root.Crib = { val, scoreHand, pegPoints, pileCount, canPlay, chooseDiscard, choosePeg, isRun, SUITNAME };
})(typeof window !== 'undefined' ? window : globalThis);
