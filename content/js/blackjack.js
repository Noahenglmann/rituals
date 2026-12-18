/* Blackjack: calm table, gentle sounds. Dealer stands on all 17s, blackjack pays 3 to 2. */
(function () {
  const { Store, esc } = B;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let el, busy = false;
  let bank = Store.get('bjBank', 1000);
  let bet = Store.get('bjLastBet', 25);
  let shoe = [], dealer = [], hands = [], active = 0, phase = 'bet', msg = 'Place your bet', sub = '', holeHidden = true;
  const stats = () => Store.get('bjStats', { hands: 0, wins: 0, blackjacks: 0, best: 1000 });

  // ---------- counting coach (Hi-Lo) ----------
  // 2-6 are +1, 7-9 are 0, tens, pictures and aces are -1.
  const hilo = (c) => (c.r >= 2 && c.r <= 6 ? 1 : c.r >= 7 && c.r <= 9 ? 0 : -1);
  let running = 0, counted = new Set(), handsSinceQuiz = 0, lastTip = Store.get('bjTip', 0), coachNote = '';
  let mode = Store.get('bjCoach', 'show'); // show | quiz | off
  const quizStats = () => Store.get('bjQuiz', { asked: 0, right: 0 });
  const decksLeft = () => Math.max(0.5, Math.round((shoe.length / 52) * 2) / 2);
  const trueCount = () => Math.round((running / decksLeft()) * 10) / 10;
  function countVisible() {
    const vis = dealer.filter((_, i) => !(i === 1 && holeHidden)).concat(...hands.map((h) => h.cards));
    for (const c of vis) if (!counted.has(c.id)) { counted.add(c.id); running += hilo(c); }
  }
  const TIPS = [
    'Low cards (2 to 6) are +1. When they leave the deck, what’s left is better for you.',
    'Tens, pictures and aces are −1. Seeing lots of them means the deck is getting worse for you.',
    '7, 8 and 9 are neutral: they count as 0, so you can just ignore them.',
    'The running count is the total of every card you’ve seen since the shuffle.',
    'True count = running count ÷ decks left. It tells you how rich the deck really is.',
    'When the true count is +2 or higher, card counters bet bigger. Try it here with pretend stars!',
    'When the count is negative, keep your bet small and wait for better decks.',
    'A trick: cancel pairs out. A 5 and a King together are +1 and −1, so they make 0.',
    'Practice by flipping through a real deck and counting. A full deck always ends at 0.',
    'Counting only helps if you also play basic strategy. Tap “Coach’s move” to learn it.',
    'Always split Aces and 8s. Never split 10s or 5s.',
    'Dealer showing 2 to 6 is weak. With 12 to 16, you can often stand and let them bust.',
    'Double down on 11 against anything except an Ace. It’s one of the best moves in the game.',
    'Real casinos use 6 to 8 decks, which is why the true count matters. This shoe has 6.',
    'Counting is legal, but casinos may ask you to leave. Here, you can count all you like!',
  ];
  function nextTip() { lastTip = (lastTip + 1) % TIPS.length; Store.set('bjTip', lastTip); return TIPS[lastTip]; }
  function betAdvice() {
    const tc = trueCount();
    if (tc >= 3) return 'True count is high: a counter would bet big now ✦';
    if (tc >= 2) return 'Count is in your favor: a good time to raise your bet.';
    if (tc <= -1) return 'Count is low: a counter would bet small this hand.';
    return 'Count is about even: a normal bet is fine.';
  }

  // Basic strategy for 6 decks, dealer stands on 17, double after split allowed.
  function coachMove(h, up) {
    const u = up.r === 1 ? 11 : Math.min(10, up.r);
    const v = value(h.cards), two = h.cards.length === 2;
    const canDbl = two && bank >= h.bet;
    const dbl = (alt) => (canDbl ? 'Double' : alt);
    if (two && canSplit() && Math.min(10, h.cards[0].r) === Math.min(10, h.cards[1].r)) {
      const p = h.cards[0].r === 1 ? 11 : Math.min(10, h.cards[0].r);
      if (p === 11 || p === 8) return 'Split';
      if (p === 9 && ![7, 10, 11].includes(u)) return 'Split';
      if (p === 7 && u <= 7) return 'Split';
      if (p === 6 && u <= 6) return 'Split';
      if (p === 4 && (u === 5 || u === 6)) return 'Split';
      if ((p === 2 || p === 3) && u <= 7) return 'Split';
    }
    if (v.soft && v.t <= 21) {
      const t = v.t;
      if (t >= 20) return 'Stand';
      if (t === 19) return u === 6 ? dbl('Stand') : 'Stand';
      if (t === 18) { if (u <= 6) return dbl('Stand'); if (u <= 8) return 'Stand'; return 'Hit'; }
      if (t === 17) return u >= 3 && u <= 6 ? dbl('Hit') : 'Hit';
      if (t === 15 || t === 16) return u >= 4 && u <= 6 ? dbl('Hit') : 'Hit';
      return u >= 5 && u <= 6 ? dbl('Hit') : 'Hit';
    }
    const t = v.t;
    if (t >= 17) return 'Stand';
    if (t >= 13) return u <= 6 ? 'Stand' : 'Hit';
    if (t === 12) return u >= 4 && u <= 6 ? 'Stand' : 'Hit';
    if (t === 11) return u === 11 ? 'Hit' : dbl('Hit');
    if (t === 10) return u <= 9 ? dbl('Hit') : 'Hit';
    if (t === 9) return u >= 3 && u <= 6 ? dbl('Hit') : 'Hit';
    return 'Hit';
  }
  function why(move, h, up) {
    const u = up.r === 1 ? 'an Ace' : Cards.RANK[up.r];
    const t = value(h.cards).t;
    if (move === 'Split') return `Splitting this pair against ${u} wins more in the long run.`;
    if (move === 'Double') return `${t} against ${u} is a strong spot, so doubling earns more.`;
    if (move === 'Stand' && t <= 16) return `The dealer’s ${u} is weak, so stand and let them risk busting.`;
    if (move === 'Stand') return `${t} is a solid total. Standing is best.`;
    return t >= 12 ? `Against ${u}, the dealer is likely to make a strong hand, so hitting is best.` : `You can’t bust on ${t}, so take a card.`;
  }
  function judge(move) {
    if (mode === 'off' || !hands[active] || !dealer[0]) return;
    const best = coachMove(hands[active], dealer[0]);
    coachNote = best === move ? '' : `Coach would ${best.toLowerCase()} here. ${why(best, hands[active], dealer[0])}`;
  }
  function showHint() {
    const h = hands[active]; if (!h || phase !== 'play') return;
    const m = coachMove(h, dealer[0]);
    coachNote = `Coach’s move: ${m}. ${why(m, h, dealer[0])}`; Sound.tap(); render();
  }
  function maybeQuiz() {
    if (mode !== 'quiz') return;
    handsSinceQuiz++;
    if (handsSinceQuiz < 3) return;
    handsSinceQuiz = 0;
    const rc = running;
    const opts = Cards.shuffle([rc, rc + (Math.random() < 0.5 ? 1 : -1), rc + (Math.random() < 0.5 ? 2 : -2)]);
    const fmt = (n) => (n > 0 ? '+' + n : String(n));
    setTimeout(() => {
      const box = B.modal(`<div class="eyebrow">Counting check</div><h2>What’s the running count?</h2>
        <p>Add up every card you’ve seen since the last shuffle: +1 for 2 to 6, −1 for 10s, pictures and aces.</p>
        <div class="actions">${opts.map((o) => `<button class="btn ghost" data-q="${o}">${fmt(o)}</button>`).join('')}</div>`, { dismiss: false });
      box.querySelectorAll('[data-q]').forEach((b) => b.addEventListener('click', () => {
        const q = quizStats(); q.asked++;
        const ok = +b.dataset.q === rc; if (ok) q.right++;
        Store.set('bjQuiz', q);
        B.closeModal();
        if (ok) { Sound.chime(3); B.toast(`Yes! It’s ${fmt(rc)} ✦  (${q.right}/${q.asked} right)`, 2600); }
        else { Sound.soft(); B.toast(`Close! It was ${fmt(rc)}. You’ll get it.`, 2600); }
      }));
    }, 900);
  }
  function setMode(m) { mode = m; Store.set('bjCoach', m); Sound.tap(); render(); }

  function value(cards) {
    let t = 0, aces = 0;
    for (const c of cards) { t += c.r === 1 ? 11 : Math.min(10, c.r); if (c.r === 1) aces++; }
    while (t > 21 && aces) { t -= 10; aces--; }
    return { t, soft: aces > 0 };
  }
  const isBJ = (cards) => cards.length === 2 && value(cards).t === 21;
  function draw() {
    if (shoe.length < 78) { shoe = Cards.deck(6); running = 0; counted = new Set(); if (dealer.length || hands.length) B.toast('Fresh shuffle · the count starts again at 0', 2200); }
    return shoe.pop();
  }

  async function deal() {
    if (busy || phase !== 'bet') return;
    if (bet > bank) bet = bank;
    if (bet <= 0) return;
    busy = true;
    bank -= bet; Store.set('bjBank', bank); Store.set('bjLastBet', bet);
    dealer = []; hands = [{ cards: [], bet, done: false, res: '' }]; active = 0; holeHidden = true;
    phase = 'deal'; msg = ''; sub = ''; coachNote = '';
    render();
    const order = [['p'], ['d'], ['p'], ['d']];
    for (const [w] of order) {
      await sleep(330);
      if (w === 'p') hands[0].cards.push(draw()); else dealer.push(draw());
      Sound.card(); render(w);
    }
    busy = false;
    const pBJ = isBJ(hands[0].cards), dBJ = isBJ(dealer);
    if (pBJ || dBJ) {
      await sleep(500);
      holeHidden = false; Sound.flip(2); render();
      await sleep(500);
      return settle();
    }
    phase = 'play'; msg = 'Hit or stand?'; render();
  }

  async function hit() {
    if (busy || phase !== 'play') return;
    judge('Hit');
    const h = hands[active];
    busy = true; h.cards.push(draw()); Sound.card(); render('p'); await sleep(320); busy = false;
    const v = value(h.cards).t;
    if (v > 21) { h.done = true; h.res = 'Bust'; Sound.soft(); render(); await sleep(600); return nextHand(); }
    if (v === 21) { h.done = true; render(); await sleep(400); return nextHand(); }
    render();
  }
  async function stand() { if (busy || phase !== 'play') return; judge('Stand'); hands[active].done = true; Sound.tap(); nextHand(); }
  async function double() {
    const h = hands[active];
    if (busy || phase !== 'play' || h.cards.length !== 2 || bank < h.bet) return;
    judge('Double');
    bank -= h.bet; h.bet *= 2; Store.set('bjBank', bank);
    busy = true; h.cards.push(draw()); Sound.card(); render('p'); await sleep(450); busy = false;
    h.done = true;
    if (value(h.cards).t > 21) { h.res = 'Bust'; Sound.soft(); }
    render(); await sleep(400); nextHand();
  }
  async function split() {
    const h = hands[active];
    if (busy || phase !== 'play' || !canSplit()) return;
    judge('Split');
    bank -= h.bet; Store.set('bjBank', bank);
    const second = { cards: [h.cards.pop()], bet: h.bet, done: false, res: '', split: true };
    h.split = true;
    hands.splice(active + 1, 0, second);
    busy = true;
    render(); await sleep(300);
    h.cards.push(draw()); Sound.card(); render(); await sleep(300);
    second.cards.push(draw()); Sound.card(); render(); await sleep(200);
    busy = false;
    // split aces get one card each
    if (h.cards[0].r === 1) { h.done = true; second.done = true; return nextHand(); }
    render();
  }
  const canSplit = () => { const h = hands[active]; return h && h.cards.length === 2 && hands.length < 4 && Math.min(10, h.cards[0].r) === Math.min(10, h.cards[1].r) && bank >= h.bet; };

  async function nextHand() {
    while (active < hands.length && hands[active].done) active++;
    if (active < hands.length) { render(); return; }
    // dealer's turn
    phase = 'dealer'; busy = true;
    holeHidden = false; Sound.flip(2); msg = ''; render(); await sleep(650);
    const live = hands.some((h) => value(h.cards).t <= 21);
    if (live) {
      while (value(dealer).t < 17) { dealer.push(draw()); Sound.card(); render('d'); await sleep(650); }
    }
    busy = false;
    settle();
  }

  function settle() {
    const d = value(dealer).t, dBJ = isBJ(dealer);
    const st = stats(); B.played('blackjack');
    let won = 0, anyWin = false, anyLose = false;
    for (const h of hands) {
      const p = value(h.cards).t, pBJ = isBJ(h.cards) && !h.split;
      st.hands++;
      if (pBJ && !dBJ) { won += h.bet * 2.5; h.res = 'Blackjack!'; st.wins++; st.blackjacks++; anyWin = true; }
      else if (p > 21) { h.res = 'Bust'; anyLose = true; }
      else if (dBJ && !pBJ) { h.res = 'Dealer blackjack'; anyLose = true; }
      else if (pBJ && dBJ) { won += h.bet; h.res = 'Push'; }
      else if (d > 21 || p > d) { won += h.bet * 2; h.res = 'Win'; st.wins++; anyWin = true; }
      else if (p === d) { won += h.bet; h.res = 'Push'; }
      else { h.res = 'Lose'; anyLose = true; }
    }
    bank += won; st.best = Math.max(st.best, bank);
    Store.set('bjBank', bank); Store.set('bjStats', st);
    const net = won - hands.reduce((a, h) => a + h.bet, 0);
    phase = 'done';
    msg = net > 0 ? `You won ${Math.round(net)} ✦` : net < 0 ? (d > 21 ? 'Dealer busts, but…' : 'The dealer takes this one') : 'Push · bet returned';
    if (net > 0 && hands.some((h) => h.res === 'Blackjack!')) msg = 'Blackjack! ✦';
    sub = d > 21 ? 'Dealer busts' : `Dealer has ${d}`;
    if (net > 0) { Sound.chime(3); setTimeout(() => { const t = el.querySelector('.bj-bank .n'); if (t) B.burstAt(t, 14, 70); }, 100); }
    else if (net < 0) Sound.soft();
    countVisible(); maybeQuiz();
    render();
    if (bank < 10) setTimeout(() => {
      B.modal(`<div class="big-ico">✦</div><h2>The universe provides</h2><p>Your stars ran out, so here are 500 more. No harm done.</p><div class="actions"><button class="btn" data-close>Thank you</button></div>`, { close: () => { bank += 500; Store.set('bjBank', bank); render(); } });
    }, 1200);
  }
  function again() { if (busy) return; phase = 'bet'; dealer = []; hands = []; msg = 'Place your bet'; sub = ''; render(); }

  function addChip(n) { if (phase !== 'bet') return; if (bet + n > bank) { B.toast('That’s all your stars'); return; } bet += n; Sound.chip(); render(); }
  function clearBet() { if (phase !== 'bet') return; bet = 0; Sound.tap(); render(); }

  const badge = (c, hidden) => (mode === 'show' && !hidden ? `<span class="hl-badge ${hilo(c) > 0 ? 'p' : hilo(c) < 0 ? 'm' : 'z'}">${hilo(c) > 0 ? '+1' : hilo(c) < 0 ? '−1' : '0'}</span>` : '');
  function render(fresh) {
    el = document.getElementById('view-blackjack');
    if (!shoe.length) { shoe = Cards.deck(6); }
    countVisible();
    const st = stats();
    const dv = holeHidden ? value(dealer.slice(0, 1)).t : value(dealer).t;
    const totalCls = (cards) => { const v = value(cards).t; return v > 21 ? 'bust' : isBJ(cards) ? 'bj' : ''; };
    const showTotal = (cards) => { const v = value(cards); return v.soft && v.t < 21 && cards.length ? `${v.t - 10} / ${v.t}` : v.t; };
    el.innerHTML = `
      <div class="bj">
        <div class="game-head">
          <div><div class="eyebrow">${st.hands} hands played · ${st.wins} won · best ${st.best} ✦</div><h1>Blackjack</h1></div>
          <div class="tools"><button class="bj-coachbtn ${mode === 'off' ? '' : 'on'}" id="bjCoachBtn" title="Counting coach ${mode === 'off' ? 'off' : 'on'}" aria-label="Counting coach" aria-pressed="${mode !== 'off'}">${I('graduation-cap')}</button></div>
        </div>
        <div class="glass bj-table">
          <div class="bj-row">
            <div class="bj-cards">${dealer.length ? '' : '<div class="bj-ghost"></div><div class="bj-ghost"></div>'}${dealer.map((c, i) => `<div class="bjc ${fresh === 'd' && i === dealer.length - 1 ? 'deal-in' : ''}">${Cards.html(c, { back: i === 1 && holeHidden })}${badge(c, i === 1 && holeHidden)}</div>`).join('')}</div>
            ${dealer.length ? `<div class="bj-total ${holeHidden ? '' : totalCls(dealer)}">Dealer · ${holeHidden ? dv : showTotal(dealer)}</div>` : '<div class="bj-sub">Dealer stands on 17</div>'}
          </div>
          <div class="bj-center"><div class="bj-msg ${phase === 'done' ? (/won|Blackjack/.test(msg) ? 'win' : /Push/.test(msg) ? 'push' : 'lose') : ''}">${esc(msg)}</div><div class="bj-sub">${esc(sub)}</div></div>
          <div class="bj-hands">
            ${hands.length ? hands.map((h, i) => `<div class="bj-hand ${phase === 'play' && i === active && hands.length > 1 ? 'active' : ''}">
              <div class="bj-cards">${h.cards.map((c, j) => `<div class="bjc ${fresh === 'p' && i === active && j === h.cards.length - 1 ? 'deal-in' : ''}">${Cards.html(c)}${badge(c)}</div>`).join('')}</div>
              <div class="bj-total ${totalCls(h.cards)}">${hands.length > 1 ? 'Hand ' + (i + 1) : 'You'} · ${showTotal(h.cards)}${h.bet !== bet || hands.length > 1 ? ` · bet ${h.bet}` : ''}</div>
              <div class="res ${/Win|Black/.test(h.res) ? 'win' : 'lose'}">${phase === 'done' || h.res === 'Bust' ? esc(h.res) : ''}</div>
            </div>`).join('') : '<div class="bj-hand"><div class="bj-cards"><div class="bj-ghost"></div><div class="bj-ghost"></div></div><div class="bj-sub">Your hand</div></div>'}
          </div>
          <div class="bj-controls">
            <div class="bj-bank"><div class="n">${Math.round(bank)} ✦</div><div class="t">Your stars</div></div>
            <div class="bj-actions">
              ${phase === 'bet' ? `
                <div class="chips">${[10, 25, 50, 100].map((n) => `<button class="chip c${n}" data-chip="${n}" ${bet + n > bank ? 'disabled' : ''}>${n}</button>`).join('')}</div>
                <div class="bj-betbtns"><button class="btn ghost" id="bjClear" ${bet ? '' : 'disabled'}>Clear</button><button class="btn" id="bjDeal" ${bet > 0 && bet <= bank ? '' : 'disabled'}>Deal</button></div>
              ` : ''}
              ${phase === 'play' ? `
                <button class="btn" id="bjHit">Hit</button>
                <button class="btn ghost" id="bjStand">Stand</button>
                ${hands[active] && hands[active].cards.length === 2 && bank >= hands[active].bet ? '<button class="btn ghost" id="bjDouble">Double</button>' : ''}
                ${canSplit() ? '<button class="btn ghost" id="bjSplit">Split</button>' : ''}
              ` : ''}
              ${phase === 'done' ? '<button class="btn" id="bjAgain">Next hand</button>' : ''}
            </div>
            <div class="bet-spot">
              <div class="bet-ring ${bet ? 'has' : ''}">${phase === 'bet' ? bet : hands.reduce((a, h) => a + h.bet, 0)}</div>
              <div class="t">Your bet</div>
            </div>
          </div>
        </div>
        ${mode === 'off' ? '' : coachPanel()}
      </div>`;
    const on = (id, f) => { const b = el.querySelector(id); if (b) b.addEventListener('click', f); };
    el.querySelectorAll('[data-chip]').forEach((b) => b.addEventListener('click', () => addChip(+b.dataset.chip)));
    on('#bjDeal', deal); on('#bjClear', clearBet); on('#bjHit', hit); on('#bjStand', stand); on('#bjDouble', double); on('#bjSplit', split); on('#bjAgain', again);
    on('#bjHint', showHint);
    on('#bjCoachBtn', () => { if (mode === 'off') setMode(Store.get('bjCoachLast', 'show')); else { Store.set('bjCoachLast', mode); setMode('off'); } });
    el.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
  }
  function coachPanel() {
    const fmt = (n) => (n > 0 ? '+' + n : String(n));
    const q = quizStats();
    const tip = phase === 'bet' ? (mode === 'off' ? '' : betAdvice()) : '';
    return `<div class="glass bj-coach">
      <div class="bj-modes"><span class="eyebrow">Counting coach</span>
        ${[['show', 'Show me'], ['quiz', 'Quiz me']].map(([m, l]) => `<button class="${mode === m ? 'on' : ''}" data-mode="${m}">${l}</button>`).join('')}
      </div>
      ${mode === 'off' ? '<div class="bj-tip">The coach is resting. Pick “Show me” to learn card counting while you play.</div>' : `
      <div class="bj-stats">
        <div><b>${mode === 'show' ? fmt(running) : '?'}</b><span>Running count</span></div>
        <div><b>${decksLeft()}</b><span>Decks left</span></div>
        <div><b>${mode === 'show' ? fmt(trueCount()) : '?'}</b><span>True count</span></div>
        ${q.asked ? `<div><b>${q.right}/${q.asked}</b><span>Quiz right</span></div>` : ''}
      </div>
      <div class="bj-tip">${esc(coachNote || tip || TIPS[lastTip])}</div>
      ${phase === 'play' ? '<button class="btn ghost small" id="bjHint">Coach’s move</button>' : ''}`}
    </div>`;
  }
  function help() {
    B.modal(`<div class="big-ico">♠</div><h2>Blackjack</h2>
      <p style="text-align:left">Get closer to <b>21</b> than the dealer without going over.<br><br>
      Number cards count as their number, ☀ ☾ ✦ picture cards are 10, and an Ace is 1 or 11.<br><br>
      <b>Hit</b> takes another card. <b>Stand</b> keeps what you have. <b>Double</b> doubles your bet for exactly one more card. <b>Split</b> turns a pair into two hands.<br><br>
      You play with pretend stars, so there’s nothing to lose. Keyboard: H to hit, S to stand, Space to deal.<br><br><b>Learning to count:</b> the coach below the table uses the Hi-Lo system. In “Show me” every card wears its count (+1, 0 or −1) and the running count is shown. When that feels easy, switch to “Quiz me”: the numbers hide and every few hands you’re asked for the count.</p>
      <div class="actions"><button class="btn" data-close>Deal me in</button></div>`);
  }
  function onKey(e) {
    const k = e.key.toLowerCase();
    if (k === 'h') hit(); else if (k === 's') stand(); else if (k === 'd') double();
    else if (k === ' ' || k === 'enter') { e.preventDefault(); if (phase === 'bet') deal(); else if (phase === 'done') again(); }
  }
  function status() { const st = stats(); return { text: `${Math.round(bank)} ✦ stars`, extra: st.hands ? `${st.wins} hands won` : '' }; }
  B.views.blackjack = { render, onShow: () => render(), onKey, status };
})();
