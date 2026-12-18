/* Constellations: the screen for the set-collecting card game. */
(function () {
  const { Store, esc } = B;
  const G = SetsGame;
  const { COLORS, ACTIONS } = G;
  const CPU_NAMES = ['Vega', 'Sirius', 'Lyra', 'Altair'];
  const GLYPH = { blackhole: 'orbit', shield: 'shield', shooting: 'wand-sparkles', swap: 'arrow-left-right', swipe: 'hand', collect: 'coins', party: 'party-popper', observatory: 'telescope', temple: 'landmark', eclipse: 'eclipse' };
  const ico = (name) => `<div class="sc-glyph">${I(name)}</div>`;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let el, g = null, logLines = [], waiting = null, seen = new Set(), busy = false;
  let pending = []; // bank and property plays this turn that she can still take back
  const stats = () => Store.get('setsStats', { wins: 0, games: 0 });

  // ---------- cards ----------
  function band(card) {
    if (card.k === 'prop') return `background:${COLORS[card.c].hex}`;
    if (card.k === 'wild' && card.cs === 'any') return 'background:linear-gradient(90deg,#ff7474,#ffaf63,#ffdc6a,#62dba5,#a6e6ff,#5a78ff,#f59fc8)';
    if (card.k === 'wild') return `background:linear-gradient(90deg,${COLORS[card.cs[0]].hex} 50%,${COLORS[card.cs[1]].hex} 50%)`;
    if (card.k === 'rent' && card.cs !== 'any') return `background:linear-gradient(90deg,${COLORS[card.cs[0]].hex} 50%,${COLORS[card.cs[1]].hex} 50%)`;
    if (card.k === 'rent') return 'background:linear-gradient(90deg,#ff7474,#ffaf63,#ffdc6a,#62dba5,#a6e6ff,#5a78ff,#f59fc8)';
    return '';
  }
  function cardHTML(card, { cls = '', small = false } = {}) {
    const isNew = !seen.has(card.id); seen.add(card.id);
    const v = card.v ? `<span class="sc-v">${card.v}</span>` : '';
    let body = '';
    if (card.k === 'money') body = `<div class="sc-money">${card.v}<small>${I('sparkle')}</small></div>`;
    else if (card.k === 'prop') {
      const C = COLORS[card.c];
      body = `<div class="sc-band" style="${band(card)}"></div><div class="sc-name">${esc(card.name)}</div><div class="sc-set">${esc(C.name)}</div>
        ${small ? '' : `<div class="sc-rent">${C.rent.map((r, i) => `<span>${i + 1}${i + 1 === C.size ? '★' : ''} → ${r}</span>`).join('')}</div>`}`;
    } else if (card.k === 'wild') {
      const label = card.cs === 'any' ? 'Rainbow Wild' : `${COLORS[card.cs[0]].name} or ${COLORS[card.cs[1]].name}`;
      body = `<div class="sc-band" style="${band(card)}"></div><div class="sc-name">Wild</div><div class="sc-set">${esc(label)}</div>${card.as ? `<div class="sc-as">as ${esc(COLORS[card.as].name)}</div>` : ''}`;
    } else if (card.k === 'rent') {
      body = `<div class="sc-band" style="${band(card)}"></div>${ico('repeat')}<div class="sc-name">${card.cs === 'any' ? 'Wild Rent' : 'Rent'}</div>
        ${small ? '' : `<div class="sc-text">${card.cs === 'any' ? 'Charge one player rent for any of your colors.' : `Everyone pays you rent for ${esc(COLORS[card.cs[0]].name)} or ${esc(COLORS[card.cs[1]].name)}.`}</div>`}`;
    } else {
      const A = ACTIONS[card.a];
      body = `${ico(GLYPH[card.a])}<div class="sc-name">${esc(A.name)}</div>${small ? '' : `<div class="sc-text">${esc(A.text)}</div>`}`;
    }
    return `<div class="sc ${card.k} ${small ? 'small' : ''} ${isNew ? 'pop' : ''} ${cls}" data-id="${card.id}">${v}${body}</div>`;
  }
  const find = (id) => {
    for (const p of g.players) {
      const c = p.hand.concat(p.bank, G.tableCards(p)).find((x) => x.id === id);
      if (c) return c;
    }
    return null;
  };

  // ---------- UI hooks the engine calls ----------
  const ui = {
    log(text, p) { logLines.unshift({ text, me: p && p.human }); logLines = logLines.slice(0, 30); },
    changed() { render(); },
    won(p) {
      B.played('sets'); const st = stats(); st.games++; if (p.human) st.wins++; Store.set('setsStats', st);
      setTimeout(() => {
        if (p.human) { Sound.win(); B.burst(innerWidth / 2, innerHeight / 2, 44, 280); } else Sound.soft();
        B.modal(`<div class="big-ico">${p.human ? '✦' : '☾'}</div><h2>${p.human ? 'You did it!' : esc(p.name) + ' wins'}</h2>
          <p>${p.human ? 'Three complete constellations. The sky is yours.' : 'They gathered three complete sets first. Next time!'}<br>Record: ${st.wins} wins in ${st.games} games</p>
          <div class="actions"><button class="btn" id="stAgain">Play again</button><button class="btn ghost" data-close>Close</button></div>`);
        document.getElementById('stAgain').addEventListener('click', () => { B.closeModal(); g = null; render(); });
      }, 700);
    },
    fx(kind, p) { if (kind === 'shield') { Sound.sparkle(); B.toast(`${p.name} said Not Today! ✧`); } },
    pay(from, to, amount, why) {
      return new Promise((resolve) => {
        const assets = from.bank.concat(G.tableCards(from).filter((c) => c.v > 0));
        const total = assets.reduce((a, c) => a + c.v, 0);
        const sel = new Set();
        const draw = () => {
          const sum = assets.filter((c) => sel.has(c.id)).reduce((a, c) => a + c.v, 0);
          const ok = sum >= amount || sel.size === assets.length;
          const box = B.modal(`<div class="eyebrow">${esc(why)}</div><h2>Pay ${esc(to.name)} ${amount}</h2>
            <p>${total <= amount ? 'You don’t have enough, so everything you have goes to them.' : 'Choose cards worth at least ' + amount + '. There’s no change given.'}</p>
            <div class="pay-grid">${assets.map((c) => cardHTML(c, { small: true, cls: 'pick ' + (sel.has(c.id) ? 'sel' : '') })).join('')}</div>
            <div class="count-total">Selected: ${sum} of ${amount}</div>
            <div class="actions"><button class="btn" id="payOk" ${ok ? '' : 'disabled'}>Pay</button></div>`, { dismiss: false });
          box.querySelectorAll('.sc.pick').forEach((cd) => cd.addEventListener('click', () => { sel.has(cd.dataset.id) ? sel.delete(cd.dataset.id) : sel.add(cd.dataset.id); Sound.tap(); draw(); }));
          box.querySelector('#payOk').addEventListener('click', () => { B.closeModal(); resolve(assets.filter((c) => sel.has(c.id))); });
        };
        if (total <= amount) { assets.forEach((c) => sel.add(c.id)); }
        else { // pre-pick an easy payment from money
          let s = 0; for (const c of from.bank.slice().sort((a, b) => b.v - a.v)) if (s < amount) { sel.add(c.id); s += c.v; }
        }
        draw();
      });
    },
    useShield(me, attacker, what, goes) {
      return new Promise((resolve) => {
        const desc = { party: 'wants 2 for the Full Moon Party', collect: 'wants 5 with the Tide Collector', rent: `charges you ${what.amount} rent`, swipe: 'wants to take one of your properties', swap: 'wants to swap properties with you', blackhole: 'wants your whole complete set!' }[what.a];
        const text = goes ? `${esc(attacker.name)} ${desc}.` : `${esc(attacker.name)} blocked your card with Not Today.`;
        B.modal(`<div class="big-ico">✧</div><h2>Play Not Today?</h2><p>${text}<br>You have a Not Today card. Use it to ${goes ? 'stop this' : 'block their block'}?</p>
          <div class="actions"><button class="btn" id="shYes">Use Not Today</button><button class="btn ghost" id="shNo">Let it happen</button></div>`, { dismiss: false });
        document.getElementById('shYes').onclick = () => { B.closeModal(); resolve(true); };
        document.getElementById('shNo').onclick = () => { B.closeModal(); resolve(false); };
      });
    },
    discard(p, n) {
      return new Promise((resolve) => {
        const sel = new Set();
        const draw = () => {
          const box = B.modal(`<div class="eyebrow">End of turn</div><h2>Discard ${n}</h2><p>You can keep 7 cards in your hand.</p>
            <div class="pay-grid">${p.hand.map((c) => cardHTML(c, { small: true, cls: 'pick ' + (sel.has(c.id) ? 'sel' : '') })).join('')}</div>
            <div class="actions"><button class="btn" id="dOk" ${sel.size === n ? '' : 'disabled'}>Discard</button></div>`, { dismiss: false });
          box.querySelectorAll('.sc.pick').forEach((cd) => cd.addEventListener('click', () => {
            if (sel.has(cd.dataset.id)) sel.delete(cd.dataset.id); else if (sel.size < n) sel.add(cd.dataset.id);
            Sound.tap(); draw();
          }));
          box.querySelector('#dOk').addEventListener('click', () => { B.closeModal(); resolve(p.hand.filter((c) => sel.has(c.id))); });
        };
        draw();
      });
    },
  };

  // ---------- turns ----------
  function newGame(n) {
    seen = new Set(); logLines = [];
    g = new G.Game(['Bubsy'].concat(CPU_NAMES.slice(0, n)), ui);
    g.turn = 0;
    ui.log('A new sky. Collect three complete sets to win!');
    Sound.card();
    beginTurn();
  }
  async function beginTurn() {
    if (!g || g.over) return;
    g.startTurn();
    const p = g.cur;
    if (p.human) { Sound.chime(2); render(); return; }
    busy = true; render();
    await sleep(700);
    await G.aiTurn(g, sleep);
    if (g.over) { busy = false; return; }
    await sleep(500);
    await g.endTurn();
    busy = false;
    beginTurn();
  }
  async function endMyTurn() {
    if (!g || busy || !g.cur.human || g.over) return;
    busy = true; pending = [];
    await g.endTurn();
    busy = false;
    beginTurn();
  }

  async function clickHand(id) {
    if (!g || busy || !g.cur.human || g.over) return;
    if (g.plays >= 3) { B.toast('You’ve used your 3 plays · end your turn'); return; }
    const p = g.cur, card = p.hand.find((c) => c.id === id);
    if (!card) return;
    const opts = g.options(p, card);
    // money and properties go straight down: one click, no questions. Click them again to take them back.
    if (card.k === 'money' || card.k === 'prop') { doOption(card, opts[0]); return; }
    if (card.k === 'wild') {
      const color = opts.length === 1 ? opts[0].color : await pickColor(opts.map((o) => o.color), 'Add this wild to which set?');
      if (color) doOption(card, { type: 'prop', color });
      return;
    }
    if (card.k === 'action' && card.a === 'shield' && opts.length === 1) { sheet(card, opts, 'Not Today is saved for when someone plays a card against you. You can also bank it.'); return; }
    if (card.k === 'action' && card.a === 'eclipse') { sheet(card, opts, 'Play Eclipse together with a rent card to double it. Pick the rent card first.'); return; }
    sheet(card, opts);
  }
  function sheet(card, opts, note) {
    const p = g.cur;
    const label = (o) => {
      if (o.type === 'bank') return `Put in your bank · ${card.v} ✦`;
      if (o.type === 'prop') return `Add to ${COLORS[o.color].name}`;
      if (o.type === 'rent') return `Charge ${o.amount} rent for ${COLORS[o.color].name}`;
      if (o.type === 'build') return 'Build it';
      return `Play ${card.k === 'action' ? ACTIONS[card.a].name : 'it'}`;
    };
    const box = B.modal(`<div class="sheet-card">${cardHTML(card)}</div>
      ${note ? `<p>${esc(note)}</p>` : opts.length ? '' : '<p>This card can’t be played right now.</p>'}
      <div class="sheet-opts">${opts.map((o, i) => `<button class="btn ${o.type === 'bank' && opts.length > 1 ? 'ghost' : ''}" data-o="${i}">${esc(label(o))}</button>`).join('')}
      <button class="btn ghost" data-close>Cancel</button></div>`);
    box.querySelectorAll('[data-o]').forEach((b) => b.addEventListener('click', () => { B.closeModal(); doOption(card, opts[+b.dataset.o]); }));
  }
  async function doOption(card, o) {
    const p = g.cur;
    if (o.type === 'bank') { g.bankCard(p, card); pending.push(card); Sound.card(); render(); return; }
    if (o.type === 'prop') { g.playProp(p, card, o.color); pending.push(card); Sound.card(); render(); return; }
    pending = []; // an action changes the table, so what came before it is settled
    if (o.type === 'build') {
      const color = o.colors.length === 1 ? o.colors[0] : await pickColor(o.colors, 'Build on which set?');
      if (!color) return;
      busy = true; await g.playAction(p, card, { color }); busy = false; Sound.chime(3); render(); return;
    }
    const opt = {};
    if (o.type === 'rent') {
      opt.color = o.color;
      if (card.cs === 'any') { opt.target = await pickPlayer('Who pays the rent?'); if (!opt.target) return; }
      const ecl = p.hand.find((c) => c.k === 'action' && c.a === 'eclipse');
      if (ecl && g.plays <= 1) {
        const yes = await confirm2('Add an Eclipse?', `Double this rent to ${o.amount * 2} by also playing your Eclipse card. It uses one more play.`, 'Double it', 'No, just rent');
        if (yes) opt.eclipse = ecl;
      }
    } else if (card.a === 'collect') {
      opt.target = await pickPlayer('Who pays you 5?'); if (!opt.target) return;
    } else if (card.a === 'swipe') {
      const pick = await pickProperty('Take which property?', g.others(p)); if (!pick) return; Object.assign(opt, pick);
    } else if (card.a === 'swap') {
      const pick = await pickProperty('Which property do you want?', g.others(p)); if (!pick) return;
      const mine = await pickProperty('Which of yours do you give?', [p]); if (!mine) return;
      Object.assign(opt, pick); opt.mine = mine.card;
    } else if (card.a === 'blackhole') {
      const pick = await pickSet(); if (!pick) return; Object.assign(opt, pick);
    }
    busy = true; render();
    Sound.card();
    await g.playAction(p, card, opt);
    busy = false; render();
  }
  function pickPlayer(title) {
    return new Promise((resolve) => {
      const others = g.others(g.cur);
      if (others.length === 1) return resolve(others[0]);
      const box = B.modal(`<h2>${esc(title)}</h2><div class="sheet-opts">${others.map((q, i) => `<button class="btn ghost" data-p="${i}">${esc(q.name)} · ${G.worth(q)} ✦ on the table and in the bank</button>`).join('')}<button class="btn ghost" id="pkCancel">Cancel</button></div>`, { dismiss: false });
      box.querySelectorAll('[data-p]').forEach((b) => b.addEventListener('click', () => { B.closeModal(); resolve(others[+b.dataset.p]); }));
      box.querySelector('#pkCancel').addEventListener('click', () => { B.closeModal(); resolve(null); });
    });
  }
  function pickProperty(title, players) {
    return new Promise((resolve) => {
      const box = B.modal(`<h2>${esc(title)}</h2>${players.map((q, i) => {
        const cs = G.stealable(q);
        return cs.length ? `<div class="eyebrow" style="margin:12px 0 6px">${esc(q.name)}</div><div class="pay-grid">${cs.map((c) => cardHTML(c, { small: true, cls: 'pick' }).replace('data-id', `data-q="${i}" data-id`)).join('')}</div>` : '';
      }).join('')}<p style="margin-top:12px">Cards in complete sets can’t be taken this way.</p><div class="actions"><button class="btn ghost" id="pkCancel">Cancel</button></div>`, { dismiss: false });
      box.querySelectorAll('.sc.pick').forEach((cd) => cd.addEventListener('click', () => { B.closeModal(); resolve({ target: players[+cd.dataset.q], card: find(cd.dataset.id) }); }));
      box.querySelector('#pkCancel').addEventListener('click', () => { B.closeModal(); resolve(null); });
    });
  }
  function pickSet() {
    return new Promise((resolve) => {
      const opts = [];
      for (const q of g.others(g.cur)) for (const c of G.completeColors(q)) opts.push({ target: q, color: c });
      const box = B.modal(`<h2>Swallow which set?</h2><div class="sheet-opts">${opts.map((o, i) => `<button class="btn ghost" data-i="${i}"><span class="dot" style="background:${COLORS[o.color].hex}"></span>${esc(o.target.name)}’s ${esc(COLORS[o.color].name)}</button>`).join('')}<button class="btn ghost" id="pkCancel">Cancel</button></div>`, { dismiss: false });
      box.querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => { B.closeModal(); resolve(opts[+b.dataset.i]); }));
      box.querySelector('#pkCancel').addEventListener('click', () => { B.closeModal(); resolve(null); });
    });
  }
  function pickColor(colors, title) {
    return new Promise((resolve) => {
      const box = B.modal(`<h2>${esc(title)}</h2><div class="sheet-opts">${colors.map((c) => `<button class="btn ghost" data-c="${c}"><span class="dot" style="background:${COLORS[c].hex}"></span>${esc(COLORS[c].name)}</button>`).join('')}<button class="btn ghost" id="pkCancel">Cancel</button></div>`, { dismiss: false });
      box.querySelectorAll('[data-c]').forEach((b) => b.addEventListener('click', () => { B.closeModal(); resolve(b.dataset.c); }));
      box.querySelector('#pkCancel').addEventListener('click', () => { B.closeModal(); resolve(null); });
    });
  }
  function confirm2(title, text, yes, no) {
    return new Promise((resolve) => {
      B.modal(`<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="actions"><button class="btn" id="cfY">${esc(yes)}</button><button class="btn ghost" id="cfN">${esc(no)}</button></div>`, { dismiss: false });
      document.getElementById('cfY').onclick = () => { B.closeModal(); resolve(true); };
      document.getElementById('cfN').onclick = () => { B.closeModal(); resolve(false); };
    });
  }
  function takeBack(id) {
    if (!g || busy || !g.cur.human || g.over) return;
    const card = pending.find((c) => c.id === id);
    if (!card || !g.undoPlay(g.players[0], card)) return;
    pending = pending.filter((c) => c !== card);
    Sound.flip(1); render();
  }
  async function clickTableWild(id) {
    if (!g || busy || !g.cur.human) return;
    if (pending.some((c) => c.id === id)) return takeBack(id);
    const p = g.players[0], card = G.tableCards(p).find((c) => c.id === id);
    if (!card || card.k !== 'wild') return;
    const colors = (card.cs === 'any' ? Object.keys(COLORS) : card.cs).filter((c) => c !== card.as);
    const color = await pickColor(colors, 'Move this wild to…');
    if (color) { g.moveWild(p, card, color); Sound.tap(); }
  }

  // ---------- render ----------
  function setsHTML(p, small) {
    const keys = Object.keys(p.sets);
    if (!keys.length) return '<div class="st-empty">No properties yet</div>';
    return keys.map((color) => {
      const s = p.sets[color], C = COLORS[color], full = G.isComplete(p, color);
      if (small) return `<div class="st-mini ${full ? 'full' : ''}" title="${esc(C.name)}: ${s.cards.length} of ${C.size}"><span style="background:${C.hex}"></span>${s.cards.length}/${C.size}${s.obs ? ' ⌂' : ''}${s.temple ? '⛩' : ''}</div>`;
      return `<div class="st-set ${full ? 'full' : ''}"><div class="st-head"><span style="background:${C.hex}"></span>${esc(C.name)} · ${Math.min(s.cards.length, C.size)}/${C.size}${full ? ' ★' : ''}<b>rent ${G.rentFor(p, color)}</b></div>
        <div class="st-stack">${s.cards.map((c) => cardHTML(c, { small: true, cls: (c.k === 'wild' ? 'wildt ' : '') + (pending.includes(c) ? 'pend' : '') })).join('')}${s.obs ? cardHTML(s.obs, { small: true }) : ''}${s.temple ? cardHTML(s.temple, { small: true }) : ''}</div></div>`;
    }).join('');
  }
  function render() {
    el = document.getElementById('view-sets');
    if (!el) return;
    const st = stats();
    if (!g) {
      const last = Store.get('setsCPUs', 2);
      el.innerHTML = `<div class="stg" style="display:flex;align-items:center;justify-content:center;min-height:72vh">
        <div class="glass" style="padding:46px 56px;text-align:center;max-width:620px">
          <div class="big-ico" style="font-size:52px">✶</div>
          <h1 style="font-size:52px;font-weight:400;margin:8px 0">Constellations</h1>
          <p style="color:var(--muted);line-height:1.6">Collect star properties, bank your stardust, charge rent and play sneaky cosmic actions.<br>The first to complete <b style="color:var(--mint2)">three full sets</b> of different colors wins.</p>
          <div class="eyebrow" style="margin:22px 0 10px">How many computer players?</div>
          <div class="cpu-pick">${[1, 2, 3, 4].map((n) => `<button class="${n === last ? 'on' : ''}" data-n="${n}">${n}</button>`).join('')}</div>
          ${st.games ? `<p style="color:var(--muted);margin-top:16px">Record: ${st.wins} wins in ${st.games} games</p>` : ''}
          <div class="actions" style="display:flex;gap:10px;justify-content:center;margin-top:22px"><button class="btn" id="stStart">Start the game</button><button class="btn ghost" id="stHelp">How to play</button></div>
        </div></div>`;
      let n = last;
      el.querySelectorAll('.cpu-pick button').forEach((b) => b.addEventListener('click', () => { n = +b.dataset.n; Store.set('setsCPUs', n); el.querySelectorAll('.cpu-pick button').forEach((x) => x.classList.toggle('on', x === b)); Sound.tap(); }));
      el.querySelector('#stStart').addEventListener('click', () => newGame(n));
      el.querySelector('#stHelp').addEventListener('click', help);
      return;
    }
    const me = g.players[0];
    const myTurn = g.cur.human && !g.over;
    el.innerHTML = `<div class="stg">
      <div class="game-head"><div><div class="eyebrow">${myTurn ? 'Your turn' : esc(g.cur.name) + ' is playing…'} · ${g.deck.length} cards in the deck</div><h1>Constellations</h1></div>
        <div class="tools"><button class="btn ghost small" id="stHelp">How to play</button><button class="btn ghost small" id="stQuit">New game</button></div></div>
      <div class="st-opps">${g.players.slice(1).map((q) => `<div class="glass st-opp ${g.cur === q ? 'turn' : ''}">
        <div class="st-opp-h"><b>${esc(q.name)}</b><span>✋ ${q.hand.length} · ${G.bankTotal(q)} ✦ banked · ${G.completeColors(q).length}/3 sets</span></div>
        <div class="st-minis">${setsHTML(q, true)}</div></div>`).join('')}</div>
      <div class="st-mid">
        <div class="glass st-mine">
          <div class="st-mine-h"><div class="eyebrow">Your sky · ${G.completeColors(me).length} of 3 complete sets</div><div class="st-bank">Bank <b>${G.bankTotal(me)} ✦</b></div></div>
          <div class="st-sets">${setsHTML(me, false)}</div>
        </div>
        <div class="glass st-side">
          <div class="eyebrow">Plays this turn</div>
          <div class="st-plays">${[0, 1, 2].map((i) => `<span class="${myTurn && i < g.plays ? 'used' : ''} ${myTurn ? '' : 'off'}"></span>`).join('')}</div>
          ${myTurn && pending.length ? `<div class="st-pend"><div class="st-pend-h">Played this turn · click to take back</div><div class="st-pend-row">${pending.map((c) => cardHTML(c, { small: true, cls: 'pend' })).join('')}</div></div>` : ''}
          <button class="btn" id="stEnd" ${myTurn && !busy ? '' : 'disabled'}>End turn</button>
          <div class="cb-log st-log">${logLines.map((l) => `<div class="${l.me ? 'me' : ''}">${l.text}</div>`).join('')}</div>
        </div>
      </div>
      <div class="st-hand" style="--n:${me.hand.length}">${me.hand.map((c, i) => `<div class="slot" style="--i:${i - (me.hand.length - 1) / 2}" data-id="${c.id}">${cardHTML(c, { cls: (myTurn && g.plays < 3 ? 'clickable' : '') + ' fan' })}</div>`).join('')}</div>
    </div>`;
    el.querySelectorAll('.st-hand .slot').forEach((c) => {
      c.addEventListener('click', () => clickHand(c.dataset.id));
      c.addEventListener('mouseenter', () => Sound.key());
    });
    el.querySelectorAll('.st-mine .sc.wildt').forEach((c) => c.addEventListener('click', () => clickTableWild(c.dataset.id)));
    el.querySelectorAll('.st-mine .sc.pend:not(.wildt), .st-pend .sc').forEach((c) => c.addEventListener('click', () => takeBack(c.dataset.id)));
    el.querySelector('#stEnd').addEventListener('click', endMyTurn);
    el.querySelector('#stHelp').addEventListener('click', help);
    el.querySelector('#stQuit').addEventListener('click', () => {
      if (g.over) { g = null; return render(); }
      B.modal(`<h2>Start over?</h2><p>This game will end.</p><div class="actions"><button class="btn" id="qY">New game</button><button class="btn ghost" data-close>Keep playing</button></div>`);
      document.getElementById('qY').onclick = () => { B.closeModal(); g = null; render(); };
    });
  }
  function help() {
    B.modal(`<div class="big-ico">✶</div><h2>How to play</h2>
      <div style="text-align:left;color:var(--muted);line-height:1.6;font-size:14.5px">
      <p><b>Goal:</b> be first to have <b>3 complete sets</b> of different colors on the table. Each property card shows how many make a full set (★).</p>
      <p><b>Your turn:</b> you draw 2 cards (5 if your hand is empty), then play up to <b>3 cards</b>. Click a card to see what it can do:</p>
      <p>· <b>Properties</b> go on your table. <b>Wilds</b> can be any of their colors; click one on your table to move it.<br>
      · <b>Money</b>, and any action card, can go in your bank to pay others with.<br>
      · <b>Rent</b> makes others pay you for a color you own. Full sets charge the most.<br>
      · <b>Actions:</b> Shooting Star (draw 2), Full Moon Party (everyone pays 2), Tide Collector (one player pays 5), Moonlit Swipe (take a property), Orbit Swap (trade properties), Black Hole (take a whole complete set), Observatory and Temple (more rent on a full set), Eclipse (double a rent).</p>
      <p><b>Not Today</b> cancels a card played against you. When someone targets you and you hold one, you’ll be asked.</p>
      <p><b>Paying:</b> you choose what to pay with, from your bank or your table. There’s no change. Your hand is safe.</p>
      <p>At the end of your turn you can keep up to 7 cards.</p></div>
      <div class="actions"><button class="btn" data-close>Got it</button></div>`);
  }
  function status() {
    const st = stats();
    if (g && !g.over) return { text: 'Game in progress', extra: `${G.completeColors(g.players[0]).length}/3 sets` };
    return { text: 'Start a game', extra: st.games ? `${st.wins} wins` : '' };
  }
  B.views.sets = { render, onShow: render, status };
})();
