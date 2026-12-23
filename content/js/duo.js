/* noah and Bubsy, together. Each Mac keeps its own key (made once from a pairing code) and holds one quiet
   connection to noah's private relay while the app is open. Nothing is sent but what's in here:
   for now, the word board she's playing, and only while she lets it be seen. */
(function () {
  const { Store } = B;
  const RELAY = '';   // the relay's address, like https://rituals-relay.name.workers.dev (index.html must allow it too). Empty: all of this stays hidden.
  const PING = 40e3;
  const NAMES = { noah: 'noah', bubsy: 'Bubsy' };
  let ws = null, tries = 0, retryT = 0, pingT = 0, heard = 0, sendT = 0, mine = null, sent = '', stopped = false;
  let peer = { paired: false, online: false, board: null };
  const subs = [];
  const key = () => Store.get('duo', null);
  const change = () => { for (const f of subs) { try { f(); } catch (e) {} } };

  // never trust the shape of what arrives
  function cleanBoard(b) {
    if (!b || !Array.isArray(b.g) || b.g.length > 6 || !Array.isArray(b.c) || b.c.length !== 5) return null;
    if (b.m === 'lv' ? !Number.isInteger(b.k) : b.m !== 'day' || !/^\d{4}-\d{2}-\d{2}$/.test(b.k)) return null;
    if (!b.g.every((r) => Array.isArray(r) && /^[A-Z]{5}$/.test(r[0]) && /^[cpa]{5}$/.test(r[1])) || !b.c.every((x) => /^[A-Z]?$/.test(x))) return null;
    return b;
  }
  function flush() {
    sendT = 0;
    if (!ws || ws.readyState !== 1) return;
    const m = JSON.stringify({ t: 'board', board: Duo.sharing ? mine : null });
    if (m !== sent) { sent = m; ws.send(m); }
  }
  function lost() { peer = { ...peer, online: false, board: null }; change(); }
  function connect() {
    clearTimeout(retryT);
    if (!RELAY || !key() || stopped || ws) return;
    const w = ws = new WebSocket(RELAY.replace(/^http/, 'ws') + '/live', ['rituals', key().token]);
    w.onmessage = (e) => {
      heard = Date.now();
      if (e.data === 'pong') return;
      let m; try { m = JSON.parse(e.data); } catch (x) { return; }
      if (m.t === 'hello') { tries = 0; sent = JSON.stringify({ t: 'board', board: null }); flush(); }
      if (m.t === 'peer') { peer = { paired: !!m.paired, online: !!m.online, board: m.online ? cleanBoard(m.board) : null }; change(); }
    };
    w.onopen = () => {
      heard = Date.now(); clearInterval(pingT);
      pingT = setInterval(() => { if (Date.now() - heard > PING * 2.2) return again(); try { w.send('ping'); } catch (x) {} }, PING);
      change();
    };
    w.onclose = (e) => {
      if (ws !== w) return;
      ws = null; clearInterval(pingT);
      if (e.code === 4001) { Store.set('duo', null); stopped = true; }   // this key was replaced by a newer pairing
      if (e.code === 4000) stopped = true;                               // the same key is open somewhere else
      lost();
      if (!stopped) retryT = setTimeout(connect, Math.min(60e3, 1500 * 2 ** tries++) * (0.8 + Math.random() * 0.4));
    };
  }
  // let go of a connection that has gone quiet (the Mac slept, the Wi-Fi changed) and start a fresh one
  function again() { const w = ws; ws = null; clearInterval(pingT); if (w) { try { w.close(); } catch (e) {} } lost(); tries = 0; connect(); }
  window.addEventListener('online', again);
  window.addEventListener('focus', () => { if (ws ? Date.now() - heard > PING * 2.2 : !!key()) { tries = 0; again(); } });

  async function post(path, body, token) {
    const r = await fetch(RELAY + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) });
    if (!r.ok) throw new Error(r.status === 403 ? 'no' : 'down');
    return r.json();
  }
  const Duo = window.Duo = {
    get ready() { return !!RELAY; },
    get paired() { return !!RELAY && !!key(); },
    get live() { return !!ws && ws.readyState === 1; },
    get me() { return key() ? key().me : null; },
    get peer() { return peer; },
    get peerName() { return NAMES[Duo.me === 'noah' ? 'bubsy' : 'noah']; },
    onChange(f) { subs.push(f); },
    async pair(code) {
      const r = await post('/pair', { code });
      if (!r || !r.token || !NAMES[r.me]) throw new Error('down');
      Store.set('duo', { token: r.token, me: r.me }); Store.flush();
      stopped = false; again();
    },
    async makeCode() { return (await post('/code', {}, key().token)).code; },
    // the board on this Mac (null when she isn't playing). Typing is gathered up, a few sends a second at most.
    board(b) { mine = b; if (!sendT) sendT = setTimeout(flush, 180); },
    get sharing() { return Store.get('duoShare', true); },
    set sharing(v) { Store.set('duoShare', !!v); clearTimeout(sendT); flush(); change(); },
  };
  connect();
})();
