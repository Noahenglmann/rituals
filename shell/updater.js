// Checks GitHub Releases for a newer Rituals and installs it when she says yes.
//
// Every release carries these files:
//   manifest.json            { version, minShell, notes }
//   content.zip              the games and writing app (swapped in place, no restart)
//   pack-tarot.zip           the tarot decks, fetched only if she adds the tarot reader
//   Rituals-mac-x64.zip / -arm64.zip  the whole Mac app (only when minShell goes up)
const { net } = require('electron');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn, execFile, execFileSync } = require('child_process');
const AdmZip = require('adm-zip');

const CONFIG = JSON.parse(fs.readFileSync(path.join(__dirname, 'config.json'), 'utf8'));
const base = () => `https://github.com/${CONFIG.repo}/releases/latest/download`;

function parse(v) { return String(v || '0').replace(/^v/, '').split('.').map((n) => parseInt(n, 10) || 0); }
function newer(a, b) {
  const x = parse(a), y = parse(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  }
  return false;
}

async function check({ contentVersion, shellVersion }) {
  if (!CONFIG.repo) return { available: false };
  try {
    const res = await net.fetch(`${base()}/manifest.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return { available: false };
    const m = await res.json();
    if (!m || !m.version || !newer(m.version, contentVersion)) return { available: false };
    return { available: true, manifest: m, needsApp: newer(m.minShell || '0', shellVersion) };
  } catch (e) {
    return { available: false, offline: true };
  }
}

async function download(url, dest, onProgress) {
  const res = await net.fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`Download failed (${res.status})`);
  const total = Number(res.headers.get('content-length')) || 0;
  const reader = res.body.getReader();
  const out = fs.createWriteStream(dest);
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    got += value.length;
    if (!out.write(Buffer.from(value))) await new Promise((r) => out.once('drain', r));
    if (total && onProgress) onProgress(Math.min(0.99, got / total));
  }
  await new Promise((r, j) => out.end((err) => (err ? j(err) : r())));
}

async function install(m, { shellVersion, userData, appBundle, onProgress }) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bubsy-update-'));
  if (!newer(m.minShell || '0', shellVersion)) {
    // Small update: just the games and writing app.
    const zip = path.join(tmp, 'content.zip');
    await download(`${base()}/content.zip`, zip, onProgress);
    const dest = path.join(userData, 'content', m.version);
    fs.rmSync(dest, { recursive: true, force: true });
    new AdmZip(zip).extractAllTo(dest, true);
    if (!fs.existsSync(path.join(dest, 'index.html'))) throw new Error('The update looked incomplete, so it was skipped.');
    fs.writeFileSync(path.join(userData, 'content', 'active.json'), JSON.stringify({ version: m.version }));
    cleanupOld(path.join(userData, 'content'), m.version);
    onProgress && onProgress(1);
    return { type: 'content', version: m.version };
  }

  // Big update: replace the whole app, then reopen it.
  if (!appBundle) throw new Error('Could not find the app to update.');
  const zip = path.join(tmp, 'app.zip');
  await download(`${base()}/Rituals-mac-${process.arch === "arm64" ? "arm64" : "x64"}.zip`, zip, onProgress);
  const unz = path.join(tmp, 'new');
  fs.mkdirSync(unz);
  execFileSync('/usr/bin/ditto', ['-x', '-k', zip, unz]);
  const newApp = fs.readdirSync(unz).find((f) => f.endsWith('.app'));
  if (!newApp) throw new Error('The update looked incomplete, so it was skipped.');
  // Any downloaded content is now older than the new app's own content.
  fs.rmSync(path.join(userData, 'content', 'active.json'), { force: true });
  const script = path.join(tmp, 'swap.sh');
  fs.writeFileSync(script, `#!/bin/bash
APP="$1"; NEW="$2"; PID="$3"
for i in $(seq 1 100); do kill -0 "$PID" 2>/dev/null || break; sleep 0.2; done
rm -rf "$APP.old"
if mv "$APP" "$APP.old" && mv "$NEW" "$APP"; then
  rm -rf "$APP.old"
else
  [ -d "$APP" ] || mv "$APP.old" "$APP"
fi
xattr -cr "$APP" 2>/dev/null
open "$APP"
`);
  fs.chmodSync(script, 0o755);
  onProgress && onProgress(1);
  spawn('/bin/bash', [script, appBundle, path.join(unz, newApp), String(process.pid)], { detached: true, stdio: 'ignore' }).unref();
  return { type: 'app', version: m.version };
}

// An extra she asked for. It is unpacked beside the old one and swapped in only when complete.
async function getPack(name, dest, onProgress) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rituals-pack-'));
  const next = dest + '.new';
  try {
    const zip = path.join(tmp, 'pack.zip');
    await download(`${base()}/pack-${name}.zip`, zip, (p) => onProgress && onProgress(p * 0.95));
    fs.rmSync(next, { recursive: true, force: true });
    fs.mkdirSync(next, { recursive: true });
    if (process.platform === 'darwin') await new Promise((ok, no) => execFile('/usr/bin/ditto', ['-x', '-k', zip, next], (err) => (err ? no(err) : ok())));
    else new AdmZip(zip).extractAllTo(next, true);
    if (!fs.existsSync(path.join(next, 'pack.js'))) throw new Error('The download looked incomplete, so it was skipped.');
    fs.rmSync(dest, { recursive: true, force: true });
    fs.renameSync(next, dest);
    onProgress && onProgress(1);
    return true;
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
    fs.rmSync(next, { recursive: true, force: true });
  }
}

function cleanupOld(dir, keep) {
  try {
    for (const f of fs.readdirSync(dir)) {
      if (f !== keep && f !== 'active.json') fs.rmSync(path.join(dir, f), { recursive: true, force: true });
    }
  } catch {}
}

module.exports = { check, install, getPack, newer };
