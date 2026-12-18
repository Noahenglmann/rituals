/* When there's a new version on GitHub, ask her (nicely) if she'd like it. */
(function () {
  const api = B.api;
  if (!api || !api.update) return;
  let asking = false, snoozedUntil = 0;

  async function check() {
    if (asking || Date.now() < snoozedUntil) return;
    if (document.getElementById('modalBack').classList.contains('show')) return; // don't interrupt a game dialog
    let res;
    try { res = await api.update.check(); } catch { return; }
    if (!res || !res.available) return;
    asking = true;
    const m = res.manifest;
    B.modal(`
      <div class="big-ico">✦</div>
      <h2>Something new is here</h2>
      <p>${m.notes ? B.esc(m.notes) : 'A little update for Bubsy Daily is ready.'}</p>
      <p style="font-size:13px">Your games, streaks and writing stay just as they are.</p>
      <div class="progress" id="upProg" style="display:none"><div></div></div>
      <div class="actions" id="upActs"><button class="btn" id="upYes">Update now</button><button class="btn ghost" id="upNo">Maybe later</button></div>`, { dismiss: false });
    document.getElementById('upNo').onclick = () => { B.closeModal(); asking = false; snoozedUntil = Date.now() + 6 * 3600 * 1000; };
    document.getElementById('upYes').onclick = async () => {
      B.Store.flush();
      document.getElementById('upActs').innerHTML = `<div style="color:var(--muted)">${res.needsApp ? 'Downloading the new version…' : 'Updating…'}</div>`;
      const prog = document.getElementById('upProg'); prog.style.display = 'block';
      api.update.onProgress((p) => { prog.firstElementChild.style.width = Math.round(p * 100) + '%'; });
      try {
        const r = await api.update.install(m);
        document.getElementById('upActs').innerHTML = `<div style="color:var(--mint2)">${r.type === 'app' ? 'All set. Bubsy Daily will close and open again by itself.' : 'All set ✦'}</div>`;
      } catch (e) {
        document.getElementById('upActs').innerHTML = `<div style="color:var(--muted)">That didn’t work this time, but nothing is lost. It will try again later.</div><button class="btn ghost" data-close>OK</button>`;
        asking = false; snoozedUntil = Date.now() + 3600 * 1000;
      }
    };
  }
  // ask shortly after opening, then look again every few hours
  setTimeout(check, 2500);
  setInterval(check, 3 * 3600 * 1000);
  window.addEventListener('focus', () => setTimeout(check, 1500));
})();
