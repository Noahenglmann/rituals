/* Drawings in the float space. Unlike the light, these stay: until someone presses reset, or both of them have quit Rituals.
   They live only in memory on the two Macs. Each stroke carries a place in line (o), so both sides stack ink and eraser the
   same way, and any piece can safely arrive twice. That is what lets whoever drifts in later be sent the whole picture. */
(function () {
  const U = 10000, ERASER = 9, ROOM = 2300, CAP = 60000;
  const COLOURS = [['White', '#f3f8ff'], ['Blue', '#5aa6ff'], ['Green', '#5be595'], ['Gold', '#ffd36b'], ['Coral', '#ff8088'], ['Violet', '#b795ff']];
  let marks = new Map(), order = [], live = new Set(), queue = new Set(), cleared = 0, clock = 0, tellCleared = false, dirty = false, pen = null;
  let cv = null, x = null, w = 1, h = 1, k = 1, dpr = 1;

  const after = (a, b) => a.o - b.o || a.id - b.id;
  const wide = (c) => (c === ERASER ? 42 : 5) * k;
  function add(m) { marks.set(m.id, m); let i = order.length; while (i && after(order[i - 1], m) > 0) i--; order.splice(i, 0, m); live.add(m); return m; }

  // the first n points of a stroke, as one smooth line
  function trace(g, m, n) {
    const p = m.p, X = (i) => p[i * 2] / U * w, Y = (i) => p[i * 2 + 1] / U * h;
    g.beginPath(); g.moveTo(X(0), Y(0));
    for (let i = 1; i < n - 1; i++) g.quadraticCurveTo(X(i), Y(i), (X(i) + X(i + 1)) / 2, (Y(i) + Y(i + 1)) / 2);
    g.lineTo(X(n - 1) + 0.01, Y(n - 1));
  }
  function ink(g, m, n) {
    if (!n) return;
    g.lineCap = g.lineJoin = 'round'; trace(g, m, n);
    if (m.c === ERASER) { g.globalCompositeOperation = 'destination-out'; g.globalAlpha = 1; g.strokeStyle = '#000'; g.lineWidth = wide(ERASER); g.stroke(); }
    else { g.globalCompositeOperation = 'source-over'; g.strokeStyle = COLOURS[m.c][1]; g.globalAlpha = 0.15; g.lineWidth = wide(m.c) * 3.4; g.stroke(); g.globalAlpha = 1; g.lineWidth = wide(m.c); g.stroke(); }
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  }
  function settle(m) { live.delete(m); m.laid = true; for (let i = order.length - 1; order[i] !== m; i--) if (order[i].laid || order[i].c === ERASER) { dirty = true; return; } ink(x, m, m.p.length / 2); }
  function frame(g) {
    if (dirty) { dirty = false; x.clearRect(0, 0, w, h); for (const m of order) if (m.laid) ink(x, m, m.p.length / 2); }
    for (const m of order.length ? [...live].sort(after) : []) {
      const n = m.p.length / 2;
      m.shown = m === pen ? n : Math.min(n, m.shown + Math.max(1, Math.ceil((n - m.shown) * 0.22)));   // the other one's line glides in
      if (m.end && m.shown === n) settle(m); else ink(m.c === ERASER ? x : g, m, m.shown);
    }
  }
  function size(W, H, d) { w = W; h = H; dpr = d; k = Math.max(0.7, Math.sqrt(w * h) / 1000); cv.width = w * dpr; cv.height = h * dpr; x.setTransform(dpr, 0, 0, dpr, 0, 0); dirty = true; }

  // everything up to z is gone, here and (once told) there
  function wipe(z) {
    if (!(z > cleared)) return;
    cleared = z; clock = Math.max(clock, z); order = order.filter((m) => m.o > z);
    for (const m of marks.values()) if (m.o <= z) { marks.delete(m.id); live.delete(m); queue.delete(m); if (pen === m) pen = null; }
    dirty = true;
  }
  const turn = () => (clock = Math.max(clock + 1, Date.now()));
  function begin(c) {
    let all = 0; for (const m of order) all += m.p.length / 2;
    if (all > CAP) { wipe(order[Math.min(order.length - 1, order.length >> 2)].o); tellCleared = true; }   // a very full sky lets go of its oldest lines
    pen = add({ id: 1 + Math.floor(Math.random() * 2 ** 48), o: turn(), c, p: [], end: false, shown: 0, sent: 0, told: false });
  }
  function draw(px, py, c) {   // px, py from 0 to 1
    if (!pen) begin(c);        // also when the other one pressed reset in the middle of this line
    const p = pen.p, a = Math.round(px * U), b = Math.round(py * U), n = p.length;
    if (n && Math.hypot((p[n - 2] - a) / U * w, (p[n - 1] - b) / U * h) < 3) return;
    p.push(a, b); queue.add(pen);
  }
  function lift() { if (!pen) return; pen.end = true; queue.add(pen); pen = null; }

  // ---- sending: [id, place in line, colour, finished, first point's number, x, y, x, y ...] ----
  function take(m) {
    if (tellCleared) { m.z = cleared; tellCleared = false; }
    let room = ROOM; const d = [];
    for (const s of pen && queue.has(pen) ? [pen, ...queue] : queue) {
      if (!queue.has(s)) continue;
      if (room < 80) break;
      const n = Math.min(s.p.length / 2 - s.sent, Math.floor((room - 60) / 12)), last = s.sent + n === s.p.length / 2;
      d.push([s.id, s.o, s.c, s.end && last ? 1 : 0, s.sent, ...s.p.slice(s.sent * 2, (s.sent + n) * 2)]);
      s.sent += n; room -= 60 + n * 12; if (last) queue.delete(s);
    }
    if (d.length) m.d = d;
    return queue.size > 0;
  }
  function all() { tellCleared = cleared > 0; for (const m of order) { m.sent = 0; queue.add(m); } }   // someone just drifted in: show them everything
  const num = (v) => Number.isInteger(v) && v >= 0 && v <= U;
  function hear(m) {
    const soonest = Date.now() + 864e5;
    if (Number.isInteger(m.z) && m.z < soonest) wipe(m.z);
    for (const e of Array.isArray(m.d) ? m.d.slice(0, 60) : []) {
      if (!Array.isArray(e) || e.length < 5 || !e.slice(0, 5).every((v) => Number.isSafeInteger(v) && v >= 0) || !e.slice(5).every(num) || e.length % 2 === 0) continue;
      const [id, o, c, end, from] = e; if (o <= cleared || o > soonest || !(COLOURS[c] || c === ERASER)) continue;
      const s = marks.get(id) || add({ id, o, c, p: [], end: false, shown: 0, sent: 0 });
      if (s === pen || from * 2 > s.p.length) continue;
      clock = Math.max(clock, o); const was = s.p.length;
      for (let i = 5; i < e.length; i++) s.p[from * 2 + i - 5] = e[i];
      if (end) s.end = true;
      if (s.laid && s.p.length > was) { s.laid = false; live.add(s); dirty = true; }
    }
  }
  function finish() { for (const m of live) if (m !== pen) m.end = true; }   // they left in the middle of a line

  Duo.onChange(() => { if (!Duo.paired && order.length) { wipe(turn()); cleared = 0; tellCleared = false; } });
  window.Inks = { COLOURS, ERASER, open(c) { cv = c; x = c.getContext('2d'); }, size, frame, draw, lift, take, all, hear, finish, wide,
    reset() { lift(); wipe(turn()); tellCleared = true; }, get waiting() { return tellCleared || queue.size > 0; }, get count() { return order.length; } };
})();
