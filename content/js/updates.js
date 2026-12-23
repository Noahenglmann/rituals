/* When there's a new version on GitHub, ask her (nicely) if she'd like it. */
(function () {
  // whats-new.txt: plain lines become paragraphs, lines starting with "•" or "-" become a bullet list
  function notesHtml(notes) {
    if (!notes) return '<p>A little update for Rituals is ready.</p>';
    let out = '', list = [];
    const endList = () => { if (list.length) { out += '<ul class="up-list">' + list.map((t) => `<li>${B.esc(t)}</li>`).join('') + '</ul>'; list = []; } };
    for (const raw of String(notes).split(/\r?\n/)) {
      const line = raw.trim();
      if (!line) { endList(); continue; }
      const b = line.match(/^[•\-*]\s*(.+)$/);
      if (b) list.push(b[1]); else { endList(); out += `<p>${B.esc(line)}</p>`; }
    }
    endList();
    return out;
  }
  B.notesHtml = notesHtml;   // Settings shows them too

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
    // the Touch Bar shows the same thing: what's new, then how far along it is
    const tell = (state, p = 0) => { B.updating = state ? { state, p, notes: m.notes || '' } : null; document.dispatchEvent(new Event('update:change')); };
    tell('ask');
    B.modal(`
      <div class="big-ico">✦</div>
      <h2>Noah added new features</h2>
      ${notesHtml(m.notes)}
      <p style="font-size:13px">Your games, streaks and writing stay just as they are.</p>
      <div class="progress" id="upProg" style="display:none"><div></div></div>
      <div class="actions" id="upActs"><button class="btn" id="upYes">Update now</button><button class="btn ghost" id="upNo">Maybe later</button></div>`, { dismiss: false });
    document.getElementById('upNo').onclick = () => { B.closeModal(); tell(null); asking = false; snoozedUntil = Date.now() + 6 * 3600 * 1000; };
    document.getElementById('upYes').onclick = async () => {
      B.Store.flush();
      document.getElementById('upActs').innerHTML = `<div style="color:var(--muted)">${res.needsApp ? 'Downloading the new version…' : 'Updating…'}</div>`;
      const prog = document.getElementById('upProg'); prog.style.display = 'block'; tell('going');
      api.update.onProgress((p) => { prog.firstElementChild.style.width = Math.round(p * 100) + '%'; tell('going', p); });
      try {
        const r = await api.update.install(m);
        tell('done', 1);
        document.getElementById('upActs').innerHTML = `<div style="color:var(--mint2)">${r.type === 'app' ? 'All set. Rituals will close and open again by itself.' : 'All set ✦'}</div>`;
      } catch (e) {
        tell(null);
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
