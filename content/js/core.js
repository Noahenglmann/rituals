/* Shared helpers: saved data, dates, toasts, dialogs, sparkles. */
(function () {
  const api = window.bubsy || null;

  // ---- saved data ----
  let data = {};
  try { data = api ? api.store.load() || {} : JSON.parse(localStorage.getItem('bubsy-data') || '{}'); } catch { data = {}; }
  let saveTimer = null;
  function flush() {
    clearTimeout(saveTimer); saveTimer = null;
    if (api) api.store.save(data); else localStorage.setItem('bubsy-data', JSON.stringify(data));
  }
  const Store = {
    get(key, def) { return key in data ? data[key] : def; },
    set(key, val) { data[key] = val; clearTimeout(saveTimer); saveTimer = setTimeout(flush, 300); },
    flush,
  };
  window.addEventListener('beforeunload', flush);

  // ---- dates (always her local day) ----
  const pad = (n) => String(n).padStart(2, '0');
  const Dates = {
    key(d = new Date()) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; },
    parse(k) { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d, 12); },
    today() { return Dates.key(new Date()); },
    add(k, n) { const d = Dates.parse(k); d.setDate(d.getDate() + n); return Dates.key(d); },
    diff(a, b) { return Math.round((Dates.parse(a) - Dates.parse(b)) / 86400000); },
    nice(k, opts = { weekday: 'long', month: 'long', day: 'numeric' }) { return Dates.parse(k).toLocaleDateString(undefined, opts); },
    short(k) { return Dates.parse(k).toLocaleDateString(undefined, { weekday: 'short' }); },
    dayNum(k) { return Dates.parse(k).getDate(); },
  };

  // ---- toast ----
  let toastTimer;
  function toast(msg, ms = 2200) {
    const t = document.getElementById('toast');
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), ms);
  }

  // ---- dialog ----
  let onClose = null;
  function modal(html, { dismiss = true, close } = {}) {
    const back = document.getElementById('modalBack');
    const box = document.getElementById('modal');
    box.innerHTML = html;
    back.classList.add('show');
    document.body.classList.add('modal-on');      // the app behind softly blurs
    back.dataset.dismiss = dismiss ? '1' : '';
    onClose = close || null;
    return box;
  }
  function closeModal() {
    document.getElementById('modalBack').classList.remove('show');
    document.body.classList.remove('modal-on');
    const f = onClose; onClose = null; if (f) f();
  }
  document.addEventListener('click', (e) => {
    const back = document.getElementById('modalBack');
    if (e.target === back && back.dataset.dismiss) closeModal();
    if (e.target.closest('[data-close]')) closeModal();
  });
  document.addEventListener('keydown', (e) => {
    const back = document.getElementById('modalBack');
    if (e.key === 'Escape' && back.classList.contains('show') && back.dataset.dismiss) closeModal();
  });

  // ---- sparkles ----
  function burst(x, y, n = 18, spread = 120) {
    const b = document.createElement('div');
    b.className = 'burst'; b.style.left = x + 'px'; b.style.top = y + 'px';
    for (let i = 0; i < n; i++) {
      const s = document.createElement('i');
      const a = Math.random() * Math.PI * 2, r = spread * (0.4 + Math.random() * 0.8);
      s.style.setProperty('--x', Math.cos(a) * r + 'px');
      s.style.setProperty('--y', Math.sin(a) * r + 'px');
      s.style.animationDelay = Math.random() * 0.12 + 's';
      const sz = 4 + Math.random() * 7; s.style.width = s.style.height = sz + 'px';
      b.appendChild(s);
    }
    document.body.appendChild(b);
    setTimeout(() => b.remove(), 1500);
  }
  function burstAt(el, n, spread) { const r = el.getBoundingClientRect(); burst(r.left + r.width / 2, r.top + r.height / 2, n, spread); }

  // ---- streaks: count back from today (or yesterday if today isn't done yet) ----
  function streak(isDone) {
    let k = Dates.today(), n = 0;
    if (!isDone(k)) k = Dates.add(k, -1);
    while (isDone(k) && n < 3650) { n++; k = Dates.add(k, -1); }
    return n;
  }

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // which games she has played today, so the top bar can fill in their tabs
  function played(id) {
    // a log of every day she played each game, for the calendar on the Today page
    { const log = Store.get('playLog', {}), d = Dates.today(); const day = log[d] || (log[d] = {}); day[id] = (day[id] || 0) + 1; Store.set('playLog', log); }
    const m = Store.get('playedOn', {}); if (m[id] === Dates.today()) return;
    m[id] = Dates.today(); Store.set('playedOn', m);
    document.dispatchEvent(new CustomEvent('played', { detail: id }));
  }
  const playedToday = (id) => Store.get('playedOn', {})[id] === Dates.today();
  window.B = { api, Store, Dates, toast, modal, closeModal, burst, burstAt, streak, esc, played, playedToday, views: {} };
})();

