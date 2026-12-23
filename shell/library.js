// Where her things live: the pages she writes, and one file with everything else (games, readings, settings).
//
// Until she picks a folder they stay where they always were: pages in Documents/Daily Writing, the data file in
// userData. Once she does, both live together in that folder. A backup folder can keep a second copy.
//
// Moving never risks what she already has: everything is copied to a hidden staging folder, read back and compared,
// put in place, and only then does the app switch over. The old copy goes to the Trash after that.
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const crypto = require('crypto');

const DATA = 'bubsy-data.json';
const PAGES = 'Daily Writing';
const MARK = '.rituals-library.json';
const BACKUP_MARK = '.rituals-backup.json';
const STAGING = '.rituals-moving';
const PAGE_RE = /^(\d{4}-\d{2}-\d{2})(?:-(\d{1,2}))?\.txt$/;
const KEEP_DAYS = 14;

// an error with words she can read
class Oops extends Error { constructor(msg) { super(msg); this.friendly = true; } }
const denied = (e) => e.code === 'EPERM' || e.code === 'EACCES';
function explain(e) {
  if (e.friendly) return e.message;
  if (denied(e)) return 'Your Mac didn’t let Rituals use that folder. Try a different one.';
  if (e.code === 'ENOSPC') return 'There isn’t enough room in that folder.';
  if (e.code === 'EROFS') return 'That place can’t be saved to. Try a different folder.';
  return 'Something interrupted it. Try again in a moment.';
}

const readJson = (f) => { try { const v = JSON.parse(fs.readFileSync(f, 'utf8')); return v && typeof v === 'object' ? v : null; } catch { return null; } };
function writeAtomic(file, text) {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, file);
}
const entries = (dir) => { try { return fs.readdirSync(dir); } catch (e) { if (e.code === 'ENOENT' || e.code === 'ENOTDIR') return []; throw e; } };
const junk = (n) => n === '.DS_Store' || n === '.localized' || n === 'Icon\r' || n.startsWith('._');
const real = (p) => { try { return fs.realpathSync.native(p); } catch { return path.join(real0(path.dirname(p)), path.basename(p)); } };
const real0 = (p) => (path.dirname(p) === p ? p : real(p));
// Mac folders ignore upper and lower case
const same = (a, b) => a.toLowerCase() === b.toLowerCase();
const inside = (child, parent) => { const r = path.relative(parent.toLowerCase(), child.toLowerCase()); return !!r && r !== '..' && !r.startsWith('..' + path.sep) && !path.isAbsolute(r); };
const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

async function hashOf(file) {
  const h = crypto.createHash('sha256');
  for await (const chunk of fs.createReadStream(file)) h.update(chunk);
  return h.digest('hex');
}
// Copy one file, then read the copy back from disk. Gives back its fingerprint.
async function copyChecked(from, to) {
  await fsp.mkdir(path.dirname(to), { recursive: true });
  const st = await fsp.stat(from);
  await fsp.copyFile(from, to);
  const fh = await fsp.open(to, 'r+');
  try { await fh.sync(); } finally { await fh.close(); }
  const [a, b] = [await hashOf(from), await hashOf(to)];
  if (a !== b) throw new Oops('A copy didn’t match the original, so nothing was changed. Try again in a moment.');
  await fsp.utimes(to, st.atime, st.mtime).catch(() => {});
  return a;
}

// Every file under a folder. `odd` lists anything that can't simply be copied (links and the like).
function walk(dir, rel = '', out = { files: [], odd: [] }) {
  for (const name of entries(dir)) {
    if (junk(name) || name.endsWith('.tmp')) continue;
    const full = path.join(dir, name), r = path.join(rel, name), st = fs.lstatSync(full);
    if (/^\..+\.icloud$/.test(name)) throw new Oops('Some of your pages are still in iCloud. Open your writing folder, let them download, then try again.');
    if (st.isDirectory()) walk(full, r, out);
    else if (st.isFile()) out.files.push({ from: full, rel: r, size: st.size, mtimeMs: st.mtimeMs });
    else out.odd.push(full);
  }
  return out;
}

