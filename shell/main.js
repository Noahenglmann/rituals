// Rituals: the Mac app shell.
// It shows the web content (games, writing) and keeps it up to date from GitHub.
<<<<<<< HEAD
const { app, BrowserWindow, ipcMain, shell, dialog, Menu, nativeTheme } = require('electron');
=======
const { app, BrowserWindow, ipcMain, shell, Menu, nativeTheme, nativeImage, ShareMenu, clipboard } = require('electron');
>>>>>>> origin/claude/project-thread-3gajoz
const path = require('path');
const fs = require('fs');
const os = require('os');
const { pathToFileURL } = require('url');
const updater = require('./updater');
const library = require('./library');
const touchbar = require('./touchbar');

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
const lib = library.create({
  userData: USER(),
  documents: app.getPath('documents'),
  trash: (p) => shell.trashItem(p),
  onBackup: (info) => { if (win && !win.isDestroyed()) win.webContents.send('library:backup', info); },
});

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
  showTouchBar = touchbar.create((bar) => win && win.setTouchBar(bar), (id, value) => win && win.webContents.send('touchbar:click', id, value));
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
  win.on('close', (e) => { if (lib.moving()) e.preventDefault(); });
  win.on('closed', () => { win = null; });
}
function loadContent() {
  win.loadFile(path.join(activeContentDir(), 'index.html'));
}

// ---------- Touch Bar (MacBook Pros that have one) ----------
let showTouchBar = null;
ipcMain.on('touchbar', (e, items) => {
  if (process.platform !== 'darwin' || !win || !Array.isArray(items)) return;
  // no Touch Bar, or something it didn't like: never let this break the app
  try { showTouchBar(items); } catch (err) { console.error('Touch Bar:', err); }
});

// ---------- data store (game progress, streaks, settings) ----------
let staleStore = false;   // she switched to another folder's data: ignore the page's old copy until it has reloaded
ipcMain.on('store:load', (e) => { staleStore = false; e.returnValue = lib.loadStore(); });
ipcMain.handle('store:save', async (e, obj) => {
  await lib.moving();
  if (!staleStore) lib.saveStore(obj);
  return true;
});

