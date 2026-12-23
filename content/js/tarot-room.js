/* The tarot room: a full-screen place to do a reading. Shuffle and cut, choose the cards from a fan (or have
   them dealt), turn them over, read each one, then keep notes. Music controls sit at the bottom throughout.
   A reading is saved the moment its cards are on the table, so closing the room never loses it. */
(function () {
  const { Store, Dates, esc } = B;
  const { CARDS, SUITS } = TarotCards;
  let room = null, stage, spread, r, d, items, order, step, sel, tab, need, saveT, pile, fanN, busy, tok;
  const $ = (s) => room.querySelector(s);
  const later = (f, ms) => { const t = tok; setTimeout(() => { if (room && t === tok) f(); }, ms); };

  // ---- in and out ----
  function build() {
    room = document.createElement('div'); room.className = 'rm'; tok = {};
    room.innerHTML = `<div class="rm-top"><div class="rm-title"><div class="eyebrow">${esc(spread.name)}</div><div class="rm-q">${esc(r.q)}</div></div>
        <div class="rm-tools"><button class="rm-b" id="rmShare" hidden>${I('share')}Share</button><button class="rm-b ic" id="rmFull" title="Full screen" aria-label="Full screen">${I('maximize-2')}</button><button class="rm-b ic" id="rmX" title="Close" aria-label="Close">${I('x')}</button></div></div>
      <div class="rm-stage" id="rmStage"></div>
      <div class="rm-foot" id="rmFoot"></div>
      <aside class="rm-panel" id="rmPanel"></aside>
      <div class="rm-deck"><button id="rmDeck"><i></i><span></span></button><div id="rmInfo"></div></div>
      <div class="rm-pop" id="rmPop"></div>
      <div class="br-music glass rm-music" id="rmMusic"></div>`;
    document.body.appendChild(room); document.body.classList.add('in-room');
    stage = $('#rmStage'); items = []; sel = -1; tab = 'card'; busy = false; pile = []; fanN = 0;
    $('#rmX').addEventListener('click', close);
    $('#rmShare').addEventListener('click', () => { Sound.tap(); keepNote(true); TarotShare.open(r); });
    $('#rmFull').addEventListener('click', () => { Sound.tap(); full(!document.fullscreenElement); });
    $('#rmDeck').addEventListener('click', () => { Sound.tap(); pop(); });
    room.addEventListener('pointerdown', (e) => { if (!e.target.closest('#rmPop, #rmDeck')) $('#rmPop').classList.remove('show'); });
    B.musicBar($('#rmMusic'), { more: true });
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('fullscreenchange', onFull);
    addEventListener('resize', place);
    deckName();
    if (window.Sky && Sky.pause) Sky.pause(true);
    if (Store.get('tarotFull', false)) full(true, true);
    requestAnimationFrame(() => requestAnimationFrame(() => room && room.classList.add('show')));
  }
  function full(on, quiet) {
    if (on) { if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {}); } else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    if (!quiet) Store.set('tarotFull', on);   // the next reading opens the same way
  }
  function onFull() { if (!room) return; const b = $('#rmFull'), on = !!document.fullscreenElement; b.innerHTML = I(on ? 'minimize-2' : 'maximize-2'); b.title = on ? 'Leave full screen' : 'Full screen'; setTimeout(place, 80); }
  function close() {
    if (!room) return;
    keepNote(true);
    if (window.SoundPanel && SoundPanel.open) SoundPanel.close();
    if (Tarot.closeCard) Tarot.closeCard();
    TarotView.close(true);
    const v = room; room = null; tok = null;
    document.removeEventListener('keydown', onKey, true);
    document.removeEventListener('fullscreenchange', onFull);
    removeEventListener('resize', place);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    if (window.Sky && Sky.pause) Sky.pause(false);
    document.body.classList.remove('in-room');
    v.classList.remove('show'); Sound.soft();
    setTimeout(() => v.remove(), 600);
    document.dispatchEvent(new Event('tarot:closed'));
  }
  function onKey(e) {
    if (Tarot.closeCard || TarotView.open || TarotShare.isOpen || document.getElementById('modalBack').classList.contains('show')) return;
    if (window.SoundPanel && SoundPanel.open) return;
    const typing = /^(textarea|input)$/i.test(e.target.tagName || '') && e.target.type !== 'range';
    if (e.key === 'Escape') { e.stopPropagation(); if ($('#rmPop').classList.contains('show')) $('#rmPop').classList.remove('show'); else if (typing) e.target.blur(); else close(); return; }
    if (typing || e.metaKey || e.ctrlKey) return;
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault(); e.stopPropagation();
      if (step === 'read') { const n = items.findIndex((x) => !x.x.up); if (n >= 0) turn(n); else choose((sel + 1) % items.length); }
      else { const b = $('#raGo') || $('#rmGo') || $('#rmDeal'); if (b) b.click(); }
    } else if (step === 'read' && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
      e.preventDefault(); e.stopPropagation(); choose((Math.max(sel, 0) + (e.key === 'ArrowRight' ? 1 : items.length - 1)) % items.length);
    }
  }

  // ---- starting: a new reading, or one from before ----
  function start(id, q) {
    if (room || Tarot.state !== 'ready') return;
    spread = TarotSpreads.get(id); if (!spread) return;
    d = Tarot.deck();
    const now = new Date();
    r = { id: +now, d: Dates.today(), spread: id, name: spread.name, q: q || '', deck: d.id, note: '', star: false, cards: [] };
    order = Tarot.shuffled(Tarot.pool(d));
    // a deck with only its major cards can't fill a bigger spread than it has cards (it never needs to: 22 > 13)
    Sound.soft(); build();
    // she can say what it's about first. If she already wrote her question on the page, there's no need to ask again
    const ask = (spread.ask || []).filter(([k]) => k !== 'q' || !r.q);
    if (ask.length) toAsk(ask); else toShuffle();
  }
  function show(id) {
    if (room || Tarot.state !== 'ready') return;
    const x = Tarot.log().find((y) => y.id === id); if (!x) return;
    r = x; d = Tarot.deckOf(r.deck); order = null;
    const fresh = TarotSpreads.get(r.spread);
    spread = Object.assign({}, fresh || { id: r.spread, pos: null }, { name: r.name });
    Sound.soft(); build();
    r.cards.forEach((c) => add(c));
    place(); step = 'read'; foot();
    if (r.cards.some((c) => c.up)) { choose(Math.max(0, r.cards.findIndex((c) => c.up)), true); if (r.note) tabTo('notes'); }
  }

  // ---- her question ----
  function toAsk(ask) {
    step = 'ask';
    const v = document.createElement('div'); v.className = 'rm-ask';
    v.innerHTML = `<div class="ra-in">${ask.map(([k, t, ex], i) => `<label class="${k === 'q' ? 'big' : ''}" style="--i:${i}"><span>${esc(t)}</span><textarea data-k="${k}" rows="1" maxlength="${k === 'q' ? 300 : 40}" placeholder="${esc(ex)}" spellcheck="true"></textarea></label>`).join('')}
      <div class="rm-btns" style="--i:${ask.length}"><button class="btn" id="raGo">On to the cards</button><button class="btn ghost" id="raSkip">Keep it to myself</button></div></div>`;
    room.appendChild(v);
    const f = [...v.querySelectorAll('textarea')], grow = (n) => { n.style.height = 'auto'; n.style.height = n.scrollHeight + 'px'; };
    const go = (keep) => {
      if (step !== 'ask') return;
      if (keep) f.forEach((n) => { const t = n.value.replace(/\s+/g, ' ').trim(); if (!t) return; if (n.dataset.k === 'q') r.q = t; else (r.a = r.a || {})[n.dataset.k] = t; });
      spread = TarotSpreads.named(spread, r.a); title();
      v.classList.add('gone'); setTimeout(() => v.remove(), 500); if (document.activeElement) document.activeElement.blur();
      Sound.chime(1); toShuffle();
    };
    f.forEach((n, i) => {
      n.addEventListener('input', () => grow(n));
      n.addEventListener('keydown', (e) => { if (e.key !== 'Enter' || e.shiftKey) return; e.preventDefault(); e.stopPropagation(); if (f[i + 1]) f[i + 1].focus(); else go(true); });
    });
    v.querySelector('#raGo').addEventListener('click', () => go(true));
    v.querySelector('#raSkip').addEventListener('click', () => go(false));
    later(() => f[0].focus(), 350);
  }
  function title() { $('.rm-q').textContent = r.q; $('.rm-q').title = r.q; }

  // ---- shuffle ----
  const words = (h, p = '') => `<div class="rm-say"><h2>${h}</h2>${p ? `<p>${p}</p>` : ''}</div>`;
  function toShuffle() {
    step = 'shuffle';
    for (let i = 0; i < 18; i++) { const c = document.createElement('div'); c.className = 'pc'; c.innerHTML = `<img src="${Tarot.back(d)}" alt="" draggable="false">`; stage.appendChild(c); pile.push(c); }
    placePile();
    $('#rmFoot').innerHTML = `${words('Hold your question in mind', 'Shuffle until it feels right, then lay out the cards.')}
      <div class="rm-btns"><button class="btn ghost" id="rmShuf">${I('shuffle')}Shuffle</button><button class="btn ghost" id="rmCut">${I('scissors')}Cut the deck</button><button class="btn" id="rmGo">${Tarot.set().pick ? 'Choose my cards' : 'Lay them out'}</button></div>`;
    $('#rmShuf').addEventListener('click', shuffle);
    $('#rmCut').addEventListener('click', cut);
    $('#rmGo').addEventListener('click', () => { if (busy) return; need = spread.pos.length; Tarot.set().pick ? toPick() : deal(); });
    pile.forEach((c) => c.addEventListener('click', () => { if (busy === 'cut') pickPile(+c.dataset.g); else shuffle(); }));
    later(shuffle, 500);
  }
  const area = () => ({ w: innerWidth, h: innerHeight });
  function placePile() {
    const { w, h } = area(), H = Math.min(330, h * 0.4), W = H * d.ar, y = (h - H) / 2 - 62;
    pile.forEach((c, i) => { c.style.width = W + 'px'; c.style.height = H + 'px'; c.style.zIndex = i; c._x = (w - W) / 2 - i * 0.35 + 3; c._y = y - i * 0.7; c.style.transform = `translate(${c._x}px, ${c._y}px)`; });
  }
  function shuffle() {
    if (busy || step !== 'shuffle') return;
    busy = 'shuffle';
    order = Tarot.shuffled(order).map((x) => ({ c: x.c, r: Tarot.set().rev ? Tarot.rnd(2) : 0 }));
    // a riffle: the deck parts in two, the halves fall into each other card by card, then it's squared up.
    // The times follow the recording (tarot-shuffle.mp3, 1.5 s)
    const W = parseFloat(pile[0].style.width), half = pile.length / 2, T = 1480, next = [];
    pile.forEach((c, i) => {
      const left = i < half, k = left ? i * 2 : (i - half) * 2 + 1, s = left ? -1 : 1, deep = left ? i : i - half; next[k] = c;
      const at = `translate(${c._x}px, ${c._y}px)`, out = `translate(${c._x + s * (W * 0.56 + deep * 1.2)}px, ${c._y + 6 - deep}px) rotate(${s * 5}deg)`;
      const to = `translate(${(innerWidth - W) / 2 - k * 0.35 + 3}px, ${pile[0]._y - k * 0.7}px)`, t0 = (430 + k * 36) / T;
      c.animate([{ transform: at, zIndex: i, easing: 'cubic-bezier(.3,.7,.3,1)' }, { transform: out, zIndex: i, offset: 0.18 }, { transform: out, zIndex: i, offset: t0, easing: 'cubic-bezier(.5,0,.6,1)' },
        { transform: to, zIndex: 20 + k, offset: Math.min(0.9, t0 + 0.13) }, { transform: to + ' scale(1.012)', zIndex: 20 + k, offset: 0.93 }, { transform: to, zIndex: 20 + k }], { duration: T });
    });
    Sound.tarot('shuffle');
    later(() => { pile = next; placePile(); busy = false; }, T - 20);
  }
  // cut into three and choose a pile: that one goes on top
  function cut() {
    if (busy || step !== 'shuffle') return;
    busy = 'cut'; Sound.tarot('cut');
    const W = parseFloat(pile[0].style.width);
    pile.forEach((c, i) => { const g = Math.floor(i / 6); c.dataset.g = g; c.classList.add('cut'); c.style.transform = `translate(${c._x + (g - 1) * W * 1.25}px, ${c._y}px)`; });
    room.classList.add('cutting'); $('.rm-say').innerHTML = '<h2>Which pile is calling you?</h2><p>Tap it, and it goes on top.</p>';
  }
  function pickPile(g) {
    if (busy !== 'cut') return;
    const n = Math.ceil(order.length / 3), p = [order.slice(0, n), order.slice(n, 2 * n), order.slice(2 * n)];
    order = p[g].concat(...p.filter((_, i) => i !== g));
    pile = pile.filter((c) => +c.dataset.g !== g).concat(pile.filter((c) => +c.dataset.g === g));
    pile.forEach((c) => c.classList.remove('cut'));
    placePile(); Sound.tarot('place'); room.classList.remove('cutting');
    $('.rm-say').innerHTML = '<h2>That one’s on top now</h2><p>Lay out the cards whenever you’re ready.</p>';
    later(() => { busy = false; }, 500);
  }
  const clearPile = () => { const p = pile; pile = []; p.forEach((c) => { c.style.opacity = 0; }); setTimeout(() => p.forEach((c) => c.remove()), 500); };

  // ---- laying out ----
  function add(c, from) {
    const b = document.createElement('button'), it = { el: b, x: c }; items.push(it);
    b.className = `tc ${c.up ? 'up' : ''} ${c.r ? 'rev' : ''}`;
    b.innerHTML = `<span class="tc-in"><span class="tc-back"><img src="${Tarot.back(d)}" alt="" draggable="false"></span><span class="tc-face">${Tarot.face(d, c.c)}</span></span><span class="tc-lab">${esc(c.p)}</span>`;
    b.setAttribute('aria-label', c.p + (c.up ? ', ' + CARDS[c.c].name : ', face down'));
    if (from) { b.style.width = from.w + 'px'; b.style.height = from.h + 'px'; b.style.transform = `translate(${from.x}px, ${from.y}px) rotate(${from.a || 0}deg)`; }
    b.addEventListener('click', () => { if (step !== 'read') return; const i = items.indexOf(it); if (!c.up) turn(i); else look(i); });
    stage.appendChild(b); void b.offsetWidth;
    return it;
  }
  let slots = [];
  function place() {
    if (!room) return;
    if (step === 'ask') return;
    if (step === 'shuffle') return placePile();
    const picking = step === 'pick', { w, h } = area(), open = room.classList.contains('paneled');
    const top = Math.max(78, $('.rm-title').offsetHeight + 34);   // her question sits above the cards
    const A = { x: 48, y: top, w: w - 96 - (open ? Math.min(400, w * 0.36) + 8 : 0), h: h - top - (picking ? 368 : items.length && !items.some((x) => x.x.up) ? 252 : 178) };
    const main = r.cards.filter((c) => !c.x).length, lab = 32, P = TarotSpreads.places(spread, main, Math.max(items.length, main, picking ? items.length + need : 0));
    const box = (H) => TarotSpreads.boxes(P, H, { ar: d.ar, lab, id: spread.id });
    let H = 440, b = box(H); while (H > 60 && (b.W > A.w || b.H > A.h)) { H -= 4; b = box(H); }
    const ox = A.x + (A.w - b.W) / 2 - b.x0, oy = A.y + (A.h - b.H) / 2 - b.y0;
    // in a spread of her own, a card can lie over the name of another: that name moves above its card
    const under = (i) => { const [x, y, W, HH, t] = b.L[i], ly = y + HH + 6; return !t && b.L.some(([X, Y, w2, h2], k) => k !== i && ly + 18 > Y && ly < Y + h2 && x + W * 0.8 > X && x + W * 0.2 < X + w2); };
    items.forEach((it, i) => {
      const [x, y, W, HH, t] = b.L[i], s = it.el.style;
      s.width = W + 'px'; s.height = HH + 'px'; s.transform = `translate(${ox + x}px, ${oy + y}px)${t ? ' rotate(90deg)' : ''}`; s.zIndex = i + 2; s.setProperty('--cw', W + 'px');
      it.el.classList.toggle('labup', under(i));
      it.el.classList.toggle('turned', !!t); it.el.classList.toggle('tiny', W < 92); it.el.classList.toggle('small', W < 140);
    });
    // empty places, while she is choosing
    slots.forEach((x) => x.remove()); slots = [];
    if (picking) b.L.slice(items.length).forEach(([x, y, W, HH, t], k) => {
      const p = spread.pos[items.length + k], n = document.createElement('div');
      n.className = `slot ${k === 0 ? 'next' : ''} ${W < 92 ? 'tiny' : ''} ${W < 140 ? 'small' : ''} ${t ? 'turned' : ''} ${under(items.length + k) ? 'labup' : ''}`; n.style.cssText = `--cw:${W}px;width:${W}px;height:${HH}px;transform:translate(${ox + x}px, ${oy + y}px)${t ? ' rotate(90deg)' : ''}`;
      n.innerHTML = `<span class="tc-lab">${esc(p ? p[0] : 'One more')}</span>`; stage.appendChild(n); slots.push(n);
    });
    if (picking) placeFan();
  }

  // ---- choosing from the fan ----
  let fan = [];
  function toPick() {
    step = 'pick'; clearPile();
    fan = order.map((x, i) => { const b = document.createElement('button'); b.className = 'fc'; b.tabIndex = -1; b.setAttribute('aria-label', 'A face-down card'); b.innerHTML = `<i><img src="${Tarot.back(d, true)}" alt="" draggable="false"></i>`; b._x = x; b.style.zIndex = i + 20; b.addEventListener('click', () => take(b)); return b; });
    const { w, h } = area();
    fan.forEach((b) => { b.style.transform = `translate(${w / 2 - 45}px, ${h / 2 - 160}px)`; stage.appendChild(b); });
    void stage.offsetWidth;
    footPick(); place(); Sound.tarot('fan');
  }
  function placeFan() {
    const { w, h } = area(), n = fan.length, H = 148, W = H * d.ar, FW = Math.min(w - 120 - W, 1240), a = 13 * Math.PI / 180, R = FW / 2 / Math.sin(a), y0 = h - 304;
    fan.forEach((b, i) => { const t = n > 1 ? (i / (n - 1)) * 2 - 1 : 0, g = t * a, x = w / 2 + R * Math.sin(g) - W / 2, y = y0 + R * (1 - Math.cos(g));
      b.style.width = W + 'px'; b.style.height = H + 'px'; b.style.transitionDelay = fanN ? '0ms' : i * 5 + 'ms'; b._p = { x, y, w: W, h: H, a: g * 180 / Math.PI }; b.style.transform = `translate(${x}px, ${y}px) rotate(${b._p.a}deg)`; });
    fanN = n;
  }
  function footPick() {
    const p = spread.pos[items.length];
    $('#rmFoot').innerHTML = `<div class="rm-say sm"><p>${esc(p && p[1] ? p[1] : 'Choose whichever one calls you.')}</p></div>
      <div class="rm-btns"><button class="btn ghost small" id="rmDeal">${need > 1 && items.length ? 'Deal the rest for me' : need > 1 ? 'Deal them for me' : 'Choose for me'}</button></div>`;
    $('#rmDeal').addEventListener('click', () => { if (busy) return; busy = true; const go = () => { if (!need) return; take(fan[Tarot.rnd(fan.length)], true); if (need) later(go, 190); }; go(); });
  }
  function put(x, from) {
    const p = spread.pos && spread.pos[items.length], more = !p;
    const c = { c: x.c, r: x.r, up: 0, p: p ? p[0] : spread.open ? `Card ${items.length + 1}` : 'One more', h: p ? p[1] : '' };
    if (more && !spread.open) c.x = 1;
    r.cards.push(c); order.splice(order.indexOf(x), 1);
    const im = new Image(); if (Tarot.has(d, c.c)) im.src = Tarot.src(d, c.c);
    add(c, from); need--; Sound.tarot('deal');
  }
  function take(b, auto) {
    if (!need || (busy && !auto) || !fan.includes(b)) return;
    fan.splice(fan.indexOf(b), 1); b.remove(); put(b._x, b._p); place();
    if (need) return footPick();
    $('#rmFoot').innerHTML = ''; busy = true;
    later(() => { fan.forEach((x, i) => { x.style.transitionDelay = i * 3 + 'ms'; x.style.transform += ' translateY(320px)'; x.style.opacity = 0; }); const f = fan; fan = []; fanN = 0; setTimeout(() => f.forEach((x) => x.remove()), 900); laid(); }, 420);
  }
  // or dealt straight from the top
  function deal() {
    if (busy === true) return; busy = true; step = 'deal'; $('#rmFoot').innerHTML = '';
    const p = pile[pile.length - 1], W = parseFloat(p.style.width), H = parseFloat(p.style.height), from = { x: p._x, y: p._y, w: W, h: H };
    const go = () => { put(order[0], from); place(); if (need) later(go, 200); else { clearPile(); later(laid, 350); } };
    go();
  }
  function laid() { step = 'read'; busy = false; Tarot.save(r); place(); foot(); if (items.some((x) => x.x.up) && !items[items.length - 1].x.up) turn(items.length - 1); }

  // ---- reading ----
  function foot() {
    const down = items.filter((x) => !x.x.up).length, any = down < items.length;
    const cap = spread.open ? items.length < 12 : r.cards.filter((c) => c.x).length < 4;
    $('#rmFoot').innerHTML = `${any ? '' : words(items.length === 1 ? 'Here’s your card' : 'Your cards are ready', items.length === 1 ? 'Tap it to turn it over.' : 'Tap one to turn it over, in any order you like.')}
      <div class="rm-btns">${down > 1 ? '<button class="btn ghost small" id="rmAll">Turn them all over</button>' : ''}${!down && cap ? `<button class="btn ghost small" id="rmMore">${I('plus')}Draw one more</button>` : ''}</div>`;
    const a = $('#rmAll'); if (a) a.addEventListener('click', () => items.map((x, i) => i).filter((i) => !items[i].x.up).forEach((i, k, L) => later(() => flip(i, k === L.length - 1), k * 260)));
    const m = $('#rmMore'); if (m) m.addEventListener('click', more);
    $('#rmDeck').style.display = ''; $('#rmShare').hidden = !any;
  }
  // another card, to say more about what's already there. It comes from the cards still in the deck
  function more() {
    Sound.tap(); need = 1; busy = false;
    const out = new Set(r.cards.map((c) => c.c));
    order = Tarot.shuffled(Tarot.pool(d).filter((x) => !out.has(x.c)));
    panel(false);
    if (Tarot.set().pick) toPick(); else { const { w } = area(); put(order[0], { x: w / 2, y: -300, w: 120, h: 120 / d.ar }); place(); later(laid, 500); }
  }
  function flip(i, last) {
    const it = items[i]; if (!it || it.x.up) return;
    it.x.up = 1; it.el.classList.add('up'); it.el.setAttribute('aria-label', `${it.x.p}, ${CARDS[it.x.c].name}${it.x.r ? ' reversed' : ''}`);
    Sound.tarot('turn'); Tarot.save(r); if (r.cards.filter((c) => c.up).length === 1) B.played('tarot');
    if (last !== false) { foot(); }
    if (last === true) choose(sel < 0 ? 0 : sel);
    const all = items.length > 1 && items.every((x) => x.x.up);
    if (all) later(() => Sound.tarot('complete'), 520);
    if (CARDS[it.x.c].major) later(() => { if (it.el.isConnected) { if (!all && last === undefined) Sound.tarot('reveal'); it.el.classList.add('glint'); setTimeout(() => it.el.classList.remove('glint'), 1400); } }, 380);
  }
  function turn(i) { flip(i); later(() => choose(i), 420); }
  // a card that's face up opens in the viewer; the arrows there go through the rest of the reading
  function look(i) {
    const up = items.filter((x) => x.x.up), at = (k) => items.indexOf(up[k]);
    TarotView.show(up.map((x) => ({ c: x.x.c, r: x.x.r, deck: d.id, p: x.x.p })), up.indexOf(items[i]), { from: (k) => up[k].el, moved: (k) => { if (room) choose(at(k)); } });
    if (sel !== i) choose(i);
  }
  function choose(i, quiet) {
    sel = i; items.forEach((x, k) => x.el.classList.toggle('sel', k === i && items.length > 1));
    if (!quiet && step === 'read' && !items[i].x.up) return panel(false);
    tab = 'card'; panel(true);
  }

  // ---- the panel on the right ----
  function panel(on) {
    const P = $('#rmPanel'), was = room.classList.contains('paneled');
    room.classList.toggle('paneled', on); if (on !== was) place();
    if (!on) return;
    const up = items.filter((x) => x.x.up);
    const T = [['card', 'This card'], ...(up.length > 1 ? [['all', 'All together']] : []), ['notes', 'Notes']];
    if (!T.some((t) => t[0] === tab)) tab = 'card';
    P.innerHTML = `<div class="rm-tabs">${T.map(([k, n]) => `<button data-p="${k}" class="${k === tab ? 'on' : ''}">${n}${k === 'notes' && r.note ? '<i></i>' : ''}</button>`).join('')}</div><div class="rm-body">${({ card: cardText, all: allText, notes: noteText })[tab]()}</div>`;
    P.querySelectorAll('[data-p]').forEach((b) => b.addEventListener('click', () => { Sound.tap(); tabTo(b.dataset.p); }));
    P.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => { Sound.tarot('swap'); choose(+b.dataset.go); }));
    const z = P.querySelector('#rmZoom'); if (z) z.addEventListener('click', () => { Sound.tarot('swap'); const x = items[sel].x; Tarot.showCard(x.c, { r: x.r, deck: d.id, others: true }); });
    const n = P.querySelector('#rmNote'); if (n) { n.addEventListener('input', () => { r.note = n.value; keepNote(); }); }
    const qi = P.querySelector('#rmQ'); if (qi) qi.addEventListener('input', () => { r.q = qi.value; title(); keepNote(); });
    const s = P.querySelector('#rmStar'); if (s) s.addEventListener('click', () => { r.star = !r.star; Tarot.save(r); Sound.tap(); panel(true); });
    const w = P.querySelector('#rmWrite'); if (w) w.addEventListener('click', () => { const x = (items[sel] && items[sel].x.up ? items[sel] : up[0]).x, c = CARDS[x.c]; const t = r.q || c.ask; close(); setTimeout(() => Tarot.toPage(c.name, t), 350); });
  }
  const tabTo = (t) => { tab = t; panel(true); };
  function keepNote(now) { clearTimeout(saveT); if (now) { if (r && r.cards.length && step === 'read') Tarot.save(r); } else saveT = setTimeout(() => Tarot.save(r), 400); }

  const YES = { yes: ['Yes', 'Yes, but not just yet'], no: ['Not this time', 'Not now, though it’s easing'], maybe: ['It hasn’t been decided yet', 'It hasn’t been decided yet'] };
  function cardText() {
    const x = items[sel].x, c = CARDS[x.c], ch = spread.chakra && !x.x ? TarotSpreads.CHAKRA[sel] : '';
    return `<div class="rm-place">${ch ? `<i style="background:${ch}"></i>` : ''}<b>${esc(x.p)}</b>${x.h ? `<span>${esc(x.h)}</span>` : ''}</div>
      ${spread.yesno && !x.x ? `<div class="rm-yes">${YES[c.yes][x.r ? 1 : 0]}</div>` : ''}
      <h2>${esc(c.name)}${x.r ? ' <small>reversed</small>' : ''}</h2>${Tarot.meaning(c, !!x.r)}
      <div class="tz-facts">${Tarot.facts(c)}</div>
      <button class="tr-link" id="rmZoom">See this card in other decks</button>`;
  }
  // what the cards have in common: plain counting, said kindly
  function together(up) {
    const C = up.map((x) => CARDS[x.x.c]), n = C.length, out = [], maj = C.filter((c) => c.major).length, rev = up.filter((x) => x.x.r).length;
    const su = {}; C.filter((c) => !c.major).forEach((c) => { su[c.suit] = (su[c.suit] || 0) + 1; });
    if (n > 2 && maj / n >= 0.5) out.push(['Mostly major cards', 'This is about something larger than this week. Give it time.']);
    else if (n > 3 && !maj) out.push(['No major cards', 'This is everyday life, and it’s in your hands more than it may feel.']);
    const top = Object.entries(su).sort((a, b) => b[1] - a[1])[0];
    if (top && top[1] > 1 && top[1] / n >= 0.4) out.push([`A lot of ${SUITS[top[0]].name}`, `${SUITS[top[0]].element} runs through this reading: ${SUITS[top[0]].about}.`]);
    if (n > 5) { const gone = ['wands', 'cups', 'swords', 'pentacles'].filter((s) => !su[s]); if (gone.length === 1) out.push([`No ${SUITS[gone[0]].name}`, `What’s quiet here is ${SUITS[gone[0]].about}. It may want a little attention.`]); }
    const num = {}; C.filter((c) => !c.major).forEach((c) => { (num[c.n] = num[c.n] || []).push(c); });
    Object.values(num).filter((L) => L.length > 1).forEach((L) => { const w = L[0].n > 10 ? TarotCards.RANK[L[0].n] + 's' : L[0].n === 6 ? 'Sixes' : TarotCards.RANK[L[0].n] + 's'; out.push([`${L.length === 2 ? 'Two' : L.length === 3 ? 'Three' : 'Four'} ${w}`, L[0].n > 10 ? 'Several people, or several sides of you, have a say in this.' : `A theme of ${TarotCards.NUM[L[0].n]}.`]); });
    if (n > 2 && rev / n > 0.6) out.push(['Mostly reversed', 'A lot of this is happening inside, or is still finding its way out.']);
    else if (n > 3 && !rev && Tarot.set().rev) out.push(['Every card upright', 'Things are moving in the open. Go with it.']);
    return out;
  }
  function allText() {
    const up = items.filter((x) => x.x.up), t = together(up);
    return `${t.map(([h, p]) => `<div class="rm-tie"><b>${esc(h)}</b><span>${esc(p)}</span></div>`).join('')}
      <div class="rm-list">${items.map((x, i) => (x.x.up ? `<button data-go="${i}">${Tarot.mini(d, x.x.c, x.x.r)}<span><i>${esc(x.x.p)}</i><b>${esc(CARDS[x.x.c].name)}${x.x.r ? ', reversed' : ''}</b><em>${esc((x.x.r ? CARDS[x.x.c].kRev : CARDS[x.x.c].kUp).slice(0, 3).join(', '))}</em></span></button>` : '')).join('')}</div>
      <p class="rm-last">Read them in a row, like one sentence. What story do they tell you?</p>`;
  }
  function noteText() {
    return `<label class="rm-l">Your question<input class="tr-in" id="rmQ" maxlength="300" placeholder="You didn’t write one, and that’s fine" value="${esc(r.q)}"></label>
      <label class="rm-l">What you notice<textarea class="tr-in" id="rmNote" placeholder="First feelings, what stood out, what you want to remember…" spellcheck="true">${esc(r.note)}</textarea></label>
      <div class="rm-nb"><button class="btn ghost small ${r.star ? 'on' : ''}" id="rmStar">${I('star')}${r.star ? 'Kept close' : 'Keep close'}</button><button class="btn ghost small" id="rmWrite">${I('pen-line')}Write about it in Daily Page</button></div>
      <p class="rm-last">Saved by itself. You’ll find it in Past readings.</p>`;
  }

  // ---- changing the deck, even in the middle of a reading: the same cards, painted differently ----
  // The deck she's reading with lies face down in the bottom right corner; tapping it opens all the others
  const deckName = () => {
    const b = $('#rmDeck'); b.parentNode.style.setProperty('--ar', d.ar); b.title = 'Change deck'; b.setAttribute('aria-label', `${d.name}. Change deck`);
    b.querySelector('i').innerHTML = `<img src="${Tarot.back(d, true)}" alt="" draggable="false">`; b.querySelector('span').textContent = d.name;
    $('#rmInfo').innerHTML = Tarot.infoBtn(d); Tarot.wireInfo($('#rmInfo'));
  };
  function pop() {
    const P = $('#rmPop'); if (P.classList.contains('show')) return P.classList.remove('show');
    const c = (items.find((x) => x.x.up) || { x: { c: 'major-17' } }).x.c;
    P.innerHTML = Tarot.decks().map((x) => `<button data-d="${x.id}" class="${x.id === d.id ? 'on' : ''}">${Tarot.mini(x, Tarot.has(x, c) ? c : 'major-17')}<span>${esc(x.name)}</span></button>`).join('');
    P.querySelectorAll('[data-d]').forEach((b) => b.addEventListener('click', () => { P.classList.remove('show'); reskin(b.dataset.d); }));
    P.classList.add('show');
    const on = P.querySelector('.on'); if (on) P.scrollTop = on.offsetTop - 80;
  }
  function reskin(id) {
    if (id === d.id) return;
    const before = new Set(Tarot.pool(d).map((x) => x.c));
    d = Tarot.deckOf(id); r.deck = d.id; Tarot.put('deck', d.id); deckName(); Sound.tarot('swap');
    $('#rmDeck i').animate([{ transform: 'rotateY(90deg)' }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.2,.8,.3,1)' });
    pile.forEach((c) => { c.innerHTML = `<img src="${Tarot.back(d)}" alt="" draggable="false">`; });
    fan.forEach((c) => { c.innerHTML = `<i><img src="${Tarot.back(d, true)}" alt="" draggable="false"></i>`; });
    items.forEach((x) => { x.el.querySelector('.tc-back').innerHTML = `<img src="${Tarot.back(d)}" alt="" draggable="false">`; x.el.querySelector('.tc-face').innerHTML = Tarot.face(d, x.x.c); });
    // still shuffling: draw from the cards this deck has
    if (step === 'shuffle') { const now = Tarot.pool(d); if (now.length !== before.size || now.some((x) => !before.has(x.c))) order = Tarot.shuffled(now); }
    if (step === 'read' && r.cards.length) Tarot.save(r);
    place(); if (room.classList.contains('paneled')) panel(true);
  }

  window.TarotRoom = { start, show, close, get open() { return !!room; } };
})();
