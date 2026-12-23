/* Settings: where her things are saved, and a second copy somewhere else. The app shell does the moving (shell/library.js). */
(function () {
  const { api, esc } = B, lib = api && api.library;
  let info = null, card = null;

  // "/Users/bubsy/Documents/Daily Writing" reads as "Documents › Daily Writing"
  function nice(p) {
    let s = p.startsWith(info.home + '/') ? p.slice(info.home.length + 1) : p === info.home ? 'Home' : p;
    s = s.replace(/^Library\/Mobile Documents\/com~apple~CloudDocs/, 'iCloud Drive')
      .replace(/^Library\/CloudStorage\/([^/]+)/, (m, n) => n.split('-')[0].replace(/([a-z])([A-Z])/g, '$1 $2'))
      .replace(/^\/Volumes\//, '');
    return s.split('/').filter(Boolean).join(' › ');
  }
  function when(t) {
    const d = new Date(t), k = B.Dates.key(d), today = B.Dates.today();
    const time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    return k === today ? `today at ${time}` : k === B.Dates.add(today, -1) ? `yesterday at ${time}` : B.Dates.nice(k, { month: 'long', day: 'numeric' });
  }

  function paint() {
    if (!card || !card.isConnected || !info) return;
    const b = info.backup;
    const note = b.state === 'none' ? 'A second copy, kept up to date by itself.'
      : b.state === 'missing' ? `Can’t find it right now. If it’s on a drive, plug it in and it will catch up.${b.last ? ` Last backed up ${esc(when(b.last))}.` : ''}`
      : b.state === 'denied' ? 'Your Mac isn’t letting Rituals use this folder. Choose it again.'
      : b.problem ? `The last backup didn’t finish. ${esc(b.problem)}` : `Backed up ${esc(when(b.last))}.`;
    card.querySelector('.lib-rows').innerHTML = `
      <div class="set-row lib-row"><div class="lib-t"><b>Saved in</b><button class="lib-path" data-show="data" title="Show in Finder">${esc(nice(info.dir || info.writing))}</button></div>
        <button class="btn ghost small" id="libMove">Change folder</button></div>
      <div class="set-row lib-row"><div class="lib-t"><b>Backup</b>${b.dir ? `<button class="lib-path" data-show="backup" title="Show in Finder">${esc(nice(b.dir))}</button>` : ''}<span class="lib-note ${b.state === 'ok' && !b.problem || b.state === 'none' ? '' : 'warn'}">${note}${b.dir ? ' <button class="lib-off" id="libOff">Turn off</button>' : ''}</span></div>
        <button class="btn ghost small" id="libBackup">${b.dir ? 'Change folder' : 'Choose folder'}</button></div>`;
    card.querySelectorAll('[data-show]').forEach((x) => x.addEventListener('click', () => { Sound.tap(); lib.show(x.dataset.show); }));
    card.querySelector('#libMove').addEventListener('click', changeFolder);
    card.querySelector('#libBackup').addEventListener('click', chooseBackup);
    const off = card.querySelector('#libOff');
    if (off) off.addEventListener('click', async () => { Sound.tap(); await lib.backupOff(); await refresh(); B.toast('Backups are off. The copy you have stays where it is.', 2800); });
  }
  async function refresh() { info = await lib.info(); paint(); }

  // ---- a loading bar that is always readable: it glides, even when the copying takes no time at all ----
  function progress(title, words) {
    const box = B.modal(`<div class="big-ico">✦</div><h2>${title}</h2><p class="lib-say" aria-live="polite">Getting ready…</p>
      <div class="progress"><div></div></div><div class="lib-pct">0%</div>`, { dismiss: false });
    const bar = box.querySelector('.progress > div'), pct = box.querySelector('.lib-pct'), say = box.querySelector('.lib-say');
    bar.style.transition = 'none';
    let real = 0, shown = 0, at = performance.now(), files = 0, whole = null, dead = false;
    const stop = lib.onProgress((p) => { files = p.files; real = words.check ? (p.phase === 'copy' ? p.p * 0.6 : p.phase === 'check' ? 0.6 + p.p * 0.35 : 0.95) : p.p * 0.95; });
    const tick = () => {
      if (dead) return;
      const now = performance.now(), dt = Math.min(100, now - at); at = now;
      shown = Math.min(whole ? 1 : real, shown + dt / 2200);
      bar.style.width = shown * 100 + '%'; pct.textContent = Math.round(shown * 100) + '%';
      const checking = words.check && shown >= 0.6, k = checking ? (shown - 0.6) / 0.35 : shown / (words.check ? 0.6 : 0.95);
      const n = Math.min(files, Math.max(1, Math.ceil(k * files)));
      if (files) say.textContent = `${checking ? words.check : words.copy} ${n} of ${files}`;
      if (whole && shown >= 1) { dead = true; whole(); } else setTimeout(tick, 33);
    };
    tick();
    return {
      finish: () => new Promise((r) => { stop(); whole = r; }),
      cancel: () => { dead = true; stop(); },
    };
  }
  function done(title, text, button = 'Lovely') {
    B.modal(`<div class="big-ico">✦</div><h2>${title}</h2>${text}<div class="actions"><button class="btn" data-close>${button}</button></div>`);
    Sound.sparkle();
  }
  function sorry(msg, safe) {
    B.modal(`<h2>That didn’t work</h2><p>${esc(msg)}</p>${safe ? `<p>${safe}</p>` : ''}<div class="actions"><button class="btn" data-close>OK</button></div>`);
    Sound.soft();
  }

  let busy = false;
  const once = (f) => async () => { if (busy) return; busy = true; Sound.tap(); try { await f(); } catch (e) { console.error(e); sorry('Something interrupted it. Try again in a moment.'); } busy = false; refresh(); };

  const changeFolder = once(async () => {
    B.Store.flush();
    const p = await lib.pick();
    if (p.canceled) return;
    if (p.error) return sorry(p.error);
    if (p.kind === 'same') return B.toast('Your data is already saved there ✦');
    if (p.kind === 'has') {
      const go = await new Promise((r) => {
        const box = B.modal(`<h2>There’s already Rituals data here</h2><p>${p.pages ? `That folder has ${p.pages} saved ${p.pages === 1 ? 'page' : 'pages'} in it. ` : ''}What would you like to do?</p>
          <div class="lib-choice"><button data-go="move"><b>Move mine in</b><span>Keeps the pages from both. Your own games and settings stay as they are now.</span></button>
          <button data-go="adopt"><b>Open what’s there</b><span>Uses that folder’s pages, games and settings. What you have now stays in its old folder.</span></button></div>
          <div class="actions"><button class="btn ghost" data-close>Cancel</button></div>`, { close: () => r(null) });
        box.querySelectorAll('[data-go]').forEach((x) => x.addEventListener('click', () => r(x.dataset.go)));
      });
      if (!go) return;
      if (go === 'adopt') {
        const r = await lib.adopt();
        if (r.error) return sorry(r.error);
        location.reload(); return;
      }
    }
    const bar = progress('Moving your things', { copy: 'Copying', check: 'Checking' });
    const r = await lib.move();
    if (r.error || r.canceled) { bar.cancel(); return r.error ? sorry(r.error, 'Everything is still safe where it was.') : B.closeModal(); }
    await bar.finish();
    info = await lib.info();
    done('All moved', `<p>${r.pages ? `${r.pages === 1 ? 'Your page' : `All ${r.pages} of your pages`} and everything else` : 'Everything'} now live${r.pages ? '' : 's'} in<br><b class="lib-where">${esc(nice(r.dest))}</b></p>
      <p>${r.oldLeft ? 'Some of the old copy is still in its old folder.' : 'The old copy is in the Trash.'}</p>`);
  });

  const chooseBackup = once(async () => {
    B.Store.flush();
    const bar = {};
    // the bar appears once she has picked, when the first progress arrives
    const stop = lib.onProgress(() => { stop(); Object.assign(bar, progress('Making your backup', { copy: 'Copying' })); });
    const r = await lib.backupPick();
    if (r.error || r.canceled) { stop(); if (bar.cancel) bar.cancel(); return r.error ? sorry(r.error) : null; }
    if (bar.finish) await bar.finish(); else stop();
    info = await lib.info();
    done('You’re backed up', `<p>A second copy is in<br><b class="lib-where">${esc(nice(r.dir))}</b></p><p>Rituals keeps it up to date by itself. Pages you burn disappear from it too.</p>`);
  });

  if (lib) lib.onBackup((b) => { if (info) { info.backup = b; paint(); } });
  B.library = {
    ready: !!lib,
    card: () => (lib ? '<div class="glass set-card" id="setLib"><h3>Your data</h3><p>Your pages, readings, games and settings. Click a folder’s name to open it.</p><div class="lib-rows"></div></div>' : ''),
    bind(el) { card = lib ? el.querySelector('#setLib') : null; if (card) { if (info) paint(); refresh(); } },
  };
})();