// ---------- 300 words a day ----------
// a page: one day's note, or a later note that day (2026-12-18-2)
const DATE_RE = /^\d{4}-\d{2}-\d{2}(-\d{1,2})?$/;
const ensureWritingDir = lib.ensureWritingDir;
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
ipcMain.handle('writing:list', async () => {
  await lib.moving();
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
ipcMain.handle('writing:read', async (e, date) => {
  await lib.moving();
  if (!DATE_RE.test(date)) return '';
  try { return fs.readFileSync(path.join(lib.writingDir(), date + '.txt'), 'utf8'); } catch { return ''; }
});
ipcMain.handle('writing:write', async (e, date, text) => {
  await lib.moving();
  if (!DATE_RE.test(date) || typeof text !== 'string') return false;
  try {
  const file = path.join(ensureWritingDir(), date + '.txt');
  if (!text.trim() && !fs.existsSync(file)) return true; // don't create empty files
  fs.writeFileSync(file + '.tmp', text);
  fs.renameSync(file + '.tmp', file);
  lib.changed();
  return true;
  } catch { return false; }
});
// Burn: remove the day's page for good (straight delete, not the Trash).
ipcMain.handle('writing:burn', async (e, date) => {
  await lib.moving();
  if (!DATE_RE.test(date)) return false;
  try {
    const file = path.join(ensureWritingDir(), date + '.txt');
    if (fs.existsSync(file)) { const n = fs.statSync(file).size; fs.writeFileSync(file, Buffer.alloc(n, 32)); fs.rmSync(file, { force: true }); }
    fs.rmSync(file + '.tmp', { force: true });
    lib.burned(date + '.txt');
    return true;
  } catch { return false; }
});
ipcMain.handle('writing:open', (e, date) => {
  let dir;
  try { dir = ensureWritingDir(); } catch { return; }
  if (date && DATE_RE.test(date) && fs.existsSync(path.join(dir, date + '.txt'))) shell.showItemInFolder(path.join(dir, date + '.txt'));
  else shell.openPath(dir);
});

// ---------- where her things are saved, and the backup ----------
// Each returns { error } with words she can read, instead of throwing.
const kindly = (fn) => async (...a) => { try { return await fn(...a); } catch (e) { console.error('Library:', e); return { error: library.explain(e) }; } };
const home = (p) => (p ? p.replace(os.homedir(), '~') : p);
const libraryInfo = () => ({ dir: lib.root(), writing: lib.writingDir(), state: lib.state(), backup: lib.backupInfo(), home: os.homedir() });
const tellProgress = (p) => { if (win && !win.isDestroyed()) win.webContents.send('library:progress', p); };
async function pickFolder(title, button) {
  const r = await dialog.showOpenDialog(win, { title, message: title, buttonLabel: button, properties: ['openDirectory', 'createDirectory'] });
  return r.canceled ? null : r.filePaths[0];
}
let picked = null;   // the folder she just chose, waiting for the page to go ahead with it
ipcMain.handle('library:info', libraryInfo);
ipcMain.handle('library:pick', kindly(async () => {
  picked = null;
  const dir = await pickFolder('Choose where Rituals saves your data', 'Save here');
  if (!dir) return { canceled: true };
  picked = lib.plan(dir);
  return picked;
}));
ipcMain.handle('library:move', kindly(async () => {
  const p = picked; picked = null;
  if (!p || p.kind === 'same') return { canceled: true };
  return lib.move(p.dest, tellProgress);
}));
ipcMain.handle('library:adopt', kindly(async () => {
  const p = picked; picked = null;
  if (!p || p.kind !== 'has') return { canceled: true };
  staleStore = true;
  try { return await lib.adopt(p.dest); } catch (e) { staleStore = false; throw e; }
}));
ipcMain.handle('library:backupPick', kindly(async () => {
  const dir = await pickFolder('Choose where Rituals keeps your backup', 'Back up here');
  return dir ? lib.setBackup(dir, tellProgress) : { canceled: true };
}));
ipcMain.handle('library:backupNow', kindly(() => lib.backup()));
ipcMain.handle('library:backupOff', kindly(() => lib.stopBackup()));
ipcMain.handle('library:show', (e, which) => {
  const dir = which === 'backup' ? lib.backupInfo().dir : lib.root() || lib.writingDir();
  if (dir && fs.existsSync(dir)) shell.openPath(dir);
});

// If the folder she chose can't be found when the app opens (a drive that isn't plugged in, say), ask before
// opening anything, so she never sees an empty app and thinks her pages are gone. False means quit.
async function findLibrary() {
  while (lib.state() !== 'ok') {
    const no = lib.state() === 'denied', saved = lib.backupInfo().state === 'ok';
    const { response } = await dialog.showMessageBox({
      type: 'info', title: 'Rituals',
      message: no ? 'Your Mac isn’t letting Rituals open your folder' : 'Rituals can’t find your folder',
      detail: `Your data is saved in ${home(lib.root())}.\n\n` + (no
        ? 'Open System Settings, Privacy & Security, Files and Folders, and switch Rituals on. Then try again.'
        : 'If it’s on a drive, plug the drive in and try again. If you moved or renamed the folder, choose it again.'
          + (saved ? ' If it’s gone, choose a new folder and your backup will be put there.' : '')),
      buttons: ['Try Again', 'Choose Folder…', 'Quit'], defaultId: 0, cancelId: 2, noLink: true,
    });
    if (response === 2) return false;
    if (response === 0) continue;
    const r = await dialog.showOpenDialog({ message: 'Choose your Rituals folder, or a new place for it', buttonLabel: 'Use this folder', properties: ['openDirectory', 'createDirectory'] });
    if (r.canceled) continue;
    try {
      const p = lib.plan(r.filePaths[0]);
      if (p.kind === 'has') await lib.adopt(p.dest); else if (p.kind === 'new') await lib.rebuild(p.dest);
    } catch (e) { console.error('Library:', e); await dialog.showMessageBox({ type: 'info', message: library.explain(e), buttons: ['OK'] }); }
  }
  return true;
}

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
  writingDir: lib.writingDir(),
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
  let ready = false;
  app.whenReady().then(async () => {
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      { label: 'Rituals', submenu: [{ role: 'about' }, { type: 'separator' }, { role: 'hide' }, { role: 'hideOthers' }, { type: 'separator' }, { role: 'quit' }] },
      { label: 'Edit', submenu: [{ role: 'undo' }, { role: 'redo' }, { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] },
      { label: 'View', submenu: [{ role: 'togglefullscreen' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }] },
      { label: 'Window', submenu: [{ role: 'minimize' }, { role: 'zoom' }, { role: 'close' }] },
    ]));
    app.setAboutPanelOptions({ applicationName: 'Rituals', applicationVersion: app.getVersion(), credits: 'Made with love, for Bubsy.' });
    if (!await findLibrary()) { app.exit(0); return; }   // (nothing is open yet, so nothing to save)
    ready = true;
    createWindow();
    // catch up on anything the last session didn't get to back up
    setTimeout(() => lib.backup().catch(() => {}), 8000);
  });
  app.on('activate', () => { if (!win && ready) createWindow(); });
  app.on('window-all-closed', () => { if (ready) app.quit(); });
  app.on('before-quit', (e) => { if (lib.moving()) e.preventDefault(); });
  // a last backup on the way out, without keeping her waiting
  app.on('will-quit', (e) => {
    if (!ready || !lib.needsBackup()) return;
    e.preventDefault();
    Promise.race([lib.backup().catch(() => {}), new Promise((r) => setTimeout(r, 4000))]).then(() => app.exit(0));
  });
}
