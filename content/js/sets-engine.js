/* Constellations: a set-collecting card game. Rules engine and computer players, no screen code.
   Win by owning 3 complete sets of different colors. Each turn: draw 2 (5 if your hand is empty),
   play up to 3 cards, then keep at most 7 in hand. */
(function (root) {
  const COLORS = {
    brown:  { name: 'Pebble Moons',   hex: '#b98a66', size: 2, rent: [1, 2],       v: 1, names: ['Phobos', 'Deimos'] },
    light:  { name: 'Ice Comets',     hex: '#a6e6ff', size: 3, rent: [1, 2, 3],    v: 1, names: ['Halley', 'Encke', 'Hale-Bopp'] },
    pink:   { name: 'Rose Nebulae',   hex: '#f59fc8', size: 3, rent: [1, 2, 4],    v: 2, names: ['Rosette', 'Lagoon', 'Butterfly'] },
    orange: { name: 'Solar Fire',     hex: '#ffaf63', size: 3, rent: [1, 3, 5],    v: 2, names: ['Solar Flare', 'Corona', 'Sunspot'] },
    red:    { name: 'Red Giants',     hex: '#ff7474', size: 3, rent: [2, 3, 6],    v: 3, names: ['Betelgeuse', 'Antares', 'Aldebaran'] },
    yellow: { name: 'Golden Suns',    hex: '#ffdc6a', size: 3, rent: [2, 4, 6],    v: 3, names: ['Sol', 'Capella', 'Alpha Centauri'] },
    green:  { name: 'Auroras',        hex: '#62dba5', size: 3, rent: [2, 4, 7],    v: 4, names: ['Northern Lights', 'Southern Lights', 'Green Flash'] },
    blue:   { name: 'Deep Space',     hex: '#5a78ff', size: 2, rent: [3, 8],       v: 4, names: ['Andromeda', 'Milky Way'] },
    lane:   { name: 'Star Paths',     hex: '#a9b3c9', size: 4, rent: [1, 2, 3, 4], v: 2, names: ['Orion’s Belt', 'Big Dipper', 'Little Dipper', 'Southern Cross'] },
    tide:   { name: 'Moon & Tide',    hex: '#cfe3d6', size: 2, rent: [1, 2],       v: 2, names: ['The Moon', 'The Tides'] },
  };
  const ACTIONS = {
    blackhole: { name: 'Black Hole',    v: 5, n: 2,  text: 'Take a complete set from any player, including any Observatory or Temple.' },
    shield:    { name: 'Not Today',     v: 4, n: 3,  text: 'Cancel an action played against you. Can be played any time, even on someone else’s turn.' },
    shooting:  { name: 'Shooting Star', v: 1, n: 10, text: 'Draw 2 extra cards.' },
    swap:      { name: 'Orbit Swap',    v: 3, n: 3,  text: 'Swap one of your properties with another player’s. Not from a complete set.' },
    swipe:     { name: 'Moonlit Swipe', v: 3, n: 3,  text: 'Take one property from any player. Not from a complete set.' },
    collect:   { name: 'Tide Collector', v: 3, n: 3, text: 'One player of your choice pays you 5.' },
    party:     { name: 'Full Moon Party', v: 2, n: 3, text: 'Everyone pays you 2 to celebrate.' },
    observatory: { name: 'Observatory', v: 3, n: 3,  text: 'Add to a complete set to raise its rent by 3. Not on Star Paths or Moon & Tide.' },
    temple:    { name: 'Temple',        v: 4, n: 2,  text: 'Add to a complete set that has an Observatory to raise its rent by 4 more.' },
    eclipse:   { name: 'Eclipse',       v: 1, n: 2,  text: 'Play with a rent card to double the rent. Counts as one of your three plays.' },
  };
  const RENT_PAIRS = [['brown', 'light'], ['pink', 'orange'], ['red', 'yellow'], ['green', 'blue'], ['lane', 'tide']];
  const WILDS = [['blue', 'green', 4], ['green', 'lane', 4], ['tide', 'lane', 2], ['light', 'lane', 4], ['light', 'brown', 1], ['pink', 'orange', 2], ['pink', 'orange', 2], ['red', 'yellow', 3], ['red', 'yellow', 3]];
  const MONEY = [[1, 6], [2, 5], [3, 3], [4, 3], [5, 2], [10, 1]];

  function buildDeck() {
    const d = []; let id = 0;
    const add = (c) => d.push({ ...c, id: 'c' + id++ });
    for (const [v, n] of MONEY) for (let i = 0; i < n; i++) add({ k: 'money', v });
    for (const [a, A] of Object.entries(ACTIONS)) for (let i = 0; i < A.n; i++) add({ k: 'action', a, v: A.v, name: A.name });
    for (const pair of RENT_PAIRS) for (let i = 0; i < 2; i++) add({ k: 'rent', cs: pair, v: 1, name: 'Rent' });
    for (let i = 0; i < 3; i++) add({ k: 'rent', cs: 'any', v: 3, name: 'Wild Rent' });
    for (const [c, C] of Object.entries(COLORS)) C.names.forEach((nm) => add({ k: 'prop', c, v: C.v, name: nm }));
    for (const [a, b, v] of WILDS) add({ k: 'wild', cs: [a, b], as: a, v, name: 'Wild' });
    for (let i = 0; i < 2; i++) add({ k: 'wild', cs: 'any', as: null, v: 0, name: 'Rainbow Wild' });
    return d;
  }
  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  const colorOf = (c) => (c.k === 'prop' ? c.c : c.as);
  function setOf(p, color) { return p.sets[color] || (p.sets[color] = { cards: [], obs: null, temple: null }); }
  const propCount = (p, color) => (p.sets[color] ? p.sets[color].cards.length : 0);
  function isComplete(p, color) {
    const s = p.sets[color];
    if (!s || s.cards.length < COLORS[color].size) return false;
    return s.cards.some((c) => c.k === 'prop' || (c.k === 'wild' && c.cs !== 'any'));
  }
  const completeColors = (p) => Object.keys(COLORS).filter((c) => isComplete(p, c));
  const hasWon = (p) => completeColors(p).length >= 3;
  function rentFor(p, color) {
    const n = Math.min(propCount(p, color), COLORS[color].size);
    if (!n) return 0;
    let r = COLORS[color].rent[n - 1];
    const s = p.sets[color];
    if (isComplete(p, color)) { if (s.obs) r += 3; if (s.temple) r += 4; }
    return r;
  }
  const bankTotal = (p) => p.bank.reduce((a, c) => a + c.v, 0);
  function tableCards(p) {
    const out = [];
    for (const [color, s] of Object.entries(p.sets)) { for (const c of s.cards) out.push(c); if (s.obs) out.push(s.obs); if (s.temple) out.push(s.temple); }
    return out;
  }
  const worth = (p) => bankTotal(p) + tableCards(p).reduce((a, c) => a + c.v, 0);

  function removeFromTable(p, card) {
    for (const [color, s] of Object.entries(p.sets)) {
      const i = s.cards.indexOf(card);
      if (i >= 0) {
        s.cards.splice(i, 1);
        // a set that is no longer complete loses its buildings to the bank
        if (!isComplete(p, color)) {
          if (s.temple) { p.bank.push(s.temple); s.temple = null; }
          if (s.obs) { p.bank.push(s.obs); s.obs = null; }
        }
        if (!s.cards.length && !s.obs && !s.temple) delete p.sets[color];
        return true;
      }
      if (s.obs === card) { s.obs = null; return true; }
      if (s.temple === card) { s.temple = null; return true; }
    }
    return false;
  }
  function placeProp(p, card, color) {
    if (card.k === 'wild') card.as = color || card.as || (card.cs === 'any' ? bestColorFor(p, card) : card.cs[0]);
    setOf(p, colorOf(card)).cards.push(card);
  }
  function bestColorFor(p, card) {
    const opts = card.cs === 'any' ? Object.keys(COLORS) : card.cs;
    let best = opts[0], bv = -1;
    for (const c of opts) {
      const have = propCount(p, c), need = COLORS[c].size;
      if (have >= need) continue;
      const v = have / need + COLORS[c].rent[Math.min(have, need - 1)] * 0.05 + (have ? 0.5 : 0);
      if (v > bv) { bv = v; best = c; }
    }
    if (card.cs === 'any' && !propCount(p, best)) {
      const owned = opts.filter((c) => propCount(p, c) && !isComplete(p, c));
      if (owned.length) best = owned[0];
    }
    return best;
  }

  // ---------------- the game ----------------
  class Game {
    constructor(names, ui) {
      this.players = names.map((n, i) => ({ i, name: n, human: i === 0, hand: [], bank: [], sets: {} }));
      this.deck = shuffle(buildDeck());
      this.discard = [];
      this.ui = ui; // { log, changed, pay, useShield, discard, wait }
      this.turn = 0; this.plays = 0; this.over = false; this.winner = null;
      for (let r = 0; r < 5; r++) for (const p of this.players) p.hand.push(this.draw1());
    }
    draw1() {
      if (!this.deck.length) { this.deck = shuffle(this.discard); this.discard = []; }
      return this.deck.pop();
    }
    draw(p, n) { for (let i = 0; i < n; i++) { const c = this.draw1(); if (c) p.hand.push(c); } }
    get cur() { return this.players[this.turn]; }
    log(text, p) { this.ui.log && this.ui.log(text, p); }
    changed() { this.ui.changed && this.ui.changed(); }
    others(p) { return this.players.filter((q) => q !== p); }
    checkWin() {
      for (const p of this.players) if (hasWon(p) && !this.over) { this.over = true; this.winner = p; this.log(`<b>${p.name}</b> collected three complete sets!`, p); this.ui.won && this.ui.won(p); }
      return this.over;
    }

    startTurn() {
      const p = this.cur;
      this.plays = 0;
      this.draw(p, p.hand.length === 0 ? 5 : 2);
      this.changed();
    }
    async endTurn() {
      const p = this.cur;
      if (p.hand.length > 7) {
        const n = p.hand.length - 7;
        const drop = p.human ? await this.ui.discard(p, n) : aiDiscard(this, p, n);
        for (const c of drop) { p.hand.splice(p.hand.indexOf(c), 1); this.discard.push(c); }
        this.log(`<b>${p.name}</b> discards ${n}`, p);
      }
      this.turn = (this.turn + 1) % this.players.length;
      this.changed();
    }
    take(p, card) { const i = p.hand.indexOf(card); if (i >= 0) p.hand.splice(i, 1); this.plays++; }

    // --- plays (all return a promise; the UI awaits them) ---
    bankCard(p, card) {
      if (card.k === 'prop' || card.k === 'wild') return;
      this.take(p, card); p.bank.push(card);
      this.log(`<b>${p.name}</b> banks ${card.v}`, p); this.changed();
    }
    playProp(p, card, color) {
      this.take(p, card); placeProp(p, card, color);
      this.log(`<b>${p.name}</b> adds ${card.k === 'wild' ? 'a wild' : esc(card.name)} to ${COLORS[colorOf(card)].name}`, p);
      this.changed(); this.checkWin();
    }
    // take back a bank or property play made earlier this turn (until End turn)
    undoPlay(p, card) {
      if (p !== this.cur || this.over) return false;
      const bi = p.bank.indexOf(card);
      if (bi >= 0) p.bank.splice(bi, 1);
      else if (!removeFromTable(p, card)) return false;
      p.hand.push(card); this.plays = Math.max(0, this.plays - 1);
      this.log(`<b>${p.name}</b> takes back ${card.k === 'wild' ? 'a wild' : card.k === 'prop' ? esc(card.name) : 'a card'}`, p); this.changed();
      return true;
    }
    moveWild(p, card, color) {
      if (p !== this.cur || card.k !== 'wild') return;
      removeFromTable(p, card); placeProp(p, card, color); this.changed(); this.checkWin();
    }
    async shieldChain(actor, target, what) {
      // returns true if the action goes ahead
      let attacker = actor, defender = target, goes = true;
      for (;;) {
        const sh = defender.hand.find((c) => c.k === 'action' && c.a === 'shield');
        if (!sh) return goes;
        const use = defender.human ? await this.ui.useShield(defender, attacker, what, goes) : aiUseShield(this, defender, attacker, what, goes);
        if (!use) return goes;
        defender.hand.splice(defender.hand.indexOf(sh), 1); this.discard.push(sh);
        this.log(`<b>${defender.name}</b> plays Not Today!`, defender);
        this.ui.fx && this.ui.fx('shield', defender);
        goes = !goes;
        [attacker, defender] = [defender, attacker];
        this.changed();
      }
    }
    async collect(from, to, amount, why) {
      if (amount <= 0) return;
      const assets = from.bank.length + tableCards(from).filter((c) => c.v > 0).length;
      if (!assets) { this.log(`<b>${from.name}</b> has nothing to pay`, from); return; }
      const chosen = from.human ? await this.ui.pay(from, to, amount, why) : aiPay(this, from, amount);
      let paid = 0;
      for (const c of chosen) {
        paid += c.v;
        const bi = from.bank.indexOf(c);
        if (bi >= 0) { from.bank.splice(bi, 1); to.bank.push(c); continue; }
        removeFromTable(from, c);
        if (c.k === 'prop' || c.k === 'wild') placeProp(to, c, c.k === 'wild' ? (c.cs === 'any' ? bestColorFor(to, c) : c.as) : undefined);
        else to.bank.push(c);
      }
      this.log(`<b>${from.name}</b> pays <b>${to.name}</b> ${paid}`, from);
      this.changed(); this.checkWin();
    }
    async playAction(p, card, opt = {}) {
      this.take(p, card); this.discard.push(card);
      const A = card.k === 'rent' ? { name: card.name } : ACTIONS[card.a];
      const others = this.others(p);
      this.changed();
      switch (card.k === 'rent' ? 'rent' : card.a) {
        case 'shooting':
          this.draw(p, 2); this.log(`<b>${p.name}</b> plays Shooting Star and draws 2`, p); break;
        case 'party':
          this.log(`<b>${p.name}</b> throws a Full Moon Party!`, p);
          for (const q of others) { if (this.over) break; if (await this.shieldChain(p, q, { a: 'party', amount: 2 })) await this.collect(q, p, 2, 'Full Moon Party'); }
          break;
        case 'collect': {
          const q = opt.target; this.log(`<b>${p.name}</b> sends the Tide Collector to <b>${q.name}</b>`, p);
          if (await this.shieldChain(p, q, { a: 'collect', amount: 5 })) await this.collect(q, p, 5, 'Tide Collector');
          break;
        }
        case 'rent': {
          let amt = rentFor(p, opt.color);
          if (opt.eclipse) { this.take(p, opt.eclipse); this.discard.push(opt.eclipse); amt *= 2; }
          const targets = card.cs === 'any' ? [opt.target] : others;
          this.log(`<b>${p.name}</b> charges ${amt} rent for ${COLORS[opt.color].name}${opt.eclipse ? ' (Eclipse doubled it!)' : ''}`, p);
          for (const q of targets) { if (this.over) break; if (await this.shieldChain(p, q, { a: 'rent', amount: amt })) await this.collect(q, p, amt, 'Rent'); }
          break;
        }
        case 'swipe': {
          const { target: q, card: c } = opt;
          this.log(`<b>${p.name}</b> plays Moonlit Swipe on <b>${q.name}</b>’s ${esc(c.name === 'Wild' || c.name === 'Rainbow Wild' ? 'wild card' : c.name)}`, p);
          if (await this.shieldChain(p, q, { a: 'swipe', card: c })) { removeFromTable(q, c); placeProp(p, c, c.k === 'wild' ? bestColorFor(p, c) : undefined); }
          break;
        }
        case 'swap': {
          const { target: q, card: theirs, mine } = opt;
          this.log(`<b>${p.name}</b> plays Orbit Swap with <b>${q.name}</b>`, p);
          if (await this.shieldChain(p, q, { a: 'swap', card: theirs })) {
            removeFromTable(q, theirs); removeFromTable(p, mine);
            placeProp(p, theirs, theirs.k === 'wild' ? bestColorFor(p, theirs) : undefined);
            placeProp(q, mine, mine.k === 'wild' ? bestColorFor(q, mine) : undefined);
          }
          break;
        }
        case 'blackhole': {
          const { target: q, color } = opt;
          this.log(`<b>${p.name}</b> opens a Black Hole on <b>${q.name}</b>’s ${COLORS[color].name}!`, p);
          if (await this.shieldChain(p, q, { a: 'blackhole', color })) {
            const s = q.sets[color]; delete q.sets[color];
            const mine = setOf(p, color);
            mine.cards.push(...s.cards); mine.obs = mine.obs || s.obs; mine.temple = mine.temple || s.temple;
          }
          break;
        }
        case 'observatory': { const s = setOf(p, opt.color); s.obs = card; this.discard.pop(); this.log(`<b>${p.name}</b> builds an Observatory on ${COLORS[opt.color].name}`, p); break; }
        case 'temple': { const s = setOf(p, opt.color); s.temple = card; this.discard.pop(); this.log(`<b>${p.name}</b> builds a Temple on ${COLORS[opt.color].name}`, p); break; }
        case 'eclipse': case 'shield': break; // only playable with a rent card / as a reaction
      }
      this.changed(); this.checkWin();
    }

    // --- what a card can do right now (used by the UI and the AI) ---
    options(p, card) {
      const out = [];
      if (card.k === 'money') return [{ type: 'bank' }];
      if (card.k === 'prop') return [{ type: 'prop', color: card.c }];
      if (card.k === 'wild') return (card.cs === 'any' ? Object.keys(COLORS) : card.cs).map((c) => ({ type: 'prop', color: c }));
      out.push({ type: 'bank' });
      const others = this.others(p);
      if (card.k === 'rent') {
        const colors = (card.cs === 'any' ? Object.keys(COLORS) : card.cs).filter((c) => propCount(p, c) > 0);
        for (const c of colors) out.push({ type: 'rent', color: c, amount: rentFor(p, c) });
        return out;
      }
      switch (card.a) {
        case 'shooting': case 'party': out.push({ type: 'act' }); break;
        case 'collect': out.push({ type: 'act', needs: 'player' }); break;
        case 'swipe': if (others.some((q) => stealable(q).length)) out.push({ type: 'act', needs: 'prop' }); break;
        case 'swap': if (others.some((q) => stealable(q).length) && stealable(p).length) out.push({ type: 'act', needs: 'swap' }); break;
        case 'blackhole': if (others.some((q) => completeColors(q).length)) out.push({ type: 'act', needs: 'set' }); break;
        case 'observatory': { const cs = completeColors(p).filter((c) => c !== 'lane' && c !== 'tide' && !p.sets[c].obs); if (cs.length) out.push({ type: 'build', colors: cs }); break; }
        case 'temple': { const cs = completeColors(p).filter((c) => c !== 'lane' && c !== 'tide' && p.sets[c].obs && !p.sets[c].temple); if (cs.length) out.push({ type: 'build', colors: cs }); break; }
      }
      return out;
    }
  }
  function stealable(q) {
    const out = [];
    for (const [color, s] of Object.entries(q.sets)) if (!isComplete(q, color)) for (const c of s.cards) out.push(c);
    return out;
  }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ---------------- computer players ----------------
  function setValueTo(p, color, delta = 1) {
    // how much getting `delta` more cards of a color helps p
    const have = propCount(p, color), need = COLORS[color].size;
    if (have >= need) return 0.2;
    const after = Math.min(need, have + delta);
    let v = after / need * 4 + COLORS[color].v * 0.3;
    if (after === need) v += 6 + (completeColors(p).length >= 2 ? 50 : 0);
    return v;
  }
  function aiPay(g, p, amount) {
    // pay with money first, smallest pile that covers it, then the least useful properties
    const bank = p.bank.slice().sort((a, b) => a.v - b.v);
    const chosen = [];
    let sum = 0;
    // try to find an exact-ish combination from bank
    const total = bank.reduce((a, c) => a + c.v, 0);
    if (total >= amount) {
      // greedy from big to small without overshooting too much
      const desc = bank.slice().sort((a, b) => b.v - a.v);
      for (const c of desc) { if (sum >= amount) break; if (sum + c.v <= amount || desc.filter((x) => !chosen.includes(x)).every((x) => sum + x.v > amount)) { chosen.push(c); sum += c.v; } }
      if (sum < amount) for (const c of bank) if (!chosen.includes(c) && sum < amount) { chosen.push(c); sum += c.v; }
      return chosen;
    }
    chosen.push(...bank); sum = total;
    const props = tableCards(p).filter((c) => c.v > 0).map((c) => {
      let color = null; for (const [k, s] of Object.entries(p.sets)) if (s.cards.includes(c) || s.obs === c || s.temple === c) color = k;
      const keep = (isComplete(p, color) ? 20 : propCount(p, color) * 2) + (c.k === 'action' ? 1 : 0);
      return { c, keep };
    }).sort((a, b) => a.keep - b.keep || a.c.v - b.c.v);
    for (const { c } of props) { if (sum >= amount) break; chosen.push(c); sum += c.v; }
    return chosen;
  }
  function aiUseShield(g, me, attacker, what, goes) {
    if (!goes) return true; // my action got blocked: block back if I can
    if (what.a === 'blackhole') return true;
    if (what.a === 'swipe' || what.a === 'swap') {
      let color = null; for (const [k, s] of Object.entries(me.sets)) if (s.cards.includes(what.card)) color = k;
      return color && propCount(me, color) >= COLORS[color].size - 1;
    }
    return (what.amount || 0) >= 4 && worth(me) > 0;
  }
  function aiDiscard(g, p, n) {
    return p.hand.slice().sort((a, b) => keepScore(p, a) - keepScore(p, b)).slice(0, n);
  }
  function keepScore(p, c) {
    if (c.k === 'prop' || c.k === 'wild') return 10 + setValueTo(p, c.k === 'prop' ? c.c : bestColorFor(p, c));
    if (c.k === 'action' && (c.a === 'shield' || c.a === 'blackhole')) return 30;
    return c.v;
  }
  // choose one play for the AI, or null to stop
  function aiChoose(g, p) {
    const others = g.others(p);
    const cands = [];
    const urgent = others.some((q) => completeColors(q).length >= 2);
    for (const card of p.hand) {
      if (card.k === 'action' && (card.a === 'shield' || card.a === 'eclipse')) continue;
      for (const o of g.options(p, card)) {
        let score = -1, opt = {};
        if (o.type === 'bank') {
          const b = bankTotal(p);
          score = card.k === 'money' ? 4 + card.v * 0.3 - (b > 15 ? 3 : 0) : (b < 4 ? 1.5 + card.v * 0.2 : 0.2);
          if (card.k === 'action' && card.a === 'blackhole') score = -1;
        } else if (o.type === 'prop') {
          score = 8 + setValueTo(p, o.color);
        } else if (o.type === 'rent') {
          const victims = card.cs === 'any' ? [others.slice().sort((a, b) => worth(b) - worth(a))[0]] : others;
          const gain = victims.reduce((a, q) => a + Math.min(o.amount, worth(q)), 0);
          const ecl = p.hand.find((c) => c.k === 'action' && c.a === 'eclipse');
          opt = { color: o.color, target: victims[0] };
          if (ecl && g.plays <= 1 && o.amount >= 3) { opt.eclipse = ecl; score = gain * 2 * 1.1; } else score = gain * 1.1;
          if (o.amount < 2) score -= 2;
        } else if (o.type === 'build') {
          opt = { color: o.colors[0] }; score = 7;
        } else if (o.type === 'act') {
          switch (card.a) {
            case 'shooting': score = 9 + (g.plays === 0 ? 2 : 0); break;
            case 'party': score = others.reduce((a, q) => a + Math.min(2, worth(q)), 0) * 1.2; break;
            case 'collect': { const q = others.slice().sort((a, b) => worth(b) - worth(a))[0]; opt = { target: q }; score = Math.min(5, worth(q)) * 1.2; break; }
            case 'blackhole': {
              let best = null;
              for (const q of others) for (const c of completeColors(q)) { const v = 30 + rentFor(q, c) + (completeColors(p).length >= 2 ? 100 : 0) + (completeColors(q).length >= 2 ? 40 : 0); if (!best || v > best.v) best = { v, q, c }; }
              if (best) { opt = { target: best.q, color: best.c }; score = best.v; }
              break;
            }
            case 'swipe': {
              let best = null;
              for (const q of others) for (const c of stealable(q)) {
                const color = c.k === 'prop' ? c.c : (c.cs === 'any' ? bestColorFor(p, c) : (propCount(p, c.cs[0]) >= propCount(p, c.cs[1]) ? c.cs[0] : c.cs[1]));
                const v = setValueTo(p, color) + c.v * 0.5 + (urgent && completeColors(q).length >= 2 ? 4 : 0);
                if (!best || v > best.v) best = { v, q, c };
              }
              if (best) { opt = { target: best.q, card: best.c }; score = 6 + best.v; }
              break;
            }
            case 'swap': {
              const mine = stealable(p).slice().sort((a, b) => setValueTo(p, colorOf(a)) - setValueTo(p, colorOf(b)))[0];
              let best = null;
              for (const q of others) for (const c of stealable(q)) {
                const color = c.k === 'prop' ? c.c : colorOf(c);
                if (color === colorOf(mine)) continue;
                const v = setValueTo(p, color) - setValueTo(p, colorOf(mine), -1) * 0.3;
                if (!best || v > best.v) best = { v, q, c };
              }
              if (best && mine && best.v > 3) { opt = { target: best.q, card: best.c, mine }; score = 4 + best.v; }
              break;
            }
          }
        }
        if (score > 0) cands.push({ card, o, opt, score });
      }
    }
    cands.sort((a, b) => b.score - a.score);
    return cands[0] || null;
  }
  async function aiTurn(g, wait) {
    const p = g.cur;
    while (g.plays < 3 && !g.over) {
      const c = aiChoose(g, p);
      if (!c) break;
      await wait(900);
      if (g.over) break;
      if (c.o.type === 'bank') g.bankCard(p, c.card);
      else if (c.o.type === 'prop') g.playProp(p, c.card, c.o.color);
      else await g.playAction(p, c.card, c.opt);
      // tidy wilds into their best spots
      for (const card of tableCards(p)) if (card.k === 'wild' && !isCompleteAt(p, card)) { const best = bestColorFor(p, card); if (best !== card.as && (card.cs === 'any' || card.cs.includes(best))) { removeFromTable(p, card); placeProp(p, card, best); } }
      g.checkWin();
    }
  }
  function isCompleteAt(p, card) { return isComplete(p, card.as); }

  root.SetsGame = { Game, COLORS, ACTIONS, colorOf, isComplete, completeColors, rentFor, bankTotal, tableCards, stealable, propCount, worth, aiTurn, bestColorFor };
})(typeof window !== 'undefined' ? window : globalThis);
