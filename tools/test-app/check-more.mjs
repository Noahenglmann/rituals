// Checks the newer parts (drawing, sending a page, puzzle marks) for real: both windows, through the live relay's /test seats. Open each seat with --remote-debugging-port (9451 noah, 9452 Bubsy) first.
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
  await n.until('Duo.live && Duo.paired'); await b.until('Duo.live && Duo.paired && Duo.peer.online'); ok('both signed in');
  await b.ev(`(() => { const T = B.Dates.today(), a = B.Store.get('sudoku', {}); a[T] = { v: '1', notes: {}, done: true, helped: 0 }; B.Store.set('sudoku', a); B.played('sudoku'); })()`);
  await n.ev('B.go("sudoku")'); await n.ev('document.querySelector("#sdCalBtn").click()'); await n.until(`/s2/.test((document.querySelector('[data-pm="sudoku|0|' + B.Dates.today() + '"]') || {}).className)`, 9000); ok('her finished puzzle shows in his calendar');
  await n.ev('Float.enter()'); await b.ev('Float.enter()'); await n.until('Duo.peer.fl'); await b.until('Duo.peer.fl'); await sleep(900); await n.ev('document.querySelector("[data-do=mode]").click()');
  await n.ev(`(() => { const f = document.querySelector('.fl'), go = (t, x, y) => (t === 'pointerup' ? window : f).dispatchEvent(new PointerEvent(t, { clientX: x, clientY: y, button: 0, bubbles: true })); go('pointerdown', 200, 300); for (let i = 1; i < 90; i++) go('pointermove', 200 + i * 8, 300 + Math.sin(i / 9) * 120); go('pointerup', 0, 0); })()`);
  await b.until('Inks.count === 1'); await sleep(1500); await b.shot(out + '/k1.jpg'); await n.shot(out + '/k2.jpg'); await n.ev('document.querySelector("[data-do=reset]").click()'); await b.until('Inks.count === 0'); ok('drawing crosses, and reset clears both');
  ok('frames a second:', await b.ev('new Promise((r) => { let k = 0; const t = performance.now(); const f = () => { k++; performance.now() - t < 1000 ? requestAnimationFrame(f) : r(k); }; requestAnimationFrame(f); })'));
  await n.ev('Float.leave()'); await b.ev('Float.leave()'); await sleep(1800);
  await n.ev('B.go("writing")'); await n.until('!!document.querySelector("#wrSend:not([hidden])")'); await sleep(900); await n.ev(`document.querySelector('#wrText').value = 'A page from the test.\\n\\v\\nAnd its back.'`); await sleep(300); await n.ev('document.querySelector("#wrSend").click()'); await n.ev('document.querySelector("#spGo").click()');
  await b.until('!!document.querySelector(".nt-page:not(.coming)")', 20000); await sleep(600); await b.shot(out + '/k3.jpg'); await b.ev('document.querySelector("#ntDel").click()'); await b.ev('document.querySelector("#ntDel").click()'); await b.until('!document.querySelector(".nt")'); ok('page sent, shown and deleted; left on her side:', await b.ev('Object.keys(B.Store.get("duoNotes", {})).length'));
} catch (e) { console.log('FAIL', e.message); await n.shot(out + '/x0.jpg'); await b.shot(out + '/x1.jpg'); }
console.log('page errors', JSON.stringify([n.errs, b.errs])); process.exit(0);
