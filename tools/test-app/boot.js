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
    // the same rectangle for both: the real window's shape (1200 by 820), shrunk to fit two side by side.
    // Made bigger or smaller, a window keeps its shape, and everything in it scales along.
    const a = screen.getPrimaryDisplay().workArea, W = Math.floor(a.width / 2) - 9, H = Math.round(W * 820 / 1200);
    const scale = () => { if (!w.isDestroyed()) w.webContents.setZoomFactor(Math.max(0.3, w.getContentBounds().width / 1200)); };
    w.setMinimumSize(480, 328); w.setAspectRatio(1200 / 820);
    w.setBounds({ x: a.x + (seat === 'noah' ? 6 : W + 12), y: a.y + Math.round((a.height - H) / 2), width: W, height: H });
    w.on('resize', scale);
    w.webContents.on('dom-ready', () => {
      scale();
      w.webContents.insertCSS(`body::after { content: '${seat === 'noah' ? 'NOAH' : 'BUBSY'}'; position: fixed; left: 16px; bottom: 14px; z-index: 9999; pointer-events: none; padding: 5px 13px; border-radius: 999px; font: 700 12px/1.3 Figtree, sans-serif; letter-spacing: 0.16em; color: #04131f; background: ${seat === 'noah' ? '#4d9dff' : '#4fe08a'}; }`);
    });
  });
  // clicking the app again brings back whichever window was closed
  const born = Date.now(), other = SEATS.find((s) => s !== seat);
  app.on('activate', () => { if (Date.now() - born > 8000 && !running(other)) start(other); });
  require('./shell/main.js');
}
