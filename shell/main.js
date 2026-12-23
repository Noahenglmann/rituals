// Rituals: the Mac app shell.
// It shows the web content (games, writing) and keeps it up to date from GitHub.
const { app, BrowserWindow, ipcMain, shell, Menu, nativeTheme, TouchBar, nativeImage, ShareMenu, clipboard } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { pathToFileURL } = require('url');
const updater = require('./updater');

app.setName('Rituals');
// The app used to be called Bubsy Daily: carry its saved games and settings over once.
try {
  const appData = app.getPath('appData');
  const oldDir = path.join(appData, 'Bubsy Daily'), newDir = path.join(appData, 'Rituals');
  if (fs.existsSync(oldDir) && !fs.existsSync(path.join(newDir, 'bubsy-data.json'))) fs.cpSync(oldDir, newDir, { recursive: true });
} catch {}
app.setPath('userData', path.join(app.getPath('appData'), 'Rituals'));
nativeTheme.themeSource = 'dark';

const BUNDLED_CONTENT = path.join(__dirname, '..', 'content');
const USER = () => app.getPath('userData');
const DATA_FILE = () => path.join(USER(), 'bubsy-data.json');
const WRITING_DIR = () => path.join(app.getPath('documents'), 'Daily Writing');

let win = null;

// ---------- which content to show ----------
function readVersion(dir) {
  try { return JSON.parse(fs.readFileSync(path.join(dir, 'version.json'), 'utf8')).version; } catch { return null; }
}
function activeContentDir() {
  // Use a downloaded update if it is newer than what shipped inside the app.
  const bundledV = readVersion(BUNDLED_CONTENT) || '0.0.0';
  try {
    const active = JSON.parse(fs.readFileSync(path.join(USER(), 'content', 'active.json'), 'utf8'));
    const dir = path.join(USER(), 'content', active.version);
    if (fs.existsSync(path.join(dir, 'index.html')) && updater.newer(active.version, bundledV)) return dir;
  } catch {}
  return BUNDLED_CONTENT;
}

// ---------- window ----------
function createWindow() {
  win = new BrowserWindow({
    width: 1200, height: 820, minWidth: 980, minHeight: 700,
    title: 'Rituals',
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 18, y: 18 },
    backgroundColor: '#0b0a1f',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: true,
    },
  });
  loadContent();
  win.once('ready-to-show', () => win.show());
  // Links open in her browser, never inside the app.
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file://')) { e.preventDefault(); shell.openExternal(url); } });
  // If an update is somehow broken, fall back to the version inside the app.
  win.webContents.on('did-fail-load', () => {
    if (win.__usingFallback) return;
    win.__usingFallback = true;
    try { fs.rmSync(path.join(USER(), 'content', 'active.json'), { force: true }); } catch {}
    win.loadFile(path.join(BUNDLED_CONTENT, 'index.html'));
  });
  win.on('closed', () => { win = null; });
}
function loadContent() {
  win.loadFile(path.join(activeContentDir(), 'index.html'));
}

// ---------- data store (game progress, streaks, settings) ----------
// ---------- Touch Bar (MacBook Pros that have one) ----------
// The page sends what to show: the stone she's holding, and themed buttons for each part of the app.
ipcMain.on('touchbar', (e, p) => {
  if (process.platform !== 'darwin' || !win || !p) return;
  try {
    const { TouchBarButton, TouchBarSpacer, TouchBarLabel } = TouchBar;
    const img = (url, h) => { if (!url) return undefined; const i = nativeImage.createFromDataURL(url); return i.isEmpty() ? undefined : i.resize({ height: h }); };
    const send = (id) => win && win.webContents.send('touchbar:click', id);
    const items = [];
    if (p.stone) {
      items.push(new TouchBarButton({ icon: img(p.stone.png, 24), iconPosition: 'left', label: p.stone.label, backgroundColor: p.stone.color, accessibilityLabel: p.stone.name, click: () => send('stone') }));
    } else {
      items.push(new TouchBarButton({ label: 'Hold a stone', backgroundColor: '#123a48', click: () => send('stone') }));
    }
    items.push(new TouchBarSpacer({ size: 'large' }));
    // this page's own controls
    for (const a of p.actions || []) {
      items.push(new TouchBarButton({
        icon: img(a.png, 18), iconPosition: 'left', label: a.label, accessibilityLabel: a.label, enabled: a.enabled !== false,
        backgroundColor: a.color || '#1b4b5a', click: () => send(a.id),
      }));
    }
    if ((p.actions || []).length) items.push(new TouchBarSpacer({ size: 'flexible' }));
    for (const b of p.nav || []) {
      items.push(new TouchBarButton({
        icon: img(b.png, 18), iconPosition: 'left', label: b.label, accessibilityLabel: b.label,
        backgroundColor: b.id === p.active ? '#3fcf9c' : '#123a48',
        click: () => send(b.id),
      }));
    }
    if (!items.length) items.push(new TouchBarLabel({ label: 'Rituals' }));
    win.setTouchBar(new TouchBar({ items, escapeItem: null }));
  } catch (err) { /* no Touch Bar, or an image it didn't like: never let this break the app */ }
});

