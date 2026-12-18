require('../content/js/sets-engine.js');
const { Game, aiTurn, tableCards } = SetsGame;
(async () => {
  let wins = {}, turnsTot = 0, stuck = 0;
  for (let n = 0; n < 300; n++) {
    const np = 2 + (n % 4);
    const g = new Game(Array.from({ length: np }, (_, i) => 'P' + i), { won() {} });
    g.players[0].human = false;
    let t = 0;
    while (!g.over && t < 600) { g.startTurn(); await aiTurn(g, async () => {}); await g.endTurn(); t++; }
    // card conservation
    const all = g.deck.length + g.discard.length + g.players.reduce((a, p) => a + p.hand.length + p.bank.length + tableCards(p).length, 0);
    if (all !== 106) { console.log('card count', all); process.exit(1); }
    if (!g.over) stuck++; else { wins[g.winner.name] = (wins[g.winner.name] || 0) + 1; turnsTot += t; }
  }
  console.log('wins', wins, 'avg turns', (turnsTot / (300 - stuck)).toFixed(1), 'stuck', stuck);
})().catch((e) => { console.error(e); process.exit(1); });