/* A row of day buttons for the daily games: past days playable, future days locked. */
B.dayStrip = function (el, { start, selected, statusOf, onPick, future = 30 }) {
  const { Dates, esc } = B;
  const today = Dates.today();
  const first = Dates.diff(today, start) > 60 ? Dates.add(today, -60) : start;
  let html = '';
  for (let k = first; Dates.diff(k, Dates.add(today, future)) <= 0; k = Dates.add(k, 1)) {
    const locked = Dates.diff(k, today) > 0;
    const st = locked ? { mark: '🔒︎', cls: 'locked' } : (statusOf(k) || {});
    html += `<button class="day ${k === today ? 'today' : ''} ${k === selected ? 'sel' : ''} ${st.cls || ''}" data-k="${k}" title="${locked ? 'Opens ' + esc(Dates.nice(k)) : esc(Dates.nice(k))}">
      <div class="d1">${k === today ? 'Today' : esc(Dates.short(k))}</div><div class="d2">${Dates.dayNum(k)}</div><div class="d3">${st.mark || ''}</div></button>`;
  }
  el.innerHTML = html;
  el.querySelectorAll('.day').forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.k;
    if (Dates.diff(k, today) > 0) {
      const n = Dates.diff(k, today);
      B.toast(n === 1 ? 'This one opens tomorrow' : `This one opens in ${n} days`);
      Sound.soft(); return;
    }
    Sound.tap(); onPick(k);
  }));
  const sel = el.querySelector('.sel') || el.querySelector('.today');
  // the chosen day sits at the far left: earlier days are a scroll away, the days ahead are in view
  if (sel) requestAnimationFrame(() => {
    el.style.scrollBehavior = 'auto';
    el.scrollLeft += sel.getBoundingClientRect().left - el.getBoundingClientRect().left - 4;
    requestAnimationFrame(() => { el.style.scrollBehavior = ''; });
  });
};

/* A month of days for a daily game, laid out as a calendar: past days playable, future days locked.
   statusOf(k) -> { cls: 'won' | 'lost' | 'started', n } or null */
B.monthPick = function (el, { start, selected, statusOf, onPick }) {
  const { Dates, esc } = B;
  const today = Dates.today();
  let month = (selected || today).slice(0, 7);
  const firstMonth = start.slice(0, 7), lastMonth = today.slice(0, 7);
  function paint(dir) {
    const [y, mo] = month.split('-').map(Number);
    const lead = new Date(y, mo - 1, 1).getDay(), days = new Date(y, mo, 0).getDate();
    let cells = ['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((w) => `<div class="mp-w">${w}</div>`).join('');
    for (let i = 0; i < lead; i++) cells += '<div></div>';
    let won = 0, played = 0;
    for (let n = 1; n <= days; n++) {
      const k = `${month}-${String(n).padStart(2, '0')}`;
      const locked = Dates.diff(k, today) > 0, before = Dates.diff(k, start) < 0;
      const st = locked || before ? null : statusOf(k);
      if (st) { played++; if (st.cls === 'won') won++; }
      cells += `<button class="mp-d ${st ? st.cls : ''} ${locked ? 'locked' : ''} ${before ? 'before' : ''} ${k === today ? 'today' : ''} ${k === selected ? 'sel' : ''}" data-k="${k}" style="--i:${n}"
        ${before ? 'disabled' : ''} title="${locked ? 'Opens ' + esc(Dates.nice(k)) : esc(Dates.nice(k))}"><span class="mp-n">${n}</span>${st && st.n ? `<span class="mp-g">${st.n}/6</span>` : st && st.cls === 'lost' ? '<span class="mp-g">X</span>' : ''}</button>`;
    }
    const title = Dates.parse(`${month}-01`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    el.innerHTML = `<div class="mp-head"><button class="mp-arr prev" ${month <= firstMonth ? 'disabled' : ''} aria-label="Previous month">${window.I ? I('arrow-right') : '‹'}</button>
      <div class="mp-title">${esc(title)}<span>${played ? `${won} solved of ${played} played` : 'Nothing played yet this month'}</span></div>
      <button class="mp-arr next" ${month >= lastMonth ? 'disabled' : ''} aria-label="Next month">${window.I ? I('arrow-right') : '›'}</button></div>
      <div class="mp-grid ${dir ? 'slide' + (dir > 0 ? 'L' : 'R') : 'fresh'}">${cells}</div>`;
    el.querySelectorAll('.mp-arr').forEach((b) => b.addEventListener('click', () => {
      const d = b.classList.contains('next') ? 1 : -1, dt = new Date(y, mo - 1 + d, 1);
      month = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      if (window.Sound) Sound.tap(); paint(d);
    }));
    el.querySelectorAll('.mp-d:not([disabled])').forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.k;
      if (Dates.diff(k, today) > 0) { const n = Dates.diff(k, today); B.toast(n === 1 ? 'This one opens tomorrow' : `This one opens in ${n} days`); if (window.Sound) Sound.soft(); return; }
      if (window.Sound) Sound.tap(); onPick(k);
    }));
  }
  paint(0);
};