ipcMain.on('store:load', (e) => {
  try { e.returnValue = JSON.parse(fs.readFileSync(DATA_FILE(), 'utf8')); }
  catch {
    // Try the backup before giving up.
    try { e.returnValue = JSON.parse(fs.readFileSync(DATA_FILE() + '.bak', 'utf8')); } catch { e.returnValue = {}; }
  }
});
ipcMain.handle('store:save', (e, obj) => {
  const file = DATA_FILE();
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(obj));
  if (fs.existsSync(file)) fs.copyFileSync(file, file + '.bak');
  fs.renameSync(tmp, file);
  return true;
});

// ---------- 300 words a day ----------
// a page: one day's note, or a later note that day (2026-12-18-2)
const DATE_RE = /^\d{4}-\d{2}-\d{2}(-\d{1,2})?$/;
function ensureWritingDir() { fs.mkdirSync(WRITING_DIR(), { recursive: true }); return WRITING_DIR(); }
// the intention and prompt at the top of a page (above the · · · line) don't count as her words
function stripHead(t) {
  const L = t.split('\n');
  if (!/^(Intention|Prompt|Full moon):/.test(L[0] || '')) return t;
  const i = L.slice(0, 8).indexOf('· · ·');
  return i < 0 ? t : L.slice(i + 1).join('\n');
}
function countWords(t) { const m = stripHead(t).trim().match(/\S+/g); return m ? m.length : 0; }
// macOS asks once before an app may use the Documents folder. If she said no (or hasn't been asked yet), say so kindly.
ipcMain.handle('writing:access', () => {
  try { fs.readdirSync(ensureWritingDir()); return 'ok'; } catch (e) { return e.code === 'EPERM' || e.code === 'EACCES' ? 'denied' : 'error'; }
});
ipcMain.handle('writing:fixAccess', () => shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_FilesAndFolders'));
ipcMain.handle('writing:list', () => {
  const out = {};
  let names = [], dir;
  try { dir = ensureWritingDir(); names = fs.readdirSync(dir); } catch { return out; }
  for (const f of names) {
    const m = f.match(/^(\d{4}-\d{2}-\d{2}(?:-\d{1,2})?)\.txt$/);
    if (!m) continue;
    try { out[m[1]] = countWords(fs.readFileSync(path.join(dir, f), 'utf8')); } catch {}
  }
  return out;
});
ipcMain.handle('writing:read', (e, date) => {
  if (!DATE_RE.test(date)) return '';
  try { return fs.readFileSync(path.join(WRITING_DIR(), date + '.txt'), 'utf8'); } catch { return ''; }
});
ipcMain.handle('writing:write', (e, date, text) => {
  if (!DATE_RE.test(date) || typeof text !== 'string') return false;
  try {
  const file = path.join(ensureWritingDir(), date + '.txt');
  if (!text.trim() && !fs.existsSync(file)) return true; // don't create empty files
  fs.writeFileSync(file + '.tmp', text);
  fs.renameSync(file + '.tmp', file);
  return true;
  } catch { return false; }
});
// Burn: remove the day's page for good (straight delete, not the Trash).
ipcMain.handle('writing:burn', (e, date) => {
  if (!DATE_RE.test(date)) return false;
  const file = path.join(ensureWritingDir(), date + '.txt');
  try {
    if (fs.existsSync(file)) { const n = fs.statSync(file).size; fs.writeFileSync(file, Buffer.alloc(n, 32)); fs.rmSync(file, { force: true }); }
    fs.rmSync(file + '.tmp', { force: true });
    return true;
  } catch { return false; }
});
ipcMain.handle('writing:open', (e, date) => {
  const dir = ensureWritingDir();
  if (date && DATE_RE.test(date) && fs.existsSync(path.join(dir, date + '.txt'))) shell.showItemInFolder(path.join(dir, date + '.txt'));
  else shell.openPath(dir);
});

// ---------- updates ----------
ipcMain.handle('update:check', async () => {
  const contentVersion = readVersion(activeContentDir()) || '0.0.0';
  return updater.check({ contentVersion, shellVersion: app.getVersion() });
});
ipcMain.handle('update:install', async (e, manifest) => {
  const send = (p) => { if (win && !win.isDestroyed()) win.webContents.send('update:progress', p); };
  const res = await updater.install(manifest, {
    shellVersion: app.getVersion(),
    userData: USER(),
    appBundle: currentAppBundle(),
    onProgress: send,
  });
  if (res.type === 'content') { setTimeout(() => loadContent(), 600); }
  if (res.type === 'app') { setTimeout(() => app.exit(0), 400); }
  return res;
});
// ---------- extras she can add (the tarot decks): <userData>/packs/<name> ----------
const PACKS = ['tarot'];
const packDir = (name) => path.join(USER(), 'packs', name);
ipcMain.handle('packs:status', (e, name) => {
  if (!PACKS.includes(name)) return { ready: false };
  const dir = packDir(name);
  return { ready: fs.existsSync(path.join(dir, 'pack.js')), url: pathToFileURL(dir).href + '/' };
});
const getting = {};
ipcMain.handle('packs:get', (e, name) => {
  if (!PACKS.includes(name)) throw new Error('Unknown pack');
  const send = (p) => { if (win && !win.isDestroyed()) win.webContents.send('packs:progress', name, p); };
  if (!getting[name]) getting[name] = updater.getPack(name, packDir(name), send).finally(() => { delete getting[name]; });
  return getting[name];
});
// ---------- sharing a picture she made ----------
const picture = (bytes) => { const b = Buffer.from(bytes); if (b.length > 60e6 || b.readUInt32BE(0) !== 0x89504e47) throw new Error('Not a picture'); return b; };
const pictureName = (name) => { const n = path.basename(String(name || '')).replace(/[/\\:\0]/g, '').replace(/^\.+/, '').slice(0, 100); return n.endsWith('.png') ? n : (n || 'Rituals') + '.png'; };
// the Mac's own share menu: Messages, Mail, AirDrop and the rest
ipcMain.handle('share:menu', (e, bytes, name) => {
  const dir = path.join(app.getPath('temp'), 'rituals-share'); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, pictureName(name)); fs.writeFileSync(file, picture(bytes));
  new ShareMenu({ filePaths: [file] }).popup({ window: win });
  return true;
});
ipcMain.handle('share:copy', (e, bytes) => { clipboard.writeImage(nativeImage.createFromBuffer(picture(bytes))); return true; });
ipcMain.handle('share:save', (e, bytes, name) => {
  const dir = app.getPath('downloads'), n = pictureName(name); let file = path.join(dir, n);
  for (let i = 2; fs.existsSync(file); i++) file = path.join(dir, n.replace(/\.png$/, ` ${i}.png`));
  fs.writeFileSync(file, picture(bytes));
  return path.basename(file);
});
ipcMain.handle('app:info', () => ({
  shellVersion: app.getVersion(),
  contentVersion: readVersion(activeContentDir()),
  platform: process.platform,
  writingDir: WRITING_DIR(),
}));
function currentAppBundle() {
  // .../Rituals.app/Contents/MacOS/Rituals  ->  .../Rituals.app
  const exe = app.getPath('exe');
  const i = exe.indexOf('.app/');
  return i > 0 ? exe.slice(0, i + 4) : null;
}

// ---------- app lifecycle ----------
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      { label: 'Rituals', submenu: [{ role: 'about' }, { type: 'separator' }, { role: 'hide' }, { role: 'hideOthers' }, { type: 'separator' }, { role: 'quit' }] },
      { label: 'Edit', submenu: [{ role: 'undo' }, { role: 'redo' }, { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] },
      { label: 'View', submenu: [{ role: 'togglefullscreen' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }] },
      { label: 'Window', submenu: [{ role: 'minimize' }, { role: 'zoom' }, { role: 'close' }] },
    ]));
    app.setAboutPanelOptions({ applicationName: 'Rituals', applicationVersion: app.getVersion(), credits: 'Made with love, for Bubsy.' });
    createWindow();
  });
  app.on('activate', () => { if (!win) createWindow(); });
  app.on('window-all-closed', () => app.quit());
}
