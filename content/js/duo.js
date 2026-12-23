/* noah and Bubsy, together. Each Mac signs in once, keeps its own key, and holds one quiet
   connection to noah's private relay while the app is open. Nothing is sent but what's in here:
   which tab she's in, the word board she's playing (that one only while she lets it be seen), and the chats, notes
   and float space light they choose to send each other (together.js, float.js).
   Only changes are sent, gathered for a blink, so it feels live and stays far under the relay's free daily allowance.
   PAGES ARE NEVER SAVED. The account keeps the game scores and calendar entries named in SAVE and nothing else; this file
   never touches her writing, and the relay refuses anything that isn't on the same list. */
(function () {
  const { Store } = B;
  const RELAY = 'https://rituals-relay.noahenglmann.workers.dev';   // the relay's address (index.html must allow it too)
  const PING = 40e3, GATHER = 70;
  const NAMES = { noah: 'noah', bubsy: 'Bubsy' };
  let ws = null, tries = 0, retryT = 0, pingT = 0, heard = 0, sendT = 0, lastSend = 0, mine = null, where = null, floating = false, sent = {}, stopped = false;
  let peer = { paired: false, online: false, at: null, board: null, fl: false };
  // the name each likes to go by. It ends up inside the page, so nothing that could pass for markup stays in it.
  const cleanName = (v) => (typeof v === 'string' ? [...v.replace(/[<>&"`\\\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim()].slice(0, 16).join('').slice(0, 20) : '');
  const hears = {};   // together.js and float.js listen here for their own messages
  const SAVE = ['wordle', 'wordLv', 'cross', 'crossLv', 'hive', 'hiveLv', 'sudoku', 'sudokuLv', 'mines', 'minesLv', 'bjDays', 'bjStats', 'bjBank',
    'cribDays', 'cribStats', 'setsStats', 'playLog', 'breaths', 'stoneLog', 'stoneTime', 'tarotDaily'];
  const put = Store.set;   // the plain one, underneath the watching one further down
  let again4001 = false, declined = false, saveT = 0;
  const subs = [];
  const off = () => Store.get('duoOff', false);   // the switch in Settings: no connection, and nothing running
  const key = () => Store.get('duo', null);
  const change = () => { for (const f of subs) { try { f(); } catch (e) {} } };

  // never trust the shape of what arrives
  function cleanBoard(b) {
    if (!b || !Array.isArray(b.g) || b.g.length > 6 || !Array.isArray(b.c) || b.c.length !== 5) return null;
    if (b.m === 'lv' ? !Number.isInteger(b.k) : b.m !== 'day' || !/^\d{4}-\d{2}-\d{2}$/.test(b.k)) return null;
    if (!b.g.every((r) => Array.isArray(r) && /^[A-Z]{5}$/.test(r[0]) && /^[cpa]{5}$/.test(r[1])) || !b.c.every((x) => /^[A-Z]?$/.test(x))) return null;
    return b;
  }
  const cleanAt = (v) => (typeof v === 'string' && /^[a-z]{2,16}$/.test(v) ? v : null);
  function flush() {
    clearTimeout(sendT); sendT = 0;
    if (!ws || ws.readyState !== 1) return;
    const now = { at: where, board: Duo.sharing ? mine : null, fl: floating, nm: Store.get('duoName', '') || null }, m = { t: 'me' }; let any = false;
    for (const k of ['at', 'board', 'fl', 'nm']) { const s = JSON.stringify(now[k]); if (s !== sent[k]) { sent[k] = s; m[k] = now[k]; any = true; } }
    if (any) { lastSend = Date.now(); ws.send(JSON.stringify(m)); }
  }
  // the first change goes out at once; a burst is gathered into one message
  function soon() { if (!sendT) sendT = setTimeout(flush, Math.max(0, lastSend + GATHER - Date.now())); }
  function lost() { peer = { ...peer, online: false, at: null, board: null, fl: false }; change(); }
  function connect() {
    clearTimeout(retryT);
    if (!RELAY || off() || !key() || stopped || ws) return;
    const w = ws = new WebSocket(RELAY.replace(/^http/, 'ws') + '/live', ['rituals', key().token]);
    w.onmessage = (e) => {
      heard = Date.now();
      if (e.data === 'pong') return;
      let m; try { m = JSON.parse(e.data); } catch (x) { return; }
      if (m.t === 'waiting') tries = 0;
      if (m.t === 'ok') { put('duo', { token: key().token, me: key().me }); again(); return; }
      if (m.t === 'hello') { tries = 0; sent = { at: 'null', board: 'null', fl: 'false', nm: 'null' }; if (key().waiting) put('duo', { token: key().token, me: key().me }); flush(); sync(); }
      if ((m.t === 'peer' && m.online || m.t === 'move') && 'nm' in m) put('duoPeerName', cleanName(m.nm));
      if (m.t === 'peer') { peer = { paired: !!m.paired, ask: !!m.ask, online: !!m.online, at: m.online ? cleanAt(m.at) : null, board: m.online ? cleanBoard(m.board) : null, fl: !!m.online && m.fl === true }; change(); }
      if (m.t === 'move') { peer = { ...peer, ...('at' in m ? { at: cleanAt(m.at) } : {}), ...('board' in m ? { board: cleanBoard(m.board) } : {}), ...('fl' in m ? { fl: m.fl === true } : {}) }; change(); }
      if (hears[m.t]) { try { hears[m.t](m); } catch (x) {} }
    };
    w.onopen = () => {
      heard = Date.now(); clearInterval(pingT);
      pingT = setInterval(() => { if (Date.now() - heard > PING * 2.2) return again(); try { w.send('ping'); } catch (x) {} }, PING);
      change();
    };
    w.onclose = (e) => {
      if (ws !== w) return;
      ws = null; clearInterval(pingT);
      if (e.code === 4001) { again4001 = stopped = true; }   // the relay doesn't know this key: ask for the password again, but forget nothing
      if (e.code === 4003) { put('duo', null); Store.flush(); declined = stopped = true; }   // noah said it wasn't her
      if (e.code === 4000) stopped = true;                               // the same key is open somewhere else
      lost();
      if (!stopped) retryT = setTimeout(connect, Math.min(60e3, 1500 * 2 ** tries++) * (0.8 + Math.random() * 0.4));
    };
  }
  // let go of a connection that has gone quiet (the Mac slept, the Wi-Fi changed) and start a fresh one
  function hangUp() { clearTimeout(retryT); clearTimeout(sendT); sendT = 0; clearInterval(pingT); const w = ws; ws = null; if (w) { try { w.close(); } catch (e) {} } lost(); }
  function again() { if (off()) return; const w = ws; ws = null; clearInterval(pingT); if (w) { try { w.close(); } catch (e) {} } lost(); tries = 0; connect(); }
  window.addEventListener('online', again);
  window.addEventListener('focus', () => { if (off()) return; if (ws ? Date.now() - heard > PING * 2.2 : !!key() && !again4001) { tries = 0; stopped = false; again(); } });

  async function post(path, body, token) {
    const r = await fetch(RELAY + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) });
    if (!r.ok) throw new Error(r.status === 403 ? 'no' : r.status === 429 ? 'slow' : 'down');
    return r.json();
  }
  // the password never leaves this Mac: it's turned into a long key here, slowly on purpose, and only that is sent
  const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
  async function prove(pass, salt) {
    const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass.normalize('NFC')), 'PBKDF2', false, ['deriveBits']);
    const bytes = new Uint8Array(salt.match(/../g).map((x) => parseInt(x, 16)));
    return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: bytes, iterations: 600000 }, k, 256));
  }
  const newSalt = () => hex(crypto.getRandomValues(new Uint8Array(16)));
  function seated(r) {
    if (!r || !r.token || !NAMES[r.me]) throw new Error('down');
    put('duo', r.waiting ? { token: r.token, me: r.me, waiting: true } : { token: r.token, me: r.me }); put('duoSynced', false); Store.flush();
    stopped = again4001 = declined = false; again();
  }

  // ---- scores and calendar, kept safe in the account ----
  const fit = (k, v) => { if (k !== 'playLog') return v; const o = {}; for (const d in v) { const { writing, ...rest } = v[d]; o[d] = rest; } return o; };
  const size = (v) => JSON.stringify(v).length;
  const total = (v) => (typeof v === 'number' ? v : v && typeof v === 'object' ? Object.values(v).reduce((a, x) => a + total(x), 0) : 0);
  // two copies of the same thing: keep every day and level from both, and for the same one the finished (or fuller) copy
  function merge(k, a, b) {
    if (a === undefined) return b; if (b === undefined) return a;
    if (k === 'bjBank') return a;
    if (/Stats$/.test(k)) return total(b) > total(a) ? b : a;
    const out = { ...b, ...a };
    for (const d in b) if (d in a) { const x = a[d], y = b[d]; out[d] = !!(y && y.done) !== !!(x && x.done) ? (y && y.done ? y : x) : size(y) > size(x) ? y : x; }
    return out;
  }
  async function sync() {
    if (Store.get('duoSynced', false)) return save();
    try {
      const { data } = await post('/load', {}, key().token);
      for (const k of SAVE) { const v = merge(k, Store.get(k, undefined), data[k]); if (v !== undefined) put(k, v); }
      put('duoDirty', SAVE.filter((k) => Store.get(k, undefined) !== undefined)); put('duoSynced', true);
      if (Object.keys(data).length && B.current) { const v = B.views[B.current()]; if (v && v.onShow && B.current() !== 'writing' && B.current() !== 'settings') v.onShow(); }
      save();
    } catch (e) {}   // it tries again the next time it connects
  }
  async function save() {
    clearTimeout(saveT); saveT = 0;
    const dirty = Store.get('duoDirty', []);
    if (!dirty.length || !Duo.live || !Duo.paired || !Store.get('duoSynced', false)) return;
    put('duoDirty', []);
    const data = {}; for (const k of dirty) if (SAVE.includes(k) && Store.get(k, undefined) !== undefined) data[k] = fit(k, Store.get(k));
    try { if (Object.keys(data).length) await post('/save', { data }, key().token); }
    catch (e) { put('duoDirty', [...new Set([...Store.get('duoDirty', []), ...dirty])]); }
  }
  Store.set = (k, v) => {
    put(k, v);
    if (!SAVE.includes(k) || !Duo.paired) return;
    const d = Store.get('duoDirty', []); if (!d.includes(k)) put('duoDirty', d.concat(k));
    // a whole game becomes a handful of saves; a finished one (that's when playLog changes) goes up almost at once
    if (k === 'playLog') { clearTimeout(saveT); saveT = setTimeout(save, 1500); } else if (!saveT) saveT = setTimeout(save, 20e3);
  };
  window.addEventListener('blur', () => { if (saveT) save(); });

  const Duo = window.Duo = {
    get ready() { return !!RELAY; },
    get paired() { return !!RELAY && !off() && !!key() && !key().waiting && !again4001; },
    get waiting() { return !!key() && !!key().waiting; },
    get declined() { return declined; },
    get signedOut() { return !key() || again4001; },
    get live() { return !!ws && ws.readyState === 1; },
    get me() { return key() ? key().me : null; },
    get peer() { return peer; },
    get peerName() { return cleanName(Store.get('duoPeerName', '')) || NAMES[Duo.me === 'noah' ? 'bubsy' : 'noah']; },   // cleaned, so it can go straight into the page
    get name() { return cleanName(Store.get('duoName', '')) || NAMES[Duo.me] || ''; },
    set name(v) { const n = cleanName(v); put('duoName', n === NAMES[Duo.me] ? '' : n); Store.flush(); flush(); change(); },
    onChange(f) { subs.push(f); },
    state: (user) => post('/state', { user }),
    async setup(pass) { const salt = newSalt(); seated(await post('/setup', { salt, proof: await prove(pass, salt) })); },
    async login(user, pass) {
      const st = await post('/state', { user }); if (st.state !== 'set') throw new Error('no');
      seated(await post('/login', { user, proof: await prove(pass, st.salt) }));
    },
    async code(code) { seated(await post('/pair', { code })); },   // noah's very first sign-in
    async password(pass) { const salt = newSalt(); await post('/password', { salt, proof: await prove(pass, salt) }, key().token); },
    approve: (yes) => post('/approve', { yes }, key().token),
    marks: () => post('/peer', {}, key().token),   // which puzzles the other one has done (marks.js)
    reset: () => post('/reset', {}, key().token),
    async logout() { await save(); try { await post('/logout', {}, key().token); } catch (e) {} put('duo', null); put('duoSynced', false); Store.flush(); stopped = true; hangUp(); },
    get off() { return off(); },
    // off: hang up and stay quiet. The key, the scores and the pages all stay put, so on again is one click.
    set off(v) { put('duoOff', !!v); if (v) hangUp(); else { put('duoSynced', false); stopped = false; tries = 0; change(); connect(); } Store.flush(); },
    // the board on this Mac (null when she isn't playing), and the tab she's in
    board(b) { mine = b; soon(); },
    at(view) { where = view; soon(); },
    float(on) { floating = !!on; flush(); },
    hear(t, f) { hears[t] = f; },
    send(m) { if (!Duo.paired || !Duo.live) return false; ws.send(JSON.stringify(m)); return true; },
    get sharing() { return Store.get('duoShare', true); },
    set sharing(v) { Store.set('duoShare', !!v); flush(); change(); },
  };
  document.addEventListener('DOMContentLoaded', connect);   // once everything that listens is in place, so nothing arrives unheard
})();
