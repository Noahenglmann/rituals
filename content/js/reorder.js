/* Her own order for the games: Store 'gameOrder' is a list of view ids. The top bar, the cards on Today and
   (through the top bar) the Touch Bar all follow it. B.dragList makes a list she can sort by dragging. */
(function () {
  const { Store } = B;
  // a list sorted by her order; anything new goes where it was in the original list
  // Until she sorts them, the top bar's own order is the order; Today keeps its
  // cards as they are (pass keep) until then.
  const NAV = ['wordle', 'crossword', 'hive', 'sudoku', 'mines', 'cribbage', 'blackjack', 'sets'];
  B.ordered = function (list, id = (x) => x.id, keep = false) {
    const mine = Store.get('gameOrder', []);
    if (!mine.length && keep) return list.slice();
    const order = mine.length ? mine : NAV;
    const at = (x) => { const i = order.indexOf(id(x)); return i < 0 ? 1000 + list.indexOf(x) : i; };
    return list.slice().sort((a, b) => at(a) - at(b));
  };
  // Self care is its own group, never mixed in with the games: Daily Page, Tarot and Breathe. Its order comes from
  // the same list; one she hasn't placed yet (or placed before this group existed) keeps its usual spot.
  B.SELF = ['writing', 'tarot', 'breathe'];
  B.isSelf = (id) => B.SELF.includes(id);
  B.selfOrder = function () {
    const out = Store.get('gameOrder', []).filter(B.isSelf);
    B.SELF.forEach((id, i) => { if (!out.includes(id)) out.splice(i ? out.indexOf(B.SELF[i - 1]) + 1 : 0, 0, id); });
    return out;
  };
  // put the top bar's tabs in her order: Today, self care, the divider, then the games
  B.orderNav = function () {
    const nav = document.getElementById('nav'); if (!nav) return;
    const tab = (id) => nav.querySelector(`button[data-view="${id}"]`);
    const games = [...nav.querySelectorAll('button[data-view]')].filter((b) => b.dataset.view !== 'home' && !B.isSelf(b.dataset.view));
    const [first, second] = nav.querySelectorAll('.nav-sep');
    if (!first || !second) return;
    let after = null;
    for (const x of [tab('home'), ...B.selfOrder().map(tab), first, ...B.ordered(games, (b) => b.dataset.view)].filter(Boolean)) { if (after) after.after(x); after = x; }
    after.after(second);   // the sound and settings buttons stay last
  };

  /* Drag to sort. Rows lift under the pointer, the others glide out of the way, and the row settles into
     its new place. onDrop(ids) gets the new order of data-id values. */
  B.dragList = function (list, { handle = '.dl-row', ignore = 'button, input', onDrop, onStep }) {
    let drag = null;
    list.addEventListener('pointerdown', (e) => {
      const row = e.target.closest(handle);
      if (!row || !list.contains(row) || e.button !== 0 || (e.target.closest(ignore) && !e.target.closest('.dl-grip'))) return;
      const rows = [...list.children].filter((r) => r.matches(handle));
      const from = rows.indexOf(row), r0 = row.getBoundingClientRect();
      const step = rows.length > 1 ? rows[1].getBoundingClientRect().top - rows[0].getBoundingClientRect().top : r0.height;
      drag = { row, rows, from, to: from, y0: e.clientY, step, on: false, id: e.pointerId, scroller: list.closest('.view') };
      row.setPointerCapture(e.pointerId);
    });
    list.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dy = e.clientY - drag.y0;
      if (!drag.on) {
        if (Math.abs(dy) < 4) return;
        drag.on = true; list.classList.add('dl-active'); drag.row.classList.add('dl-lift');
        if (window.Sound) Sound.tap();
      }
      // the view scrolls a little when she drags near its top or bottom edge
      const sc = drag.scroller;
      if (sc) { const b = sc.getBoundingClientRect(); const edge = e.clientY < b.top + 70 ? -8 : e.clientY > b.bottom - 50 ? 8 : 0; if (edge) { sc.scrollTop += edge; drag.y0 -= edge; } }
      const y = e.clientY - drag.y0;
      const n = drag.rows.length, to = Math.max(0, Math.min(n - 1, drag.from + Math.round(y / drag.step)));
      drag.row.style.transform = `translateY(${Math.max(-drag.from * drag.step - 6, Math.min((n - 1 - drag.from) * drag.step + 6, y))}px) scale(1.025)`;
      if (to !== drag.to) {
        drag.to = to;
        drag.rows.forEach((r, i) => {
          if (r === drag.row) return;
          const shift = drag.from < i && i <= to ? -drag.step : to <= i && i < drag.from ? drag.step : 0;
          r.style.transform = shift ? `translateY(${shift}px)` : '';
        });
        if (onStep) onStep(); else if (window.Sound && Sound.key) Sound.key();
      }
    });
    const end = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const d = drag; drag = null;
      if (!d.on) return;
      d.row.classList.add('dl-settle');
      d.row.style.transform = `translateY(${(d.to - d.from) * d.step}px)`;
      setTimeout(() => {
        d.rows.forEach((r) => { r.style.transition = 'none'; r.style.transform = ''; });
        const order = d.rows.slice(); order.splice(d.from, 1); order.splice(d.to, 0, d.row);
        order.forEach((r) => list.appendChild(r));
        void list.offsetWidth;
        d.rows.forEach((r) => { r.style.transition = ''; });
        d.row.classList.remove('dl-lift', 'dl-settle'); list.classList.remove('dl-active');
        d.row.classList.add('dl-landed'); setTimeout(() => d.row.classList.remove('dl-landed'), 600);
        if (d.to !== d.from && onDrop) onDrop(order.map((r) => r.dataset.id));
      }, 260);
    };
    list.addEventListener('pointerup', end);
    list.addEventListener('pointercancel', end);
  };
})();