function create({ userData, documents, trash, onBackup = () => {} }) {
  const CONFIG = path.join(userData, 'library.json');
  const MIRROR = path.join(userData, 'bubsy-data.mirror.json');   // the data file again, for when her folder is out of reach
  let cfg = readJson(CONFIG) || readJson(CONFIG + '.bak') || {};
  const saveCfg = (next) => {
    fs.mkdirSync(userData, { recursive: true });
    if (readJson(CONFIG)) fs.copyFileSync(CONFIG, CONFIG + '.bak');
    writeAtomic(CONFIG, JSON.stringify(next));
    cfg = next;
  };

  const root = () => cfg.dir || null;
  const dataFile = () => path.join(root() || userData, DATA);
  const writingDir = () => (root() ? path.join(root(), PAGES) : path.join(documents, PAGES));

  function stateOf(dir, mark) {
    try { fs.readdirSync(dir); fs.accessSync(path.join(dir, mark)); return 'ok'; } catch (e) { return denied(e) ? 'denied' : 'missing'; }
  }
  const state = () => (root() ? stateOf(root(), MARK) : 'ok');
  // Never remake a folder that went missing: that would look like all her pages were gone.
  function ensureWritingDir() {
    if (state() !== 'ok') { const e = new Error('Her folder is out of reach'); e.code = state() === 'denied' ? 'EPERM' : 'ENOENT'; throw e; }
    fs.mkdirSync(writingDir(), { recursive: true });
    return writingDir();
  }

  // ---------- one job at a time: moving, backing up ----------
  let queue = Promise.resolve(), moving = null;
  const inTurn = (job) => { const p = queue.then(job); queue = p.catch(() => {}); return p; };

  // ---------- the data file ----------
  function putStore(text) {
    const file = dataFile();
    if (fs.existsSync(file)) fs.copyFileSync(file, file + '.bak');
    writeAtomic(file, text);
  }
  function loadStore() {
    if (root() && cfg.unsaved) {
      // her folder was out of reach last time, so the copy on this Mac is the newer one
      const m = readJson(MIRROR);
      if (m) { try { putStore(JSON.stringify(m)); saveCfg({ ...cfg, unsaved: false }); } catch {} return m; }
    }
    return readJson(dataFile()) || readJson(dataFile() + '.bak') || (root() && readJson(MIRROR)) || {};
  }
  function saveStore(obj) {
    const text = JSON.stringify(obj);
    if (root()) writeAtomic(MIRROR, text);
    try {
      if (state() !== 'ok') throw new Error('Her folder is out of reach');
      putStore(text);
      if (cfg.unsaved) saveCfg({ ...cfg, unsaved: false });
    } catch (e) {
      if (!root()) throw e;
      if (!cfg.unsaved) saveCfg({ ...cfg, unsaved: true });
    }
    changed();
  }

  // ---------- picking a folder ----------
  const hasLibrary = (dir) => fs.existsSync(path.join(dir, MARK)) || fs.existsSync(path.join(dir, DATA)) || entries(path.join(dir, PAGES)).some((n) => PAGE_RE.test(n));
  const isEmpty = (dir) => entries(dir).every((n) => junk(n) || n === STAGING);
  // An empty folder is used as it is. One with other things in it gets a tidy "Rituals" folder inside.
  function plan(pick) {
    const dir = real(pick);
    if (fs.existsSync(path.join(dir, BACKUP_MARK))) throw new Oops('That’s your backup folder. Pick a different one for your data, so there are always two copies.');
    const dest = isEmpty(dir) || hasLibrary(dir) ? dir : path.join(dir, 'Rituals');
    if (fs.existsSync(dest) && !fs.statSync(dest).isDirectory()) throw new Oops('There’s already a file called Rituals there. Try a different folder.');
    if (root() && same(real(root()), dest)) return { dest, kind: 'same' };
    const spots = [writingDir(), root(), backupRoot()].filter(Boolean).map(real);
    if (spots.some((s) => same(s, dest) || inside(dest, s))) throw new Oops('That folder is already part of Rituals. Try a different one.');
    if (inside(dest, real(userData)) || same(dest, real(userData))) throw new Oops('That folder belongs to the app itself. Try a different one.');
    const pages = hasLibrary(dest) ? walk(path.join(dest, PAGES)).files.filter((f) => PAGE_RE.test(f.rel)).length : 0;
    return { dest, kind: hasLibrary(dest) ? 'has' : 'new', pages };
  }

  function sources() {
    const w = walk(writingDir()), files = w.files.map((f) => ({ ...f, rel: path.join(PAGES, f.rel) }));
    try { const st = fs.statSync(dataFile()); files.push({ from: dataFile(), rel: DATA, size: st.size, mtimeMs: st.mtimeMs }); } catch (e) { if (e.code !== 'ENOENT') throw e; }
    return { files, odd: w.odd };
  }

  // A free name beside one that's taken: the next note of that day for a page, "name (2)" for anything else.
  function freeName(dest, rel, taken) {
    const dir = path.dirname(rel), base = path.basename(rel), page = dir === PAGES && base.match(PAGE_RE), ext = path.extname(base);
    for (let n = 2; n < (page ? 100 : 10000); n++) {
      const r = path.join(dir, page ? `${page[1]}-${n}.txt` : `${base.slice(0, base.length - ext.length)} (${n})${ext}`);
      if (!taken.has(r.toLowerCase()) && !fs.existsSync(path.join(dest, r))) return r;
    }
    throw new Oops('There are too many notes for one day in that folder. Try a different one.');
  }

  // Copy everything into `dest`, check it, then put it in place. Undone completely if anything goes wrong.
  async function bringIn(files, dest, onProgress) {
    const total = files.reduce((n, f) => n + f.size, 0), staging = path.join(dest, STAGING);
    const firstMade = fs.mkdirSync(dest, { recursive: true });   // the topmost folder this created, if any
    const undo = [];
    try {
      let room = Infinity;
      try { const s = fs.statfsSync(dest); room = s.bavail * s.bsize; } catch {}
      if (room < total * 1.1 + 5e6) throw new Oops('There isn’t enough room in that folder.');
      await fsp.rm(staging, { recursive: true, force: true });
      await fsp.mkdir(staging);
      let bytes = 0, n = 0;
      const tell = (phase) => onProgress({ phase, done: n, files: files.length, p: total ? bytes / total : 1 });
      tell('copy');
      for (const f of files) { f.hash = await copyChecked(f.from, path.join(staging, f.rel)); bytes += f.size; n++; tell('copy'); }
      n = 0; bytes = 0; tell('check');
      for (const f of files) {
        if (await hashOf(f.from) !== f.hash || await hashOf(path.join(staging, f.rel)) !== f.hash) throw new Oops('Something changed while it was copying, so nothing was moved. Try again in a moment.');
        bytes += f.size; n++; tell('check');
      }
      // everything arrived: put it in place
      const taken = new Set(files.map((f) => f.rel.toLowerCase()));
      for (const f of files) {
        const to = path.join(dest, f.rel);
        if (fs.existsSync(to)) {
          if (await hashOf(to) === f.hash) continue;
          const aside = path.join(dest, freeName(dest, f.rel, taken));
          fs.renameSync(to, aside); undo.push(() => fs.renameSync(aside, to));
        }
        const made = fs.mkdirSync(path.dirname(to), { recursive: true });
        if (made) undo.push(() => fs.rmdirSync(made));
        fs.renameSync(path.join(staging, f.rel), to); undo.push(() => fs.rmSync(to, { force: true }));
      }
      const mark = path.join(dest, MARK);
      if (!fs.existsSync(mark)) { writeAtomic(mark, JSON.stringify({ app: 'Rituals', made: new Date().toISOString() })); undo.push(() => fs.rmSync(mark, { force: true })); }
      return () => rollBack(undo, staging, firstMade);
    } catch (e) {
      await rollBack(undo, staging, firstMade);
      throw e;
    } finally {
      await fsp.rm(staging, { recursive: true, force: true }).catch(() => {});
    }
  }
  async function rollBack(undo, staging, firstMade) {
    await fsp.rm(staging, { recursive: true, force: true }).catch(() => {});
    for (const f of undo.reverse()) { try { f(); } catch {} }
    // only empty folders go
    if (firstMade) { try { fs.rmdirSync(firstMade); } catch {} }
  }

  // The old copy goes to the Trash, but only files that are known to be safe in the new place.
  async function tidyOld(old, files, odd) {
    const moved = new Map(files.map((f) => [f.from, f]));
    let left = false;
    const toss = async (p) => { try { await trash(p); } catch { left = true; } };
    const now = walk(old.pages);
    const allSafe = !odd.length && !now.odd.length && now.files.every((f) => { const m = moved.get(f.from); return m && m.size === f.size && m.mtimeMs === f.mtimeMs; });
    if (allSafe) { if (fs.existsSync(old.pages)) await toss(old.pages); }
    else { left = true; for (const f of now.files) { const m = moved.get(f.from); if (m && m.size === f.size && m.mtimeMs === f.mtimeMs) await toss(f.from); } }
    if (old.root) {
      for (const n of [DATA, DATA + '.bak']) if (fs.existsSync(path.join(old.root, n))) await toss(path.join(old.root, n));
      if (!left) {
        fs.rmSync(path.join(old.root, MARK), { force: true });
        if (path.basename(old.root) === 'Rituals' && isEmpty(old.root)) { try { fs.rmSync(path.join(old.root, '.DS_Store'), { force: true }); fs.rmdirSync(old.root); } catch {} }
      }
    }
    return left;
  }

  function move(dest, onProgress = () => {}) {
    const job = inTurn(async () => {
      if (state() !== 'ok') throw new Oops('Rituals can’t reach the folder your data is in now, so there’s nothing to move yet.');
      const old = { root: root(), pages: writingDir() }, { files, odd } = sources();
      const back = await bringIn(files, dest, onProgress);
      try {
        const m = files.find((f) => f.rel === DATA);
        if (m) fs.copyFileSync(m.from, MIRROR); else fs.rmSync(MIRROR, { force: true });
        saveCfg({ ...cfg, dir: dest, unsaved: false });
      } catch (e) { await back(); throw e; }
      // from here on she is using the new folder; nothing below can undo that
      onProgress({ phase: 'finish', done: files.length, files: files.length, p: 1 });
      let left = false;
      try { left = await tidyOld(old, files, odd); } catch { left = true; }
      return { dest, pages: files.filter((f) => PAGE_RE.test(path.basename(f.rel))).length, files: files.length, oldLeft: left ? old.pages : null };
    });
    moving = job.catch(() => {}).then(() => { moving = null; changed(); });
    return job;
  }
  // Use a folder that already holds Rituals data, as it is. What she has now stays where it is.
  function adopt(dest) {
    return inTurn(async () => {
      const mark = path.join(dest, MARK);
      if (!fs.existsSync(mark)) writeAtomic(mark, JSON.stringify({ app: 'Rituals', made: new Date().toISOString() }));
      fs.rmSync(MIRROR, { force: true });
      saveCfg({ ...cfg, dir: dest, unsaved: false });
      changed();
      return { dest };
    });
  }
  // Her folder is gone for good: start a new one from the backup, if there is one, and the copy of the data file kept here.
  function rebuild(dest) {
    return inTurn(async () => {
      const files = [];
      if (backupState() === 'ok') {
        for (const f of walk(path.join(backupRoot(), PAGES)).files) if (!(cfg.burned || []).includes(f.rel)) files.push({ ...f, rel: path.join(PAGES, f.rel) });
      }
      const store = [MIRROR, backupRoot() && path.join(backupRoot(), DATA)].find((f) => f && readJson(f));
      if (store) files.push({ from: store, rel: DATA, size: fs.statSync(store).size });
      const back = await bringIn(files, dest, () => {});
      try { saveCfg({ ...cfg, dir: dest, unsaved: false }); } catch (e) { await back(); throw e; }
      return { dest, files: files.length };
    });
  }

  // ---------- the backup ----------
  const backupRoot = () => (cfg.backup ? cfg.backup.dir : null);
  const backupState = () => (backupRoot() ? stateOf(backupRoot(), BACKUP_MARK) : 'none');
  let dirty = false, timer = null, problem = null;
  function changed() {
    dirty = true;
    if (backupRoot() && !timer) { timer = setTimeout(() => { timer = null; backup().catch(() => {}); }, 60000); if (timer.unref) timer.unref(); }
  }

  function setBackup(pick, onProgress = () => {}) {
    return inTurn(async () => {
      const id = cfg.id || crypto.randomBytes(8).toString('hex');
      const mine = (d) => (readJson(path.join(d, BACKUP_MARK)) || {}).id === id;
      let dir = real(pick);
      // always a folder of its own; one made by another Mac is left alone
      if (!mine(dir)) {
        const base = fs.existsSync(path.join(dir, BACKUP_MARK)) ? path.dirname(dir) : dir;
        for (let n = 1; ; n++) { dir = path.join(base, n > 1 ? `Rituals Backup ${n}` : 'Rituals Backup'); if (!fs.existsSync(dir) || mine(dir)) break; }
      }
      const spots = [writingDir(), root()].filter(Boolean).map(real);
      if (spots.some((s) => same(s, dir) || inside(dir, s))) throw new Oops('That’s inside the folder your data is in. Pick a different one, so there are always two copies.');
      const fresh = !fs.existsSync(dir), before = cfg;
      try {
        fs.mkdirSync(dir, { recursive: true });
        writeAtomic(path.join(dir, BACKUP_MARK), JSON.stringify({ app: 'Rituals', id }));
        saveCfg({ ...cfg, id, backup: { dir, last: 0 }, burned: dir === backupRoot() ? cfg.burned : [] });
        await copyAll(onProgress);
      } catch (e) {
        try { saveCfg(before); } catch {}
        if (fresh) fs.rmSync(dir, { recursive: true, force: true });
        throw e;
      }
      return backupInfo();
    });
  }
  // Copies what's new or changed. Pages are never removed from the backup, except ones she burned.
  async function copyAll(onProgress = () => {}) {
    const to = backupRoot(), since = cfg.backup.last || 0, started = Date.now();
    dirty = false;
    const burned = cfg.burned || [];
    for (const n of burned) await wipe(path.join(to, PAGES, n));
    const { files } = sources();
    let n = 0;
    onProgress({ phase: 'copy', done: 0, files: files.length, p: 0 });
    for (const f of files) {
      const dest = path.join(to, f.rel);
      let st = null; try { st = fs.statSync(dest); } catch {}
      // (some drives only keep times to 2 seconds)
      const upToDate = st && st.size === f.size && Math.abs(st.mtimeMs - f.mtimeMs) <= 2000 && f.mtimeMs < since - 5000;
      if (!upToDate) {
        const part = dest + '.tmp';
        try { await copyChecked(f.from, part); await fsp.rename(part, dest); } catch (e) {
          await fsp.rm(part, { force: true }).catch(() => {});
          if (fs.existsSync(f.from)) throw e;   // (burned a moment ago: nothing to copy)
        }
      }
      onProgress({ phase: 'copy', done: ++n, files: files.length, p: n / files.length });
    }
    // one copy of the data file per day, for two weeks
    if (files.some((f) => f.rel === DATA)) {
      const days = path.join(to, 'Earlier days');
      await fsp.mkdir(days, { recursive: true });
      await fsp.copyFile(path.join(to, DATA), path.join(days, `bubsy-data-${localDay()}.json`));
      const old = entries(days).filter((x) => /^bubsy-data-\d{4}-\d{2}-\d{2}\.json$/.test(x)).sort().slice(0, -KEEP_DAYS);
      for (const x of old) await fsp.rm(path.join(days, x), { force: true });
    }
    // pages burned while this was running wait for the next turn
    saveCfg({ ...cfg, backup: { ...cfg.backup, last: started }, burned: (cfg.burned || []).slice(burned.length) });
    problem = null;
  }
  function backup() {
    return inTurn(async () => {
      if (!backupRoot() || state() !== 'ok') return backupInfo();
      try {
        if (backupState() === 'ok') await copyAll();
      } catch (e) { dirty = true; problem = explain(e); }
      const info = backupInfo();
      onBackup(info);
      return info;
    });
  }
  function stopBackup() { return inTurn(async () => { saveCfg({ ...cfg, backup: null, burned: [] }); problem = null; return backupInfo(); }); }
  const backupInfo = () => ({ dir: backupRoot(), state: backupState(), last: (cfg.backup && cfg.backup.last) || 0, problem });

  // Burned means burned: overwrite, then remove, in the backup as well.
  async function wipe(file) {
    try { const n = fs.statSync(file).size; fs.writeFileSync(file, Buffer.alloc(n, 32)); } catch (e) { if (e.code === 'ENOENT') return; throw e; }
    fs.rmSync(file, { force: true });
  }
  function burned(name) {
    if (!backupRoot()) return;
    saveCfg({ ...cfg, burned: (cfg.burned || []).concat(name) });
    backup().catch(() => {});
  }

  return {
    root, dataFile, writingDir, ensureWritingDir, state, loadStore, saveStore, changed,
    plan, move, adopt, rebuild, setBackup, stopBackup, backup, backupInfo, burned,
    moving: () => moving, needsBackup: () => dirty && backupState() === 'ok',
  };
}

module.exports = { create, explain };
