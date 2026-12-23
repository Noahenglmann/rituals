// The private relay between noah's Rituals and Bubsy's. It has two seats and nobody else can sit down.
//   POST /state {user}          has this person chosen a password yet? (and the salt to work it out with)
//   POST /setup {salt, proof}   Bubsy chooses her password. noah's app then asks him if that was really her.
//   POST /login {user, proof}   sign in on another Mac
//   POST /pair {code}           noah's first sign-in, with SETUP_CODE
//   signed in: /password, /logout, /save, /load, /peer (which puzzles the other one has done).
//   noah only: /approve, /reset
//   GET  /live                  the live connection (the key travels in the WebSocket subprotocol, never in an address)
// The password itself never comes here: each Mac turns it into a long key first (PBKDF2), and only a hash of that is kept.
// PAGES ARE NEVER SAVED HERE. /save takes game scores and calendar entries by name and nothing else, and refuses any text
// with a space in it or longer than a sudoku grid, so a piece of writing could not fit even by mistake.
// Chats, light and words from the float space are passed straight across and never written down. A note waits here only until
// the other Mac has it, then it is deleted. A page someone chooses to send travels as a note and is treated just the same.
// Which tab each is in, and their boards, are only passed along. They are kept with the open connection and vanish with it.
import { DurableObject } from 'cloudflare:workers';

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, content-type', 'Access-Control-Max-Age': '86400' };
const json = (o, status = 200) => Response.json(o, { status, headers: CORS });
const QUIET = 100e3, SWEEP = 60e3;
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const hash = async (s) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const tidy = (s) => (typeof s === 'string' ? s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 100) : '');
const other = (seat) => (seat === 'noah' ? 'bubsy' : 'noah');
const isId = (v) => typeof v === 'string' && /^[a-z0-9]{6,24}$/.test(v), isText = (v, n) => typeof v === 'string' && v.length <= n;
const isHex = (v, n) => typeof v === 'string' && v.length === n && /^[0-9a-f]+$/.test(v);

// what may be saved: scores and calendar entries, by name
const SAVE = ['wordle', 'wordLv', 'cross', 'crossLv', 'hive', 'hiveLv', 'sudoku', 'sudokuLv', 'mines', 'minesLv', 'bjDays', 'bjStats', 'bjBank',
  'cribDays', 'cribStats', 'setsStats', 'playLog', 'breaths', 'stoneLog', 'stoneTime', 'tarotDaily'];
function plain(v, d = 0) {
  if (v === null || typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v))) return true;
  if (typeof v === 'string') return /^[A-Za-z0-9:._-]{0,81}$/.test(v);
  if (typeof v !== 'object' || d > 5) return false;
  if (Array.isArray(v)) return v.length <= 600 && v.every((x) => plain(x, d + 1));
  return Object.entries(v).every(([k, x]) => /^[A-Za-z0-9:.,_-]{1,24}$/.test(k) && k !== 'writing' && plain(x, d + 1));
}

// for the other one's calendars and level lists: how each puzzle went, without the answers
const DONE = {
  wordle: (r) => (r.guesses && r.guesses.length ? [r.done ? (r.won ? 2 : 3) : 1, r.guesses.length] : 0),
  cross: (r) => (r.done ? [2] : Object.keys(r.fill || {}).length ? [1] : 0),
  hive: (r) => (r.found && r.found.length ? [1, ...r.found] : 0),   // the app works out the rank from the words
  sudoku: (r) => (r.done ? [2] : /[1-9]/.test(r.v || '') ? [1] : 0),
  mines: (r) => (r.won ? [2] : r.done || (r.tries || 1) > 1 ? [1] : 0),
  bjDays: (r) => (r.hands ? [2, r.hands, r.wins || 0] : 0),
  cribDays: (r) => (r.games ? [2, r.games.length, r.games.filter((g) => g && g.won).length] : 0),
};
for (const [lv, k] of [['wordLv', 'wordle'], ['crossLv', 'cross'], ['hiveLv', 'hive'], ['sudokuLv', 'sudoku'], ['minesLv', 'mines']]) DONE[lv] = DONE[k];
function marks(k, v) {
  const o = {}; if (!v || typeof v !== 'object') return o;
  for (const [d, r] of Object.entries(v)) { if (!r || typeof r !== 'object') continue; try { const x = DONE[k](r); if (x) o[d] = x; } catch {} }
  return o;
}

