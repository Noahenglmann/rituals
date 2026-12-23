/* Chats, notes and small announcements between noah and Bubsy. The bubble sits bottom right only while both are here.
   A note flies in on its own, and waits its turn if she's writing, burning a page or in the middle of something.
   Everything here stays on the two Macs: chats are passed straight across, and a note leaves the relay once it has arrived. */
(function () {
  const { Store, Dates, esc } = B;
  const TOP = 500, SIDE = 1500, PAGE = 4000, KEEP = 200;
  const newId = () => [...crypto.getRandomValues(new Uint8Array(8))].map((x) => x.toString(16).padStart(2, '0')).join('');
  // two people floating
  const FLOAT = '<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="6.6" cy="6.4" r="2.1"/><path d="M8 9.6c1.4 1.5 1.5 3.2.7 5l1.6 3.2M7.7 10.7l3.3-.6M8.6 14.7l-3.4 2.4M7.2 10.4 3.8 12"/><circle cx="17.6" cy="4.4" r="2.1"/><path d="M16.4 7.7c-1.2 1.6-1.1 3.3-.1 5l-1.3 3.4M16.6 8.8l-3-.2M16.4 12.7l3.6 2M17 8.4l3.4 1.4"/><path d="M4 21.2h.01M12 21h.01M20 19.8h.01"/></svg>';
  let bubble, panel, list, card, cardT = 0, open = false, unread = 0, wasOn = false, seenAt = 0, wasFl = false, lastType = 0;

  const feed = () => Store.get('duoFeed', []), notes = () => Store.get('duoNotes', {});
  function log(x) { Store.set('duoFeed', [...feed(), { t: Date.now(), ...x }].slice(-KEEP)); if (open) paint(true); }
  const clock = (t) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const dayOf = (t) => Dates.key(new Date(t));
  const tint = () => (Duo.me === 'noah' ? 'bubsy' : 'noah');

  // ---- the bubble and its panel ----
  function build() {
    bubble = document.createElement('button'); bubble.className = 'tg-bubble'; bubble.innerHTML = `<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.5 11.6a7.9 7.9 0 0 1-8.3 7.6 9 9 0 0 1-3.4-.7L4 20l1.4-3.9a7.2 7.2 0 0 1-1.6-4.5A7.9 7.9 0 0 1 12.2 4a7.9 7.9 0 0 1 8.3 7.6Z"/></svg><i class="tg-on"></i><b class="tg-n"></b>`;
    panel = document.createElement('div'); panel.className = 'tg-panel glass'; panel.setAttribute('role', 'dialog');
    panel.innerHTML = `<div class="tg-top"><i class="tg-on"></i><b class="tg-who"></b><button class="tg-ico" id="tgFloat" title="Float in space together">${FLOAT}</button><button class="tg-ico" id="tgNote" title="Write a note">${I('pen-line')}</button><button class="tg-ico" id="tgX" title="Close">${I('x')}</button></div>
      <div class="tg-list" aria-live="polite"></div>
      <form class="tg-say"><input type="text" maxlength="${TOP}" autocomplete="off" aria-label="Message"><button class="tg-ico" title="Send">${I('arrow-right')}</button></form>`;
    card = document.createElement('div'); card.className = 'tg-card'; card.setAttribute('role', 'status');
    document.body.append(bubble, panel, card);
    list = panel.querySelector('.tg-list');
    bubble.addEventListener('mousedown', (e) => e.preventDefault());
    bubble.addEventListener('click', () => { Sound.tap(); show(!open); });
    panel.addEventListener('keydown', (e) => { if (e.key === 'Escape') show(false); e.stopPropagation(); });   // typing here never reaches the games
    panel.querySelector('#tgX').addEventListener('click', () => { Sound.tap(); show(false); });
    panel.querySelector('#tgNote').addEventListener('click', () => { Sound.tap(); write(); });
    panel.querySelector('#tgFloat').addEventListener('click', () => { Sound.tap(); show(false); Float.enter(); });
    panel.querySelector('form').addEventListener('submit', (e) => {
      e.preventDefault(); const inp = panel.querySelector('input'), x = inp.value.trim(); if (!x) return;
      if (!Duo.peer.online || !Duo.send({ t: 'chat', id: newId(), x })) { B.toast(`${Duo.peerName} just left, so that didn’t send`, 2600); return; }
      inp.value = ''; log({ k: 'chat', me: true, x });
    });
    list.addEventListener('click', (e) => { const b = e.target.closest('[data-note]'); if (b) { const n = notes()[b.dataset.note]; if (n) { Sound.tap(); read(b.dataset.note, n, false); } } });
  }
  function show(on) {
    open = on; panel.classList.toggle('on', on); bubble.classList.toggle('open', on);
    if (on) { unread = 0; hideCard(); paint(true); panel.querySelector('input').focus({ preventScroll: true }); } else if (panel.contains(document.activeElement)) document.activeElement.blur();
    badge();
  }
  function badge() { const n = bubble.querySelector('.tg-n'); n.textContent = unread > 9 ? '9+' : unread || ''; bubble.setAttribute('aria-label', `Chat with ${Duo.peerName}${unread ? `, ${unread} new` : ''}`); }
  function paint(down) {
    const all = feed(), kept = notes(); let day = '';
    list.innerHTML = all.length ? all.map((m) => {
      const d = dayOf(m.t), head = d !== day ? `<div class="tg-day">${d === Dates.today() ? 'Today' : esc(Dates.nice(d, { month: 'short', day: 'numeric' }))}</div>` : ''; day = d;
      if (m.k === 'chat') return `${head}<div class="tg-m ${m.me ? 'me' : ''} ${m.me ? Duo.me : tint()}" title="${clock(m.t)}">${esc(m.x)}</div>`;
      const again = m.k === 'note' && !m.me && kept[m.n];
      return `${head}<div class="tg-ev">${esc(m.x)} <span>${clock(m.t)}</span>${again ? ` <button data-note="${esc(m.n)}">Read it</button>` : ''}</div>`;
    }).join('') : `<div class="tg-none">Say hi to ${Duo.peerName}</div>`;
    if (down) list.scrollTop = list.scrollHeight;
  }

  // ---- small cards that slide in above the bubble ----
  function hideCard() { clearTimeout(cardT); card.classList.remove('on'); }
  function tell(html, ms, on) {
    clearTimeout(cardT); card.innerHTML = html; card.className = `tg-card on ${tint()}`;
    card.onclick = (e) => { const b = e.target.closest('[data-do]'); hideCard(); if (on) on(b ? b.dataset.do : ''); };
    if (ms) cardT = setTimeout(hideCard, ms);
  }

  // ---- notes: one sheet of parchment with a front and a back ----
  const W = 520, H = 752, PW = 760, PH = 1100;   // a note, and a page from Daily Page
  let sheet = null;
  function stage(cls, front, back, tools, big) {
    const W0 = big ? PW : W, H0 = big ? PH : H;
    const box = document.createElement('div'); box.className = `nt ${cls}`; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
    box.innerHTML = `<div class="nt-say"></div><div class="nt-hold"><div class="nt-paper"><div class="nt-turn"><div class="nt-face">${front}</div><div class="nt-face nt-back">${back}</div></div></div></div><div class="nt-tools">${tools}</div>`;
    document.body.appendChild(box);
    const fit = () => { const k = Math.min(1, (innerHeight - 190) / H0, (innerWidth - 60) / W0); box.style.setProperty('--k', k.toFixed(4)); };
    fit(); addEventListener('resize', fit);
    // while a note is open, nothing behind it can be clicked or typed into
    const keys = (e) => { if (e.metaKey || e.ctrlKey) return; if (!box.contains(e.target)) { e.preventDefault(); if (document.activeElement) document.activeElement.blur(); } e.stopPropagation(); if (e.key === 'Escape' && sheet && sheet.esc) sheet.esc(); };
    addEventListener('keydown', keys, true);
    requestAnimationFrame(() => box.classList.add('on'));
    const s = sheet = { box, paper: box.querySelector('.nt-paper'), turn: box.querySelector('.nt-turn'), flipped: false, W: W0, H: H0,
      flip() { s.flipped = !s.flipped; s.turn.classList.toggle('flipped', s.flipped); Sound.paperRustle(); },
      q: (x) => box.querySelector(x),
      close() { if (sheet !== s) return; sheet = null; removeEventListener('keydown', keys, true); removeEventListener('resize', fit); box.classList.remove('on'); setTimeout(() => box.remove(), 600); setTimeout(next, 1200); } };
    return s;
  }

  // writing one
  let draft = { f: '', b: '' };
  function write() {
    if (sheet) return;
    if (open) show(false);
    const area = (id, v, say) => `<textarea id="${id}" maxlength="${SIDE}" spellcheck="true" placeholder="${say}">${esc(v)}</textarea>`;
    const s = stage('nt-write', area('ntF', draft.f, `Dear ${Duo.peerName}…`), area('ntB', draft.b, 'The back of the page…'),
      `<button class="btn ghost small" id="ntNo">Not now</button><button class="btn ghost small" id="ntFlip">${I('repeat')} Turn it over</button><button class="btn small" id="ntGo">Send it</button>`);
    s.q('.nt-say').textContent = `A note for ${Duo.peerName}`;
    const F = s.q('#ntF'), Bk = s.q('#ntB'), side = () => (s.flipped ? Bk : F);
    const sync = () => { F.tabIndex = s.flipped ? -1 : 0; Bk.tabIndex = s.flipped ? 0 : -1; setTimeout(() => side().focus({ preventScroll: true }), 350); };
    for (const t of [F, Bk]) { let was = t.value; t.addEventListener('input', () => { if (t.scrollHeight > t.clientHeight + 2) { const at = t.selectionStart; t.value = was; t.selectionStart = t.selectionEnd = Math.min(at, was.length); t.scrollTop = 0; Sound.soft(); B.toast(s.flipped ? 'That side is full' : 'This side is full. Turn it over for more', 1800); } was = t.value; draft = { f: F.value, b: Bk.value }; }); }
    const away = s.esc = () => { draft = { f: F.value, b: Bk.value }; s.close(); };
    s.q('#ntNo').onclick = () => { Sound.tap(); away(); };
    s.q('#ntFlip').onclick = () => { s.flip(); sync(); };
    s.q('#ntGo').onclick = async (e) => {
      const f = F.value.trimEnd(), b = Bk.value.trimEnd(), go = e.currentTarget;
      if (!(f + b).trim()) { Sound.soft(); B.toast('There’s nothing on it yet'); return; }
      go.disabled = true;
      const r = await post({ id: s.id || (s.id = newId()), f, b });
      if (r !== 'sent') { go.disabled = false; Sound.soft(); B.toast(r === 'full' ? `${Duo.peerName} has a lot of notes waiting. Try again later` : 'Couldn’t send it just now. Your note is still here', 3000); return; }
      draft = { f: '', b: '' }; log({ k: 'note', me: true, x: `You sent ${Duo.peerName} a note` });
      s.esc = null; s.q('.nt-tools').style.visibility = 'hidden'; Sound.paperMagic();
      s.paper.animate([{ transform: 'none' }, { transform: 'translateY(24px) scale(0.96) rotate(-1.5deg)', offset: 0.25 }, { transform: 'translate(34vw, -110vh) scale(0.5) rotate(26deg)' }], { duration: 1300, easing: 'cubic-bezier(.5,0,.6,1)', fill: 'forwards' });
      setTimeout(() => { s.close(); B.toast(Duo.peer.online ? `On its way to ${Duo.peerName}` : `${Duo.peerName} will get it next time Rituals is open`, 2800); }, 1250);
    };
    sync();
  }
  // send it, and wait to hear that the relay has it
  const waits = {};
  function post(n) {
    return new Promise((res) => {
      const end = (r) => { clearTimeout(t); delete waits[n.id]; res(r); }, t = setTimeout(() => end('no'), 8000);
      waits[n.id] = end; if (!Duo.send({ t: 'note', ...n })) end('no');
    });
  }
  // a copy of a page, sent from Daily Page (writing.js). It arrives as a note and never joins their own pages.
  async function page(n) {
    if (n.f.length > PAGE || n.b.length > PAGE) { Sound.soft(); B.toast('That page is too long to send'); return false; }
    const r = await post({ ...n, p: 1 });
    if (r !== 'sent') { Sound.soft(); B.toast(r === 'full' ? `${Duo.peerName} has a lot of notes waiting. Try again later` : 'Couldn’t send it just now. Try again in a moment', 3000); return false; }
    log({ k: 'note', me: true, x: `You sent ${Duo.peerName} a page` }); Sound.paperMagic();
    B.toast(Duo.peer.online ? `On its way to ${Duo.peerName}` : `${Duo.peerName} will get it next time Rituals is open`, 2800); return true;
  }
  Duo.hear('sent', (m) => waits[m.id] && waits[m.id]('sent'));
  Duo.hear('full', (m) => waits[m.id] && waits[m.id]('full'));

  // one arriving: kept on this Mac first, and only then does the relay let go of it
  Duo.hear('note', (m) => {
    if (typeof m.id !== 'string' || !/^[a-z0-9]{6,24}$/.test(m.id) || typeof m.f !== 'string' || typeof m.b !== 'string') return;
    if (!feed().some((x) => x.n === m.id)) {
      Store.set('duoNotes', { ...notes(), [m.id]: { f: m.f.slice(0, m.p ? PAGE : SIDE), b: m.b.slice(0, m.p ? PAGE : SIDE), at: +m.at || Date.now(), fresh: true, ...(m.p ? { p: 1, w: String(m.w || '').slice(0, 12), h: Array.isArray(m.h) ? m.h.slice(0, 2).map((x) => String(x).slice(0, 400)) : null } : {}) } });
      log({ k: 'note', n: m.id, x: `${Duo.peerName} sent you a ${m.p ? 'page' : 'note'}` });
    }
    Store.flush(); Duo.send({ t: 'got', id: m.id }); next();
  });
  // never in the middle of her writing, a burn, a reading or a breath: it waits until she's free
  const busy = () => sheet || Float.on || document.hidden || document.body.classList.contains('zen') || document.body.classList.contains('burn-focus') || Date.now() - lastType < 12000 ||
    document.getElementById('modalBack').classList.contains('show') || !!document.querySelector('.welcome, .breathview, .moonview, .rm, .tz, .da, .burn-canvas');
  let nextT = 0;
  function next() {
    clearTimeout(nextT); if (Duo.off) return;
    const id = Object.entries(notes()).filter(([, n]) => n.fresh).sort((a, b) => a[1].at - b[1].at).map(([k]) => k)[0];
    if (!id) return;
    if (busy()) { nextT = setTimeout(next, 2500); return; }
    read(id, notes()[id], true);
  }
  addEventListener('input', (e) => { if (e.target.closest && e.target.closest('textarea, input') && !e.target.closest('.nt, .tg-panel')) lastType = Date.now(); }, true);

  // reading one: it can be turned over, burned, deleted, or kept. Nothing else answers until she's done.
  function read(id, n, fresh) {
    if (sheet) return;
    if (open) show(false); hideCard();
    if (document.activeElement) document.activeElement.blur();
    const two = !!n.b.trim(), page = (t) => `<div class="nt-text">${esc(t)}</div>`, head = n.p && n.h && n.h.length === 2 ? `<div class="nt-head"><div class="nt-k">${esc(n.h[0])}</div><div class="nt-q">${esc(n.h[1])}</div></div>` : '';
    const s = stage(n.p ? 'nt-read nt-page' : 'nt-read', head + page(n.f), page(n.b), `${two ? `<button class="btn ghost small" id="ntFlip">${I('repeat')} Turn it over</button>` : ''}<button class="btn ghost small" id="ntBurn">${I('flame')} Burn it</button><button class="btn ghost small" id="ntDel">Delete</button><button class="btn small" id="ntKeep">Keep it</button>`, !!n.p);
    if (n.p) {   // laid out as it was written: the same letters, on the same lines
      const f = B.views.writing.font(n.w); s.box.style.setProperty('--nf', f.css); s.box.style.setProperty('--nfs', f.size + 'px'); s.box.style.setProperty('--nfl', f.ls + 'px');
      const h = s.q('.nt-head'); if (h) s.q('.nt-text').style.top = 84 + Math.max(2, Math.ceil((h.offsetHeight + 10) / 34)) * 34 + 'px';
    }
    s.q('.nt-say').textContent = fresh ? `${Duo.peerName} sent you a ${n.p ? 'page' : 'note'}` : `From ${Duo.peerName}, ${Dates.nice(dayOf(n.at), { month: 'long', day: 'numeric' })}`;
    if (two && !n.f.trim()) { s.flipped = true; s.turn.classList.add('flipped'); }
    if (n.fresh) { const all = notes(); all[id] = { ...n, fresh: false }; Store.set('duoNotes', all); }
    if (fresh) {
      s.box.classList.add('coming'); Sound.paperMagic();
      s.paper.animate([
        { transform: 'translate(46vw, -96vh) rotate(38deg) rotateY(70deg) scale(0.45)' },
        { transform: 'translate(-12vw, -30vh) rotate(-17deg) rotateY(-34deg) scale(0.68)', offset: 0.42 },
        { transform: 'translate(5vw, -5vh) rotate(7deg) rotateY(14deg) scale(0.9)', offset: 0.74 },
        { transform: 'none' }], { duration: 2600, easing: 'cubic-bezier(.35,.1,.25,1)' }).onfinish = () => s.box.classList.remove('coming');
    }
    const keep = () => { if (s.box.classList.contains('coming')) return; s.lit = false; s.out = true; if (s.stop) s.stop(); s.close(); };
    s.esc = keep;
    s.q('#ntKeep').onclick = () => { Sound.tap(); keep(); if (fresh) B.toast('Kept in your chat with ' + Duo.peerName, 2200); };
    if (two) { s.q('#ntFlip').onclick = () => s.flip(); s.turn.addEventListener('click', () => { if (!s.burning && !String(getSelection())) s.flip(); }); }
    s.q('#ntBurn').onclick = () => burn(id, n, s);
    // the same as burning, without the fire. It asks once more on the button itself, since there's no way back.
    let sure = 0; const del = s.q('#ntDel');
    del.onclick = () => {
      if (s.burning || s.box.classList.contains('coming')) return;
      Sound.tap();
      if (!sure) { del.textContent = 'Delete for good?'; sure = setTimeout(() => { sure = 0; del.textContent = 'Delete'; }, 4000); return; }
      clearTimeout(sure); s.burning = true; forget(id); s.close();
    };
  }

  // the page as it looks now, drawn for the fire
  const PARCH = new Image(); PARCH.src = 'img/parchment.webp';
  function picture(s, w, h, dpr) {
    const c = document.createElement('canvas'); c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
    const g = c.getContext('2d'); g.scale(c.width / s.W, c.height / s.H); g.drawImage(PARCH, 0, 0, s.W, s.H); g.textBaseline = 'middle';
    for (const b of s.q(s.flipped ? '.nt-back' : '.nt-face').querySelectorAll('.nt-k, .nt-q, .nt-text')) write1(g, b);
    return c;
  }
  function write1(g, b) {
    const cs = getComputedStyle(b), lh = parseFloat(cs.lineHeight), up = b.classList.contains('nt-text') ? null : b.offsetParent, pl = b.offsetLeft + (up ? up.offsetLeft : 0) + parseFloat(cs.paddingLeft), max = b.offsetWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    g.font = cs.font; g.fillStyle = cs.color; g.letterSpacing = cs.letterSpacing === 'normal' ? '0px' : cs.letterSpacing; let y = b.offsetTop + (up ? up.offsetTop : 0) + parseFloat(cs.paddingTop) + lh / 2;
    for (const para of b.textContent.split('\n')) {
      let line = '';
      for (const word of para.split(/(\s+)/)) { if (g.measureText(line + word).width > max && line.trim()) { g.fillText(line, pl, y); y += lh; line = word.trimStart(); } else line += word; }
      g.fillText(line, pl, y); y += lh;
    }
  }
  function forget(id) { const all = notes(); delete all[id]; Store.set('duoNotes', all); Store.flush(); paint(); }
  async function burn(id, n, s) {
    if (s.burning || s.box.classList.contains('coming')) return;
    s.burning = true; Sound.tap();
    const r0 = s.paper.getBoundingClientRect(), rect = { left: r0.left, top: r0.top, width: r0.width, height: r0.height, right: r0.right, bottom: r0.bottom }, dpr = Math.min(2, devicePixelRatio || 1);
    let pre = null; try { pre = BurnGL.prepare({ rect, paper: picture(s, r0.width, r0.height, dpr), dpr }); } catch (e) { console.warn('burn', e); }   // then it fades instead
    if (pre) { pre.canvas.style.transition = 'none'; pre.canvas.style.opacity = '0'; }
    s.q('.nt-say').textContent = ''; s.box.classList.add('burning'); s.q('#ntKeep').textContent = 'Keep it after all';
    const alive = () => !s.out, lighter = Lighter.run({ rect, alive });
    s.stop = () => { lighter.dispose(); if (pre) pre.dispose(); };
    const ignite = await lighter.touch();
    if (s.out) return;
    // it has caught: gone for good, even if the app closes now
    forget(id);
    s.esc = null; s.q('.nt-tools').style.visibility = 'hidden';
    setTimeout(() => lighter.away(), 1100);
    if (pre) {
      const quiet = Sound.fire(16000), ash = BurnGL.ashField();
      pre.canvas.style.opacity = '1'; s.turn.style.visibility = 'hidden';
      await pre.start({ ignite, ash, alive: () => s.box.isConnected, duration: 13000 }).done;
      if (quiet) quiet();
      pre.canvas.style.transition = ''; pre.canvas.classList.add('gone'); setTimeout(() => pre.dispose(), 900); ash.scatter(rect, 30); ash.fadeOut().then(() => ash.dispose());
    } else { s.turn.style.transition = 'opacity 2s'; s.turn.style.opacity = '0'; await new Promise((q) => setTimeout(q, 2100)); }
    s.close();
  }

  // ---- what arrives ----
  Duo.hear('chat', (m) => {
    if (typeof m.x !== 'string' || !m.x.trim()) return;
    const x = m.x.slice(0, TOP); log({ k: 'chat', x });
    if (open) { Sound.tap(); return; }
    unread++; badge(); if (Float.on) return;
    Sound.chime(1); tell(`<b>${esc(Duo.peerName)}</b><p>${esc(x)}</p>`, 6000, () => { if (Duo.peer.online) show(true); });
  });
  function look() {
    const p = Duo.peer, on = Duo.paired && p.online, name = Duo.peerName;
    if (!bubble) build();
    bubble.className = `tg-bubble ${tint()} ${on ? 'on' : ''} ${open ? 'open' : ''}`; panel.dataset.who = tint();
    panel.querySelector('.tg-who').textContent = `${name} is online`; panel.querySelector('input').placeholder = `Message ${name}`;
    if (!on && open) show(false);
    if (on && !wasOn && Date.now() - seenAt > 60e3) {   // a blink in the Wi-Fi isn't news
      log({ k: 'on', x: `${name} is online` });
      if (!Float.on) { Sound.chime(2); tell(`<b class="tg-big">${esc(name)} is online</b>`, 5000, () => show(true)); }
    }
    if (Duo.off) seenAt = 0;
    if (on) seenAt = Date.now(); else if (wasOn) { seenAt = Date.now(); hideCard(); }
    wasOn = on;
    // the other one has gone floating: an invitation
    if (p.fl && !wasFl && !Float.on) {
      log({ k: 'float', x: `${name} invited you to float` }); Sound.chime(3);
      tell(`<b>${esc(name)} is floating in space</b><p>Come and float together?</p><div class="tg-do"><button class="btn small" data-do="go">Float</button><button class="btn ghost small" data-do="no">Not now</button></div>`, 0, (d) => { if (d === 'go') Float.enter(); });
    } else if (!p.fl && wasFl && card.querySelector('[data-do]')) hideCard();
    wasFl = p.fl;
  }
  document.addEventListener('DOMContentLoaded', () => { Duo.onChange(look); look(); setTimeout(next, 3000); });
  window.Together = { write, page, newId, hideCard, next, get open() { return open; } };
})();
