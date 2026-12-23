// Checks Rituals Test for real: both windows, through the live relay's /test seats. Open each seat with --remote-debugging-port (9451 noah, 9452 Bubsy) first.
import fs from 'fs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function page(port) {
  const t = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((x) => x.type === 'page');
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => ws.onopen = r); let n = 0; const w = {}, errs = [];
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (w[m.id]) w[m.id](m); if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); };
  const cmd = (method, params = {}) => new Promise((r) => { w[++n] = (m) => r(m.result); ws.send(JSON.stringify({ id: n, method, params })); });
  await cmd('Runtime.enable');
  const ev = async (x) => { const r = await cmd('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(x.slice(0, 80) + ': ' + (r.exceptionDetails.exception?.description || '')); return r.result.value; };
  const until = async (x, ms = 9000) => { for (const t0 = Date.now(); Date.now() - t0 < ms; await sleep(60)) if (await ev(x)) return true; throw new Error('never: ' + x); };
  const shot = async (f) => { const r = await cmd('Page.captureScreenshot', { format: 'jpeg', quality: 70 }); fs.writeFileSync(f, Buffer.from(r.data, 'base64')); };
  return { ev, until, shot, errs, cmd };
}
const out = process.argv[2], n = await page(9451), b = await page(9452), ok = (...m) => console.log('ok', ...m);
try {
  await n.until('Duo.live && Duo.paired'); ok('noah signed in to the live relay, size', await n.ev('innerWidth + "x" + innerHeight'));
  await b.until('!!document.querySelector(".welcome.show h2")'); await b.shot(out + '/m1.jpg'); await n.shot(out + '/m0.jpg'); ok('Bubsy first launch:', await b.ev('document.querySelector(".welcome h2").textContent'));
  ok('update check:', JSON.stringify(await b.ev('window.bubsy.update.check()')), 'pages in', (await b.ev('window.bubsy.info()')).writingDir);
  await b.ev('Duo.setup("just a test run")'); await n.until('!!document.querySelector("#dqYes")'); await n.ev('document.querySelector("#dqYes").click()'); await b.until('Duo.paired && Duo.peer.online'); ok('setup and yes');
  await b.ev('document.querySelector(".welcome") && document.querySelector(".welcome").remove()');
  await b.ev('B.go("wordle")'); await n.ev('B.go("wordle")'); await n.until('!!document.querySelector("#wdDuo.on")');
  const lag = []; for (const c of 'CRANE') { await n.ev('window.got = 0; if (!window.hk) { hk = 1; Duo.onChange(() => { got = Date.now(); }); }'); const t0 = await b.ev(`(() => { const t = Date.now(); document.querySelector('.key[data-k="${c}"]').click(); return t; })()`); await n.until('!!got'); lag.push(await n.ev('got') - t0); await sleep(150); }
  ok('letters through Cloudflare, ms:', lag.join(' '));
  await n.ev(`Duo.send({ t: 'chat', id: 'testchat01', x: 'hi' })`); await b.until('B.Store.get("duoFeed").some((x) => x.x === "hi")'); ok('chat');
  await n.ev(`Duo.send({ t: 'note', id: 'testnote01', f: 'Hello from the test.', b: 'And the back.' })`); await b.until('!!document.querySelector(".nt-read:not(.coming)")', 15000); await sleep(600); await b.shot(out + '/m2.jpg');
  await b.ev('document.querySelector("#ntBurn").click()'); await sleep(900); for (let i = 0; i < 9 && !(await b.ev('["touch","burning"].includes(document.querySelector(".lighter:not(.lt-peek)").dataset.state)')); i++) { await b.ev('document.querySelector(".lighter:not(.lt-peek)").click()'); await sleep(850); }
  await b.ev(`document.querySelector('.lighter[data-state="touch"]')._act()`); await b.until('!!document.querySelector(".ash-field")'); await sleep(6000); await b.shot(out + '/m3.jpg'); await b.until('!document.querySelector(".nt")', 25000); ok('note arrives, burns in the real app');
  await n.ev('Float.enter()'); await b.until('!!document.querySelector("[data-do=go]")'); await b.ev('document.querySelector("[data-do=go]").click()'); await n.until('Duo.peer.fl'); await sleep(500);
  await n.cmd('Input.dispatchMouseEvent', { type: 'mousePressed', x: 200, y: 400, button: 'left', clickCount: 1 }); for (let i = 0; i < 50; i++) await n.cmd('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 200 + i * 8, y: 400 + Math.sin(i / 7) * 90, button: 'left', buttons: 1 }), await sleep(12);
  await sleep(250); await b.shot(out + '/m4.jpg'); await n.cmd('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 600, y: 400, button: 'left' }); ok('float space');
  const fps = await b.ev('new Promise((r) => { let k = 0; const t = performance.now(); const f = () => { k++; performance.now() - t < 1000 ? requestAnimationFrame(f) : r(k); }; requestAnimationFrame(f); })'); ok('float space frames a second:', fps);
  await n.ev('Float.leave()'); await b.ev('Float.leave()');
} catch (e) { console.log('FAIL', e.message); await n.shot(out + '/x0.jpg'); await b.shot(out + '/x1.jpg'); }
// leave it as it was found: Bubsy's first launch is there to be tried
if (process.argv[3] === 'wipe') console.log('started over:', JSON.stringify(await n.ev("fetch('https://rituals-relay.noahenglmann.workers.dev/test/wipe', { method: 'POST', headers: { Authorization: 'Bearer ' + B.Store.get('duo').token }, body: '{}' }).then((r) => r.json())")));
console.log('page errors', JSON.stringify([n.errs, b.errs])); process.exit(0);
