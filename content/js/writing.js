/* Daily Page (300 words a day). Each day is a plain text file in Documents/Daily Writing. */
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
    const list = () => {
      const l = window[listName] || [];
      if (key !== 'freq') return l;
      // the frequency of the stone she's holding today comes first, in the stone's colours
      const s = window.Stones && Stones.held(), f = s && (window.STONE_FREQS || {})[s.id];
      if (!f) return l;
      const hz = String(f.hz).replace(/\.0+$/, '');
      return [{ file: f.file, title: `${s.name} · ${hz} Hz`, note: f.note, stone: s }, ...l.filter((t) => t.file !== f.file)];
    };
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
  // Effects (content/effects, listed in window.EFFECTS): soft sounds over the music that she can stack.
  // Each has its own level (0 = off), set by dragging its button; one Amount sets how loud they all are.
  // They loop gaplessly through Web Audio.
  function EffectsLayer() {
    let ac = null, master = null, playing = false, duckT = null;
    let vol = Store.get('fxVol', 0.5);
    let lv = Store.get('fxLv', null);
    if (!lv) { lv = {}; for (const id of Store.get('fxPick', [])) lv[id] = 0.6; }   // from the first version: on = 0.6
    const last = Store.get('fxLast', {});
    const nodes = {}, bufs = {};
    const list = () => window.EFFECTS || [];
    const known = (id) => list().some((t) => t.id === id);
    const on = () => Object.keys(lv).filter((id) => lv[id] > 0.001 && known(id));
    function ctx() {
      if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.gain.value = vol; master.connect(ac.destination); }
      if (ac.state === 'suspended') ac.resume().catch(() => {});
      return ac;
    }
    function load(id, file) {
      if (bufs[id]) return bufs[id];
      const t = file ? { file } : list().find((x) => x.id === id);
      return (bufs[id] = new Promise((res) => {
        if (!t) return res(null);
        const x = new XMLHttpRequest(); x.open('GET', 'effects/' + encodeURI(t.file)); x.responseType = 'arraybuffer';
        x.onload = () => { if (!x.response || !x.response.byteLength) return res(null); ctx().decodeAudioData(x.response, res, () => res(null)); };
        x.onerror = () => res(null); x.send();
      }));
    }
    // levels feel even to the ear: the gain follows the square of the slider
    const gainOf = (v) => v * v;
    async function startOne(id) {
      if (nodes[id]) { nodes[id].g.gain.setTargetAtTime(gainOf(lv[id] || 0), ctx().currentTime, 0.06); return; }
      const a = ctx(), g = a.createGain(); g.gain.value = 0; g.connect(master);
      const n = (nodes[id] = { g, src: null });
      const b = await load(id);
      if (!b || nodes[id] !== n) { if (nodes[id] === n) delete nodes[id]; g.disconnect(); return; }
      const s = a.createBufferSource(); s.buffer = b; s.loop = true; s.connect(g);
      // a small meter on the raw sound, so its button can glow with it (js/fxchips.js)
      const an = a.createAnalyser(); an.fftSize = 512; an.smoothingTimeConstant = 0; s.connect(an); n.an = an;
      s.start(0, Math.random() * b.duration); n.src = s;
      g.gain.setTargetAtTime(gainOf(lv[id] || 0), a.currentTime, 0.45);
      scheduleRare(id);
    }
    // rare one-off sounds over an effect (a big thunder strike): a random wait between every[0] and every[1] seconds
    const rareT = {};
    function scheduleRare(id) {
      const t = list().find((x) => x.id === id);
      if (!t || !t.rare || rareT[id]) return;
      const [lo, hi] = t.rare.every;
      rareT[id] = setTimeout(async () => {
        rareT[id] = null;
        if (!playing || !nodes[id]) return;
        const f = t.rare.files[Math.floor(Math.random() * t.rare.files.length)];
        const b = await load(id + ':' + f, f);
        if (b && playing && nodes[id]) {
          const a = ctx(), g = a.createGain(), s = a.createBufferSource();
          g.gain.value = gainOf(lv[id] || 0); s.buffer = b; s.connect(g); g.connect(master); s.start();
          s.onended = () => g.disconnect();
        }
        scheduleRare(id);
      }, (lo + Math.random() * (hi - lo)) * 1000);
    }
    function stopOne(id, ms = 900) {
      const n = nodes[id]; if (!n) return; delete nodes[id];
      clearTimeout(rareT[id]); rareT[id] = null;
      const a = ctx(); n.g.gain.cancelScheduledValues(a.currentTime); n.g.gain.setTargetAtTime(0, a.currentTime, ms / 4000);
      setTimeout(() => { try { if (n.src) n.src.stop(); } catch (e) {} n.g.disconnect(); if (n.an) n.an.disconnect(); }, ms + 300);
    }
    let saveT = null;
    const save = () => { clearTimeout(saveT); saveT = setTimeout(() => { Store.set('fxLv', lv); Store.set('fxLast', last); Store.set('fxOn', playing); }, 250); };
    function to(v, ms) { if (!master) return; const a = ctx(); master.gain.cancelScheduledValues(a.currentTime); master.gain.setTargetAtTime(v, a.currentTime, ms / 4000); }
    return {
      get list() { return list(); },
      get sel() { return on(); },
      get playing() { return playing; },
      get vol() { return vol; },
      has(id) { return (lv[id] || 0) > 0.001; },
      // how loud an effect is right now (root mean square of its raw sound), or 0 if it isn't playing
      rms(id) {
        const n = nodes[id]; if (!n || !n.an) return 0;
        const buf = n.buf || (n.buf = new Float32Array(n.an.fftSize));
        n.an.getFloatTimeDomainData(buf);
        let t = 0; for (let i = 0; i < buf.length; i++) t += buf[i] * buf[i];
        return Math.sqrt(t / buf.length);
      },
      level(id) { return lv[id] || 0; },
      // dragging an effect sets its level; above zero it plays (and turns Effects on), at zero it stops
      setLevel(id, v) {
        v = Math.max(0, Math.min(1, v)); lv[id] = v;
        if (v > 0.001) {
          last[id] = v;
          if (!playing) { playing = true; to(vol, 300); on().forEach(startOne); } else startOne(id);
        } else { stopOne(id, 500); if (!on().length) playing = false; }
        save();
      },
      // a tap: off goes back to where she last had it (or 60%), on goes off
      toggle(id) { this.setLevel(id, this.has(id) && playing ? 0 : last[id] || 0.6); },
      start() { if (!on().length) return false; playing = true; to(vol, 300); on().forEach(startOne); save(); return true; },
      stop(ms = 900) { if (!playing) return; playing = false; Object.keys(nodes).forEach((id) => stopOne(id, ms)); save(); },
      duck(level, ms) { if (!playing) return; clearTimeout(duckT); to(vol * level, 2500); duckT = setTimeout(() => { if (playing) to(vol, 4000); }, 2500 + ms); },
      setVol(v) { vol = v; Store.set('fxVol', v); if (master) master.gain.setTargetAtTime(v, ctx().currentTime, 0.05); },
    };
  }
  const Fx = EffectsLayer();
  // when she picks up a different stone while a stone frequency plays, move to the new stone's frequency
  const stoneFile = (f) => Object.values(window.STONE_FREQS || {}).some((x) => x.file === f);
  document.addEventListener('stone:change', () => {
    const s = window.Stones && Stones.held(), f = s && (window.STONE_FREQS || {})[s.id];
    if (Freqs.playing && f && stoneFile(Freqs.cur) && Freqs.cur !== f.file) Freqs.pick(f.file);
    document.dispatchEvent(new Event('sound:change'));
  });
  // the sound panel (top right) and the Touch Bar share these
  window.Focus = { Tracks, Freqs, Fx };
  document.addEventListener('sound:change', () => {
    if (typeof paintMusic === 'function') paintMusic();
  });
  const Music = {
    get playing() { return Tracks.playing || Freqs.playing || Fx.playing; },
    start() { const a = Tracks.start(), b = Freqs.start(), c = Store.get('fxOn', false) && Fx.start(); return a || b || c; },
    stop(ms) { Tracks.stop(ms); Freqs.stop(ms); Fx.stop(ms); },
    duck(l, ms) { Tracks.duck(l, ms); Freqs.duck(l, ms); Fx.duck(l, ms); },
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
    try { await document.fonts.load("22px 'La Belle Aurore'"); } catch {}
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
          <button class="wr-rb" id="wrFont" title="Handwriting and fonts">${I('type')}</button>
          <button class="wr-rb" id="wrPages" title="Your pages">${I('book-open')}</button>
          <button class="wr-rb" id="wrSend" title="" hidden>${I('send')}</button>
          <button class="wr-rb" id="wrOpen" title="Show my writing folder">${I('folder')}</button>
          <span class="wr-rsep"></span>
          <button class="wr-rb wr-fs" id="wrFs" title="Full screen" aria-label="Full screen">${I('maximize-2')}</button>
        </nav>
        <div class="glass wr-main ${full ? 'fullmoon' : ''}">
          <div class="wr-top">
            <div><div class="eyebrow">${isToday ? 'Today · ' : ''}${esc(Dates.nice(date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }))}</div><h1>${full ? 'Full Moon' : 'Daily Page'}</h1>
              ${notes.length > 1 ? `<div class="wr-notes">${notes.map((k) => `<button class="wr-note ${k === day ? 'on' : ''}" data-k="${k}">Entry ${noteNo(k)}</button>`).join('')}</div>` : ''}</div>
            <div class="wr-top-btns"><button class="btn ghost small" id="wrPromptBtn">${promptBtnLabel()}</button><button class="btn ghost small wr-breathe" id="wrBreathe" title="A minute of guided breathing, with your prompt in front of you">${I('waves')}Breathe first</button></div>
          </div>
          ${full ? ritualCard(isToday) : ''}
          <div id="wrPrompt"></div>
          <div class="zen-bar" id="zenBar"><div class="zen-count" id="zenCount"></div><button class="btn ghost small" id="zenExit">Leave full screen <kbd>esc</kbd></button></div>
          <div class="wr-sheets" id="wrText"></div>
          <div class="wr-more" id="wrMore"><span class="wr-more-t">This page is full</span><button class="wr-mb wr-mb-flip" id="wrFlipPage">${I('page-turn')}Turn the page over</button><button class="wr-mb" id="wrAddPage">${I('plus')}Add a new page</button><button class="wr-mb wr-mb-burn" id="wrBurnB">${I('flame')}Burn</button></div>
          <div class="wr-foot"><span class="wr-count" id="wrCount"><span id="wrN"></span><span class="wr-bar"><span id="wrBar"></span></span></span><span id="wrSaved"></span><button class="wr-newbtn" id="wrNew" title="Save this entry and start a fresh one" aria-label="New entry">${I('plus')}New</button>