/* The list down the left side that the puzzle games share (Levels, and a Calendar where a game has one).
   B.side(view, { box, buttons: { lv: '#cwLvBtn' }, paint(which, box) }) -> { set(which), get() }.
   A click outside the list, or Escape, closes it; it is never left open while she plays. */
B.side = function (viewId, { box, buttons, paint }) {
  let which = null;
  const root = () => document.getElementById(viewId);
  const ids = Object.values(buttons).concat(box).join(', ');
  function set(w) {
    which = w;
    const el = root(); if (!el) return;
    for (const [k, sel] of Object.entries(buttons)) { const b = el.querySelector(sel); if (b) b.classList.toggle('on', which === k); }
    const bx = el.querySelector(box); if (!bx) return;
    if (which) {
      paint(which, bx);
      const s = bx.querySelector('.ws-row.sel') || bx.querySelector('.ws-row:not(.won):not(.lost):not(.locked)');
      if (s) requestAnimationFrame(() => { const l = bx.querySelector('.ws-list'); if (l) l.scrollTop = s.offsetTop - l.clientHeight / 2 + s.offsetHeight / 2; });
    }
    bx.classList.toggle('open', !!which);
  }
  document.addEventListener('pointerdown', (e) => { if (which && !e.target.closest(ids)) set(null); }, true);
  document.addEventListener('keydown', (e) => { if (which && e.key === 'Escape') { e.stopPropagation(); set(null); } }, true);
  return { set, get: () => which, toggle(w) { set(which === w ? null : w); }, reset() { which = null; } };
};
/* Rows for a list of levels that open one after another.
   info(n) -> { open, done, won, part, right } ; right is the html on the right of a finished or started row */
B.levelRows = function ({ game, count, info, sel, title = 'Levels', solvedWord = 'solved' }) {
  let solved = 0, next = 0;
  const rows = [];
  for (let n = 1; n <= count; n++) {
    const x = info(n);
    if (x.done && x.won !== false) solved++;
    if (!next && x.open && !x.done) next = n;
    const sub = x.done ? (x.won === false ? 'Finished' : 'Solved') : x.part ? 'Started' : x.open ? (n === next ? 'Up next' : 'Open') : 'Locked';
    rows.push(`<button class="ws-row ${n === sel ? 'sel' : ''} ${x.open ? '' : 'locked'} ${x.done ? (x.won === false ? 'lost' : 'won') : ''}" data-lv="${n}" ${x.open ? '' : 'disabled'}>
      <span class="ws-t"><b>Level ${n}</b><span>${x.sub || sub}</span></span><span class="ws-r">${x.right || ''}${Marks.tag(game, n, true)}</span></button>`);
  }
  return `<div class="ws-head"><div class="eyebrow">${solved} of ${count} ${solvedWord}</div><h3>${title}</h3>${Marks.head(game, true)}</div><div class="ws-list">${rows.join('')}</div>`;
};
/* Rows for a Calendar side list, newest day first, the way Daily Word shows it.
   info(k) -> { done, won, part, sub, right } for each day she can play */
B.calRows = function ({ game, start, sel, info }) {
  const { Dates, esc } = B;
  const rows = [];
  for (let k = Dates.today(); Dates.diff(k, start) >= 0; k = Dates.add(k, -1)) {
    const x = info(k) || {}, n = Dates.diff(k, start) + 1;
    rows.push(`<button class="ws-row ${k === sel ? 'sel' : ''} ${x.done ? (x.won === false ? 'lost' : 'won') : ''}" data-day="${k}">
      <span class="ws-t"><b>${k === Dates.today() ? 'Today' : esc(Dates.nice(k, { weekday: 'short', month: 'short', day: 'numeric' }))}</b><span>${x.sub || `No. ${n}`}</span></span><span class="ws-r">${x.right || ''}${Marks.tag(game, k)}</span></button>`);
  }
  return `<div class="ws-head"><div class="eyebrow">Every day so far</div><h3>Calendar</h3>${Marks.head(game)}</div><div class="ws-list">${rows.join('')}</div>`;
};
