// Rituals Test: one click opens Rituals twice, side by side. One window is noah and the other is Bubsy.
// Each has its own folder for everything (scores, pages, settings), so the real Rituals is never touched.
const { app, screen } = require('electron');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const SEATS = ['noah', 'bubsy'], seat = process.env.RITUALS_SEAT;
const BASE = path.join(app.getPath('appData'), 'Rituals Test');
const home = (s) => path.join(BASE, s);
const start = (s) => spawn(process.execPath, [], { env: { ...process.env, RITUALS_SEAT: s }, detached: true, stdio: 'ignore' }).unref();
function running(s) {   // the lock Chromium keeps beside an open app's data ends in its process id
  try { process.kill(+fs.readlinkSync(path.join(home(s), 'Rituals', 'SingletonLock')).split('-').pop(), 0); return true; } catch { return false; }
}

if (!SEATS.includes(seat)) {
  for (const s of SEATS) if (!running(s)) start(s);
  app.exit(0);
} else {
  const docs = path.join(home(seat), 'Documents'); fs.mkdirSync(docs, { recursive: true }); fs.mkdirSync(path.join(home(seat), 'Rituals'), { recursive: true });
  app.setPath('appData', home(seat)); app.setPath('documents', docs);
  app.on('browser-window-created', (e, w) => {
    const a = screen.getPrimaryDisplay().workArea, half = Math.floor(a.width / 2) - 8, tall = Math.min(a.height - 12, 860);
    w.setMinimumSize(520, 480);
    w.setBounds({ x: a.x + (seat === 'noah' ? 5 : half + 11), y: a.y + 6, width: half, height: tall });
    w.webContents.on('dom-ready', () => {
      w.webContents.setZoomFactor(Math.min(1, half / 960));
      w.webContents.insertCSS(`body::after { content: '${seat === 'noah' ? 'NOAH' : 'BUBSY'}'; position: fixed; left: 16px; bottom: 14px; z-index: 9999; pointer-events: none; padding: 5px 13px; border-radius: 999px; font: 700 12px/1.3 Figtree, sans-serif; letter-spacing: 0.16em; color: #04131f; background: ${seat === 'noah' ? '#4d9dff' : '#4fe08a'}; }`);
    });
  });
  // clicking the app again brings back whichever window was closed
  const born = Date.now(), other = SEATS.find((s) => s !== seat);
  app.on('activate', () => { if (Date.now() - born > 8000 && !running(other)) start(other); });
  require('./shell/main.js');
}