</div>
        </div>
        <div class="wr-spacer"></div>
      </div>`;
    const ta = el.querySelector('#wrText');
    setupSheets(ta, hintLine(full));
    ta.value = text;
    ta.addEventListener('input', onInput);
    el.querySelector('#wrAddPage').addEventListener('click', addPage);
    el.querySelector('#wrFlipPage').addEventListener('click', () => { const p = ta.lastPage(); if (p) flip(p); });
    el.querySelector('#wrBurnB').addEventListener('click', askBurn);
    paintMore();
    Music.onChange = paintMusic;
    paintMusic();
    el.querySelector('#wrPromptBtn').addEventListener('click', onPromptBtn);
    el.querySelector('#wrBreathe').addEventListener('click', breatheFirst);
    el.querySelector('#wrFs').addEventListener('click', () => (zen ? exitZen() : enterZen()));
    paintTimer();
    el.querySelector('#zenExit').addEventListener('click', exitZen);
    el.querySelector('#wrOpen').addEventListener('click', () => io.open(day));
    el.querySelector('#wrPages').addEventListener('click', openPages);
    el.querySelector('#wrSend').addEventListener('click', sendPage); paintSend();
    el.querySelector('#wrFont').addEventListener('click', (e) => { e.stopPropagation(); Sound.tap(); fontPicker(e.currentTarget); });
    el.querySelector('#wrNew').addEventListener('click', newNote);
    el.querySelector('#wrCalBtn').addEventListener('click', openCal);
    el.querySelectorAll('.wr-note').forEach((b) => b.addEventListener('click', async () => { if (b.dataset.k === day) return; await flush(); day = b.dataset.k; Sound.tap(); render(); }));
    if (full) bindRitual();
    if (prompt && !prompt.hidden) showPrompt(false);
    paintCount(count(text), false);
    paintCal();
    if (isToday) setTimeout(() => { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }, 350);
  }

  // ---------- the pages: sheets of parchment she writes on by hand ----------
  // Each sheet holds about 300 words. A full sheet takes no more; she adds the next page herself.
  // In the file the pages are kept apart by a form feed on its own line.
  const PAGE_BREAK = '\n\f\n';
  const splitPages = (t) => (t || '').split(/\n?\f\n?/);
  let measurer = null;
  const PAGE_H = 952, LINE = 34;
  function fits(text, h = PAGE_H) {
    if (!measurer || !measurer.isConnected) {
      measurer = document.createElement('textarea');
      measurer.className = 'sheet-ta sheet-measure'; measurer.tabIndex = -1; measurer.setAttribute('aria-hidden', 'true');
      document.body.appendChild(measurer);
    }
    measurer.style.height = h + 'px';
    measurer.value = text;
    return measurer.scrollHeight <= measurer.clientHeight + 1;
  }
  // a page is "full" once not even a few more words would fit
  const nearlyFull = (t, h) => t.trim() && !fits(t + ' mmmmm mmmmm mmmmm', h);
  // older, longer pages flow onto as many sheets as they need
  function paginate(text, firstH = PAGE_H) {
    const out = [];
    for (let chunk of splitPages(text)) {
      let guard = 0;
      while (!fits(chunk, out.length ? PAGE_H : firstH) && guard++ < 40) {
        const h = out.length ? PAGE_H : firstH;
        let lo = 0, hi = chunk.length;
        while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (fits(chunk.slice(0, mid), h)) lo = mid; else hi = mid - 1; }
        let cut = Math.max(chunk.lastIndexOf(' ', lo), chunk.lastIndexOf('\n', lo));
        if (cut < lo * 0.6) cut = lo;
        out.push(chunk.slice(0, cut)); chunk = chunk.slice(cut).replace(/^[ \n]/, '');
      }
      out.push(chunk);
    }
    return out.length ? out : [''];
  }
  // The line that writes itself onto a blank page when she sits down to it. A different one each time.
  const HINTS = [
    'Don’t edit while you write.',
    'Don’t think. Just write.',
    'Write first. Edit later. Or never.',
    'It doesn’t have to be good. It just has to be written.',
    'Keep your hand moving. Don’t stop to fix anything.',
    'No one will ever read this unless you want them to.',
    'Spelling doesn’t count here. Neither does grammar.',
    'If you get stuck, write “I don’t know what to write” until something comes.',
    'Start in the middle of a thought. You don’t need a beginning.',
    'Write the first thing that comes to mind, then the next.',
    'Messy is welcome. Crossed out is welcome. Keep going.',
    'Don’t reread yet. Just keep moving forward.',
    'Set the inner critic down for a few minutes.',
    'Write fast, faster than you can judge it.',
    'There are no wrong words on this page.',
    'Bad sentences are how the good ones get found. Keep going.',
    'You can always burn it later. Write it anyway.',
    'Follow the thought wherever it wanders.',
    'Lists count. Fragments count. It all counts.',
    'If your mind goes blank, describe the blank.',
    'Write the way you’d talk to a friend.',
    'Three hundred words. Quantity first, quality never required.',
    'Let it be boring. Boring is often right before the good part.',
    'Begin anywhere. Good or bad, it all counts. The only rule is to keep going.',
  ];
  const MOON_HINTS = [
    'Don’t think. Just write it out, and let the moon take it.',
    'It doesn’t have to make sense. Write it, then let it go.',
    'Write everything you’re ready to release. Don’t stop to tidy it.',
    'Keep your hand moving. You’ll burn it anyway.',
  ];
  let lastHint = -1;
  function hintLine(full) {
    const list = full ? MOON_HINTS : HINTS;
    let i = Math.floor(Math.random() * list.length);
    if (list.length > 1 && i === lastHint) i = (i + 1) % list.length;
    lastHint = i;
    return list[i];
  }
  // When she clicks into a blank page the line isn't there at first. After a breath it appears,
  // a word at a time, as if the page has noticed she could use a nudge.
  function magicHint(ta, getText) {
    const h = document.createElement('div'); h.className = 'sheet-hint'; h.setAttribute('aria-hidden', 'true');
    ta.after(h);
    let shown = false, timer = 0;
    const hide = () => { clearTimeout(timer); if (!shown) return; shown = false; h.classList.add('out'); };
    const show = () => {
      if (shown || ta.value) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (ta.value || document.activeElement !== ta) return;
        shown = true;
        h.classList.remove('out');
        h.style.top = ta.style.top || '';      // under the heading, when there is one
        h.innerHTML = getText().split(/(\s+)/).map((w, i) => (/^\s+$/.test(w) ? w : `<span style="animation-delay:${(i / 2) * 0.17}s">${esc(w)}</span>`)).join('');
      }, 1100);
    };
    ta.addEventListener('focus', show);
    ta.addEventListener('blur', hide);
    ta.addEventListener('input', () => { if (ta.value) hide(); else { shown = false; show(); } });
    return { refresh() { if (shown) { shown = false; h.innerHTML = ''; show(); } } };
  }

  // Her cursor: a fine gold nib of light that glides to where she is writing and breathes
  // softly while she pauses, in place of the system's blinking bar.
  let caretMirror = null;
  function inkCaret(ta) {
    const c = document.createElement('div'); c.className = 'ink-caret'; c.setAttribute('aria-hidden', 'true');
    ta.after(c);
    let raf = 0, idle = 0;
    const place = () => {
      raf = 0;
      if (document.activeElement !== ta || ta.selectionStart !== ta.selectionEnd) { c.classList.remove('on'); return; }
      if (!caretMirror) { caretMirror = document.createElement('div'); caretMirror.className = 'sheet-ta caret-mirror'; document.body.appendChild(caretMirror); }
      const m = caretMirror;
      m.textContent = ta.value.slice(0, ta.selectionStart);
      const mk = document.createElement('span'); mk.textContent = '\u200b'; m.appendChild(mk);
      const x = mk.offsetLeft, y = mk.offsetTop;
      c.style.transform = `translate(${ta.offsetLeft + x - 1}px, ${ta.offsetTop + y + 5}px)`;
      c.classList.add('on', 'typing');
      clearTimeout(idle); idle = setTimeout(() => c.classList.remove('typing'), 650);
    };
    const queue = () => { if (!raf) raf = requestAnimationFrame(place); };
    ['input', 'keyup', 'keydown', 'mouseup', 'focus', 'select'].forEach((e) => ta.addEventListener(e, queue));
    ta.addEventListener('blur', () => c.classList.remove('on'));
    document.addEventListener('selectionchange', () => { if (document.activeElement === ta) queue(); });
  }

  // Fresh ink: each letter she types is drawn in by a quick wipe of the pen from left to right,
  // with a faint wet sheen that dries away. A small patch of the very same parchment sits over the
  // new letter and slides off it from the left, so what appears is her real letter, joined to the last.
  // One tiny element per keystroke, gone in half a second, so long pages cost nothing.
  function inkWrite(ta) {
    ta.addEventListener('input', (e) => {
      if (e.inputType !== 'insertText' || !e.data || e.data.length !== 1 || /\s/.test(e.data) || e.isComposing) return;
      const s = ta.selectionStart; if (s < 1 || ta.value[s - 1] !== e.data) return;
      if (!caretMirror) { caretMirror = document.createElement('div'); caretMirror.className = 'sheet-ta caret-mirror'; document.body.appendChild(caretMirror); }
      const m = caretMirror, v = ta.value;
      let end = s; while (end < v.length && !/\s/.test(v[end])) end++;
      m.textContent = v.slice(0, s - 1);
      const g = document.createElement('span'); g.textContent = v[s - 1]; m.appendChild(g);
      m.appendChild(document.createTextNode(v.slice(s, end)));
      const gx = g.offsetLeft, gy = g.offsetTop, gw = g.offsetWidth, gh = g.offsetHeight;
      if (!gw) return;
      const side = ta.parentElement, back = side.classList.contains('back');
      const PADX = 2, x = ta.offsetLeft + gx, y = ta.offsetTop + gy, w = gw + PADX, SW = side.offsetWidth, SH = side.offsetHeight;
      const ink = document.createElement('div'); ink.className = 'ink-new';
      Object.assign(ink.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: gh + 'px' });
      const patch = document.createElement('i');
      const px = back ? -(SW - x - w) : -x;
      patch.style.background = `linear-gradient(to bottom, transparent 32px, rgba(120, 88, 48, 0.1) 32px, rgba(120, 88, 48, 0.1) 33px, transparent 33px) 0 ${-gy}px / 100% 34px repeat-y, url(img/parchment.webp) ${px}px ${-y}px / ${SW}px ${SH}px no-repeat`;
      if (back) patch.classList.add('flip');
      ink.append(patch, document.createElement('b'));
      ta.after(ink);
      setTimeout(() => ink.remove(), 560);
    });
  }

  // Her prompt, written at the top of the first page like a heading. It writes itself in a word at a time,
  // and a small delete mark appears beside it when she hovers there. The page's writing starts below it.
  const curPrompt = () => { const p = (Store.get('prompts', {}))[day]; return p && !p.hidden ? p : null; };
  // how many ruled lines the heading takes, measured once per prompt in the same handwriting
  let headMeasure = null;
  function headLines() {
    const p = curPrompt(); if (!p) return 0;
    if (!headMeasure) { headMeasure = document.createElement('div'); headMeasure.className = 'sheet-head head-measure'; document.body.appendChild(headMeasure); }
    headMeasure.innerHTML = `<div class="sh-k">Today my intention is: ${esc(p.cat)}</div><div class="sh-q"></div>`;
    headMeasure.querySelector('.sh-q').textContent = p.text;
    return Math.max(2, Math.ceil((headMeasure.offsetHeight + 10) / LINE));
  }
  function paintHead(fresh) {
    const box = el && el.querySelector('#wrText'); if (!box) return;
    const head = box.querySelector('.sheet-head'), ta = box.querySelector('.sheet .front .sheet-ta');
    if (!head || !ta) return;
    // fresh: true writes the whole heading in again; 'q' writes in only the prompt (a new prompt for the same intention)
    const freshK = fresh === true, freshQ = !!fresh;
    const p = curPrompt(), n = headLines();
    ta.style.top = (84 + n * LINE) + 'px'; ta.style.height = (PAGE_H - n * LINE) + 'px';
    if (!p) { head.innerHTML = ''; head.classList.remove('on'); return; }
    const st = stoneOf(p.cat);
    const intent = st ? st.intention : p.cat;
    let w = 0;
    const kWords = `Today my intention is: ${intent.toLowerCase()}`.split(/(\s+)/).map((x) => (/^\s+$/.test(x) ? x : `<span style="animation-delay:${freshK ? 0.25 + (w++) * 0.13 : 0}s">${esc(x)}</span>`)).join('');
    w = freshK ? w + 2 : 0;
    const words = p.text.split(/(\s+)/).map((x) => (/^\s+$/.test(x) ? x : `<span style="animation-delay:${freshQ ? 0.35 + (w++) * 0.13 : 0}s">${esc(x)}</span>`)).join('');
    head.innerHTML = `<div class="sh-k ${freshK ? 'fresh' : ''}">${kWords}</div><div class="sh-q ${freshQ ? 'fresh' : ''}">${words}</div>
      <div class="sh-acts"><button class="sh-b" data-a="edit" title="Change my intention" aria-label="Change my intention">${I('pencil')}</button><button class="sh-b" data-a="new" title="Another prompt" aria-label="Another prompt">${I('refresh-cw')}</button><button class="sh-b sh-del" data-a="del" title="Remove the prompt" aria-label="Remove the prompt">${I('trash-2')}</button></div>`;
    head.style.height = (n * LINE) + 'px';
    head.classList.add('on');
    head.querySelector('[data-a="new"]').addEventListener('click', () => pickFrom(p.cat, null, true));
    head.querySelector('[data-a="edit"]').addEventListener('click', () => { showPicker(); const pk = el.querySelector('#wrPrompt'), sc = scroller(); if (pk && sc) glide(sc, Math.max(0, sc.scrollTop + pk.getBoundingClientRect().top - sc.getBoundingClientRect().top - 96), 700); });
    head.querySelector('[data-a="del"]').addEventListener('click', () => {
      head.classList.add('leaving');
      Sound.soft();
      setTimeout(() => {
        const a = Store.get('prompts', {}); delete a[day]; Store.set('prompts', a);
        head.classList.remove('leaving');
        paintHead(false); setPromptBtn(); resave(); onInput();
        ta.focus();
      }, 650);
    });
    // a long page that no longer fits under the heading flows its end onto the next page
    if (ta.scrollHeight > ta.clientHeight + 1) { const v = box.value; box.value = v; }
  }

  // A sheet has two sides. She can turn it over whenever she likes and write on the back.
  // In the file the back follows the front after a vertical tab on its own line.
  const BACK_BREAK = '\n\v\n';
  function guard(ta) {
    let good = ta.value, sel = [0, 0];
    ta.addEventListener('beforeinput', () => { good = ta.value; sel = [ta.selectionStart, ta.selectionEnd]; });
    ta.addEventListener('input', (e) => {
      if (ta.scrollHeight > ta.clientHeight + 1) {      // it would run off the page: keep the page as it was
        ta.value = good; ta.setSelectionRange(sel[0], sel[1]);
        e.stopImmediatePropagation();
        pageFull(ta);
        return;
      }
      good = ta.value;
    });
  }
  // The top right corner of each side is folded down. Hovering it, the words write themselves out of the fold.
  function ear(say) {
    const n = say.length;
    const letters = [...say].map((c, k) => `<span style="--k:${n - 1 - k}">${c === ' ' ? '&nbsp;' : esc(c)}</span>`).join('');
    return `<button class="dog-ear" title="${esc(say)}" aria-label="${esc(say)}"><span class="de-flap"><span class="de-paper"><span class="de-img"></span></span></span></button><div class="de-say" aria-hidden="true">${letters}</div>`;
  }
  function sheetEl(i, front, back, placeholder) {
    const d = document.createElement('div'); d.className = 'sheet';
    d.innerHTML = `<div class="sheet-card">
      <div class="side front">${i === 0 ? '<div class="sheet-head"></div>' : ''}<textarea class="sheet-ta" spellcheck="true" aria-label="Page ${i + 1}"></textarea><div class="sheet-no">${i + 1}</div>${ear('Flip page?')}</div>
      <div class="side back" inert><textarea class="sheet-ta" spellcheck="true" aria-label="Page ${i + 1}, back"></textarea><div class="sheet-no">${i + 1}, back</div>${ear('Flip back?')}</div>
    </div>`;
    const [fa, ba] = d.querySelectorAll('.sheet-ta');
    fa.value = front || ''; ba.value = back || '';
    if (placeholder) d.hint = magicHint(fa, () => d.hintText || placeholder);
    d.hasBack = back != null;
    guard(fa); guard(ba); inkCaret(fa); inkCaret(ba); inkWrite(fa); inkWrite(ba);
    d.querySelectorAll('.dog-ear').forEach((b) => b.addEventListener('click', () => flip(d)));
    return d;
  }
  const sideTa = (s) => s.querySelector(s.classList.contains('flipped') ? '.back .sheet-ta' : '.front .sheet-ta');
  const sheetText = (s) => { const [f, b] = s.querySelectorAll('.sheet-ta'); return s.hasBack || b.value ? f.value + BACK_BREAK + b.value : f.value; };
  const sheetHasWords = (s) => [...s.querySelectorAll('.sheet-ta')].some((t) => t.value.trim());
  // turn the page over, with the paper's weight: it lifts, rolls over its long edge and settles
  function flip(s, focus = true) {
    if (s.flipping) return;
    s.flipping = true;
    const toBack = !s.classList.contains('flipped');
    if (toBack) s.hasBack = true;
    s.classList.remove('ask');
    s.classList.add('turning');                 // its shadow lifts away while it turns, and settles back after
    s.classList.toggle('flipped', toBack);
    s.querySelector('.front').inert = toBack; s.querySelector('.back').inert = !toBack;
    Sound.paperRustle();
    if (el) { const m = el.querySelector('#wrMore'); if (m) m.classList.remove('show'); }
    setTimeout(() => {
      s.flipping = false;
      s.classList.remove('turning');
      paintMore();
      onInput();
      if (focus) { const t = sideTa(s); t.focus({ preventScroll: true }); t.setSelectionRange(t.value.length, t.value.length); }
    }, 1150);
  }
  // #wrText is the stack of sheets. It reads and writes like one text box, so the rest of the page
  // (saving, counting, burning) treats all her pages as one piece of writing.
  function setupSheets(box, placeholder) {
    const sheets = () => [...box.querySelectorAll('.sheet')];
    const last = () => { const a = sheets(); return a.length ? sideTa(a[a.length - 1]) : null; };
    const mount = (v) => {
      box.innerHTML = '';
      const list = [], firstH = PAGE_H - headLines() * LINE;
      for (const chunk of splitPages(v)) {
        if (chunk.includes('\v')) { const [f, b] = chunk.split(/\n?\v\n?/); list.push([f, b || '']); }
        else paginate(chunk, list.length ? PAGE_H : firstH).forEach((t) => list.push([t, null]));
      }
      if (!list.length) list.push(['', null]);
      list.forEach(([f, b], i) => box.appendChild(sheetEl(i, f, b, i === 0 ? placeholder : '')));
      paintHead(false);
      fitSheets();
    };
    Object.defineProperties(box, {
      value: { configurable: true, get: () => sheets().map(sheetText).join(PAGE_BREAK), set: mount },
      selectionStart: { configurable: true, get: () => 0, set() {} },
      selectionEnd: { configurable: true, get: () => 0, set() { box.focus(); } },
      scrollTop: { configurable: true, get: () => 0, set() {} },
      scrollHeight: { configurable: true, get: () => 0 },
      placeholder: { configurable: true, get: () => placeholder, set(v) { placeholder = v; const f = box.querySelector('.sheet'); if (f) { f.hintText = v; if (f.hint) f.hint.refresh(); } } },
    });
    box.focus = (o) => { const t = last(); if (t) { t.focus({ preventScroll: true }); t.setSelectionRange(t.value.length, t.value.length); } };
    box.setSelectionRange = () => box.focus();
    box.lastSheet = last;
    box.lastPage = () => { const a = sheets(); return a[a.length - 1]; };
  }
  // the sheets keep their proportions and shrink to fit a narrow window
  function fitSheets() {
    const box = el && el.querySelector('#wrText'); if (!box) return;
    const host = box.parentElement, room = host.clientWidth - (parseFloat(getComputedStyle(host).paddingLeft) || 0) - (parseFloat(getComputedStyle(host).paddingRight) || 0);
    const z = Math.min(1, Math.max(0.5, room / 760));
    box.style.zoom = z.toFixed(3);
  }
  addEventListener('resize', () => { if (el && el.querySelector('#wrText')) fitSheets(); });
  // the last page is full: offer the next page, and the burn
  function paintMore() {
    const box = el && el.querySelector('#wrText'), more = el && el.querySelector('#wrMore'); if (!box || !more) return;
    const t = box.lastSheet && box.lastSheet(), pg = box.lastPage && box.lastPage();
    // the front is full and the back is still clean: offer to turn it over first
    const canFlip = !!pg && !pg.classList.contains('flipped') && !pg.querySelector('.back .sheet-ta').value.trim();
    more.classList.toggle('can-flip', canFlip);
    more.querySelector('.wr-more-t').textContent = canFlip ? 'This side is full' : 'This page is full';
    const full = !!t && !!nearlyFull(t.value, t.clientHeight);
    more.classList.toggle('show', full);
    box.querySelectorAll('.sheet.ask').forEach((x) => { if (x !== pg || !canFlip || !full) x.classList.remove('ask'); });
    if (pg && canFlip && full) pg.classList.add('ask');     // the fold offers itself: "Flip page?"
  }
  function pageFull(ta) {
    const box = el.querySelector('#wrText');
    if (ta === box.lastSheet()) {
      paintMore();
      const b = el.querySelector(el.querySelector('#wrMore').classList.contains('can-flip') ? '#wrFlipPage' : '#wrAddPage');
      if (b) { b.classList.remove('nudge'); void b.offsetWidth; b.classList.add('nudge'); }
    } else {
      const s = ta.closest('.sheet');
      B.toast(s && !s.classList.contains('flipped') && !s.querySelector('.back .sheet-ta').value.trim() ? 'This side is full. You can turn the page over' : 'This page is full');
    }
    Sound.soft();
  }
  // smooth, eased scrolling for the moves the app makes itself
  let glideRaf = 0;
  function glide(sc, to, ms = 1200) {
    cancelAnimationFrame(glideRaf);
    const from = sc.scrollTop, t0 = performance.now();
    to = Math.max(0, Math.min(to, sc.scrollHeight - sc.clientHeight));
    const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
    return new Promise((res) => {
      const step = (now) => { const k = Math.min(1, (now - t0) / ms); sc.scrollTop = from + (to - from) * ease(k); if (k < 1) glideRaf = requestAnimationFrame(step); else res(); };
      glideRaf = requestAnimationFrame(step);
    });
  }
  const scroller = () => (zen ? document.querySelector('body > .wr-main') : el);
  async function addPage() {
    const box = el.querySelector('#wrText'); if (!box) return;
    const t = box.lastSheet(); if (t && !t.value.trim()) { t.focus(); return; }
    const n = box.querySelectorAll('.sheet').length;
    const s = sheetEl(n, '', null);
    s.classList.add('arrive');
    box.appendChild(s);
    el.querySelector('#wrMore').classList.remove('show');
    Sound.paperRustle();
    onInput();
    const sc = scroller(), sr = s.getBoundingClientRect(), hr = sc.getBoundingClientRect();
    await glide(sc, sc.scrollTop + (sr.top - hr.top) - 60, 1400);
    s.querySelector('.front .sheet-ta').focus({ preventScroll: true });
  }

  // ---------- several notes in a day ----------
  async function newNote() {
    const ta = el.querySelector('#wrText');
    if (!ta.value.trim()) { B.toast('This entry is still blank. Write a little first, then start another'); Sound.soft(); return; }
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
  function setPromptBtn() {
    const b = el.querySelector('#wrPromptBtn'); if (!b) return;
    b.textContent = promptBtnLabel();
    // once her intention is written at the top of the page, the pencil there changes it: no need for this button
    const p = (Store.get('prompts', {}))[day];
    b.classList.toggle('gone', !!p && !p.hidden);
  }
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
  function pickFrom(cat, chosen, sameIntent) {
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
    showPrompt(sameIntent ? 'q' : true);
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
      resave(); Sound.soft(); box.innerHTML = ''; paintHead(false); setPromptBtn(); el.querySelector('#wrPromptBtn').style.display = '';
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
    if (!p || p.hidden) { box.innerHTML = ''; paintHead(false); setPromptBtn(); return; }
    // the prompt lives on the page itself now, as its heading
    box.innerHTML = '';
    paintHead(fresh || false);
    setPromptBtn();
    if (fresh) { const sc = scroller(), h = el.querySelector('#wrText .sheet'); if (sc && h) glide(sc, Math.max(0, sc.scrollTop + h.getBoundingClientRect().top - sc.getBoundingClientRect().top - 150), 900); }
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
    { const f = document.getElementById('wrFs'); if (f) { f.innerHTML = I('minimize-2'); f.title = 'Leave full screen'; } }
    Sky.pause(true); // nothing moves behind the page while she writes
    // tonight's moon, small and quiet in the top left corner; it comes into full colour when the mouse finds it
    const room = (innerWidth - 760) / 2;
    if (window.Moon && Moon.still && room > 150) {
      const css = Math.round(Math.min(150, room - 40));
      const zm = document.createElement('div'); zm.className = 'zen-moon';
      zm.innerHTML = '<canvas></canvas>';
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
    { const f = document.getElementById('wrFs'); if (f) { f.innerHTML = I('maximize-2'); f.title = 'Full screen'; } }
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
  let burning = false, openDay = null;
  // After a burn she asks for a new page, and it forms out of the air the way the page once
  // turned into paper: a sheet of parchment spreading from the middle, settling onto the desk.
  async function newPageIn(ta) {
    const sc = scroller(); if (sc) sc.scrollTop = 0;
    ta.value = '';
    const s = ta.querySelector('.sheet');
    const r = s.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
    const W = Math.round(r.width), H = Math.round(r.height);
    const finish = () => {
      ta.style.visibility = '';
      s.classList.add('shadow-in');
      document.body.classList.remove('burn-focus');
      burning = false; setTimeout(peekUpdate, 400);
      ta.focus();
    };
    if (window.BurnGL && W > 0) {
      const paper = paintSheets([s], [{ x: 0, y: 0 }], W, H, W, H, dpr);
      const glass = document.createElement('canvas'); glass.width = glass.height = 2;
      const pre = BurnGL.prepare({ rect: { left: r.left, top: r.top, width: W, height: H, right: r.left + W, bottom: r.top + H }, paper, glass, dpr });
      if (pre) {
        Sound.paperRustle();
        await pre.paperIn(2400, { settle: false });
        // the real page appears underneath, and the picture of it melts away over it
        finish();
        pre.canvas.style.transition = 'opacity 1s ease';
        requestAnimationFrame(() => requestAnimationFrame(() => { pre.canvas.style.opacity = '0'; }));
        setTimeout(() => pre.dispose(), 1150);
        return;
      }
    }
    finish();
  }
  // The little lighter: it appears in the bottom right corner when she has scrolled to the very
  // bottom of her page, and slips away again when she scrolls back up. Clicking it asks about the burn.
  let peek = null;
  function peekUpdate() {
    if (!window.Lighter) return;
    if (!peek) peek = Lighter.peek(askBurn);
    if (burning || peek.at === 'side' || peek.at === 'burn') return;
    const sc = scroller();
    const here = !!el && B.current && B.current() === 'writing' && !zen && !!sc && sc.scrollHeight > 0 && sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 48;
    peek.show(here);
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
      <div class="actions"><button class="btn ghost" data-close>Keep it</button><button class="btn burn-go" id="burnGo">${I('flame')} Yes, burn it</button></div>`,
      { close: () => { if (peek && peek.at === 'side') { peek.corner(); setTimeout(peekUpdate, 50); } } });
    if (peek && peek.at === 'corner') setTimeout(() => { const m = document.getElementById('modal'); if (m && peek.at === 'corner') peek.beside(m); }, 120);
    const inp = box.querySelector('#burnWhy');
    setTimeout(() => inp.focus(), 250);
    let nowords = false;
    const go = () => { if (burning) return; burning = true; if (peek && peek.at === 'side') peek.el.dataset.at = 'burn'; const why = nowords ? '\u0000' : inp.value.trim(); B.closeModal(); if (document.activeElement) document.activeElement.blur(); setTimeout(() => burn(why), 350); };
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
  // The pages as they look at the end of the zoom, painted onto one canvas for the fire.
  const PARCH = new Image(); PARCH.src = 'img/parchment.webp';
  function paintSheets(sheets, spots, pw, ph, W, H, dpr) {
    const c = document.createElement('canvas'); c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
    const g = c.getContext('2d'); g.scale(dpr, dpr);
    sheets.forEach((s, i) => {
      const ta = sideTa(s), LW = s.offsetWidth, k = pw / LW;
      g.save(); g.translate(spots[i].x, spots[i].y);
      if (PARCH.complete && PARCH.naturalWidth) g.drawImage(PARCH, 0, 0, pw, ph);
      else { g.fillStyle = '#efe2c4'; g.fillRect(0, 0, pw, ph); }
      g.scale(k, k); g.translate(ta.offsetLeft, ta.offsetTop);
      g.shadowColor = 'rgba(60, 40, 20, 0.35)'; g.shadowBlur = 0.6 * k * dpr;
      g.fillStyle = 'rgba(120, 88, 48, 0.1)';
      for (let y = 32; y < ta.clientHeight; y += 34) g.fillRect(0, y, ta.clientWidth, 1);
      paintText(g, ta, ta.clientWidth, ta.clientHeight);
      const hq = ta.parentElement.querySelector('.sheet-head.on .sh-q');
      if (hq) {   // her prompt heading, in its own ink
        // the heading's lines sit inside .sheet-head, so their offsets count from it, not from the side
        const hk = hq.previousElementSibling, hd = hq.parentElement, cs = getComputedStyle(hq), ck = getComputedStyle(hk);
        g.save(); g.translate(hd.offsetLeft + hq.offsetLeft - ta.offsetLeft, hd.offsetTop + hq.offsetTop - ta.offsetTop); g.shadowBlur = 0;
        g.font = ck.font; g.fillStyle = ck.color; g.textBaseline = 'top'; g.fillText(hk.textContent, 0, hk.offsetTop - hq.offsetTop + (parseFloat(ck.lineHeight) - parseFloat(ck.fontSize)) / 2);
        g.font = cs.font; g.fillStyle = cs.color;
        const lh = parseFloat(cs.lineHeight); let line = '', y = (lh - parseFloat(cs.fontSize)) / 2;
        for (const word of hq.textContent.split(/(\s+)/)) { if (g.measureText(line + word).width > hq.clientWidth - parseFloat(cs.paddingRight) && line.trim()) { g.fillText(line, 0, y); y += lh; line = word.trimStart(); } else line += word; }
        g.fillText(line, 0, y); g.restore();
      }
      g.shadowBlur = 0; g.font = "18px 'La Belle Aurore', cursive"; g.fillStyle = 'rgba(90, 66, 42, 0.45)'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      g.fillText(ta.parentElement.querySelector('.sheet-no').textContent, LW / 2 - ta.offsetLeft, s.offsetHeight - ta.offsetTop - 32);
      g.restore();
    });
    return c;
  }
  async function burn(why) {
    const ta = document.querySelector('#wrText');
    const main = document.querySelector('.wr-main');
    clearTimeout(saveTimer); saveTimer = null;
    const sheetsAll = [...ta.querySelectorAll('.sheet')];
    // the pages that have words on them (a blank page she just added is left out)
    const sheets = sheetsAll.filter((s, i) => i === 0 || sheetHasWords(s));
    sheetsAll.forEach((s) => { if (!sheets.includes(s)) s.style.visibility = 'hidden'; });
    let intent = null;
    const noWords = why === '\u0000';
    if (noWords) why = '';
    // Zoom out until every page fits on the screen, side by side when there are several,
    // leaving room above for her intention and to the right for the lighter.
    // the little folded corners smooth themselves out first, so the pages go to the fire whole
    document.body.classList.add('unfolding');
    await new Promise((r2) => setTimeout(r2, 520));
    const sr = sheets.map((s) => s.getBoundingClientRect());
    const w0 = sr[0].width, h0 = sr[0].height, n = sheets.length, gap = 26;
    const top = why ? 128 : 56, bot = 44, left = 48, right = Math.min(300, innerWidth * 0.24);
    const aw = innerWidth - left - right, ah = innerHeight - top - bot;
    let best = null;
    for (let c = 1; c <= n; c++) {
      const rows = Math.ceil(n / c);
      const s = Math.min(1, (aw - (c - 1) * gap) / (c * w0), (ah - (rows - 1) * gap) / (rows * h0));
      if (!best || s > best.s) best = { cols: c, rows, s };
    }
    const { cols, rows, s: sc } = best;
    const pw = Math.round(w0 * sc), ph = Math.round(h0 * sc);
    const gw = cols * pw + (cols - 1) * gap, gh = rows * ph + (rows - 1) * gap;
    const gx = Math.round(left + (aw - gw) / 2), gy = Math.round(top + (ah - gh) / 2);
    const r = { left: gx, top: gy, width: gw, height: gh, right: gx + gw, bottom: gy + gh };
    const spots = sheets.map((s, i) => ({ x: gx + (i % cols) * (pw + gap), y: gy + Math.floor(i / cols) * (ph + gap) }));
    if (peek && peek.at === 'burn') peek.toBurn(r);       // the little lighter glides to where it will wait for the fire
    if (why) {
      intent = document.createElement('div'); intent.className = 'burn-intent';
      intent.innerHTML = `<div class="k">I’m letting go of</div><div class="v">${esc(why)}</div>`;
      Object.assign(intent.style, { left: r.left + 'px', width: r.width + 'px', top: Math.max(14, r.top - 92) + 'px' });
      document.body.appendChild(intent);
    }
    const W = gw, H = gh, dpr = Math.min(2, devicePixelRatio || 1);
    // the same pages, painted for the fire: parchment, and her words in ink
    const paper = paintSheets(sheets, spots.map((p) => ({ x: p.x - gx, y: p.y - gy })), pw, ph, W, H, dpr);
    // the GPU page: set up now (hidden), so it is ready the moment the zoom settles
    const pre = window.BurnGL ? BurnGL.prepare({ rect: r, paper, dpr }) : null;
    if (pre) { pre.canvas.style.transition = 'none'; pre.canvas.style.opacity = '0'; }
    // All the heavy lifting is done before anything moves, so the zoom has the machine to itself.
    // Each page is swapped for a flat picture of itself (parchment, ink and shadow in one image), so
    // the move is a single picture gliding on the graphics chip: no live text boxes, no blurs.
    const M = 40;
    const clones = sheets.map((s, i) => {
      const w = sr[i].width, h = sr[i].height, k = Math.min(dpr, 2);
      const face = paintSheets([s], [{ x: 0, y: 0 }], w, h, w, h, k);
      const c = document.createElement('div'); c.className = 'burn-clone';
      Object.assign(c.style, { left: (sr[i].left - M) + 'px', top: (sr[i].top - M) + 'px', width: (w + M * 2) + 'px', height: (h + M * 2) + 'px' });
      // its shadow, drawn small (it is blurred anyway) and stretched, so it costs almost nothing
      const sh = document.createElement('canvas'), q = 0.25;
      sh.width = Math.round((w + M * 2) * q); sh.height = Math.round((h + M * 2) * q);
      const sg = sh.getContext('2d'); sg.scale(q, q); sg.filter = `brightness(0) blur(${14 * q}px)`; sg.globalAlpha = 0.5; sg.drawImage(face, M, M + 16, w, h);
      face.className = 'bc-face'; sh.className = 'bc-shadow';
      Object.assign(face.style, { left: M + 'px', top: M + 'px', width: w + 'px', height: h + 'px' });
      c.append(sh, face);
      document.body.appendChild(c);
      return c;
    });
    ta.style.visibility = 'hidden';
    document.body.classList.add('burn-focus');
    document.body.classList.remove('unfolding');
    await new Promise((r2) => requestAnimationFrame(() => requestAnimationFrame(r2)));
    await new Promise((r2) => setTimeout(r2, 120));
    if (intent) intent.classList.add('show');
    const cv = document.createElement('canvas');
    cv.className = 'burn-canvas'; cv.width = W * dpr; cv.height = H * dpr;
    Object.assign(cv.style, { left: r.left + 'px', top: r.top + 'px', width: W + 'px', height: H + 'px' });
    const cx = cv.getContext('2d');
    const glow = document.createElement('div'); glow.className = 'burn-light'; main.appendChild(glow);
    // delete straight away, so nothing is left even if the app is closed mid-burn
    const burned = day;
    const gone = io.burn(burned);
    // the camera pulls back: each page glides to its place
    const ZOOM = 1800;
    const anims = clones.map((c, i) => {
      const k = pw / sr[i].width;
      // scale about the page's own corner (inside the shadow margin), then carry it to its spot
      c.style.transformOrigin = `${M}px ${M}px`;
      // the shadow thins away as the page settles, since the fire takes over from here
      c.firstChild.animate([{ opacity: 1 }, { opacity: 1, offset: 0.55 }, { opacity: 0 }], { duration: ZOOM, fill: 'forwards' });
      return c.animate([
        { transform: 'translate(0px, 0px) scale(1)' },
        { transform: `translate(${spots[i].x - sr[i].left}px, ${spots[i].y - sr[i].top}px) scale(${k})` },
      ], { duration: ZOOM, easing: 'cubic-bezier(.55,0,.25,1)', fill: 'forwards' });
    });
    Sound.paperRustle();
    await Promise.all([gone, ...anims.map((a) => a.finished.catch(() => {}))]);
    // hand over to the canvas in the same frame, so nothing blinks
    if (pre) pre.canvas.style.opacity = '1'; else { document.body.appendChild(cv); cx.drawImage(paper, 0, 0); }
    clones.forEach((c) => c.remove());
    ta.value = ''; lastText = ''; delete counts[burned];
    if (pre) requestAnimationFrame(() => { pre.canvas.style.transition = ''; });
    await new Promise((r2) => setTimeout(r2, 450));
    const srcPaper = paper;
    const alive = () => document.body.contains(main);
    // the lighter: she opens it, strikes it until it catches, and it lights the page where the flame touches
    let ignite = null, lighter = null;
    if (window.Lighter) {
      const fromPeek = !!peek && peek.at === 'burn';
      lighter = Lighter.run({ rect: r, alive, instant: fromPeek });
      if (peek) { const pk = peek; requestAnimationFrame(() => { pk.el.style.transition = 'none'; pk.hide(); requestAnimationFrame(() => { pk.el.style.transition = ''; }); }); }
      ignite = await lighter.touch();
      if (!alive()) { lighter.dispose(); cv.remove(); if (pre) pre.dispose(); glow.remove(); if (intent) intent.remove(); burning = false; setTimeout(peekUpdate, 400); document.body.classList.remove('burn-focus'); return; }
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
      if (!ok) { if (stopFire) stopFire(); if (ash) ash.dispose(); if (intent) intent.remove(); burning = false; setTimeout(peekUpdate, 400); document.body.classList.remove('burn-focus'); return; }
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
    Object.assign(after.style, { left: '0px', top: r.top + 'px', width: '100vw', height: r.height + 'px' });   // centred in the window
    after.innerHTML = `<div class="t"><span class="burn-wisp"></span>Released.</div>`;
    document.body.appendChild(after);
    Sound.bowl(196);
    // as the word appears it breathes out, and the ash around it drifts away
    if (ash && ash.gust) setTimeout(() => ash.gust(innerWidth / 2, r.top + r.height / 2, 1), 350);
    setTimeout(() => { after.classList.add('out'); if (intent) intent.classList.remove('show'); }, 4200);
    // the ash stays in the air for her to play with; she brings the page back when she is ready
    const again = document.createElement('button');
    again.className = 'btn ghost burn-again'; again.innerHTML = `${I('plus')}New page`;
    Object.assign(again.style, { left: '50vw', top: Math.min(innerHeight - 70, r.bottom - 30) + 'px' });
    document.body.appendChild(again);
    setTimeout(() => again.classList.add('show'), 2600);
    let resumed = false;
    const resume = () => {
      if (resumed) return; resumed = true;
      again.classList.remove('show'); setTimeout(() => again.remove(), 900);
      after.remove(); if (intent) setTimeout(() => intent.remove(), 1200);
      if (ash) ash.fadeOut();
      ta.placeholder = hintLine(false);
      newPageIn(ta);
    };
    again.addEventListener('click', () => resume());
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
        <div class="pg-d"><b>${esc(Dates.nice(dateOf(k), { month: 'short', day: 'numeric' }))}</b><span>${esc(Dates.nice(dateOf(k), { weekday: 'short' }))}${noteNo(k) > 1 ? ' · Entry ' + noteNo(k) : ''}</span></div>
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
      ${L.list.length ? `<div class="mx-list"><button class="mx-opt ${!L.playing ? 'on' : ''}" data-pick="${id}" data-file="">Off</button>${L.list.map((t) => `<button class="mx-opt ${t.stone ? 'stone-opt' : ''} ${L.playing && L.cur === t.file ? 'on' : ''}" ${t.stone ? `style="--s1:${t.stone.c[0]};--s2:${t.stone.c[1]};--s3:${t.stone.c[2]}"` : ''} data-pick="${id}" data-file="${esc(t.file)}" title="${esc(t.note || t.title)}">${esc(t.title)}</button>`).join('')}</div>` : `<div class="mx-empty">${empty}</div>`}</div>`;
    // effects sit in their own column to the right; she can stack several
    const fxCol = () => (Fx.list.length ? `<div class="mx-col mx-fx"><div class="mx-sec"><div class="mx-h"><span>Effects</span>
        <input type="range" class="wr-vol" data-fxvol min="0" max="1" step="0.01" value="${Fx.vol}" title="Amount"></div>
      <div class="mx-list fx-list">${FxChips.html(Fx)}</div></div></div>` : '');
    box.className = 'wr-music' + (on ? ' on' : '');
    box.innerHTML = `<button class="wr-rb ${on ? 'on' : ''}" id="wrMusicBtn" title="${on && now.length ? 'Playing: ' + esc(now.join(' + ')) : 'Focus music and frequencies'}">${I('music')}</button>
      ${mixOpen ? `<div class="wr-mix"><div class="mx-col">${layer(Tracks, 'Writing music', 't', 'Songs are on their way in a little update.')}${layer(Freqs, 'Frequencies', 'f', 'Frequencies are on their way in a little update.')}</div>${fxCol()}</div>` : ''}`;
    box.querySelector('#wrMusicBtn').addEventListener('click', () => { mixOpen = !mixOpen; Sound.tap(); paintMusic(); });
    box.querySelectorAll('[data-pick]').forEach((b) => b.addEventListener('click', () => {
      const L = b.dataset.pick === 't' ? Tracks : Freqs;
      L.pick(b.dataset.file || null);
      Store.set('focusMusic', Music.playing);
      setTimeout(paintMusic, 50);
    }));
    box.querySelectorAll('[data-vol]').forEach((v) => v.addEventListener('input', () => (v.dataset.vol === 't' ? Tracks : Freqs).setVol(+v.value)));
    const fxBox = box.querySelector('.mx-fx');
    if (fxBox) FxChips.bind(fxBox, Fx, null, () => { Store.set('fxOn', Fx.playing); Store.set('focusMusic', Music.playing); });
    box.querySelectorAll('[data-fxvol]').forEach((v) => v.addEventListener('input', () => { Fx.setVol(+v.value); Sound.stepTone('fxAmount', +v.value); }));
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
      paintMore();
      if (zen) { paintZenCount(); return; }
      const n = count(ta.value);
      if (n !== paintedN) { paintedN = n; paintCount(n, true); }
    });
  }
  function onInput() {
    const box = document.querySelector('#wrText'); if (!box) return;
    const t = box.value;
    queuePaint();
    clearTimeout(saveTimer);
    { const sv = document.querySelector('#wrSaved'); if (sv && sv.textContent) { sv.textContent = ''; sv.classList.remove('show'); } }
    saveTimer = setTimeout(async () => {
      const ok = await io.write(day, t);
      if (ok === false) { const sv = document.querySelector('#wrSaved'); if (sv) { sv.textContent = 'Couldn’t save just now. Keep writing, I’ll try again.'; sv.classList.add('show'); } saveTimer = setTimeout(() => onInput(), 4000); return; }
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

  // ---------- the page's font: her handwriting, or any of these ----------
  // (all but the first and Cormorant are fonts every Mac already has)
  const FONTS = [
    { id: 'hand', name: 'Handwriting', css: "'La Belle Aurore', cursive", size: 22, ls: 0.2 },
    { id: 'times', name: 'Times New Roman', css: "'Times New Roman', Times, serif", size: 20, ls: 0 },
    { id: 'georgia', name: 'Georgia', css: 'Georgia, serif', size: 18.5, ls: 0 },
    { id: 'baskerville', name: 'Baskerville', css: "Baskerville, 'Libre Baskerville', serif", size: 20, ls: 0 },
    { id: 'palatino', name: 'Palatino', css: "Palatino, 'Palatino Linotype', 'Book Antiqua', serif", size: 19, ls: 0 },
    { id: 'cormorant', name: 'Cormorant', css: "'Cormorant Garamond', serif", size: 22, ls: 0 },
    { id: 'typewriter', name: 'American Typewriter', css: "'American Typewriter', 'Courier New', monospace", size: 18, ls: 0 },
    { id: 'courier', name: 'Courier New', css: "'Courier New', Courier, monospace", size: 18, ls: 0 },
    { id: 'bradley', name: 'Bradley Hand', css: "'Bradley Hand', 'Segoe Print', cursive", size: 20, ls: 0 },
    { id: 'snell', name: 'Snell Roundhand', css: "'Snell Roundhand', 'Apple Chancery', cursive", size: 21, ls: 0 },
    { id: 'noteworthy', name: 'Noteworthy', css: "Noteworthy, 'Marker Felt', cursive", size: 19, ls: 0 },
    { id: 'avenir', name: 'Avenir Next', css: "'Avenir Next', Avenir, 'Helvetica Neue', sans-serif", size: 17.5, ls: 0 },
  ];
  const fontOf = () => FONTS.find((f) => f.id === Store.get('pageFont', 'hand')) || FONTS[0];
  function applyFont() {
    const f = fontOf(), r = document.documentElement.style;
    r.setProperty('--pf', f.css); r.setProperty('--pfs', f.size + 'px'); r.setProperty('--pfl', f.ls + 'px');
  }
  applyFont();
  let fontPop = null;
  function fontPicker(btn) {
    if (fontPop) { fontPop.remove(); fontPop = null; return; }
    const cur = fontOf();
    fontPop = document.createElement('div');
    fontPop.className = 'glass wr-fontpop';
    fontPop.innerHTML = `<div class="eyebrow">Write in</div>${FONTS.map((f) => `<button class="wr-fo ${f.id === cur.id ? 'on' : ''}" data-f="${f.id}" style="font-family:${f.css.replace(/"/g, "'")}">${esc(f.name)}${f.id === cur.id ? I('check') : ''}</button>`).join('')}`;
    document.body.appendChild(fontPop);
    const r = btn.getBoundingClientRect();
    fontPop.style.left = Math.round(r.right + 12) + 'px';
    fontPop.style.top = Math.round(Math.max(16, Math.min(innerHeight - fontPop.offsetHeight - 16, r.top - 40))) + 'px';
    requestAnimationFrame(() => fontPop && fontPop.classList.add('in'));
    fontPop.querySelectorAll('[data-f]').forEach((b) => b.addEventListener('click', async () => {
      Store.set('pageFont', b.dataset.f); Sound.tap();
      applyFont();
      const f = fontOf();
      try { await document.fonts.load(`${f.size}px ${f.css}`); } catch {}
      // lay the pages out again in the new letters (setting the text re-flows every sheet)
      const ta = el && el.querySelector('#wrText');
      if (ta) { const t = ta.value; ta.value = t; paintMore(); }
      closeFonts();
    }));
    setTimeout(() => document.addEventListener('pointerdown', outside, true), 0);
  }
  const outside = (e) => { if (fontPop && !e.target.closest('.wr-fontpop, #wrFont')) closeFonts(); };
  function closeFonts() { document.removeEventListener('pointerdown', outside, true); if (fontPop) { const p = fontPop; fontPop = null; p.classList.remove('in'); setTimeout(() => p.remove(), 250); } }

  // ---------- send one page to the other one. Only ever from this button, and only the page picked here ----------
  function paintSend() { const b = document.querySelector('#wrSend'); if (b) { b.hidden = !Duo.paired || !Duo.peer.paired; b.title = `Send to ${Duo.peerName}`; b.setAttribute('aria-label', b.title); } }
  Duo.onChange(paintSend);
  function sendPage() {
    const box = document.querySelector('#wrText'); if (!box) return;
    Sound.tap();
    const all = [...box.querySelectorAll('.sheet')], full = all.filter(sheetHasWords), name = Duo.peerName;
    if (!full.length) { B.toast('There’s nothing on this page yet'); return; }
    // the one in front of her to begin with
    const seen = (s) => { const r = s.getBoundingClientRect(); return Math.min(innerHeight, r.bottom) - Math.max(0, r.top); };
    let pick = full.slice().sort((a, b) => seen(b) - seen(a))[0];
    const m = B.modal(`<h2>Send this page to ${name}?</h2>
      ${full.length > 1 ? `<div class="sp-pick">${full.map((s) => `<button class="btn ghost small" data-i="${all.indexOf(s)}">Page ${all.indexOf(s) + 1}</button>`).join('')}</div>` : ''}
      <p class="sp-line"></p><p>${name} gets a copy that flies in like a note. Your page stays here, and nothing goes to your account.</p>
      <div class="actions"><button class="btn" id="spGo">${I('send')} Send it</button><button class="btn ghost" data-close>Not now</button></div>`);
    const paint = () => { const t = [...pick.querySelectorAll('.sheet-ta')].map((x) => x.value).join(' ').trim().replace(/\s+/g, ' '); m.querySelector('.sp-line').textContent = '“' + (t.length > 90 ? t.slice(0, 90) + '…' : t) + '”'; m.querySelectorAll('[data-i]').forEach((b) => { const on = all[+b.dataset.i] === pick; b.classList.toggle('sel', on); b.setAttribute('aria-pressed', on); }); };
    m.querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => { pick = all[+b.dataset.i]; Sound.tap(); paint(); })); paint();
    let id;
    m.querySelector('#spGo').addEventListener('click', async (e) => {
      const go = e.currentTarget, [f, b] = pick.querySelectorAll('.sheet-ta'), p = pick === all[0] ? curPrompt() : null, st = p && stoneOf(p.cat);
      go.disabled = true;
      const r = await Together.page({ id: id || (id = Together.newId()), f: f.value.trimEnd(), b: b.value.trimEnd(), w: fontOf().id, ...(p ? { h: [`Today my intention is: ${(st ? st.intention : p.cat).toLowerCase()}`, p.text] } : {}) });
      if (r) B.closeModal(); else go.disabled = false;
    });
  }

  B.views.writing = {
    font: (id) => FONTS.find((f) => f.id === id) || FONTS[0],
    todayWords,
    // for the calendar: words written on each date, and the first entry of a date
    dayCounts: async () => { counts = await io.list(); return dayCounts(); },
    readDay: async (d) => { const keys = Object.keys(counts).filter((k) => dateOf(k) === d && counts[k] > 0).sort((a, b) => noteNo(a) - noteNo(b)); if (!keys.length) return null; return { text: await io.read(keys[0]), entries: keys.length }; },
    open: (d) => { openDay = d; B.go('writing'); },
    render,
    onShow() {
      if (openDay) { day = openDay; openDay = null; } else if (Dates.diff(dateOf(day), Dates.today()) !== 0 && !lastText) day = Dates.today();
      month = day.slice(0, 7); render();
      if (!el.peekWired) { el.peekWired = true; el.addEventListener('scroll', peekUpdate, { passive: true }); el.addEventListener('input', () => setTimeout(peekUpdate, 30)); addEventListener('resize', peekUpdate); }
      setTimeout(peekUpdate, 300);
      if (Store.get('focusMusic', false) && !Music.playing) Music.start();
    },
    onHide() { exitZen(); if (peek) peek.hide(); return flush(); }, // focus music keeps playing; she controls it from the sound panel
    status,
  };
})();
