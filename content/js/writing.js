/* Daily Writing (300 words a day). Each day is a plain text file in Documents/Daily Writing. */
(function () {
  const { Store, Dates, esc, api } = B;
  const GOAL = 300;
  const count = (t) => { const m = t.trim().match(/\S+/g); return m ? m.length : 0; };

  // file access (falls back to browser storage when not in the Mac app)
  // Each page is a text file. A day can hold several notes: 2026-12-18.txt, 2026-12-18-2.txt, …
  // The file starts with the intention and prompt she wrote to (if any), then a little divider, then her words.
  const MARK = '· · ·';
  function stripHead(raw) {
    const L = (raw || '').split('\n');
    if (!/^(Intention|Prompt|Full moon):/.test(L[0] || '')) return raw || '';
    const i = L.slice(0, 8).indexOf(MARK);
    return i < 0 ? raw : L.slice(i + 1 + (L[i + 1] === '' ? 1 : 0)).join('\n');
  }
  function withHead(k, body) {
    if (!body.trim()) return body;
    const p = (Store.get('prompts', {}))[k], lines = [];
    if (isFullMoon(dateOf(k))) lines.push('Full moon: a night for letting go');
    if (p) { const st = stoneOf(p.cat); lines.push('Intention: ' + (st ? `${st.name} (${st.intention})` : p.cat)); lines.push('Prompt: ' + p.text); }
    return lines.length ? lines.join('\n') + '\n' + MARK + '\n\n' + body : body;
  }
  const dateOf = (k) => k.slice(0, 10);
  const noteNo = (k) => (k.length > 10 ? +k.slice(11) : 1);
  const dayCounts = () => { const o = {}; for (const [k, n] of Object.entries(counts)) o[dateOf(k)] = (o[dateOf(k)] || 0) + n; return o; };
  const notesOf = (d) => Object.keys(counts).filter((k) => dateOf(k) === d && counts[k] > 0).sort((a, b) => noteNo(a) - noteNo(b));
  // the full moon falls on the night the moon is fullest
  const illumAt = (d, off) => { const t = new Date(d + 'T21:00:00'); t.setDate(t.getDate() + off); return Sky.moon(t).illum; };
  const isFullMoon = (d) => { const i = illumAt(d, 0); return i > 0.9 && i >= illumAt(d, -1) && i >= illumAt(d, 1); };

  const rawIO = api ? api.writing : {
    list: async () => { const o = {}; for (const [k, v] of Object.entries(JSON.parse(localStorage.getItem('dw') || '{}'))) o[k] = count(stripHead(v)); return o; },
    read: async (k) => JSON.parse(localStorage.getItem('dw') || '{}')[k] || '',
    write: async (k, t) => { const o = JSON.parse(localStorage.getItem('dw') || '{}'); o[k] = t; localStorage.setItem('dw', JSON.stringify(o)); return true; },
    open: async () => B.toast('Your writing lives in Documents → Daily Writing'),
    burn: async (k) => { const o = JSON.parse(localStorage.getItem('dw') || '{}'); delete o[k]; localStorage.setItem('dw', JSON.stringify(o)); return true; },
  };
  const io = Object.assign({}, rawIO, {
    read: async (k) => stripHead(await rawIO.read(k)),
    write: (k, body) => rawIO.write(k, withHead(k, body)),
  });

  let el, day = Dates.today(), counts = {}, month = Dates.today().slice(0, 7), saveTimer = null, lastText = '', celebrated = {};
  

  // Focus sound: two layers she can mix. A music track (content/music, listed in window.MUSIC) and a
  // frequency drone (content/frequencies, listed in window.FREQUENCIES). Each fades in and out gently.
  function Layer(dir, listName, key) {
    const audio = new Audio(); audio.preload = 'auto'; audio.loop = true;
    const list = () => window[listName] || [];
    let cur = Store.get(key + 'Pick', null), vol = Store.get(key + 'Vol', 0.5), playing = false, fadeT = null;
    function fadeTo(target, ms, done) {
      clearInterval(fadeT);
      const from = audio.volume, t0 = performance.now();
      fadeT = setInterval(() => {
        const k = Math.min(1, (performance.now() - t0) / ms);
        audio.volume = Math.max(0, Math.min(1, from + (target - from) * k));
        if (k >= 1) { clearInterval(fadeT); fadeT = null; if (done) done(); }
      }, 40);
    }
    const item = () => list().find((t) => t.file === cur) || null;
    return {
      get list() { return list(); },
      get cur() { return cur; },
      get playing() { return playing; },
      get vol() { return vol; },
      pick(file) {
        cur = file; Store.set(key + 'Pick', file);
        if (!file) { this.stop(); return; }
        const t = item(); if (!t) return;
        const go = () => { audio.src = dir + '/' + encodeURI(t.file); audio.volume = 0; playing = true; audio.play().catch(() => {}); fadeTo(vol, 1800); };
        if (playing) fadeTo(0, 600, go); else go();
      },
      start() { if (!item()) return false; if (!audio.src) { this.pick(cur); return true; } playing = true; audio.volume = 0; audio.play().catch(() => {}); fadeTo(vol, 1800); return true; },
      stop(ms = 900) { if (!playing) return; playing = false; fadeTo(0, ms, () => { if (!playing) audio.pause(); }); },
      duck(level, ms) { if (!playing) return; fadeTo(vol * level, 2500, () => setTimeout(() => { if (playing) fadeTo(vol, 4000); }, ms)); },
      setVol(v) { vol = v; Store.set(key + 'Vol', v); if (playing && !fadeT) audio.volume = v; },
    };
  }
  const Tracks = Layer('music', 'MUSIC', 'music'), Freqs = Layer('frequencies', 'FREQUENCIES', 'freq');
  // the sound panel (top right) and the Touch Bar share these
  window.Focus = { Tracks, Freqs };
  document.addEventListener('sound:change', () => {
    if (typeof paintMusic === 'function') paintMusic();
  });
  const Music = {
    get playing() { return Tracks.playing || Freqs.playing; },
    start() { const a = Tracks.start(), b = Freqs.start(); return a || b; },
    stop(ms) { Tracks.stop(ms); Freqs.stop(ms); },
    duck(l, ms) { Tracks.duck(l, ms); Freqs.duck(l, ms); },
    set onChange(f) {},
  };

  async function render() {
    el = document.getElementById('view-writing');
    if (io.access && (await io.access()) === 'denied') {
      el.innerHTML = `<div class="glass wr-perm"><div class="big-ico">${I('pen-line')}</div><h2>One quick thing first</h2>
        <p>Rituals keeps your writing in your Documents folder, in a folder called Daily Writing, and your Mac needs to say that’s okay.</p>
        <p>Click the button below, find <b>Rituals</b> in the list, and switch on <b>Documents Folder</b>. Then come back here.</p>
        <div class="actions"><button class="btn" id="wrFix">Open the setting</button><button class="btn ghost" id="wrRetry">I’ve done it</button></div></div>`;
      el.querySelector('#wrFix').addEventListener('click', () => io.fixAccess());
      el.querySelector('#wrRetry').addEventListener('click', () => render());
      return;
    }
    counts = await io.list();
    const text = await io.read(day);
    lastText = text;
    const prompt = (Store.get('prompts', {}))[day];
    const date = dateOf(day), isToday = date === Dates.today(), full = isFullMoon(date);
    const notes = notesOf(date); if (!notes.includes(day)) notes.push(day); notes.sort((a, b) => noteNo(a) - noteNo(b));
    el.innerHTML = `
      <div class="wr">
        <nav class="glass wr-rail" id="wrRail" aria-label="Writing tools">
          <button class="wr-rb" id="wrCalBtn" title="Calendar">${I('calendar')}</button>
          <div class="wr-timer" id="wrTimer"></div>
          <div class="wr-music" id="wrMusic"></div>
          <span class="wr-rsep"></span>
          <button class="wr-rb" id="wrPages" title="Your pages">${I('book-open')}</button>
          <button class="wr-rb" id="wrOpen" title="Show my writing folder">${I('folder')}</button>
        </nav>
        <div class="glass wr-main ${full ? 'fullmoon' : ''}">
          <div class="wr-corner"><button class="wr-ci wr-burn ${full ? 'glow' : ''}" id="wrBurn" title="Burn this page" aria-label="Burn this page">${I('flame')}</button><button class="wr-ci wr-fs" id="wrFs" title="Full screen" aria-label="Full screen"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg></button></div>
          <div class="wr-top">
            <div><div class="eyebrow">${isToday ? 'Today · ' : ''}${esc(Dates.nice(date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }))}</div><h1>${full ? 'Full Moon' : 'Daily Writing'}</h1>
              ${notes.length > 1 ? `<div class="wr-notes">${notes.map((k) => `<button class="wr-note ${k === day ? 'on' : ''}" data-k="${k}">Note ${noteNo(k)}</button>`).join('')}</div>` : ''}</div>
            <div class="wr-top-btns"><button class="btn ghost small" id="wrPromptBtn">${promptBtnLabel()}</button><button class="btn ghost small wr-breathe" id="wrBreathe" title="A minute of guided breathing, with your prompt in front of you">${I('waves')}Breathe first</button></div>
          </div>
          ${full ? ritualCard(isToday) : ''}
          <div id="wrPrompt"></div>
          <div class="zen-bar" id="zenBar"><div class="zen-count" id="zenCount"></div><button class="btn ghost small" id="zenExit">Leave full screen <kbd>esc</kbd></button></div>
          <textarea class="wr-text" id="wrText" spellcheck="true" placeholder="${full ? 'Write a message to the moon. What are you ready to let go of?' : 'Begin anywhere. Good or bad, it all counts. The only rule is to keep going…'}"></textarea>
          <div class="wr-foot"><span class="wr-count" id="wrCount"><span id="wrN"></span><span class="wr-bar"><span id="wrBar"></span></span></span><span id="wrSaved"></span><button class="wr-newbtn" id="wrNew" title="Save this note and start a new one" aria-label="New note">${I('plus')}New</button>
</div>
        </div>
        <div class="wr-spacer"></div>
      </div>`;
    const ta = el.querySelector('#wrText');
    ta.value = text;
    ta.addEventListener('input', onInput);
    Music.onChange = paintMusic;
    paintMusic();
    el.querySelector('#wrPromptBtn').addEventListener('click', onPromptBtn);
    el.querySelector('#wrBreathe').addEventListener('click', breatheFirst);
    el.querySelector('#wrFs').addEventListener('click', enterZen);
    el.querySelector('#wrBurn').addEventListener('click', askBurn);
    paintTimer();
    el.querySelector('#zenExit').addEventListener('click', exitZen);
    el.querySelector('#wrOpen').addEventListener('click', () => io.open(day));
    el.querySelector('#wrPages').addEventListener('click', openPages);
    el.querySelector('#wrNew').addEventListener('click', newNote);
    el.querySelector('#wrCalBtn').addEventListener('click', openCal);
    el.querySelectorAll('.wr-note').forEach((b) => b.addEventListener('click', async () => { if (b.dataset.k === day) return; await flush(); day = b.dataset.k; Sound.tap(); render(); }));
    if (full) bindRitual();
    if (prompt && !prompt.hidden) showPrompt(false);
    paintCount(count(text), false);
    paintCal();
    if (isToday) setTimeout(() => { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }, 350);
  }

  // ---------- several notes in a day ----------
  async function newNote() {
    const ta = el.querySelector('#wrText');
    if (!ta.value.trim()) { B.toast('This note is still blank. Write a little first, then start another'); Sound.soft(); return; }
    clearTimeout(saveTimer); saveTimer = null;
    await io.write(day, ta.value); counts[day] = count(ta.value); lastText = ta.value;
    const d = dateOf(day);
    const n = Math.max(noteNo(day), ...notesOf(d).map(noteNo)) + 1;
    day = d + '-' + n;
    Sound.chime(1); B.toast('Saved. Here’s a fresh page');
    await render();
  }

  // ---------- full moon ritual ----------
  function ritualCard(tonight) {
    return `<div class="wr-ritual"><div class="wr-ritual-moon">${window.Moon ? Moon.img(0.5, 64) : ''}</div><div class="wr-ritual-body">
      <div class="eyebrow">Full moon ritual</div>
      <div class="q">${tonight ? 'Tonight the moon is full. It’s a night for letting go.' : 'This was a full moon night, a night for letting go.'}</div>
      <ol><li>Take a minute to breathe and settle.</li><li>Write what you’re ready to release.</li><li>When you’re done, burn the page and let the moon take it.</li></ol>
      <div class="row"><button class="btn ghost small" id="ritBreathe">Breathe first</button><button class="btn ghost small" id="ritPrompt">Give me a release prompt</button></div></div></div>`;
  }
  function bindRitual() {
    const b = el.querySelector('#ritBreathe'), p = el.querySelector('#ritPrompt');
    if (b) b.addEventListener('click', breatheFirst);
    if (p) p.addEventListener('click', () => pickFrom('Let go'));
  }

  // A short guided breath before she starts, with her prompt in front of her the whole time.
  function breatheFirst() {
    const p = (Store.get('prompts', {}))[day], st = p && stoneOf(p.cat), full = isFullMoon(dateOf(day));
    const head = st ? `Your stone · ${esc(st.name)}` : p ? esc(p.cat) : full ? 'Full moon' : 'Before you begin';
    const line = p && !p.hidden ? esc(p.text) : full ? 'What are you ready to let go of?' : 'No prompt today. Let your mind settle, then write whatever comes.';
    let timer = 0, n = 0;
    const box = B.modal(`
      <div class="breath-wrap wr-breath">
        <div class="wb-prompt"><div class="eyebrow">${head}</div><div class="wb-p">${line}</div></div>
        <div class="breath-orb" id="wbOrb"></div>
        <div class="breath-text" id="wbTxt">Settle in…</div>
        <div class="wb-left" id="wbLeft">Four slow breaths</div>
        <div class="row"><button class="btn" id="wbGo">${I('pen-line')}Begin writing</button></div>
      </div>`, { close: () => clearTimeout(timer) });
    Sound.soft();
    const orb = box.querySelector('#wbOrb'), txt = box.querySelector('#wbTxt'), left = box.querySelector('#wbLeft'), go = box.querySelector('#wbGo');
    const steps = [['Breathe in…', 1, 4000], ['Hold…', 1, 2000], ['Breathe out…', 0.55, 6000]];
    const BREATHS = 4;
    function step() {
      if (!document.getElementById('modalBack').classList.contains('show')) return;
      if (n >= BREATHS * 3) {
        txt.textContent = 'Now, begin.'; left.textContent = 'Keep the prompt in mind and let the words come.';
        orb.style.transform = 'scale(0.8)'; go.classList.add('ready'); Sound.chime && Sound.chime(1); return;
      }
      const [label, scale, ms] = steps[n % 3];
      txt.textContent = label; orb.style.transitionDuration = ms + 'ms'; orb.style.transform = `scale(${scale})`;
      if (n % 3 === 0) { Sound.bowl(196); left.textContent = `Breath ${n / 3 + 1} of ${BREATHS}`; }
      n++;
      timer = setTimeout(step, ms);
    }
    timer = setTimeout(step, 1200);
    go.addEventListener('click', () => {
      B.closeModal(); Sound.tap();
      const t = el.querySelector('#wrText'); if (t) { t.focus(); t.selectionStart = t.selectionEnd = t.value.length; }
    });
  }

  // Prompts: she picks an intention first, then gets one prompt for it.
  const intentions = () => window.INTENTIONS || Object.keys(PROMPTS).map((name) => ({ name, icon: '✦', blurb: '' }));
  const iconOf = (name) => (intentions().find((i) => i.name === name) || { icon: '✦' }).icon;
  function promptBtnLabel() {
    const p = (Store.get('prompts', {}))[day];
    return !p ? '✦ Give me a prompt' : p.hidden ? '✦ Show my prompt' : 'Change intention';
  }
  function setPromptBtn() { const b = el.querySelector('#wrPromptBtn'); if (b) b.textContent = promptBtnLabel(); }
  function onPromptBtn() {
    const all = Store.get('prompts', {}), p = all[day];
    if (p && p.hidden) { p.hidden = false; Store.set('prompts', all); Sound.tap(); showPrompt(); }
    else showPicker();
  }
  // Writing about a stone: prompts shaped around the stone she chose.
  const STONE_PROMPTS_ANY = [
    (s) => `Why did you reach for ${s.name.toLowerCase()} today? What were you hoping it would help with?`,
    (s) => `${s.name} is a stone of ${s.intention.toLowerCase()}. Where in your life could you use a little more of that right now?`,
    (s) => `Say its words to yourself: “${s.line}” What comes up when you read that? Does it feel true yet?`,
    (s) => `Describe ${s.name.toLowerCase()} as if to someone who has never seen it: its colour, its weight, how it would feel in your hand.`,
    (s) => `Imagine it’s tonight and ${s.name.toLowerCase()} did its job. What happened today that felt like ${s.intention.toLowerCase()}?`,
    (s) => `What would you like to leave with ${s.name.toLowerCase()} today, and what would you like it to give back to you?`,
    (s) => `Write about a time you felt real ${s.intention.toLowerCase()}. Where were you, and who was there?`,
    (s) => `If ${s.name.toLowerCase()} could talk, what would it say about the week you’ve had?`,
    (s) => `Why this stone and not the others? What was it about ${s.name.toLowerCase()} that pulled you in?`,
    (s) => `Write one small intention to carry with ${s.name.toLowerCase()} for the rest of today, then a few lines on how you’ll keep it.`,
  ];
  const stoneOf = (cat) => cat && cat.startsWith('stone:') && window.Stones ? Stones.STONES.find((x) => x.id === cat.slice(6)) : null;
  const stoneList = (st) => (window.STONE_PROMPTS && STONE_PROMPTS[st.id]) || STONE_PROMPTS_ANY.map((f) => f(st));
  function pickFrom(cat, chosen) {
    const st = stoneOf(cat);
    const list = chosen ? [chosen] : st ? stoneList(st) : PROMPTS[cat] || PROMPTS[Object.keys(PROMPTS)[0]];
    const seen = Store.get('promptSeen', []);
    let pool = list.filter((t) => !seen.includes(t));
    if (!pool.length) pool = list;
    const cur = (Store.get('prompts', {}))[day];
    if (pool.length > 1 && cur) pool = pool.filter((t) => t !== cur.text);
    const text = pool[Math.floor(Math.random() * pool.length)];
    seen.push(text); Store.set('promptSeen', seen.slice(-240));
    const all = Store.get('prompts', {});
    all[day] = { cat, text }; Store.set('prompts', all);
    resave();
    Sound.chime(2);
    showPrompt(true);
  }
  // today's stone, at the top of the picker, with prompts written for it
  function stoneRow(cur) {
    if (!window.Stones) return '';
    const held = Stones.held();
    if (!held) return `<div class="wr-stones wr-nostone">Choose a stone on the Today page and its prompts will appear here.</div>`;
    return `<div class="wr-stones wr-held" style="--sc:${held.c[1]}">
      <div class="wr-held-stone"><span class="wr-held-pic">${Stones.pic(held.id)}</span><div><div class="eyebrow">Today’s stone</div><div class="nm">${esc(held.name)}</div><div class="bl">${esc(held.intention)}</div></div></div>
      <div class="wr-held-list">${stoneList(held).map((t, n) => `<button class="wr-sp ${cur && cur.text === t ? 'on' : ''}" data-sp="${n}" style="--d:${n * 30}ms">${esc(t)}</button>`).join('')}</div></div>`;
  }
  function showPicker() {
    const box = el.querySelector('#wrPrompt');
    const cur = (Store.get('prompts', {}))[day];
    box.innerHTML = `<div class="wr-intent"><div class="wr-intent-head"><div><div class="eyebrow">Set an intention</div><div class="q">What would you like to write about today?</div></div>
      <div class="wr-xs">${cur ? `<button class="wr-x wr-noint" id="wrNoIntent" title="No intention" aria-label="No intention">${I('trash-2')}</button>` : ''}<button class="wr-x" id="wrPickClose" title="Close">✕</button></div></div>
      ${stoneRow(cur)}
      <div class="wr-intent-grid">${intentions().map((it, n) => `<button class="wr-int ${cur && cur.cat === it.name ? 'on' : ''}" data-cat="${esc(it.name)}" style="--d:${n * 22}ms"><span class="ic">${it.icon}</span><span class="nm">${esc(it.name)}</span><span class="bl">${esc(it.blurb)}</span></button>`).join('')}</div></div>`;
    box.querySelectorAll('[data-cat]').forEach((b) => b.addEventListener('click', () => { if (b.dataset.cat.startsWith('stone:') && window.Sound) { const x = stoneOf(b.dataset.cat); if (x) Sound.stoneTone(x.id, 330); } pickFrom(b.dataset.cat); }));
    box.querySelectorAll('[data-sp]').forEach((b) => b.addEventListener('click', () => {
      const h = Stones.held(); if (!h) return;
      Sound.stoneTone(h.id, 330); pickFrom('stone:' + h.id, stoneList(h)[+b.dataset.sp]);
    }));
    const noInt = box.querySelector('#wrNoIntent');
    if (noInt) noInt.addEventListener('click', () => {
      const a = Store.get('prompts', {}); delete a[day]; Store.set('prompts', a);
      resave(); Sound.soft(); box.innerHTML = ''; setPromptBtn(); el.querySelector('#wrPromptBtn').style.display = '';
      el.querySelector('#wrText').focus();
    });
    box.querySelector('#wrPickClose').addEventListener('click', () => { Sound.tap(); if (cur && !cur.hidden) showPrompt(); else { box.innerHTML = ''; setPromptBtn(); } });
    el.querySelector('#wrPromptBtn').style.display = 'none';
    Sound.tap();
  }
  function showPrompt(fresh) {
    const box = el.querySelector('#wrPrompt');
    const p = (Store.get('prompts', {}))[day];
    el.querySelector('#wrPromptBtn').style.display = '';
    if (!p || p.hidden) { box.innerHTML = ''; setPromptBtn(); return; }
    const st = stoneOf(p.cat);
    const head = st ? `<span class="wr-pstone" style="--sc:${st.c[1]}">${Stones.pic(st.id)}</span> Your stone · ${esc(st.name)}` : `<span class="ic">${iconOf(p.cat)}</span> ${esc(p.cat)}`;
    box.innerHTML = `<div class="wr-prompt ${fresh ? 'fresh' : ''}"><div class="eyebrow">${head}</div><div class="p">${esc(p.text)}</div>
      <div class="row"><button class="wr-pi" id="wrAnother" title="Another prompt" aria-label="Another prompt">${I('refresh-cw')}</button><button class="wr-pi" id="wrHide" title="Hide the prompt" aria-label="Hide the prompt">${I('eye')}</button></div></div>`;
    box.querySelector('#wrAnother').addEventListener('click', () => pickFrom(p.cat));
    box.querySelector('#wrHide').addEventListener('click', () => {
      const a = Store.get('prompts', {}); if (a[day]) { a[day].hidden = true; Store.set('prompts', a); }
      Sound.tap(); box.innerHTML = ''; setPromptBtn(); el.querySelector('#wrText').focus();
    });
    setPromptBtn();
  }

  // Full screen writing: just the words in the middle of the screen. The controls fade in when the mouse moves.
  let zen = false, zenHome = null, zenIdle = null;
  function zenWake() {
    if (!zen) return;
    document.body.classList.add('zen-ui');
    clearTimeout(zenIdle);
    zenIdle = setTimeout(() => document.body.classList.remove('zen-ui'), 2200);
  }
  function zenScroll() {
    const ta = document.querySelector('#wrText');
    if (zen && ta.selectionStart >= ta.value.length - 1) ta.scrollTop = ta.scrollHeight;
  }
  function enterZen() {
    if (zen) return;
    const main = el.querySelector('.wr-main');
    zen = true;
    zenHome = main.parentNode;
    document.body.appendChild(main);
    const rail = el.querySelector('#wrRail'); if (rail) document.body.appendChild(rail);
    document.body.classList.add('zen');
    Sky.pause(true); // nothing moves behind the page while she writes
    // tonight's moon in its full glory on the left, painted once
    const room = (innerWidth - 760) / 2;
    if (window.Moon && Moon.still && room > 200) {
      const css = Math.round(Math.min(innerHeight * 0.66, room - 44, 760));
      const zm = document.createElement('div'); zm.className = 'zen-moon';
      zm.innerHTML = '<canvas></canvas>';
      zm.style.left = Math.max(22, (room - css) / 2 - 10) + 'px';
      document.body.appendChild(zm);
      Moon.still(zm.querySelector('canvas'), css);
    }
    paintZenCount();
    const ta = main.querySelector('#wrText');
    const fs = document.documentElement.requestFullscreen;
    if (fs) document.documentElement.requestFullscreen().catch(() => {});
    setTimeout(() => { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); ta.scrollTop = ta.scrollHeight; }, 120);
    Sound.soft();
    zenWake();
  }
  function exitZen() {
    if (!zen) return;
    zen = false;
    clearTimeout(zenIdle);
    const main = document.querySelector('body > .wr-main');
    document.body.classList.remove('zen', 'zen-ui');
    document.querySelectorAll('.zen-moon').forEach((z) => z.remove());
    Sky.pause(false);
    { const t = document.querySelector('#wrText'); if (t) { paintedN = count(t.value); paintCount(paintedN, false); } }
    if (main && zenHome) zenHome.insertBefore(main, zenHome.firstChild);
    const rail = document.querySelector('body > .wr-rail'); if (rail && zenHome) zenHome.insertBefore(rail, zenHome.firstChild);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    const ta = main && main.querySelector('#wrText');
    if (ta) { ta.scrollTop = ta.scrollHeight; ta.focus(); }
  }
  function paintZenCount() {
    const ta = document.querySelector('#wrText'), z = document.querySelector('#zenCount');
    if (!ta || !z) return;
    const n = count(ta.value);
    z.innerHTML = n >= GOAL ? `${n} words <span>· full moon ✦</span>` : `${n} <span>/ ${GOAL} words</span>`;
  }
  document.addEventListener('mousemove', zenWake);
  document.addEventListener('keydown', (e) => {
    if (!zen) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); exitZen(); return; }
    clearTimeout(zenIdle); document.body.classList.remove('zen-ui');
  }, true);
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && zen) exitZen(); });

  // ---------- Burn a page ----------
  // Works for any saved day: today's page, or one she reopens from the calendar or "Your pages".
  let burning = false;
  // After a burn the blank page comes back slowly, like light moving across it from left to right (about 8 s).
  // If she starts typing before it has finished, it simply hurries to finish so her words are never hidden.
  function revealPage(ta) {
    const M = 'linear-gradient(90deg, #000 0%, #000 42%, transparent 58%, transparent 100%)';
    Object.assign(ta.style, { webkitMaskImage: M, webkitMaskSize: '260% 100%', webkitMaskRepeat: 'no-repeat', webkitMaskPosition: '100% 0' });
    ta.style.visibility = '';
    ta.focus();
    document.body.classList.remove('burn-focus');
    const an = ta.animate([{ webkitMaskPosition: '100% 0', opacity: 0.2 }, { webkitMaskPosition: '0% 0', opacity: 1 }], { duration: 8000, easing: 'cubic-bezier(.35,.1,.3,1)', fill: 'forwards' });
    const hurry = () => {
      off();
      const left = (an.effect.getComputedTiming().duration || 8000) - (an.currentTime || 0);
      if (left > 700) an.updatePlaybackRate(left / 700);
    };
    const off = () => { ta.removeEventListener('keydown', hurry); ta.removeEventListener('input', hurry); };
    ta.addEventListener('keydown', hurry); ta.addEventListener('input', hurry);
    an.onfinish = () => { off(); an.cancel(); ['webkitMaskImage', 'webkitMaskSize', 'webkitMaskRepeat', 'webkitMaskPosition'].forEach((k) => { ta.style[k] = ''; }); };
  }
  function askBurn() {
    if (burning) return;
    const ta = document.querySelector('#wrText');
    if (!ta.value.trim()) { B.toast('There’s nothing on this page to burn yet'); Sound.soft(); return; }
    const date = dateOf(day), full = isFullMoon(date);
    const when = date === Dates.today() ? 'this page' : `your page from ${Dates.nice(date, { month: 'long', day: 'numeric' })}`;
    const box = B.modal(`<div class="big-ico burn-ico">${I('flame')}</div><h2>${full ? 'Release it to the full moon?' : `Burn ${esc(when)}?`}</h2>
      <p>The words will burn away and the page will be deleted for good. Rituals won’t keep a copy anywhere, and it can’t be brought back.</p>
      <label class="burn-lbl" for="burnWhy">I’m letting go of</label>
      <input class="burn-in" id="burnWhy" maxlength="120" placeholder="…" autocomplete="off">
      <button class="burn-nowords" id="burnNoWords">There’s no words</button>
      <div class="actions"><button class="btn ghost" data-close>Keep it</button><button class="btn burn-go" id="burnGo">${I('flame')} Yes, burn it</button></div>`);
    const inp = box.querySelector('#burnWhy');
    setTimeout(() => inp.focus(), 250);
    let nowords = false;
    const go = () => { if (burning) return; burning = true; const why = nowords ? '\u0000' : inp.value.trim(); B.closeModal(); if (document.activeElement) document.activeElement.blur(); setTimeout(() => burn(why), 350); };
    box.querySelector('#burnGo').addEventListener('click', go);
    box.querySelector('#burnNoWords').addEventListener('click', () => { inp.value = ''; nowords = true; go(); });
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  }

  // A little value noise, so the flame front is ragged like real paper.
  function noise2(seed) {
    const R = (x, y) => { const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453; return n - Math.floor(n); };
    const sm = (t) => t * t * (3 - 2 * t);
    const v = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), xf = sm(x - xi), yf = sm(y - yi);
      const a = R(xi, yi), b = R(xi + 1, yi), c = R(xi, yi + 1), d = R(xi + 1, yi + 1);
      return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf; };
    return (x, y) => v(x, y) * 0.6 + v(x * 2.3, y * 2.3) * 0.28 + v(x * 5.1, y * 5.1) * 0.12;
  }
  // Lays the text out on a canvas the same way the textarea shows it.
  function paintText(cx, ta, w, h, ink) {
    const cs = getComputedStyle(ta);
    const pl = parseFloat(cs.paddingLeft), pr = parseFloat(cs.paddingRight), pt = parseFloat(cs.paddingTop);
    const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.6;
    cx.font = cs.font; cx.fillStyle = ink || cs.color; cx.textBaseline = 'top';
    const maxW = w - pl - pr;
    let y = pt - ta.scrollTop + (lh - parseFloat(cs.fontSize)) / 2;
    for (const para of ta.value.split('\n')) {
      let line = '';
      for (const word of para.split(/(\s+)/)) {
        if (cx.measureText(line + word).width > maxW && line.trim()) { cx.fillText(line, pl, y); y += lh; line = word.trimStart(); }
        else line += word;
      }
      cx.fillText(line, pl, y); y += lh;
      if (y > h + lh) break;
    }
  }
  // A real sheet of paper, drawn once: warm cream, soft mottling, grain, a few fibres, a deckled edge,
  // aged edges, and her words in dark ink where they sat on the screen.
  function makePaper(ta, W, H, dpr) {
    const c = document.createElement('canvas'); c.width = W * dpr; c.height = H * dpr;
    const g = c.getContext('2d'); g.scale(dpr, dpr);
    const m = 8, pw = W - m * 2, ph = H - m * 2, n = noise2(Math.random() * 50);
    const outline = () => {
      g.beginPath();
      const e = (a, b) => (n(a, b) - 0.5) * 3.2;
      let first = true; const to = (x, y) => { if (first) { g.moveTo(x, y); first = false; } else g.lineTo(x, y); };
      for (let x = 0; x <= pw; x += 5) to(m + x, m + e(x / 30, 0.5));
      for (let y = 0; y <= ph; y += 5) to(m + pw + e(7.5, y / 30), m + y);
      for (let x = pw; x >= 0; x -= 5) to(m + x, m + ph + e(x / 30, 11.5));
      for (let y = ph; y >= 0; y -= 5) to(m + e(17.5, y / 30), m + y);
      g.closePath();
    };
    outline();
    g.save(); g.shadowColor = 'rgba(0,0,0,0.5)'; g.shadowBlur = 26; g.shadowOffsetY = 12;
    const base = g.createLinearGradient(0, m, 0, m + ph); base.addColorStop(0, '#f7f0e1'); base.addColorStop(1, '#ebdec6');
    g.fillStyle = base; g.fill(); g.restore();
    g.save(); outline(); g.clip();
    // soft mottling, painted small and stretched so it stays smooth
    const lw = Math.max(2, Math.ceil(pw / 10)), lh = Math.max(2, Math.ceil(ph / 10));
    const lc = document.createElement('canvas'); lc.width = lw; lc.height = lh;
    const lx = lc.getContext('2d'), ld = lx.createImageData(lw, lh);
    for (let y = 0; y < lh; y++) for (let x = 0; x < lw; x++) {
      const v = n(x / 7 + 3, y / 7 + 3), o = (y * lw + x) * 4;
      ld.data[o] = 150; ld.data[o + 1] = 112; ld.data[o + 2] = 60; ld.data[o + 3] = Math.max(0, Math.min(255, (v - 0.35) * 90));
    }
    lx.putImageData(ld, 0, 0); g.imageSmoothingEnabled = true; g.drawImage(lc, m, m, pw, ph);
    // fine grain
    const t = document.createElement('canvas'); t.width = t.height = 128;
    const tx = t.getContext('2d'), td = tx.createImageData(128, 128);
    for (let i = 0; i < td.data.length; i += 4) { const d = Math.random() < 0.5; td.data[i] = d ? 90 : 255; td.data[i + 1] = d ? 70 : 255; td.data[i + 2] = d ? 40 : 250; td.data[i + 3] = Math.random() * 18; }
    tx.putImageData(td, 0, 0); g.fillStyle = g.createPattern(t, 'repeat'); g.fillRect(m, m, pw, ph);
    // fibres
    g.lineWidth = 0.6;
    for (let i = 0, k = (pw * ph) / 1800; i < k; i++) {
      const x = m + Math.random() * pw, y = m + Math.random() * ph, a = Math.random() * Math.PI, l = 5 + Math.random() * 14;
      g.strokeStyle = Math.random() < 0.6 ? `rgba(150,115,70,${0.06 + Math.random() * 0.08})` : `rgba(255,255,248,${0.2 + Math.random() * 0.2})`;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l / 2 + (Math.random() - 0.5) * 4, y + Math.sin(a) * l / 2 + (Math.random() - 0.5) * 4, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
    // aged, slightly darker edges and a soft light from the top left
    const vg = g.createRadialGradient(W * 0.42, H * 0.35, Math.min(pw, ph) * 0.3, W / 2, H / 2, Math.hypot(pw, ph) * 0.62);
    vg.addColorStop(0, 'rgba(120,80,30,0)'); vg.addColorStop(1, 'rgba(120,78,28,0.26)'); g.fillStyle = vg; g.fillRect(m, m, pw, ph);
    const sh = g.createLinearGradient(m, m, m + pw, m + ph); sh.addColorStop(0, 'rgba(255,255,255,0.18)'); sh.addColorStop(0.5, 'rgba(255,255,255,0)'); g.fillStyle = sh; g.fillRect(m, m, pw, ph);
    // the words, in ink that has soaked in a little
    g.globalAlpha = 0.9; g.shadowColor = 'rgba(50,35,20,0.45)'; g.shadowBlur = 0.8;
    g.save(); g.translate(22, 14); paintText(g, ta, W - 44, H - 28, '#2a221c'); g.restore();
    g.restore();
    return c;
  }
  // The page on screen turns into that sheet: a warm light sweeps out from the middle, the glass
  // gives way to paper and the words darken to ink, while the sheet settles as if laid on a table.
  function becomePaper(cv, glass, paper, W, H, dpr) {
    const cx = cv.getContext('2d');
    const C = 5, cw = Math.ceil(W / C), ch = Math.ceil(H / C), n = noise2(Math.random() * 100);
    const ox = W * 0.5, oy = H * 0.42, far = Math.hypot(Math.max(ox, W - ox), Math.max(oy, H - oy));
    const thr = new Float32Array(cw * ch);
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) thr[y * cw + x] = (Math.hypot(x * C - ox, (y * C - oy) * 1.15) / far) * 0.8 + n(x * C / 90, y * C / 90) * 0.22;
    const mask = document.createElement('canvas'); mask.width = cw; mask.height = ch;
    const mx = mask.getContext('2d'), md = mx.createImageData(cw, ch);
    const shine = document.createElement('canvas'); shine.width = cw; shine.height = ch;
    const sx = shine.getContext('2d'), sd = sx.createImageData(cw, ch);
    const tmp = document.createElement('canvas'); tmp.width = cv.width; tmp.height = cv.height;
    const tx = tmp.getContext('2d');
    cv.animate([
      { transform: 'perspective(1400px) rotateX(0deg) scale(1)', offset: 0 },
      { transform: 'perspective(1400px) rotateX(7deg) translateY(-6px) scale(0.985)', offset: 0.45 },
      { transform: 'perspective(1400px) rotateX(0deg) rotate(-0.6deg) scale(0.99)', offset: 1 },
    ], { duration: 1700, easing: 'cubic-bezier(.3,.7,.2,1)', fill: 'forwards' });
    const T = 1500, t0 = performance.now();
    return new Promise((res) => {
      const step = (now) => {
        const k = Math.min(1, (now - t0) / T), t = -0.06 + 1.2 * (k * k * (3 - 2 * k));
        for (let i = 0; i < thr.length; i++) {
          const d = thr[i] - t, o = i * 4;
          md.data[o + 3] = d <= 0 ? 255 : d >= 0.04 ? 0 : Math.round((1 - d / 0.04) * 255);
          const s = d > -0.05 && d < 0.06 ? 1 - Math.abs(d - 0.005) / 0.055 : 0;
          sd.data[o] = 255; sd.data[o + 1] = 214; sd.data[o + 2] = 160; sd.data[o + 3] = Math.max(0, s) * s * 95;
        }
        mx.putImageData(md, 0, 0); sx.putImageData(sd, 0, 0);
        tx.globalCompositeOperation = 'copy'; tx.drawImage(paper, 0, 0);
        tx.globalCompositeOperation = 'destination-in'; tx.imageSmoothingEnabled = true; tx.drawImage(mask, 0, 0, tmp.width, tmp.height);
        cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, cv.width, cv.height);
        cx.globalAlpha = Math.max(0, 1 - k * 1.3); cx.drawImage(glass, 0, 0); cx.globalAlpha = 1;
        cx.drawImage(tmp, 0, 0);
        cx.globalCompositeOperation = 'lighter'; cx.imageSmoothingEnabled = true; cx.drawImage(shine, 0, 0, cv.width, cv.height);
        cx.globalCompositeOperation = 'source-over';
        if (k < 1) requestAnimationFrame(step); else res();
      };
      requestAnimationFrame(step);
    });
  }
  async function burn(why) {
    const ta = document.querySelector('#wrText');
    const main = document.querySelector('.wr-main');
    clearTimeout(saveTimer); saveTimer = null;
    document.body.classList.add('burn-focus');
    const r = ta.getBoundingClientRect();
    let intent = null;
    const noWords = why === '\u0000';
    if (noWords) why = '';
    if (why) {
      intent = document.createElement('div'); intent.className = 'burn-intent';
      intent.innerHTML = `<div class="k">I’m letting go of</div><div class="v">${esc(why)}</div>`;
      Object.assign(intent.style, { left: r.left + 'px', width: r.width + 'px', top: Math.max(14, r.top - 92) + 'px' });
      document.body.appendChild(intent); requestAnimationFrame(() => requestAnimationFrame(() => intent.classList.add('show')));
    }
    const W = Math.round(r.width), H = Math.round(r.height), dpr = Math.min(2, devicePixelRatio || 1);
    // the page: its words on a faint sheet of paper
    const src = document.createElement('canvas'); src.width = W * dpr; src.height = H * dpr;
    const sx = src.getContext('2d'); sx.scale(dpr, dpr);
    const sheet = sx.createLinearGradient(0, 0, 0, H);
    sheet.addColorStop(0, 'rgba(255,246,230,0.035)'); sheet.addColorStop(1, 'rgba(255,240,220,0.06)');
    sx.fillStyle = sheet; sx.fillRect(0, 0, W, H);
    paintText(sx, ta, W, H);
    const glassSrc = src;
    const paper = makePaper(ta, W, H, dpr);
    // the GPU page: set up now, so turning to paper and burning are both smooth
    const pre = window.BurnGL ? BurnGL.prepare({ rect: r, paper, glass: glassSrc, dpr }) : null;
    const cv = document.createElement('canvas');
    cv.className = 'burn-canvas'; cv.width = W * dpr; cv.height = H * dpr;
    Object.assign(cv.style, { left: r.left + 'px', top: r.top + 'px', width: W + 'px', height: H + 'px' });
    const cx = cv.getContext('2d');
    if (!pre) { document.body.appendChild(cv); cx.drawImage(src, 0, 0); }
    ta.style.visibility = 'hidden';
    const glow = document.createElement('div'); glow.className = 'burn-light'; main.appendChild(glow);
    // delete straight away, so nothing is left even if the app is closed mid-burn
    const burned = day;
    await io.burn(burned);
    ta.value = ''; lastText = ''; delete counts[burned];
    // first it becomes a real sheet of paper, then it burns
    Sound.paperMagic();
    if (pre) await pre.paperIn(1500); else await becomePaper(cv, glassSrc, paper, W, H, dpr);
    await new Promise((r2) => setTimeout(r2, 350));
    const srcPaper = paper;
    const alive = () => document.body.contains(main);
    // the lighter: she opens it, strikes it until it catches, and it lights the page where the flame touches
    let ignite = null, lighter = null;
    if (window.Lighter) {
      lighter = Lighter.run({ rect: r, alive });
      ignite = await lighter.touch();
      if (!alive()) { lighter.dispose(); cv.remove(); if (pre) pre.dispose(); glow.remove(); if (intent) intent.remove(); burning = false; document.body.classList.remove('burn-focus'); return; }
      setTimeout(() => lighter.away(), 1100);
    }
    const stopFire = Sound.fire(30000);
    const ash = window.BurnGL ? BurnGL.ashField() : null;
    const gl = pre ? pre.start({ light: glow, alive, ignite, ash }) : null;
    if (gl) {
      cv.remove();
      const ok = await gl.done;
      gl.canvas.classList.add('gone'); glow.remove();
      setTimeout(() => gl.dispose(), 900);
      if (!ok) { if (stopFire) stopFire(); if (ash) ash.dispose(); if (intent) intent.remove(); burning = false; document.body.classList.remove('burn-focus'); return; }
    } else {

      // Each little cell of the page catches fire at its own moment: nearer the spark first, with ragged noise.
      const C = 4, cw = Math.ceil(W / C), ch = Math.ceil(H / C);
      const n = noise2(Math.random() * 100);
      const ix = W * (0.3 + Math.random() * 0.4), iy = H * 0.98;
      const far = Math.max(Math.hypot(ix, iy), Math.hypot(W - ix, iy));
      const thr = new Float32Array(cw * ch);
      for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
        const px = x * C, py = y * C;
        thr[y * cw + x] = (Math.hypot((px - ix) * 0.8, py - iy) / far) * 0.78 + n(px / 70, py / 70) * 0.3;
      }
      const mask = document.createElement('canvas'); mask.width = cw; mask.height = ch;
      const mx = mask.getContext('2d'), md = mx.createImageData(cw, ch);
      const fire = document.createElement('canvas'); fire.width = cw; fire.height = ch;
      const fx = fire.getContext('2d'), fd = fx.createImageData(cw, ch);
      fire.className = 'burn-glow';
      Object.assign(fire.style, { left: r.left + 'px', top: r.top + 'px', width: W + 'px', height: H + 'px' });
      document.body.appendChild(fire);
      const T = 26000, t0 = performance.now(), EDGE = 0.03, CHAR = 0.1;
      const sparks = []; let lastNow = t0;
      await new Promise((res) => {
        const step = (now) => {
          const k = Math.min(1, (now - t0) / T);
          const t = -0.05 + 1.25 * (k * k * (3 - 2 * k) * 0.55 + k * 0.45); // slow catch, then it takes hold
          const dt = Math.min(3, (now - lastNow) / 16.7); lastNow = now; // move by time, not by frame count
          const edgeCells = [];
          for (let i = 0; i < thr.length; i++) {
            const d = thr[i] - t, o = i * 4;
            // what is left of the paper
            md.data[o + 3] = d <= 0 ? 0 : d >= 0.02 ? 255 : Math.round(d / 0.02 * 255); // soft, so the edge scales up smooth
            // charring and the glowing edge just ahead of it
            if (d < 0) { fd.data[o + 3] = 0; }
            else if (d < EDGE) {
              const g = 1 - d / EDGE;
              fd.data[o] = 255; fd.data[o + 1] = 150 + 90 * g; fd.data[o + 2] = 60 + 80 * g; fd.data[o + 3] = 255;
              if (Math.random() < 0.012) edgeCells.push(i);
            } else if (d < CHAR) {
              const c = 1 - (d - EDGE) / (CHAR - EDGE);
              fd.data[o] = 46; fd.data[o + 1] = 22; fd.data[o + 2] = 12; fd.data[o + 3] = Math.round(190 * c);
            } else if (d < CHAR + 0.08) {
              const c = 1 - (d - CHAR) / 0.08; // a warm scorch creeping ahead
              fd.data[o] = 120; fd.data[o + 1] = 60; fd.data[o + 2] = 20; fd.data[o + 3] = Math.round(70 * c);
            } else fd.data[o + 3] = 0;
          }
          mx.putImageData(md, 0, 0); fx.putImageData(fd, 0, 0);
          cx.setTransform(1, 0, 0, 1, 0, 0);
          cx.clearRect(0, 0, cv.width, cv.height);
          cx.globalCompositeOperation = 'source-over'; cx.drawImage(srcPaper, 0, 0);
          cx.imageSmoothingEnabled = true;
          cx.globalCompositeOperation = 'destination-in'; cx.drawImage(mask, 0, 0, cv.width, cv.height);
          cx.globalCompositeOperation = 'source-atop'; cx.drawImage(fire, 0, 0, cv.width, cv.height);
          cx.globalCompositeOperation = 'source-over';
          // embers lift off the edge; flakes of ash drift up and turn
          for (const i of edgeCells.slice(0, Math.ceil(6 * dt))) {
            const ash = Math.random() < 0.35;
            sparks.push({ x: (i % cw) * C, y: Math.floor(i / cw) * C, vx: (Math.random() - 0.5) * 0.8, vy: -(0.6 + Math.random() * 1.6), life: 1, ash, r: ash ? 2 + Math.random() * 3 : 1 + Math.random() * 1.4, a: Math.random() * 6 });
          }
          cx.setTransform(dpr, 0, 0, dpr, 0, 0);
          for (let i = sparks.length - 1; i >= 0; i--) {
            const p = sparks[i];
            p.x += (p.vx + Math.sin(now / 300 + p.a) * 0.4) * dt; p.y += p.vy * dt; p.vy *= Math.pow(0.995, dt); p.life -= (p.ash ? 0.012 : 0.02) * dt; p.a += 0.08 * dt;
            if (p.life <= 0 || p.y < -20) { sparks.splice(i, 1); continue; }
            if (p.ash) {
              cx.save(); cx.translate(p.x, p.y); cx.rotate(p.a); cx.globalAlpha = p.life * 0.7;
              cx.fillStyle = '#2b2522'; cx.fillRect(-p.r, -p.r * 0.6, p.r * 2, p.r * 1.2);
              cx.fillStyle = 'rgba(255,140,60,0.6)'; cx.fillRect(-p.r, p.r * 0.4, p.r * 2, 0.8); cx.restore();
            } else {
              cx.globalAlpha = p.life; cx.fillStyle = '#ffd08a'; cx.shadowColor = 'rgba(255,140,50,0.9)'; cx.shadowBlur = 8;
              cx.beginPath(); cx.arc(p.x, p.y, p.r, 0, 6.283); cx.fill(); cx.shadowBlur = 0;
            }
          }
          cx.globalAlpha = 1;
          glow.style.opacity = Math.min(1, k * 3) * (1 - Math.max(0, k - 0.8) * 5) * (0.75 + Math.random() * 0.25);
          const kk = (now - t0) / T; // unclamped: lets the last embers drift, but never longer than ~1.5 s
          if (kk < 1 || (sparks.length && kk < 1.35)) requestAnimationFrame(step); else res();
        };
        requestAnimationFrame(step);
      });
      cv.classList.add('gone'); fire.classList.add('gone'); glow.remove();
      setTimeout(() => { cv.remove(); fire.remove(); }, 900);
    }
    if (ash) ash.scatter(r, 40);
    const after = document.createElement('div');
    after.className = 'burn-after';
    Object.assign(after.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    after.innerHTML = `<div class="t"><span class="burn-wisp"></span>Released.</div>`;
    document.body.appendChild(after);
    Sound.bowl(196);
    setTimeout(() => { after.classList.add('out'); if (intent) intent.classList.remove('show'); }, 4200);
    // the ash stays in the air for her to play with; she brings the page back when she is ready
    const again = document.createElement('button');
    again.className = 'btn ghost burn-again'; again.textContent = 'Begin again';
    Object.assign(again.style, { left: (r.left + r.width / 2) + 'px', top: Math.min(innerHeight - 70, r.bottom - 30) + 'px' });
    document.body.appendChild(again);
    setTimeout(() => again.classList.add('show'), 2600);
    let resumed = false;
    const resume = (e) => {
      if (resumed) return; resumed = true;
      if (e && e.type === 'keydown' && (e.metaKey || e.ctrlKey || e.key === 'Escape' || e.key === 'Tab')) { resumed = false; return; }
      removeEventListener('keydown', resume, true);
      again.classList.remove('show'); setTimeout(() => again.remove(), 900);
      after.remove(); if (intent) setTimeout(() => intent.remove(), 1200);
      if (ash) ash.fadeOut();
      burning = false; revealPage(ta);
    };
    again.addEventListener('click', () => resume());
    setTimeout(() => { if (!resumed) addEventListener('keydown', resume, true); }, 1200);
    paintCount(0, false); paintCal();
    { const sv = document.querySelector('#wrSaved'); sv.textContent = 'Page burned. Nothing was kept.'; sv.classList.add('show'); }
  }

  // ---------- Your pages: every saved day, to reread or burn ----------
  async function openPages() {
    await flush();
    counts = await io.list();
    const days = Object.keys(counts).filter((k) => counts[k] > 0).sort((a, b) => (dateOf(a) === dateOf(b) ? noteNo(b) - noteNo(a) : a < b ? 1 : -1));
    const firstLine = async (k) => { const t = (await io.read(k)).trim().replace(/\s+/g, ' '); return t.length > 90 ? t.slice(0, 90) + '…' : t; };
    const rows = await Promise.all(days.map(async (k) => `<div class="pg-row ${k === day ? 'cur' : ''}" data-k="${k}">
        <div class="pg-d"><b>${esc(Dates.nice(dateOf(k), { month: 'short', day: 'numeric' }))}</b><span>${esc(Dates.nice(dateOf(k), { weekday: 'short' }))}${noteNo(k) > 1 ? ' · Note ' + noteNo(k) : ''}</span></div>
        <div class="pg-t"><p>${esc(await firstLine(k))}</p><span>${counts[k]} words${isFullMoon(dateOf(k)) ? ' · full moon' : ''}</span></div>
        <button class="btn ghost small pg-open">Open</button><button class="pg-burn" title="Burn this page">${I('flame')}</button></div>`));
    const box = B.modal(`<div class="pg-wrap"><h2>Your pages</h2><p class="pg-sub">${days.length ? 'Every page you’ve kept. Open one to reread it, or burn it to let it go.' : 'Nothing saved yet. Your pages will gather here.'}</p>
      <div class="pg-list">${rows.join('')}</div><div class="actions"><button class="btn ghost" data-close>Close</button></div></div>`);
    box.querySelectorAll('.pg-row').forEach((row) => {
      const k = row.dataset.k;
      const open = async () => { B.closeModal(); day = k; month = k.slice(0, 7); Sound.tap(); await render(); };
      row.querySelector('.pg-open').addEventListener('click', open);
      row.querySelector('.pg-burn').addEventListener('click', async () => { await open(); setTimeout(askBurn, 450); });
    });
  }

  // ---------- Writing timer (hidden until she taps the icon) ----------
  const Timer = { end: 0, total: 0, left: 0, paused: false, show: false, menu: false, iv: null };
  const fmtT = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  function timerLeft() { return Timer.paused ? Timer.left : Math.max(0, Timer.end - Date.now()); }
  function startTimer(min) {
    Timer.total = min * 60000; Timer.end = Date.now() + Timer.total; Timer.paused = false; Timer.menu = false; Timer.show = false;
    clearInterval(Timer.iv); Timer.iv = setInterval(tickTimer, 500);
    Sound.chime(1); B.toast(`${min} minute timer set. Tap the timer icon to peek.`);
    paintTimer();
  }
  function stopTimer() { clearInterval(Timer.iv); Timer.iv = null; Timer.total = 0; Timer.menu = false; Timer.show = false; paintTimer(); }
  function tickTimer() {
    if (!Timer.total) return;
    if (!Timer.paused && timerLeft() <= 0) { const m = Math.round(Timer.total / 60000); stopTimer(); timerDone(m); return; }
    paintTimerFace();
  }
  // The end of a timer eases in: the sound fades up, the card drifts in slowly, focus music dips and comes back.
  // Timer sound: sounds/timer-buildup.mp3 plays once (fading up), then sounds/timer-loop.mp3 repeats
  // until she answers the card. Without the files, a soft built-in chime stands in.
  const Alarm = { ac: null, nodes: [], els: [], iv: null, on: false };
  function loadBuffer(ac, url) {
    return new Promise((res, rej) => {
      const x = new XMLHttpRequest(); x.open('GET', url); x.responseType = 'arraybuffer';
      x.onload = () => (x.response && x.response.byteLength ? ac.decodeAudioData(x.response, res, rej) : rej());
      x.onerror = rej; x.send();
    });
  }
  async function playDoneSound() {
    stopDoneSound();
    Alarm.on = true;
    try {
      const ac = Alarm.ac || (Alarm.ac = new (window.AudioContext || window.webkitAudioContext)());
      if (ac.state === 'suspended') await ac.resume();
      const [up, loop] = await Promise.all([loadBuffer(ac, 'sounds/timer-buildup.mp3'), loadBuffer(ac, 'sounds/timer-loop.mp3')]);
      if (!Alarm.on) return;
      const g = ac.createGain(); g.connect(ac.destination);
      const t = ac.currentTime + 0.05;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.8, t + Math.min(4, up.duration));
      const s1 = ac.createBufferSource(); s1.buffer = up; s1.connect(g); s1.start(t);
      const s2 = ac.createBufferSource(); s2.buffer = loop; s2.loop = true; s2.connect(g); s2.start(t + up.duration);
      Alarm.nodes = [s1, s2, g];
    } catch (e) {
      // no sound files yet: a gentle music-box phrase, repeated softly every so often
      Sound.jingle();
      Alarm.iv = setInterval(() => { if (Alarm.on) Sound.jingle(); }, 9000);
    }
  }
  function stopDoneSound() {
    Alarm.on = false;
    clearInterval(Alarm.iv); Alarm.iv = null;
    const [s1, s2, g] = Alarm.nodes;
    if (g && Alarm.ac) {
      const t = Alarm.ac.currentTime;
      g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
      setTimeout(() => { try { s1.stop(); s2.stop(); } catch {} }, 1400);
    }
    Alarm.nodes = [];
  }
  function timerDone(mins) {
    if (Music.playing) Music.duck(0.3, 9000);
    playDoneSound();
    document.querySelectorAll('.timer-done').forEach((x) => x.remove());
    const card = document.createElement('div');
    card.className = 'timer-done';
    card.innerHTML = `<div class="td-ico">${I('moon-star')}</div>
      <div class="td-body"><div class="td-t">Your ${mins} minute${mins === 1 ? '' : 's'} ${mins === 1 ? 'is' : 'are'} up</div>
      <div class="td-s">Lovely work. If the words are still flowing, keep going. Would you like another timer?</div>
      <div class="td-opts">${[5, 10, 15, 25].map((m) => `<button data-min="${m}">${m} min</button>`).join('')}
        <span class="td-custom"><input type="number" min="1" max="180" placeholder="Custom" id="tdCustom"><button id="tdGo" title="Start">${I('play')}</button></span>
        <button class="td-free" data-free>No time limit</button></div></div>
      <button class="td-x" title="Close">${I('x')}</button>`;
    (document.querySelector('body > .wr-main') ? document.body : document.querySelector('#view-writing') || document.body).appendChild(card);
    const wm = document.querySelector('.wr-main');
    if (wm) { const r = wm.getBoundingClientRect(); card.style.left = r.left + r.width / 2 + 'px'; card.style.width = Math.min(580, r.width - 40) + 'px'; card.style.bottom = Math.max(30, innerHeight - r.bottom + 76) + 'px'; }
    requestAnimationFrame(() => requestAnimationFrame(() => card.classList.add('in')));
    const close = () => { stopDoneSound(); card.classList.remove('in'); card.classList.add('out'); setTimeout(() => card.remove(), 1200); const ta = document.querySelector('#wrText'); if (ta) ta.focus(); };
    card.querySelectorAll('[data-min]').forEach((b) => b.addEventListener('click', () => { close(); startTimer(+b.dataset.min); }));
    const custom = () => { const v = Math.round(+card.querySelector('#tdCustom').value); if (v >= 1 && v <= 180) { close(); startTimer(v); } else B.toast('Pick between 1 and 180 minutes'); };
    card.querySelector('#tdGo').addEventListener('click', custom);
    card.querySelector('#tdCustom').addEventListener('keydown', (e) => { if (e.key === 'Enter') custom(); });
    card.querySelector('[data-free]').addEventListener('click', () => { close(); B.toast('No timer. Write for as long as you like.'); });
    card.querySelector('.td-x').addEventListener('click', close);
  }
  function paintTimerFace() {
    const box = document.querySelector('#wrTimer'); if (!box || !Timer.total) return;
    const k = 1 - timerLeft() / Timer.total;
    const ring = box.querySelector('.ring'); if (ring) ring.style.setProperty('--k', k.toFixed(4));
    const t = box.querySelector('.left'); if (t) t.textContent = fmtT(timerLeft()) + ' left';
  }
  function paintTimer() {
    const box = document.querySelector('#wrTimer'); if (!box) return;
    const on = !!Timer.total;
    box.className = 'wr-timer' + (on ? ' on' : '') + (Timer.paused ? ' paused' : '');
    box.innerHTML = `<button class="wr-rb wr-tbtn" id="wrTBtn" title="${on ? 'Show or hide the time left' : 'Set a writing timer'}"><span class="ring"></span>${I('timer')}</button>
      ${Timer.menu ? `<div class="wr-tmenu"><div class="wr-tm-h">Write for…</div><div class="wr-tm-row">${[5, 10, 15, 20, 25, 45].map((m) => `<button data-min="${m}">${m}<small>min</small></button>`).join('')}</div>
        <div class="wr-tm-row2"><span class="wr-tm-c"><input type="number" min="1" max="180" placeholder="Custom" id="wrTCustom"><small>min</small><button id="wrTCGo" title="Start">${I('play')}</button></span><button class="wr-tm-free" id="wrTFree">No time limit</button></div></div>` : ''}
      ${on && Timer.show ? `<div class="wr-tchip"><span class="left"></span><button class="wr-tsm" id="wrTPause" title="${Timer.paused ? 'Keep going' : 'Pause'}">${I(Timer.paused ? 'play' : 'pause')}</button><button class="wr-tsm" id="wrTStop" title="Stop the timer">${I('square')}</button></div>` : ''}`;
    box.querySelector('#wrTBtn').addEventListener('click', () => {
      if (on) Timer.show = !Timer.show; else Timer.menu = !Timer.menu;
      Sound.tap(); paintTimer();
    });
    box.querySelectorAll('[data-min]').forEach((b) => b.addEventListener('click', () => startTimer(+b.dataset.min)));
    const cGo = () => { const v = Math.round(+box.querySelector('#wrTCustom').value); if (v >= 1 && v <= 180) startTimer(v); else B.toast('Pick between 1 and 180 minutes'); };
    const cb = box.querySelector('#wrTCGo'); if (cb) { cb.addEventListener('click', cGo); box.querySelector('#wrTCustom').addEventListener('keydown', (e) => { if (e.key === 'Enter') cGo(); }); }
    const fr = box.querySelector('#wrTFree'); if (fr) fr.addEventListener('click', () => { Timer.menu = false; paintTimer(); B.toast('No timer. Write for as long as you like.'); });
    const pz = box.querySelector('#wrTPause');
    if (pz) pz.addEventListener('click', () => {
      if (Timer.paused) { Timer.end = Date.now() + Timer.left; Timer.paused = false; } else { Timer.left = timerLeft(); Timer.paused = true; }
      paintTimer();
    });
    const st = box.querySelector('#wrTStop'); if (st) st.addEventListener('click', () => { stopTimer(); Sound.soft(); });
    paintTimerFace();
  }
  document.addEventListener('click', (e) => { if (Timer.menu && e.target.isConnected && !e.target.closest('#wrTimer')) { Timer.menu = false; paintTimer(); } });

  let mixOpen = false;
  function paintMusic() {
    const box = document.querySelector('#wrMusic');
    if (!box) return;
    const on = Music.playing;
    const now = [Tracks.list.find((t) => t.file === Tracks.cur && Tracks.playing), Freqs.list.find((t) => t.file === Freqs.cur && Freqs.playing)].filter(Boolean).map((t) => t.title);
    const layer = (L, name, id, empty) => `<div class="mx-sec"><div class="mx-h"><span>${name}</span>
        ${L.list.length ? `<input type="range" class="wr-vol" data-vol="${id}" min="0" max="1" step="0.01" value="${L.vol}" title="Volume">` : ''}</div>
      ${L.list.length ? `<div class="mx-list"><button class="mx-opt ${!L.playing ? 'on' : ''}" data-pick="${id}" data-file="">Off</button>${L.list.map((t) => `<button class="mx-opt ${L.playing && L.cur === t.file ? 'on' : ''}" data-pick="${id}" data-file="${esc(t.file)}" title="${esc(t.note || t.title)}">${esc(t.title)}</button>`).join('')}</div>` : `<div class="mx-empty">${empty}</div>`}</div>`;
    box.className = 'wr-music' + (on ? ' on' : '');
    box.innerHTML = `<button class="wr-rb ${on ? 'on' : ''}" id="wrMusicBtn" title="${on && now.length ? 'Playing: ' + esc(now.join(' + ')) : 'Focus music and frequencies'}">${I('music')}</button>
      ${mixOpen ? `<div class="wr-mix">${layer(Tracks, 'Writing music', 't', 'Songs are on their way in a little update.')}${layer(Freqs, 'Frequencies', 'f', 'Frequencies are on their way in a little update.')}</div>` : ''}`;
    box.querySelector('#wrMusicBtn').addEventListener('click', () => { mixOpen = !mixOpen; Sound.tap(); paintMusic(); });
    box.querySelectorAll('[data-pick]').forEach((b) => b.addEventListener('click', () => {
      const L = b.dataset.pick === 't' ? Tracks : Freqs;
      L.pick(b.dataset.file || null);
      Store.set('focusMusic', Music.playing);
      setTimeout(paintMusic, 50);
    }));
    box.querySelectorAll('[data-vol]').forEach((v) => v.addEventListener('input', () => (v.dataset.vol === 't' ? Tracks : Freqs).setVol(+v.value)));
  }
  document.addEventListener('click', (e) => { if (mixOpen && e.target.isConnected && !e.target.closest('#wrMusic')) { mixOpen = false; paintMusic(); } });

  // Typing must feel instant, so the counters repaint at most once a frame, and the
  // sidebar (hidden in full screen) waits until she leaves full screen.
  let paintQueued = false, paintedN = -1;
  function queuePaint() {
    if (paintQueued) return;
    paintQueued = true;
    requestAnimationFrame(() => {
      paintQueued = false;
      const ta = document.querySelector('#wrText'); if (!ta) return;
      if (zen) { paintZenCount(); zenScroll(); return; }
      const n = count(ta.value);
      if (n !== paintedN) { paintedN = n; paintCount(n, true); }
    });
  }
  function onInput(e) {
    const t = e.target.value;
    queuePaint();
    clearTimeout(saveTimer);
    { const sv = document.querySelector('#wrSaved'); if (sv && sv.textContent) { sv.textContent = ''; sv.classList.remove('show'); } }
    saveTimer = setTimeout(async () => {
      const ok = await io.write(day, t);
      if (ok === false) { const sv = document.querySelector('#wrSaved'); if (sv) { sv.textContent = 'Couldn’t save just now. Keep writing, I’ll try again.'; sv.classList.add('show'); } saveTimer = setTimeout(() => onInput({ target: document.querySelector('#wrText') }), 4000); return; }
      lastText = t;
      const n = count(t);
      if (zen) paintCount(n, true); // still celebrate reaching 300 while in full screen
      counts[day] = n;
      const s = document.querySelector('#wrSaved'); if (s) { s.textContent = 'Saved'; s.classList.add('show'); clearTimeout(s._t); s._t = setTimeout(() => s.classList.remove('show'), 1800); }
      paintCal();
    }, 600);
  }

  function paintCount(mine, live) {
    // the moon fills with everything written that day, across all of her notes
    const date = dateOf(day), before = dayCounts()[date] || 0;
    const n = before - (counts[day] || 0) + mine;
    const k = Math.min(1, n / GOAL);
    document.querySelector('#wrN').innerHTML = `${n}<small> / ${GOAL} words</small>`;
    document.querySelector('#wrBar').style.width = k * 100 + '%';
    document.querySelector('#wrCount').classList.toggle('full', n >= GOAL);
    if (live && n >= GOAL && !celebrated[date] && before < GOAL) {
      celebrated[date] = true;
      Sound.bowl(262); setTimeout(() => Sound.sparkle(), 400);
      B.burstAt(document.querySelector('#wrCount'), 30, 140);
      B.toast(isFullMoon(date) ? '300 words under a full moon. When you’re ready, burn the page to let it go' : '300 words. You did it, Bubsy ✦', 4200);
    }
  }

  const fmMoon = (px) => `<span class="fm-moon">${window.Moon ? Moon.img(0.5, px) : ''}</span>`;
  // a tiny moon in its real phase for each day of the calendar
  function moonSvg(phase, r = 7) {
    if (window.Moon) { const im = Moon.img(phase, 2 * r + 2, 'cm'); if (im) return im; }
    const c = r + 1, k = Math.cos(phase * 2 * Math.PI), rx = Math.abs(k) * r, gib = k < 0;
    const lit = `M${c} ${c - r} A${r} ${r} 0 0 1 ${c} ${c + r} A${rx.toFixed(2)} ${r} 0 0 ${gib ? 1 : 0} ${c} ${c - r}Z`;
    const flip = phase > 0.5 ? ` transform="translate(${2 * c} 0) scale(-1 1)"` : '';
    return `<svg class="cm" viewBox="0 0 ${2 * c} ${2 * c}" aria-hidden="true"><circle cx="${c}" cy="${c}" r="${r}" class="cm-dark"/><path d="${lit}"${flip} class="cm-lit"/></svg>`;
  }
  function openCal() {
    flush();
    month = dateOf(day).slice(0, 7);
    B.modal(`<div class="wr-calm" id="wrCalM"></div><div class="actions"><button class="btn ghost" data-close>Close</button></div>`);
    Sound.tap();
    paintCal();
  }
  function paintCal() {
    const box = document.querySelector('#wrCalM');
    if (!box) return;
    const [y, m] = month.split('-').map(Number);
    const first = new Date(y, m - 1, 1), days = new Date(y, m, 0).getDate();
    const lead = first.getDay();
    const today = Dates.today(), dc = dayCounts();
    let cells = ['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d) => `<div class="dow">${d}</div>`).join('');
    for (let i = 0; i < lead; i++) cells += '<div></div>';
    for (let d = 1; d <= days; d++) {
      const k = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const n = dc[k] || 0, fut = Dates.diff(k, today) > 0, fm = isFullMoon(k);
      const mo = Sky.moon(new Date(k + 'T21:00:00'));
      const tip = (fm ? 'Full moon · a night to write to the moon and burn it' : mo.name) + (n ? ` · ${n} words` : '');
      cells += `<div class="c ${n >= GOAL ? 'done' : n > 0 ? 'some' : ''} ${k === today ? 'today' : ''} ${k === dateOf(day) ? 'sel' : ''} ${fm ? 'fm' : ''} ${fut ? 'future' : 'can'}" data-k="${k}" title="${esc(tip)}">
        <span class="d">${d}</span>${fm ? fmMoon(16) : moonSvg(mo.phase)}</div>`;
    }
    const streak = B.streak((k) => (dc[k] || 0) >= GOAL);
    const monthWords = Object.entries(dc).filter(([k]) => k.startsWith(month)).reduce((a, [, n]) => a + n, 0);
    const daysDone = Object.values(dc).filter((n) => n >= GOAL).length;
    box.innerHTML = `<div class="head"><button id="calPrev" aria-label="Previous month">‹</button><h3>${first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h3><button id="calNext" aria-label="Next month">›</button></div>
      <div class="cal">${cells}</div>
      <div class="cal-legend">${fmMoon(16)} Full moon: write a message to the moon, then burn it</div>
      <div class="wr-stats"><div>${streak}<span>Day streak</span></div><div>${daysDone}<span>Days at 300</span></div><div>${monthWords.toLocaleString()}<span>Words this month</span></div></div>`;
    box.querySelector('#calPrev').addEventListener('click', () => { const d = new Date(y, m - 2, 1); month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; Sound.tap(); paintCal(); });
    box.querySelector('#calNext').addEventListener('click', () => { const d = new Date(y, m, 1); month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; Sound.tap(); paintCal(); });
    box.querySelectorAll('.c.can').forEach((c) => c.addEventListener('click', async () => {
      await flush();
      B.closeModal();
      day = c.dataset.k; Sound.tap(); render();
    }));
  }
  // writes the page again so the intention and prompt at the top of the file stay current
  function resave() { const ta = document.querySelector('#wrText'); if (ta && ta.value.trim()) { clearTimeout(saveTimer); saveTimer = null; io.write(day, ta.value); lastText = ta.value; } }
  async function flush() {
    if (!saveTimer) return;
    clearTimeout(saveTimer); saveTimer = null;
    const ta = document.querySelector('#wrText');
    if (ta && ta.value !== lastText) { await io.write(day, ta.value); counts[day] = count(ta.value); lastText = ta.value; }
  }
  window.addEventListener('beforeunload', () => { flush(); });

  // keep the home card up to date without reading files every time
  let todayCount = 0;
  io.list().then((c) => { counts = c; todayCount = dayCounts()[Dates.today()] || 0; });
  function todayWords() { return dayCounts()[Dates.today()] || 0; }
  function status() {
    const dc = dayCounts(), n = dc[Dates.today()] || 0;
    const s = B.streak((k) => (dc[k] || 0) >= GOAL);
    return { text: n >= GOAL ? 'Wrote today ✦' : n ? `${n} of 300 words` : 'Today’s page is blank', done: n >= GOAL, extra: s ? `${s} day streak` : '' };
  }

  B.views.writing = {
    todayWords,
    render,
    onShow() {
      if (Dates.diff(dateOf(day), Dates.today()) !== 0 && !lastText) day = Dates.today(); month = day.slice(0, 7); render();
      if (Store.get('focusMusic', false) && !Music.playing) Music.start();
    },
    onHide() { exitZen(); return flush(); }, // focus music keeps playing; she controls it from the sound panel
    status,
  };
})();
