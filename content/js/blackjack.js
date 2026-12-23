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
  if (!Store.get('bjCoachV2')) { Store.set('bjCoachV2', 1); Store.set('bjCoach', 'off'); }
  let mode = Store.get('bjCoach', 'off'); // show | quiz | off
  const quizStats = () => Store.get('bjQuiz', { asked: 0, right: 0 });
  const decksLeft = () => Math.max(0.5, Math.round((shoe.length / 52) * 2) / 2);
  const trueCount = () => Math.round((running / decksLeft()) * 10) / 10;
  function countVisible() {
    const vis = dealer.filter((_, i) => !(i === 1 && holeHidden)).concat(...hands.map((h) => h.cards));
    for (const c of vis) if (!counted.has(c.id)) { counted.add(c.id); running += hilo(c); }
  }
  const TIPS = [
    'Hi-Lo in one line: 2 to 6 are +1, 7 to 9 are 0, tens, faces and aces are −1. That’s the whole system the MIT team used.',
    'Count in pairs to go faster: a 5 and a King cancel to 0, so you can skip them both.',
    'The running count is every card since the shuffle. The true count is that number divided by the decks left. Bet off the true count.',
    'A high true count means lots of tens and aces are left: more blackjacks for you, more busts for the dealer.',
    'In the movie 21 the team split roles. The spotter bets small and counts; when the table gets hot, they signal the Big Player to come in and bet big.',
    'Spotter rule: keep your bet small and steady while the count is low. Patience is the whole job.',
    'Practice drill: flip through a single deck, counting as fast as you can. If you finish at 0, you counted it right.',
    'Never move your lips. Real counters keep the number in their head and talk normally at the table.',
    'Counting is worth nothing without basic strategy. Learn the plays first, then the count tells you when to change them.',
    'Always split Aces and 8s. Never split 10s or 5s. That one rule saves a lot of stars.',
    'Dealer showing 2 to 6 is the bust zone. With 12 to 16, stand and let them take the risk.',
    'Double on 11 against anything but an Ace. It’s one of the strongest plays in the game.',
    'A “variable change” is when the count tells you to break basic strategy, like standing on 16 against a 10 when the count is positive.',
    'Back-counting, or “wonging”: count a table without playing, and only sit down when the count turns good.',
    'Six decks shuffle in slowly. The deeper into the shoe, the more the true count can be trusted.',
    'Counting is legal, but casinos don’t love it. Here you can count all you like. The house is the moon.',
  ];
  function nextTip() { lastTip = (lastTip + 1) % TIPS.length; Store.set('bjTip', lastTip); return TIPS[lastTip]; }
  const unit = () => Math.max(10, Math.round(bank / 40 / 5) * 5);
  function betUnits() { const tc = trueCount(); return tc >= 5 ? 8 : tc >= 4 ? 6 : tc >= 3 ? 4 : tc >= 2 ? 2 : 1; }
  function betAdvice() {
    const tc = trueCount(), u = betUnits(), amt = Math.min(bank, u * unit());
    if (tc >= 3) return `True count ${fmt(tc)}. The table is hot: this is when the spotter signals the Big Player. Bet about ${amt} stars (${u} units).`;
    if (tc >= 2) return `True count ${fmt(tc)}. The deck is leaning your way, so step your bet up to about ${amt} stars (${u} units).`;
    if (tc <= -1) return `True count ${fmt(tc)}. The deck is cold. Bet the minimum, ${Math.min(bank, unit())} stars, like a patient spotter.`;
    return `True count ${fmt(tc)}. About even, so keep a one-unit bet of ${Math.min(bank, unit())} stars.`;
  }
  const fmt = (n) => (n > 0 ? '+' + n : String(n));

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
  // Count-based changes to basic strategy (the best-known "Illustrious 18" plays that fit this table).
  function deviation(h, up) {
    if (!h || h.cards.length < 2) return null;
    const u = up.r === 1 ? 11 : Math.min(10, up.r), v = value(h.cards), tc = trueCount();
    if (v.soft) return null;
    const t = v.t, two = h.cards.length === 2, canDbl = two && bank >= h.bet;
    const pair = two && Math.min(10, h.cards[0].r) === Math.min(10, h.cards[1].r);
    if (pair && Math.min(10, h.cards[0].r) === 10 && canSplit()) {
      if (u === 5 && tc >= 5) return { move: 'Split', rule: 'Split 10s against a 5 at true count +5 or more' };
      if (u === 6 && tc >= 4) return { move: 'Split', rule: 'Split 10s against a 6 at true count +4 or more' };
    }
    if (t === 16 && u === 10 && tc >= 0) return { move: 'Stand', rule: '16 against a 10: stand once the true count is 0 or higher' };
    if (t === 15 && u === 10 && tc >= 4) return { move: 'Stand', rule: '15 against a 10: stand at true count +4 or more' };
    if (t === 12 && u === 3 && tc >= 2) return { move: 'Stand', rule: '12 against a 3: stand at true count +2 or more' };
    if (t === 12 && u === 2 && tc >= 3) return { move: 'Stand', rule: '12 against a 2: stand at true count +3 or more' };
    if (t === 12 && u === 4 && tc < 0) return { move: 'Hit', rule: '12 against a 4: hit when the true count drops below 0' };
    if (t === 13 && u === 2 && tc < -1) return { move: 'Hit', rule: '13 against a 2: hit when the true count is below −1' };
    if (canDbl && t === 11 && u === 11 && tc >= 1) return { move: 'Double', rule: '11 against an Ace: double at true count +1 or more' };
    if (canDbl && t === 10 && u === 10 && tc >= 4) return { move: 'Double', rule: '10 against a 10: double at true count +4 or more' };
    if (canDbl && t === 10 && u === 11 && tc >= 4) return { move: 'Double', rule: '10 against an Ace: double at true count +4 or more' };
    if (canDbl && t === 9 && u === 2 && tc >= 1) return { move: 'Double', rule: '9 against a 2: double at true count +1 or more' };
    if (canDbl && t === 9 && u === 7 && tc >= 3) return { move: 'Double', rule: '9 against a 7: double at true count +3 or more' };
    return null;
  }
  function bestMove(h, up) { const d = deviation(h, up), b = coachMove(h, up); return d && d.move !== b ? { move: d.move, dev: d, basic: b } : { move: b }; }
  function adviceFor(h, up) {
    const m = bestMove(h, up);
    if (m.dev) return `Variable change: ${m.move.toLowerCase()}. Basic strategy says ${m.basic.toLowerCase()}, but the count is ${fmt(trueCount())}. ${m.dev.rule}.`;
    return `${m.move}. ${why(m.move, h, up)}`;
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
    const b = bestMove(hands[active], dealer[0]);
    if (b.move === move) { coachNote = b.dev ? `Nice variable change. ${b.dev.rule}.` : ''; return; }
    coachNote = b.dev ? `The count said ${b.move.toLowerCase()} here. ${b.dev.rule}.` : `Coach would ${b.move.toLowerCase()} here. ${why(b.move, hands[active], dealer[0])}`;
  }
  function showHint() {
    const h = hands[active]; if (!h || phase !== 'play') return;
    coachNote = `Coach’s move: ${adviceFor(h, dealer[0])}`; Sound.tap(); render();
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
    if (shoe.length < 78) { shoe = Cards.deck(6); running = 0; counted = new Set(); if (dealer.length || hands.length) { B.toast('Fresh shuffle · the count starts again at 0', 2200); coachNote = mode === 'off' ? '' : 'New shoe. The count is back to 0, so a counter goes back to minimum bets and starts again.'; } }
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
    // the day's own tally, for the calendar
    { const all = Store.get('bjDays', {}), k = B.Dates.today(), t = all[k] || (all[k] = { hands: 0, wins: 0, blackjacks: 0, net: 0, end: bank, high: bank });
      for (const h of hands) { t.hands++; if (h.res === 'Win' || h.res === 'Blackjack!') t.wins++; if (h.res === 'Blackjack!') t.blackjacks++; }
      t.net = Math.round(t.net + net); t.end = bank; t.high = Math.max(t.high, bank);
      Store.set('bjDays', all); }
    phase = 'done';
    msg = net > 0 ? `You won ${Math.round(net)} ✦` : net < 0 ? (d > 21 ? 'Dealer busts, but…' : 'The dealer takes this one') : 'Push · bet returned';
    if (net > 0 && hands.some((h) => h.res === 'Blackjack!')) msg = 'Winner winner, chicken dinner ✦';
    sub = d > 21 ? 'Dealer busts' : `Dealer has ${d}`;
    if (net > 0) { Sound.chime(3); setTimeout(() => { const t = el.querySelector('.bj-bank .n'); if (t) B.burstAt(t, 14, 70); }, 100); }
    else if (net < 0) Sound.soft();
    countVisible(); maybeQuiz();
    render();
    if (bank < 10) setTimeout(() => {
      B.modal(`<div class="big-ico">✦</div><h2>The universe provides</h2><p>Your stars ran out, so here are 500 more. No harm done.</p><div class="actions"><button class="btn" data-close>Thank you</button></div>`, { close: () => { bank += 500; Store.set('bjBank', bank); render(); } });
    }, 1200);
  }
  function again() { if (busy) return; if (mode !== 'off') nextTip(); coachNote = ''; phase = 'bet'; dealer = []; hands = []; msg = 'Place your bet'; sub = ''; render(); }

  function addChip(n) { if (phase !== 'bet') return; if (bet + n > bank) { B.toast('That’s all your stars'); return; } bet += n; Sound.chip(); render(); }
  function clearBet() { if (phase !== 'bet') return; bet = 0; Sound.tap(); render(); }

  const badge = (c, hidden) => (mode === 'show' && !hidden ? `<span class="hl-badge ${hilo(c) > 0 ? 'p' : hilo(c) < 0 ? 'm' : 'z'}">${hilo(c) > 0 ? '+1' : hilo(c) < 0 ? '−1' : '0'}</span>` : '');
  // the calendar: every day she's played, down the left side, newest first
  let calOpen = false;
  function setCal(open) {
    calOpen = open;
    if (!el) return;
    const box = el.querySelector('#bjSide'), b = el.querySelector('#bjCalBtn');
    if (b) b.classList.toggle('on', open);
    if (!box) return;
    if (open) paintCal(box);
    box.classList.toggle('open', open);
  }
  document.addEventListener('pointerdown', (e) => { if (calOpen && !e.target.closest('#bjSide, #bjCalBtn')) setCal(false); }, true);
  document.addEventListener('keydown', (e) => { if (calOpen && e.key === 'Escape') { e.stopPropagation(); setCal(false); } }, true);
  function paintCal(box) {
    const days = Store.get('bjDays', {}), log = Store.get('playLog', {});
    const keys = [...new Set([...Object.keys(days), ...Object.keys(log).filter((k) => log[k].blackjack), ...Marks.days('blackjack')])].sort().reverse();
    const top = Math.max(0, ...Object.values(days).map((t) => t.net || 0));   // her best day ever, in stars won
    const nice = (k) => (k === B.Dates.today() ? 'Today' : B.esc(B.Dates.nice(k, { weekday: 'short', month: 'short', day: 'numeric' })));
    const rows = keys.map((k) => {
      const t = days[k];
      if (!t) return `<div class="ws-row"><span class="ws-t"><b>${nice(k)}</b><span>${log[k] && log[k].blackjack ? 'Played (before scores were kept)' : 'You didn’t play'}</span></span><span class="ws-r">${Marks.tag('blackjack', k)}</span></div>`;
      const n = t.net, cls = n > 0 ? '' : n < 0 ? 'lost' : 'part', high = top > 0 && n === top;
      return `<div class="ws-row ${high ? 'high' : ''}"><span class="ws-t"><b>${nice(k)}</b><span>${t.hands} hand${t.hands === 1 ? '' : 's'} · ${t.wins} won${t.blackjacks ? ` · ${t.blackjacks} blackjack${t.blackjacks === 1 ? '' : 's'}` : ''}</span>${high ? `<i class="ws-high">${I('star')}High score · +${n}</i>` : ''}</span>
        <span class="ws-r"><span class="ws-word bj-end">${t.end} ✦</span><span class="ws-n ${cls}">${n > 0 ? '+' : ''}${n}</span>${Marks.tag('blackjack', k)}</span></div>`;
    });
    box.innerHTML = `<div class="ws-head"><div class="eyebrow">Your days at the table</div><h3>Calendar</h3>${Marks.head('blackjack')}</div>
      <div class="ws-list">${rows.join('') || '<div class="ws-empty">Play a hand and today shows up here.</div>'}</div>`;
  }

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
          <div><div class="eyebrow">${st.hands} hand${st.hands === 1 ? '' : 's'} played · ${st.wins} won · best ${st.best} ✦</div><h1>Blackjack</h1></div>
          <div class="tools"><button class="btn ghost small" id="bjCalBtn">${I('calendar')} Calendar</button><div class="bj-coachwrap"><button class="bj-coachbtn ${mode === 'off' ? '' : 'on'}" id="bjCoachBtn" aria-label="Counting coach" aria-pressed="${mode !== 'off'}">${I('count')}</button>
            <div class="bj-coachtip glass"><div class="eyebrow">Counting coach · ${mode === 'off' ? 'off' : 'on'}</div><h4>Learn to count cards</h4>
              <p>The same Hi-Lo system the MIT team used in <i>21</i>. Every card gets a value: <b class="p">+1</b> for 2 to 6, <b>0</b> for 7 to 9, <b class="m">−1</b> for tens, faces and aces.</p>
              <p>Keep a running total as cards come out. When it climbs, the deck is full of tens and aces, so you bet more. The coach shows the count, tells you the best play, and tells you when the count says to break the rules.</p>
              <div class="foot">${mode === 'off' ? 'Click to turn it on' : 'Click to turn it off'}</div></div></div></div>
        </div>
        <div class="glass bj-table ${phase === 'done' ? (/won|Blackjack/.test(msg) ? 'won' : /Push/.test(msg) ? 'push' : 'lost') : ''}">
          <div class="bj-row">
            <div class="bj-cards">${dealer.length ? '' : '<div class="bj-ghost"></div><div class="bj-ghost"></div>'}${dealer.map((c, i) => `<div class="bjc ${fresh === 'd' && i === dealer.length - 1 ? 'deal-in' : ''}">${Cards.html(c, { back: i === 1 && holeHidden })}${badge(c, i === 1 && holeHidden)}</div>`).join('')}</div>
            ${dealer.length ? `<div class="bj-total ${holeHidden ? '' : totalCls(dealer)}">Dealer · ${holeHidden ? dv : showTotal(dealer)}</div>` : '<div class="bj-sub">Dealer</div>'}
          </div>
          <div class="bj-center"><svg class="bj-felt" viewBox="0 0 900 90" aria-hidden="true"><defs><path id="bjArc" d="M10 10 Q450 120 890 10"/></defs>
            <text><textPath href="#bjArc" startOffset="17%" text-anchor="middle">Blackjack pays 3 to 2</textPath><textPath href="#bjArc" startOffset="83%" text-anchor="middle">Dealer stands on 17</textPath></text></svg><div class="bj-msg ${phase === 'done' ? (/won|Blackjack/.test(msg) ? 'win' : /Push/.test(msg) ? 'push' : 'lose') : ''}">${esc(msg)}</div><div class="bj-sub">${esc(sub)}</div></div>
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
    on('#bjCalBtn', () => { Sound.tap(); setCal(!calOpen); });
    { const sd = document.createElement('div'); sd.className = 'glass wd-side'; sd.id = 'bjSide'; el.querySelector('.bj').appendChild(sd); calOpen = false; }   // never left open while she plays
    on('#bjBetIt', () => { if (phase !== 'bet') return; bet = Math.min(bank, betUnits() * unit()); Sound.chip(); render(); });
    on('#bjCoachBtn', () => { if (mode === 'off') setMode(Store.get('bjCoachLast', 'show')); else { Store.set('bjCoachLast', mode); setMode('off'); } });
    el.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
  }
  function coachPanel() {
    const fmt = (n) => (n > 0 ? '+' + n : String(n));
    const q = quizStats();
    let tip = phase === 'bet' ? betAdvice() : '';
    if (phase === 'play' && mode === 'show' && hands[active] && dealer[0]) tip = 'Coach says: ' + adviceFor(hands[active], dealer[0]);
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
      <div class="bj-tip">${esc(coachNote || tip || TIPS[lastTip])}</div>${phase === 'bet' && !coachNote ? `<div class="bj-lesson">${esc(TIPS[lastTip])}</div>` : ''}
      ${phase === 'play' && mode === 'quiz' ? '<button class="btn ghost small" id="bjHint">Coach’s move</button>' : ''}
      ${phase === 'bet' && Math.min(bank, betUnits() * unit()) !== bet ? `<button class="btn ghost small" id="bjBetIt">Bet ${Math.min(bank, betUnits() * unit())}</button>` : ''}`}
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
  B.views.blackjack = { render, onShow: () => { calOpen = false; render(); }, onKey, status };
})();