// only a word board gets through, in exactly this shape
function cleanBoard(b) {
  if (!b || typeof b !== 'object') return null;
  const key = b.m === 'lv' ? Number.isInteger(b.k) && b.k > 0 && b.k < 1e5 : b.m === 'day' && /^\d{4}-\d{2}-\d{2}$/.test(b.k);
  if (!key || !Array.isArray(b.g) || b.g.length > 6 || !Array.isArray(b.c) || b.c.length !== 5) return null;
  if (!b.g.every((r) => Array.isArray(r) && /^[A-Z]{5}$/.test(r[0]) && /^[cpa]{5}$/.test(r[1])) || !b.c.every((x) => /^[A-Z]?$/.test(x))) return null;
  return { m: b.m, k: b.k, g: b.g.map((r) => [r[0], r[1]]), c: b.c.slice() };
}

export class Pair extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));   // answered without waking anything up
  }
  async who(token) {
    if (!isHex(token, 64)) return null;
    const h = await hash(token);
    for (const seat of ['noah', 'bubsy']) if (((await this.ctx.storage.get('tok:' + seat)) || []).includes(h)) return seat;
    const p = await this.ctx.storage.get('pending');
    return p && p.tok === h ? 'waiting' : null;
  }
  async newToken(seat) {
    const token = hex(crypto.getRandomValues(new Uint8Array(32)));
    await this.sit(seat, await hash(token));
    return token;
  }
  // a sign-in somewhere new never signs her out where she already is (up to four Macs)
  async sit(seat, h) { await this.ctx.storage.put('tok:' + seat, [...((await this.ctx.storage.get('tok:' + seat)) || []), h].slice(-4)); }
  open(seat) { return this.ctx.getWebSockets(seat).filter((w) => w.readyState === 1 && !(w.deserializeAttachment() || {}).gone); }
  async peerOf(seat) {
    const o = other(seat), [w] = this.open(o);
    return { t: 'peer', paired: !!(await this.ctx.storage.get('tok:' + o)), ...(seat === 'noah' ? { ask: !!(await this.ctx.storage.get('pending')) } : {}), online: !!w, at: (w && w.deserializeAttachment().at) || null, board: (w && w.deserializeAttachment().board) || null, fl: !!(w && w.deserializeAttachment().fl), nm: (w && w.deserializeAttachment().nm) || null };
  }
  async tell(seat) { const m = JSON.stringify(await this.peerOf(seat)); for (const w of this.open(seat)) { try { w.send(m); } catch {} } }
  drop(ws, code, why) { ws.serializeAttachment({ gone: true }); try { ws.close(code, why); } catch {} }

  // ---- signing in ----
  async slow() {   // ten wrong tries, then a quarter of an hour's rest
    const t = (await this.ctx.storage.get('tries')) || { n: 0, at: 0 };
    return Date.now() - t.at < 900e3 && t.n >= 10;
  }
  async wrong() {
    const t = (await this.ctx.storage.get('tries')) || { n: 0, at: 0 }, fresh = Date.now() - t.at > 900e3;
    await this.ctx.storage.put('tries', { n: fresh ? 1 : t.n + 1, at: fresh ? Date.now() : t.at });
  }
  async act(path, b, token) {
    const S = this.ctx.storage;
    if (path === '/state') {
      if (b.user !== 'noah' && b.user !== 'bubsy') return null;
      const p = await S.get('pw:' + b.user);
      return p ? { state: 'set', salt: p.salt } : { state: b.user === 'noah' ? 'none' : (await S.get('pending')) ? 'waiting' : 'new' };
    }
    if (path === '/setup') {
      if (!isHex(b.salt, 32) || !isHex(b.proof, 64) || (await S.get('pw:bubsy')) || (await S.get('pending')) || !(await S.get('tok:noah'))) return null;
      const t = hex(crypto.getRandomValues(new Uint8Array(32)));
      await S.put('pending', { salt: b.salt, h: await hash(b.proof), tok: await hash(t) });
      await this.tell('noah');
      return { token: t, me: 'bubsy', waiting: true };
    }
    if (path === '/login') {
      const p = (b.user === 'noah' || b.user === 'bubsy') && (await S.get('pw:' + b.user));
      if (!p || !isHex(b.proof, 64)) return null;
      if (await this.slow()) return { slow: true };
      if ((await hash(b.proof)) !== p.h) { await this.wrong(); return null; }
      return { token: await this.newToken(b.user), me: b.user };
    }
    if (path === '/pair') {
      const own = tidy(this.env.SETUP_CODE), code = tidy(b.code);
      return own.length >= 16 && code && (await hash(code)) === (await hash(own)) ? { token: await this.newToken('noah'), me: 'noah' } : null;
    }
    // everything below needs a seat
    const seat = await this.who(token);
    if (seat !== 'noah' && seat !== 'bubsy') return null;
    if (path === '/password') {
      if (!isHex(b.salt, 32) || !isHex(b.proof, 64)) return null;
      await S.put('pw:' + seat, { salt: b.salt, h: await hash(b.proof) }); return { ok: true };
    }
    if (path === '/logout') { const h = await hash(token); await S.put('tok:' + seat, ((await S.get('tok:' + seat)) || []).filter((x) => x !== h)); return { ok: true }; }
    if (path === '/load') return { data: Object.fromEntries((await Promise.all(SAVE.map(async (k) => [k, await S.get('data:' + seat + ':' + k)]))).filter(([, v]) => v !== undefined)) };
    if (path === '/save') {
      const all = b.data && typeof b.data === 'object' ? Object.entries(b.data) : [];
      const ok = all.filter(([k, v]) => SAVE.includes(k) && plain(v));
      for (const [k, v] of ok) await S.put('data:' + seat + ':' + k, v);
      if (ok.some(([k]) => DONE[k])) for (const w of this.open(other(seat))) { try { w.send('{"t":"saved"}'); } catch {} }
      return { ok: true, refused: all.length - ok.length };
    }
    if (path === '/peer') return { marks: Object.fromEntries(await Promise.all(Object.keys(DONE).map(async (k) => [k, marks(k, await S.get('data:' + other(seat) + ':' + k))]))) };
    if (seat !== 'noah') return null;
    if (path === '/approve') {
      const p = await S.get('pending'); if (!p) return null;
      if (b.yes === true) { await S.put('pw:bubsy', { salt: p.salt, h: p.h }); await this.sit('bubsy', p.tok); }
      await S.delete('pending');
      for (const w of this.ctx.getWebSockets('waiting')) { if (b.yes === true) { try { w.send('{"t":"ok"}'); } catch {} } this.drop(w, b.yes === true ? 4002 : 4003, 'answered'); }
      await this.tell('noah'); return { ok: true };
    }
    if (path === '/wipe') {   // the /test seats only (see the bottom of this file): Bubsy's first launch can be tried again
      const mine = await S.get('tok:noah'); await S.deleteAll(); await S.put('tok:noah', mine);
      for (const w of [...this.open('bubsy'), ...this.ctx.getWebSockets('waiting')]) this.drop(w, 4001, 'started over');
      await this.tell('noah'); return { ok: true };
    }
    if (path === '/reset') { await S.delete('pw:bubsy'); return { ok: true }; }   // she stays signed in where she is
    return null;
  }

  async fetch(req) {
    const token = (req.headers.get('Sec-WebSocket-Protocol') || '').split(',').map((s) => s.trim())[1];
    const seat = await this.who(token), { 0: client, 1: server } = new WebSocketPair();
    const headers = { 'Sec-WebSocket-Protocol': 'rituals' };
    if (!seat) { server.accept(); server.close(4001, 'not paired'); return new Response(null, { status: 101, webSocket: client, headers }); }
    if (seat === 'waiting') {
      for (const w of this.ctx.getWebSockets('waiting')) this.drop(w, 4000, 'opened somewhere else');
      this.ctx.acceptWebSocket(server, ['waiting']); server.send('{"t":"waiting"}');
      return new Response(null, { status: 101, webSocket: client, headers });
    }
    for (const w of this.open(seat)) this.drop(w, 4000, 'opened somewhere else');
    this.ctx.acceptWebSocket(server, [seat]);
    server.serializeAttachment({ seat, since: Date.now(), at: null, board: null });
    server.send(JSON.stringify({ t: 'hello', me: seat }));
    await this.tell(seat); await this.tell(other(seat));
    for (const n of (await this.ctx.storage.get('notes:' + seat)) || []) server.send(JSON.stringify({ t: 'note', ...n }));
    if (!(await this.ctx.storage.getAlarm())) await this.ctx.storage.setAlarm(Date.now() + SWEEP);
    return new Response(null, { status: 101, webSocket: client, headers });
  }
  async webSocketMessage(ws, msg) {
    const a = ws.deserializeAttachment();
    if (!a || !a.seat || a.gone || typeof msg !== 'string' || msg.length > 12000) return;
    let m; try { m = JSON.parse(msg); } catch { return; }
    if (!m || typeof m !== 'object') return;
    const them = this.open(other(a.seat)), pass = (o) => { const s = JSON.stringify(o); for (const w of them) { try { w.send(s); } catch {} } };
    if (m.t === 'fx') { if (msg.length <= 3000) pass({ t: 'fx', c: m.c, s: m.s, k: m.k, d: m.d, z: m.z }); return; }   // light, words and drawings in the float space
    if (m.t === 'chat') { if (isId(m.id) && isText(m.x, 500) && m.x.trim()) pass({ t: 'chat', id: m.id, x: m.x }); return; }
    if (m.t === 'note') return this.note(ws, a.seat, m);
    if (m.t === 'got') {
      const k = 'notes:' + a.seat, all = (await this.ctx.storage.get(k)) || [], left = all.filter((n) => n.id !== m.id);
      if (left.length < all.length) await (left.length ? this.ctx.storage.put(k, left) : this.ctx.storage.delete(k));
      return;
    }
    if (m.t !== 'me') return;
    // one message carries whatever changed: the tab, the board, or both. It goes straight on, with no look at the disk.
    const out = { t: 'move' };
    if ('at' in m) out.at = a.at = typeof m.at === 'string' && /^[a-z]{2,16}$/.test(m.at) ? m.at : null;
    if ('board' in m) out.board = a.board = cleanBoard(m.board);
    if ('nm' in m) out.nm = a.nm = isText(m.nm, 20) ? m.nm : null;
    if ('fl' in m) out.fl = a.fl = m.fl === true;
    ws.serializeAttachment(a);
    pass(out);
  }
  // a note waits here until the other Mac says it has it
  async note(ws, seat, m) {
    // p: a page from Daily Page, sent on purpose. h: its heading (intention and prompt), w: the handwriting it was written in
    const top = m.p === 1 ? 4000 : 1500, page = m.p === 1 ? { p: 1, ...(Array.isArray(m.h) && m.h.length === 2 && m.h.every((x) => isText(x, 400)) ? { h: m.h } : {}), ...(typeof m.w === 'string' && /^[a-z]{4,12}$/.test(m.w) ? { w: m.w } : {}) } : {};
    if (!isId(m.id) || !isText(m.f, top) || !isText(m.b, top) || !(m.f + m.b).trim()) return;
    const k = 'notes:' + other(seat), all = (await this.ctx.storage.get(k)) || [];
    if (!all.some((n) => n.id === m.id)) {
      if (all.length >= 20) { ws.send(JSON.stringify({ t: 'full', id: m.id })); return; }
      const n = { id: m.id, f: m.f, b: m.b, at: Date.now(), ...page };
      await this.ctx.storage.put(k, [...all, n]);
      for (const w of this.open(other(seat))) { try { w.send(JSON.stringify({ t: 'note', ...n })); } catch {} }
    }
    ws.send(JSON.stringify({ t: 'sent', id: m.id }));
  }
  async webSocketClose(ws) { await this.left(ws); }
  async webSocketError(ws) { await this.left(ws); }
  async left(ws) {
    const a = ws.deserializeAttachment() || {};
    this.drop(ws, 1000, 'bye');
    if (a.seat) await this.tell(other(a.seat));
  }
  // a Mac that went to sleep never says goodbye: let go of any connection that has gone quiet
  async alarm() {
    const now = Date.now();
    for (const seat of ['noah', 'bubsy']) for (const w of this.open(seat)) {
      const last = this.ctx.getWebSocketAutoResponseTimestamp(w);
      if (now - Math.max(last ? last.getTime() : 0, w.deserializeAttachment().since) > QUIET) await this.left(w);
    }
    if (this.open('noah').length + this.open('bubsy').length) await this.ctx.storage.setAlarm(now + SWEEP);
  }
}

export default {
  async fetch(req, env) {
    // everything under /test is a second, separate pair of seats, for trying things out (the Rituals Test app)
    const url = new URL(req.url), test = url.pathname.startsWith('/test/'), pathname = test ? url.pathname.slice(5) : url.pathname;
    const pair = env.PAIR.getByName(test ? 'test' : 'noah-and-bubsy');
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (pathname === '/live' && req.headers.get('Upgrade') === 'websocket') return pair.fetch(req);
    if (req.method === 'POST') {
      if (pathname === '/wipe' && !test) return json({ error: 'No' }, 403);
      const text = await req.text(); if (text.length > 1e6) return json({ error: 'too big' }, 413);
      let b = {}; try { b = JSON.parse(text) || {}; } catch {}
      const r = await pair.act(pathname, b, (req.headers.get('Authorization') || '').replace(/^Bearer /, ''));
      return r ? json(r, r.slow ? 429 : 200) : json({ error: 'No' }, 403);
    }
    return json({ error: 'Nothing here' }, 404);
  },
};
