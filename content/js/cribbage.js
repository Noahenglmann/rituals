/* Cribbage against the Moon. A simple state machine so a game can be closed and picked up later. */
(function () {
  const { Store, esc } = B;
  const { val, scoreHand, pegPoints, pileCount, canPlay, chooseDiscard, choosePeg } = Crib;
  const NAME = { me: 'Bubsy', ai: 'The Moon' };
  const other = (p) => (p === 'me' ? 'ai' : 'me');
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  let S = Store.get('cribGame', null);
  let el, busy = false, selected = new Set(), holes = null;
  const stats = () => Store.get('cribStats', { wins: 0, losses: 0, skunks: 0 });
  const save = () => Store.set('cribGame', S);

  function newGame() {
    S = { scores: { me: 0, ai: 0 }, back: { me: 0, ai: 0 }, dealer: Math.random() < 0.5 ? 'me' : 'ai', phase: 'deal', log: [], hand: 0 };
    log(`${NAME[S.dealer]} deals first.`, S.dealer);
    deal();
  }
  function deal() {
    const d = Cards.deck();
    S.hand++;
    S.hands = { me: d.splice(0, 6), ai: d.splice(0, 6) };
    S.hands.me.sort((a, b) => a.r - b.r || a.s.localeCompare(b.s));
    S.deckTop = d[0];
    S.crib = []; S.starter = null;
    S.peg = { pile: [], old: [], played: { me: [], ai: [] }, turn: other(S.dealer), last: null };
    // the Moon picks its crib cards right away
    const toss = chooseDiscard(S.hands.ai, S.dealer === 'ai');
    S.hands.ai = S.hands.ai.filter((c) => !toss.includes(c));
    S.crib.push(...toss);
    S.phase = 'discard';
    S.msg = S.dealer === 'me' ? 'Choose two cards for your crib' : 'Choose two cards for the Moon’s crib';
    selected.clear();
    save(); render(true);
  }
  function log(text, who) { S.log.unshift({ text, who }); S.log = S.log.slice(0, 40); }

  // ---------- points & pegs ----------
  function addPoints(who, pts, reason, anchorEl) {
    if (!pts || S.phase === 'over') return false;
    const from = S.scores[who];
    S.back[who] = from;
    S.scores[who] = Math.min(121, from + pts);
    log(`<b>${NAME[who]}</b> · ${esc(reason)} for ${pts}`, who);
    floatText(`${reason} · ${pts}`, who, anchorEl);
    movePeg(who, from, S.scores[who]);
    if (who === 'me') Sound.chime(Math.min(6, pts)); else Sound.peg();
    if (S.scores[who] >= 121) { finish(who); return true; }
    return false;
  }
  function floatText(text, who, anchorEl) {
    const f = document.createElement('div');
    f.className = 'float-pts ' + who;
    f.textContent = text;
    const a = (anchorEl || el.querySelector('.cb-mid')).getBoundingClientRect();
    f.style.left = a.left + a.width / 2 + 'px'; f.style.top = a.top + a.height / 2 - 20 + 'px';
    document.body.appendChild(f); setTimeout(() => f.remove(), 1900);
  }

  // ---------- the flow ----------
  async function sendToCrib() {
    if (selected.size !== 2 || busy) return;
    busy = true;
    const toss = S.hands.me.filter((c) => selected.has(c.id));
    S.hands.me = S.hands.me.filter((c) => !selected.has(c.id));
    S.crib.push(...toss);
    selected.clear();
    Sound.card();
    S.phase = 'cut'; S.msg = 'Cutting the deck…'; save(); render();
    await sleep(700);
    S.starter = S.deckTop;
    Sound.flip(3);
    render();
    if (S.starter.r === 11) { await sleep(400); if (addPoints(S.dealer, 2, 'His heels')) { busy = false; return; } }
    await sleep(900);
    S.phase = 'peg'; save();
    busy = false;
    pegLoop();
  }

  async function pegLoop() {
    if (S.phase !== 'peg' || busy) return;
    const P = S.peg;
    const meLeft = S.hands.me.length, aiLeft = S.hands.ai.length;
    if (!meLeft && !aiLeft) {
      if (P.last && pileCount(P.pile) !== 31 && P.pile.length) {
        if (addPoints(P.last, 1, 'Last card')) return;
      }
      S.phase = 'show'; S.showStep = 0; save(); render();
      await sleep(900);
      return showNext();
    }
    const who = P.turn;
    if (canPlay(S.hands[who], P.pile)) {
      if (who === 'ai') {
        busy = true; S.msg = 'The Moon is thinking…'; render();
        await sleep(850 + Math.random() * 500);
        busy = false;
        play('ai', choosePeg(S.hands.ai, P.pile));
      } else {
        S.msg = `Your turn · play a card (count ${pileCount(P.pile)})`; render();
      }
      return;
    }
    // can't play
    if (canPlay(S.hands[other(who)], P.pile)) {
      if (S.hands[who].length) { log(`<b>${NAME[who]}</b> says go`, who); S.msg = who === 'me' ? 'You can’t play · Go!' : 'The Moon says “Go”'; }
      P.turn = other(who); render();
      busy = true; await sleep(900); busy = false;
      return pegLoop();
    }
    // nobody can play: go point and reset
    busy = true;
    if (P.last && pileCount(P.pile) !== 31) { if (addPoints(P.last, 1, 'Go')) { busy = false; return; } }
    await sleep(800);
    P.old = P.old.concat(P.pile.map((c) => ({ ...c, by: c.by })));
    P.pile = [];
    P.turn = other(P.last);
    S.msg = 'New count from zero'; save(); render();
    await sleep(700); busy = false;
    pegLoop();
  }

  function play(who, card) {
    const P = S.peg;
    if (!card || P.turn !== who || pileCount(P.pile) + val(card) > 31) return;
    S.hands[who] = S.hands[who].filter((c) => c.id !== card.id);
    const pts = pegPoints(P.pile, card);
    P.pile.push({ ...card, by: who });
    P.played[who].push(card);
    P.last = who;
    Sound.card();
    render();
    let over = false;
    for (const it of pts.items) { if (addPoints(who, it.pts, it.label)) { over = true; break; } }
    if (over) return;
    if (pts.count === 31) {
      P.turn = other(who);
      busy = true;
      setTimeout(() => { P.old = P.old.concat(P.pile); P.pile = []; S.msg = 'Thirty-one! New count'; busy = false; save(); render(); pegLoop(); }, 1100);
      save(); return;
    }
    P.turn = other(who);
    save();
    setTimeout(pegLoop, who === 'me' ? 350 : 300);
  }

  async function showNext() {
    if (S.phase !== 'show') return;
    const nonDealer = other(S.dealer);
    const steps = [
      { who: nonDealer, cards: S.peg.played[nonDealer], crib: false, title: `${NAME[nonDealer]}’s hand` },
      { who: S.dealer, cards: S.peg.played[S.dealer], crib: false, title: `${NAME[S.dealer]}’s hand` },
      { who: S.dealer, cards: S.crib, crib: true, title: `${NAME[S.dealer]}’s crib` },
    ];
    if (S.showStep >= 3) {
      S.dealer = other(S.dealer);
      log(`New hand · ${NAME[S.dealer]} deals`, S.dealer);
      return deal();
    }
    const st = steps[S.showStep];
    const res = scoreHand(st.cards, S.starter, st.crib);
    const items = groupItems(res.items);
    B.modal(`
      <div class="eyebrow">The show</div>
      <h2>${esc(st.title)}</h2>
      <div class="show-cards">${st.cards.map((c) => Cards.html(c)).join('')}${Cards.html(S.starter, { cls: 'starter' })}</div>
      <div class="count-list">${items.length ? items.map((it, i) => `<div class="ci" style="animation-delay:${0.15 + i * 0.12}s"><span>${esc(it.label)}</span><span>${it.pts}</span></div>`).join('') : '<div class="ci"><span>Nothing this time</span><span>0</span></div>'}</div>
      <div class="count-total">${res.total === 0 ? 'Nineteen, as they say' : res.total + (res.total === 1 ? ' point' : ' points')}</div>
      <div class="actions"><button class="btn" id="showOk">${S.showStep === 2 ? 'Next hand' : 'Next'}</button></div>`, { dismiss: false });
    if (res.total && st.who === 'me') Sound.chime(Math.min(6, Math.ceil(res.total / 3)));
    // her best hand of the day (hand or crib), for the calendar
    if (st.who === 'me') { const D = Store.get('cribDays', {}), k = B.Dates.today(), t = D[k] || (D[k] = { games: [], bestHand: 0 }); if (res.total > t.bestHand) { t.bestHand = res.total; Store.set('cribDays', D); } }
    document.getElementById('showOk').addEventListener('click', () => {
      B.closeModal();
      S.showStep++;
      const ended = addPoints(st.who, res.total, st.crib ? 'Crib' : 'Hand');
      save(); render();
      if (!ended) setTimeout(showNext, res.total ? 900 : 300);
    }, { once: true });
  }
  function groupItems(items) {
    // "Fifteen 2, Fifteen 2" reads better as "Fifteen ×2 · 4"
    const m = new Map();
    for (const it of items) { const k = it.label; const g = m.get(k) || { label: k, n: 0, pts: 0 }; g.n++; g.pts += it.pts; m.set(k, g); }
    return [...m.values()].map((g) => ({ label: g.n > 1 ? `${g.label} ×${g.n}` : g.label, pts: g.pts }));
  }

  function finish(winner) {
    S.phase = 'over'; S.winner = winner; B.played('cribbage');
    const loser = other(winner);
    const skunk = S.scores[loser] < 91;
    const st = stats();
    if (winner === 'me') { st.wins++; if (skunk) st.skunks++; } else st.losses++;
    Store.set('cribStats', st);
    { const D = Store.get('cribDays', {}), k = B.Dates.today(), t = D[k] || (D[k] = { games: [], bestHand: 0 }); t.games.push({ me: S.scores.me, ai: S.scores.ai, won: winner === 'me', skunk }); Store.set('cribDays', D); }
    save(); render();
    setTimeout(() => {
      if (winner === 'me') { Sound.win(); B.burst(window.innerWidth / 2, window.innerHeight / 2, 40, 260); }
      else Sound.soft();
      B.modal(`
        <div class="big-ico">${winner === 'me' ? '☀' : '☾'}</div>
        <h2>${winner === 'me' ? 'You won!' : 'The Moon wins this one'}</h2>
        <p>${S.scores.me} to ${S.scores.ai}${skunk ? (winner === 'me' ? ' · and a skunk! ✦' : ' · a skunk, ouch') : ''}<br>Your record: ${st.wins} wins, ${st.losses} losses</p>
        <div class="actions"><button class="btn" id="again">Play again</button><button class="btn ghost" data-close>Not now</button></div>`);
      document.getElementById('again').addEventListener('click', () => { B.closeModal(); newGame(); });
    }, 900);
  }

  // ---------- board ----------
  function buildHoles() {
    const Wb = 980, cx = 590, cy = 68;
    const lanes = { me: 56, ai: 40 };
    const Ls = 700;
    const out = {};
    for (const [lane, R] of Object.entries(lanes)) {
      const per = 2 * Ls + 2 * Math.PI * R;
      const span = per * 0.93;
      const pts = [];
      const pos = (d) => {
        // start bottom-left, go right along the bottom, around, back along the top, down the left end
        if (d <= Ls) return [cx - Ls / 2 + d, cy + R];
        d -= Ls;
        const arc = Math.PI * R;
        if (d <= arc) { const a = Math.PI / 2 - d / R; return [cx + Ls / 2 + R * Math.cos(a), cy + R * Math.sin(a)]; }
        d -= arc;
        if (d <= Ls) return [cx + Ls / 2 - d, cy - R];
        d -= Ls;
        const a = -Math.PI / 2 - d / R; return [cx - Ls / 2 + R * Math.cos(a), cy + R * Math.sin(a)];
      };
      const units = 119 + 23 * 0.7;
      pts[0] = [cx - Ls / 2 - 26, cy + R]; // start hole
      for (let i = 1; i <= 120; i++) { const u = (i - 1) + Math.floor((i - 1) / 5) * 0.7; pts[i] = pos((u / units) * span); }
      pts[121] = [cx - Ls / 2 - 30, cy - 4]; // the finish star
      out[lane] = pts;
    }
    out.Wb = Wb; return out;
  }
  function boardSVG() {
    holes = holes || buildHoles();
    let h = '';
    for (const lane of ['me', 'ai']) {
      const pts = holes[lane];
      for (let i = 1; i <= 120; i++) h += `<circle class="hole ${i % 5 === 0 ? 'five' : ''}" cx="${pts[i][0].toFixed(1)}" cy="${pts[i][1].toFixed(1)}" r="${i % 5 === 0 ? 2.6 : 2.1}"/>`;
      h += `<circle class="hole five" cx="${pts[0][0]}" cy="${pts[0][1]}" r="3"/>`;
    }
    const f = holes.me[121];
    const mePos = holes.me[S.scores.me], aiPos = holes.ai[S.scores.ai], meB = holes.me[S.back.me], aiB = holes.ai[S.back.ai];
    return `<svg viewBox="0 0 1060 136" id="cbSvg">
      <defs>
        <filter id="glowMe" x="-200%" y="-200%" width="500%" height="500%"><feGaussianBlur stdDeviation="3.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
        <filter id="glowAi" x="-200%" y="-200%" width="500%" height="500%"><feGaussianBlur stdDeviation="3.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
      </defs>
      <text x="20" y="30" class="lbl">Bubsy</text><text x="20" y="66" class="score-me" id="scMe">${S.scores.me}</text>
      <text x="20" y="92" class="lbl">The Moon</text><text x="20" y="126" class="score-ai" id="scAi">${S.scores.ai}</text>
      <g transform="translate(${f[0] - 11} ${f[1] - 11}) scale(0.92)" style="fill:#f3d89a;filter:url(#glowMe)"><path d="M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z"/></g>
      ${h}
      <circle class="peg-me peg-back" id="pegMeB" r="4.2" cx="${meB[0]}" cy="${meB[1]}"/>
      <circle class="peg-ai peg-back" id="pegAiB" r="4.2" cx="${aiB[0]}" cy="${aiB[1]}"/>
      <circle class="peg-me" id="pegMe" r="5.2" cx="${mePos[0]}" cy="${mePos[1]}"/>
      <circle class="peg-ai" id="pegAi" r="5.2" cx="${aiPos[0]}" cy="${aiPos[1]}"/>
    </svg>`;
  }
  function movePeg(who, from, to) {
    const svg = el && el.querySelector('#cbSvg');
    if (!svg) return;
    const front = svg.querySelector(who === 'me' ? '#pegMe' : '#pegAi');
    const back = svg.querySelector(who === 'me' ? '#pegMeB' : '#pegAiB');
    const pts = holes[who];
    const b = pts[from]; back.setAttribute('cx', b[0]); back.setAttribute('cy', b[1]);
    const t0 = performance.now(), dur = 380 + (to - from) * 45;
    const step = (now) => {
      const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      const f = from + (to - from) * e, i = Math.floor(f), j = Math.min(121, i + 1), u = f - i;
      const x = pts[i][0] + (pts[j][0] - pts[i][0]) * u, y = pts[i][1] + (pts[j][1] - pts[i][1]) * u;
      front.setAttribute('cx', x); front.setAttribute('cy', y - Math.sin(u * Math.PI) * 3);
      if (k < 1) requestAnimationFrame(step); else front.setAttribute('cy', pts[to][1]);
    };
    requestAnimationFrame(step);
    const sc = svg.querySelector(who === 'me' ? '#scMe' : '#scAi');
    if (sc) sc.textContent = S.scores[who];
  }

  // ---------- render ----------
  function render(dealing) {
    el = document.getElementById('view-cribbage');
    if (!S) return renderIntro();
    const st = stats();
    const P = S.peg;
    const showAiHand = S.phase === 'show' || S.phase === 'over';
    const aiCards = showAiHand ? S.peg.played.ai : S.hands.ai;
    const myCards = S.phase === 'show' || S.phase === 'over' ? S.peg.played.me : S.hands.me;
    const myTurn = S.phase === 'peg' && P.turn === 'me' && !busy;
    el.innerHTML = `
      <div class="crib">
        <div class="game-head">
          <div><div class="eyebrow">Hand ${S.hand} · ${S.dealer === 'me' ? 'Your crib' : 'The Moon’s crib'} · Record ${st.wins}–${st.losses}</div><h1>Cribbage</h1></div>
          <div class="tools"><button class="btn ghost small" id="cbCalBtn">${I('calendar')} Calendar</button><button class="btn ghost small" id="cbNew">New game</button></div>
        </div>
        <div class="glass cb-board">${boardSVG()}</div>
        <div class="cb-table">
          <div class="glass cb-felt">
            <div class="cb-hand ai">${aiCards.map((c, i) => Cards.html(c, { back: !showAiHand, cls: dealing ? 'deal-in' : '' })).join('')}</div>
            <div class="cb-mid">
              <div class="cb-starter">${S.starter ? Cards.html(S.starter, { cls: 'flip-in' }) : Cards.html(null, { back: true })}<div class="t">Starter</div></div>
              <div class="cb-pile">${(P.pile.length ? P.pile : P.old.slice(-4)).map((c) => Cards.html(c, { cls: (c.by === 'me' ? 'mine' : 'theirs') + (P.pile.length ? '' : ' old') })).join('')}</div>
              <div class="cb-count"><div class="n">${S.phase === 'peg' ? pileCount(P.pile) : '·'}</div><div class="t">Count</div></div>
            </div>
            <div>
              <div class="cb-hand me" id="myHand">${myCards.map((c, i) => {
                const playable = myTurn && pileCount(P.pile) + val(c) <= 31;
                const cls = [S.phase === 'discard' ? 'clickable' : '', playable ? 'clickable' : '', myTurn && !playable ? 'dim' : '', selected.has(c.id) ? 'sel' : '', dealing ? 'deal-in' : ''].join(' ');
                return Cards.html(c, { cls }).replace('class="pcard', `style="animation-delay:${i * 0.07}s" class="pcard`);
              }).join('')}</div>
              <div class="cb-bar">
                <div class="cb-msg">${esc(S.msg || '')}</div>
                ${S.phase === 'discard' ? `<button class="btn" id="toCrib" ${selected.size === 2 ? '' : 'disabled'}>Send to crib</button>` : ''}
                ${S.phase === 'over' ? `<button class="btn" id="again2">Play again</button>` : ''}
              </div>
            </div>
          </div>
          <div class="glass cb-side">
            <div><div class="eyebrow">${S.dealer === 'me' ? 'Your crib' : 'The Moon’s crib'}</div>
              <div class="cb-crib">${S.crib.map(() => Cards.html(null, { back: true })).join('') || '<span style="color:var(--faint);font-size:13px">empty</span>'}</div></div>
            <div><div class="eyebrow">What happened</div><div class="cb-log">${S.log.map((l) => `<div class="${l.who || ''}">${l.text}</div>`).join('')}</div></div>
          </div>
        </div>
      </div>`;
    el.querySelectorAll('#myHand .pcard').forEach((cd) => cd.addEventListener('click', () => clickCard(cd.dataset.id)));
    const tc = el.querySelector('#toCrib'); if (tc) tc.addEventListener('click', sendToCrib);
    const ag = el.querySelector('#again2'); if (ag) ag.addEventListener('click', newGame);
    el.querySelector('#cbNew').addEventListener('click', confirmNew);
    // the calendar list: never left open while she plays, so it starts closed with every redraw
    calOpen = false;
    { const sd = document.createElement('div'); sd.className = 'glass wd-side'; sd.id = 'cbSide'; el.querySelector('.crib').appendChild(sd); }
    el.querySelector('#cbCalBtn').addEventListener('click', () => { Sound.tap(); setCal(!calOpen); });
  }
  function renderIntro() {
    const st = stats();
    el.innerHTML = `
      <div class="crib" style="display:flex;align-items:center;justify-content:center;min-height:70vh">
        <div class="glass" style="padding:48px 56px;text-align:center;max-width:520px">
          <div class="big-ico" style="font-size:56px">☾</div>
          <h1 style="font-size:52px;font-weight:400;margin:8px 0">Cribbage</h1>
          <p style="color:var(--muted);line-height:1.6">A cozy game against the Moon, first to 121.<br>The counting is done for you, so you can just enjoy it.</p>
          ${st.wins + st.losses ? `<p style="color:var(--muted)">Your record: <b style="color:var(--mint2)">${st.wins}</b> wins, ${st.losses} losses</p>` : ''}
          <div class="actions" style="display:flex;gap:10px;justify-content:center;margin-top:22px"><button class="btn" id="cbStart">Deal the cards</button><button class="btn ghost" id="cbCalBtn">${I('calendar')} Calendar</button></div>
        </div>
      </div>`;
    el.querySelector('#cbStart').addEventListener('click', () => { Sound.card(); newGame(); });
    calOpen = false;
    { const sd = document.createElement('div'); sd.className = 'glass wd-side'; sd.id = 'cbSide'; el.querySelector('.crib').appendChild(sd); }
    el.querySelector('#cbCalBtn').addEventListener('click', () => { Sound.tap(); setCal(!calOpen); });
  }
  function clickCard(id) {
    if (busy) return;
    if (S.phase === 'discard') {
      if (selected.has(id)) selected.delete(id);
      else if (selected.size < 2) selected.add(id);
      else { selected.delete([...selected][0]); selected.add(id); }
      Sound.tap(); render(); return;
    }
    if (S.phase === 'peg' && S.peg.turn === 'me') {
      const c = S.hands.me.find((x) => x.id === id);
      if (!c) return;
      if (pileCount(S.peg.pile) + val(c) > 31) { B.toast('That would go over 31'); Sound.soft(); return; }
      play('me', c);
    }
  }
  function confirmNew() {
    if (!S || S.phase === 'over') return newGame();
    B.modal(`<h2>Start a new game?</h2><p>This game will end and won’t count toward your record.</p>
      <div class="actions"><button class="btn" id="yesNew">New game</button><button class="btn ghost" data-close>Keep playing</button></div>`);
    document.getElementById('yesNew').addEventListener('click', () => { B.closeModal(); newGame(); });
  }
  function help() {
    B.modal(`
      <div class="big-ico">☾</div><h2>Cribbage, simply</h2>
      <p style="text-align:left">1. You get six cards. Pick <b>two</b> for the crib, which is a bonus hand for whoever dealt.<br><br>
      2. Take turns playing cards. The count goes up, and can’t pass 31. Points come from hitting <b>15</b> or <b>31</b>, pairs, and runs like 4-5-6. If you can’t play, it says “Go” for you.<br><br>
      3. Then each hand is counted for you, with the starter card. Fifteens, pairs, runs and flushes all score.<br><br>
      First to <b>121</b> wins. Your peg glows green on the board.</p>
      <div class="actions"><button class="btn" data-close>Got it</button></div>`);
  }

  // ---------- the calendar: each day's games and best hand, down the left side ----------
  let calOpen = false;
  function setCal(open) {
    calOpen = open;
    const box = el && el.querySelector('#cbSide'), b = el && el.querySelector('#cbCalBtn');
    if (b) b.classList.toggle('on', open);
    if (!box) return;
    if (open) paintCal(box);
    box.classList.toggle('open', open);
  }
  document.addEventListener('pointerdown', (e) => { if (calOpen && !e.target.closest('#cbSide, #cbCalBtn')) setCal(false); }, true);
  document.addEventListener('keydown', (e) => { if (calOpen && e.key === 'Escape') { e.stopPropagation(); setCal(false); } }, true);
  function paintCal(box) {
    const D = Store.get('cribDays', {}), log = Store.get('playLog', {});
    const keys = [...new Set([...Object.keys(D), ...Object.keys(log).filter((k) => log[k].cribbage), ...Marks.days('cribbage')])].sort().reverse();
    const top = Math.max(0, ...Object.values(D).map((t) => t.bestHand || 0));
    const nice = (k) => (k === B.Dates.today() ? 'Today' : esc(B.Dates.nice(k, { weekday: 'short', month: 'short', day: 'numeric' })));
    const rows = keys.map((k) => {
      const t = D[k];
      if (!t) return `<div class="ws-row"><span class="ws-t"><b>${nice(k)}</b><span>${log[k] && log[k].cribbage ? 'Played (before scores were kept)' : 'You didn’t play'}</span></span><span class="ws-r">${Marks.tag('cribbage', k)}</span></div>`;
      const g = t.games, won = g.filter((x) => x.won).length;
      // the day's score: her best game that day
      const best = g.slice().sort((a, b) => (b.won - a.won) || (b.me - b.ai) - (a.me - a.ai))[0];
      const high = top > 0 && t.bestHand === top;
      const sub = `${g.length ? `${g.length} game${g.length === 1 ? '' : 's'} · ${won} won` : 'Game in progress'}${t.bestHand ? ` · best hand ${t.bestHand}` : ''}`;
      return `<div class="ws-row ${high ? 'high' : ''}"><span class="ws-t"><b>${nice(k)}</b><span>${sub}</span>${high ? `<i class="ws-high">${I('star')}High score · ${t.bestHand}</i>` : ''}</span>
        <span class="ws-r">${best ? `<span class="ws-n ${best.won ? '' : 'lost'}">${best.me}–${best.ai}</span>` : ''}${Marks.tag('cribbage', k)}</span></div>`;
    });
    box.innerHTML = `<div class="ws-head"><div class="eyebrow">You against the Moon</div><h3>Calendar</h3>${Marks.head('cribbage')}</div>
      <div class="ws-list">${rows.join('') || '<div class="ws-empty">Finish a game and today shows up here.</div>'}</div>`;
  }

  function onShow() {
    render();
    // pick up exactly where she left off
    if (S && S.phase === 'peg') { busy = false; setTimeout(pegLoop, 400); }
    if (S && S.phase === 'show') setTimeout(showNext, 400);
    if (S && S.phase === 'cut') { S.phase = 'discard'; S.hands.me.push(...S.crib.splice(2)); render(); }
  }
  function status() {
    const st = stats();
    if (S && S.phase !== 'over') return { text: `Game on · ${S.scores.me} to ${S.scores.ai}`, extra: `${st.wins}–${st.losses} record` };
    return { text: 'Deal a game', extra: st.wins + st.losses ? `${st.wins}–${st.losses} record` : '' };
  }

  B.views.cribbage = { render, onShow, status };
})();
