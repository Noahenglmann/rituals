// The private relay between noah's Rituals and Bubsy's. It has two seats and nobody else can sit down.
//   POST /pair {code}   a code becomes that Mac's own key (noah: SETUP_CODE, Bubsy: a code noah's app made)
//   POST /code          noah's app asks for a one-time code for Bubsy
//   GET  /live          the live connection (the key travels in the WebSocket subprotocol, so it is never in an address)
// Boards are only passed along. They are kept with the open connection and vanish with it.
import { DurableObject } from 'cloudflare:workers';

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, content-type', 'Access-Control-Max-Age': '86400' };
const json = (o, status = 200) => Response.json(o, { status, headers: CORS });
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';   // no lookalikes; 31 letters
const CODE_LIFE = 24 * 3600e3, QUIET = 100e3, SWEEP = 60e3;
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const hash = async (s) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const tidy = (s) => (typeof s === 'string' ? s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 100) : '');
const newCode = () => { let c = ''; while (c.length < 8) { const [n] = crypto.getRandomValues(new Uint8Array(1)); if (n < 248) c += LETTERS[n % 31]; } return c; };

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
    if (!token || token.length > 200) return null;
    const h = await hash(token);
    for (const seat of ['noah', 'bubsy']) if ((await this.ctx.storage.get('key:' + seat)) === h) return seat;
    return null;
  }
  open(seat) { return this.ctx.getWebSockets(seat).filter((w) => w.readyState === 1 && !(w.deserializeAttachment() || {}).gone); }
  async peerOf(seat) {
    const other = seat === 'noah' ? 'bubsy' : 'noah', [w] = this.open(other);
    return { t: 'peer', paired: !!(await this.ctx.storage.get('key:' + other)), online: !!w, board: (w && w.deserializeAttachment().board) || null };
  }
  async tell(seat) { const m = JSON.stringify(await this.peerOf(seat)); for (const w of this.open(seat)) { try { w.send(m); } catch {} } }
  drop(ws, code, why) { ws.serializeAttachment({ gone: true }); try { ws.close(code, why); } catch {} }

  async pair(raw) {
    const code = tidy(raw), own = tidy(this.env.SETUP_CODE);
    if (!code) return null;
    const h = await hash(code), one = await this.ctx.storage.get('code');
    let seat = null;
    if (own.length >= 16 && h === (await hash(own))) seat = 'noah';
    else if (one && one.h === h && one.until > Date.now()) { seat = 'bubsy'; await this.ctx.storage.delete('code'); }
    if (!seat) return null;
    const token = hex(crypto.getRandomValues(new Uint8Array(32)));
    await this.ctx.storage.put('key:' + seat, await hash(token));
    for (const w of this.open(seat)) this.drop(w, 4001, 'paired somewhere else');
    await this.tell(seat === 'noah' ? 'bubsy' : 'noah');
    return { token, me: seat };
  }
  async makeCode(token) {
    if ((await this.who(token)) !== 'noah') return null;
    const code = newCode();
    await this.ctx.storage.put('code', { h: await hash(code), until: Date.now() + CODE_LIFE });
    return { code: code.slice(0, 4) + '-' + code.slice(4) };
  }

  async fetch(req) {
    const token = (req.headers.get('Sec-WebSocket-Protocol') || '').split(',').map((s) => s.trim())[1];
    const seat = await this.who(token), { 0: client, 1: server } = new WebSocketPair();
    const headers = { 'Sec-WebSocket-Protocol': 'rituals' };
    if (!seat) { server.accept(); server.close(4001, 'not paired'); return new Response(null, { status: 101, webSocket: client, headers }); }
    for (const w of this.open(seat)) this.drop(w, 4000, 'opened somewhere else');
    this.ctx.acceptWebSocket(server, [seat]);
    server.serializeAttachment({ seat, since: Date.now(), board: null });
    server.send(JSON.stringify({ t: 'hello', me: seat }));
    await this.tell(seat); await this.tell(seat === 'noah' ? 'bubsy' : 'noah');
    if (!(await this.ctx.storage.getAlarm())) await this.ctx.storage.setAlarm(Date.now() + SWEEP);
    return new Response(null, { status: 101, webSocket: client, headers });
  }
  async webSocketMessage(ws, msg) {
    const a = ws.deserializeAttachment();
    if (!a || a.gone || typeof msg !== 'string' || msg.length > 1000) return;
    let m; try { m = JSON.parse(msg); } catch { return; }
    if (!m || m.t !== 'board') return;
    a.board = cleanBoard(m.board); ws.serializeAttachment(a);
    await this.tell(a.seat === 'noah' ? 'bubsy' : 'noah');
  }
  async webSocketClose(ws) { await this.left(ws); }
  async webSocketError(ws) { await this.left(ws); }
  async left(ws) {
    const a = ws.deserializeAttachment() || {};
    this.drop(ws, 1000, 'bye');
    if (a.seat) await this.tell(a.seat === 'noah' ? 'bubsy' : 'noah');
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
    const { pathname } = new URL(req.url), pair = env.PAIR.getByName('noah-and-bubsy');
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (pathname === '/live' && req.headers.get('Upgrade') === 'websocket') return pair.fetch(req);
    if (req.method === 'POST' && pathname === '/pair') {
      if (Number(req.headers.get('Content-Length') || 0) > 1000) return json({ error: 'too big' }, 413);
      let b = {}; try { b = await req.json(); } catch {}
      const r = await pair.pair(b && b.code);
      return r ? json(r) : json({ error: 'That code didn’t work' }, 403);
    }
    if (req.method === 'POST' && pathname === '/code') {
      const r = await pair.makeCode((req.headers.get('Authorization') || '').replace(/^Bearer /, ''));
      return r ? json(r) : json({ error: 'Not allowed' }, 403);
    }
    return json({ error: 'Nothing here' }, 404);
  },
};
