/* The spreads. Each place has a name, a line on what it speaks to, and where it sits on the table:
   [name, hint, column, row, turned?] in card widths and heights. */
(function () {
  const S = [
    { id: 'one', name: 'One card', group: 'quick', sub: 'A single clear thought.', pos: [['Your card', 'What would be most helpful to hear right now.', 0, 0]] },
    { id: 'yesno', name: 'Yes or no', group: 'quick', sub: 'For a question with a simple answer.', yesno: true, pos: [['The answer', 'The leaning of the cards, and the reason behind it.', 0, 0]] },
    { id: 'time', name: 'Past, present, future', group: 'quick', sub: 'Where you were, are and might be going.', pos: [
      ['Past', 'What led you here.', 0, 0], ['Present', 'What is true for you now.', 1, 0], ['Future', 'Where this is heading if you keep walking this way.', 2, 0]] },
    { id: 'advice', name: 'What should I do?', group: 'quick', sub: 'The situation, the snag, the advice.', pos: [
      ['The situation', 'The heart of the matter.', 0, 0], ['The snag', 'What makes it difficult.', 1, 0], ['The advice', 'What would help.', 2, 0]] },
    { id: 'mbs', name: 'Mind, body, spirit', group: 'quick', sub: 'A gentle check-in with yourself.', pos: [
      ['Mind', 'What your thoughts are busy with.', 0, 0], ['Body', 'What your body is asking for.', 1, 0], ['Spirit', 'What your spirit is reaching toward.', 2, 0]] },
    { id: 'paths', name: 'Two paths', group: 'deep', sub: 'When you’re choosing between two things.', pos: [
      ['You, now', 'Where you stand as you choose.', 1.5, 1], ['The first path', 'What the first choice feels like.', 0.5, 0.5], ['Where it leads', 'What may come of the first choice.', -0.5, 0], ['The second path', 'What the second choice feels like.', 2.5, 0.5], ['Where it leads', 'What may come of the second choice.', 3.5, 0]] },
    { id: 'two', name: 'The two of you', group: 'deep', sub: 'For any relationship, not only romance.', pos: [
      ['You', 'What you bring.', 0, 0.5], ['Them', 'What they bring.', 3, 0.5], ['What joins you', 'The thread between you.', 1, 0], ["What's in the way", 'What pulls at the thread.', 2, 0], ['What you both need', 'What would nourish this.', 1, 1], ['Where it could go', 'What it can grow into.', 2, 1]] },
    { id: 'chakra', name: 'Chakra check-in', group: 'deep', sub: 'Seven cards, from root to crown.', chakra: true, pos: [
      ['Root', 'Safety, home, feeling grounded.', 0, 0.6], ['Sacral', 'Pleasure, creativity, feeling.', 1, 0.3], ['Solar plexus', 'Confidence and will.', 2, 0.1], ['Heart', 'Love, given and received.', 3, 0], ['Throat', 'Your voice and your truth.', 4, 0.1], ['Third eye', 'Intuition and insight.', 5, 0.3], ['Crown', 'Connection to something larger.', 6, 0.6]] },
    { id: 'shoe', name: 'Horseshoe', group: 'deep', sub: 'Seven cards around one question.', pos: [
      ['Past', 'What still echoes.', 0, 1], ['Present', 'What is here now.', 0.6, 0.35], ['Hidden influence', 'What you may not be seeing.', 1.6, 0], ['You', 'Your part in it.', 2.6, -0.1], ['People around you', 'What others bring to it.', 3.6, 0], ['Advice', 'What would help.', 4.6, 0.35], ['Outcome', 'Where it is leaning.', 5.2, 1]] },
    { id: 'celtic', name: 'Celtic Cross', group: 'deep', sub: 'The classic ten, for when you want it all.', pos: [
      ['The heart of it', 'What this is really about.', 1, 1], ['What crosses it', 'The pull against it, for better or worse.', 1, 1, 1], ['Underneath', 'The root of it, felt more than seen.', 1, 2], ['Behind you', 'What is passing.', 0, 1], ['Above you', 'What you hope for, or what’s on your mind.', 1, 0], ['Before you', 'What is coming close.', 2, 1],
      ['You', 'How you see yourself in this.', 3.3, 2.25, 0, 0.75], ['Around you', 'The people and places nearby.', 3.3, 1.5, 0, 0.75], ['Hopes and fears', 'Often the same thing.', 3.3, 0.75, 0, 0.75], ['Outcome', 'Where it is leaning.', 3.3, 0, 0, 0.75]] },
    { id: 'week', name: 'The week ahead', group: 'time', sub: 'A card for each of the next seven days.', week: true, pos: Array.from({ length: 7 }, (_, i) => ['Day ' + (i + 1), 'A thought to carry that day.', i, 0]) },
    { id: 'newmoon', name: 'New moon', group: 'time', sub: 'For planting an intention in the dark.', moon: 'New Moon', pos: [
      ['The seed', 'What wants to begin.', 2, 0], ['Rich soil', 'What will help it grow.', 0.7, 0.35], ['The weed', 'What might crowd it.', 3.3, 0.35], ['First step', 'Something small to do this week.', 1.3, 1.2], ['By the full moon', 'What you may see by then.', 2.7, 1.2]] },
    { id: 'fullmoon', name: 'Full moon', group: 'time', sub: 'For seeing clearly, and letting go.', moon: 'Full Moon', pos: [
      ['What the light shows', 'What has become clear.', 2, 0], ['What to thank', 'What has been good to you.', 0.7, 0.35], ['What to release', 'What you no longer need to carry.', 3.3, 0.35], ['How to let go', 'A way to put it down.', 1.3, 1.2], ['What fills the space', 'What comes in once there’s room.', 2.7, 1.2]] },
    { id: 'year', name: 'The year ahead', group: 'time', sub: 'Twelve months, and one card for them all.', months: true, pos: [['The year', 'The thread running through all of it.', -0.3, 0.5]].concat(Array.from({ length: 12 }, (_, i) => ['Month ' + (i + 1), 'The mood of that month.', 1 + (i % 6), Math.floor(i / 6)])) },
    { id: 'open', name: 'Open table', group: 'own', sub: 'No plan. Draw one card, then another.', open: true, pos: [['First card', 'Whatever comes.', 0, 0]] },
  ];
  // her own spreads (Store 'tarotSpreads'): [{ id, name, pos: ['What I feel', …], xy }], laid out in rows, or where she
  // put them: xy is [[column, row, 1 if turned sideways], …], one for each card
  const rows = (n) => (n <= 5 ? [n] : n <= 12 ? [Math.ceil(n / 2), Math.floor(n / 2)] : [Math.ceil(n / 3), Math.ceil((n - Math.ceil(n / 3)) / 2), Math.floor((n - Math.ceil(n / 3)) / 2)]);
  function lay(n) {
    const R = rows(n), wide = Math.max(...R), out = [];
    R.forEach((k, r) => { for (let i = 0; i < k; i++) out.push([(wide - k) / 2 + i, r]); });
    return out;
  }
  const own = () => B.Store.get('tarotSpreads', []).map((s) => { const L = s.xy && s.xy.length === s.pos.length ? s.xy : lay(s.pos.length); return { id: s.id, name: s.name, group: 'own', mine: true, sub: `${s.pos.length} card${s.pos.length === 1 ? '' : 's'}, your way.`, pos: s.pos.map((p, i) => [p, '', L[i][0], L[i][1], L[i][2] || 0]) }; });
  function get(id) {
    const s = S.find((x) => x.id === id) || own().find((x) => x.id === id);
    if (!s) return null;
    const { Dates } = B, t = Dates.today();
    if (s.week) return { ...s, pos: s.pos.map((p, i) => [i ? Dates.nice(Dates.add(t, i), { weekday: 'long' }) : 'Today', ...p.slice(1)]) };
    if (s.months) { const d = new Date(); return { ...s, pos: s.pos.map((p, i) => (i ? [new Date(d.getFullYear(), d.getMonth() + i - 1, 1).toLocaleDateString(undefined, { month: 'long' }), ...p.slice(1)] : p)) }; }
    return s;
  }
  window.TarotSpreads = { all: () => S.concat(own()), get, lay,
    CHAKRA: ['#ff7a7a', '#ffad6a', '#ffd76a', '#7ff0b2', '#6fd0ff', '#7f8cff', '#d1a8ff'] };
})();
