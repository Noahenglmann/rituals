/* 300 Words a Day. Each day is a plain text file in Documents/Daily Writing. */
(function () {
  const { Store, Dates, esc, api } = B;
  const GOAL = 300;
  const count = (t) => { const m = t.trim().match(/\S+/g); return m ? m.length : 0; };

  // file access (falls back to browser storage when not in the Mac app)
  const io = api ? api.writing : {
    list: async () => { const o = {}; for (const [k, v] of Object.entries(JSON.parse(localStorage.getItem('dw') || '{}'))) o[k] = count(v); return o; },
    read: async (k) => JSON.parse(localStorage.getItem('dw') || '{}')[k] || '',
    write: async (k, t) => { const o = JSON.parse(localStorage.getItem('dw') || '{}'); o[k] = t; localStorage.setItem('dw', JSON.stringify(o)); return true; },
    open: async () => B.toast('Your writing lives in Documents → Daily Writing'),
  };

  let el, day = Dates.today(), counts = {}, month = Dates.today().slice(0, 7), saveTimer = null, lastText = '', celebrated = {};
  let cat = Store.get('promptCat', 'Journal');
  let keysOn = Store.get('writeSounds', true), lastKey = 0;

  // Focus music: MP3s in content/music, listed in music/tracks.js. Fades in and out gently.
  const Music = (() => {
    const audio = new Audio(); audio.preload = 'auto';
    const list = () => window.MUSIC || [];
    let i = Store.get('musicTrack', 0), vol = Store.get('musicVol', 0.5), playing = false, fadeT = null, errors = 0, onChange = null;
    function fadeTo(target, ms, done) {
      clearInterval(fadeT);
      const from = audio.volume, t0 = performance.now();
      fadeT = setInterval(() => {
        const k = Math.min(1, (performance.now() - t0) / ms);
        audio.volume = Math.max(0, Math.min(1, from + (target - from) * k));
        if (k >= 1) { clearInterval(fadeT); fadeT = null; if (done) done(); }
      }, 40);
    }
    function load() {
      const l = list(); if (!l.length) return;
      i = ((i % l.length) + l.length) % l.length;
      audio.src = 'music/' + encodeURI(l[i].file);
      audio.loop = l.length === 1;
    }
    function start() {
      if (!list().length) return false;
      if (!audio.src) load();
      playing = true; audio.volume = 0;
      audio.play().then(() => { errors = 0; }).catch(() => {});
      fadeTo(vol, 1800);
      if (onChange) onChange();
      return true;
    }
    function stop(ms = 900) { playing = false; fadeTo(0, ms, () => { if (!playing) audio.pause(); }); if (onChange) onChange(); }
    function skip(d = 1) {
      i += d; Store.set('musicTrack', ((i % list().length) + list().length) % list().length); load();
      if (playing) { audio.volume = 0; audio.play().catch(() => {}); fadeTo(vol, 1200); }
      if (onChange) onChange();
    }
    audio.addEventListener('ended', () => skip(1));
    audio.addEventListener('error', () => {
      if (!playing) return;
      if (++errors >= list().length) { stop(0); B.toast('The focus music could not be played'); return; }
      skip(1);
    });
    return {
      start, stop, skip,
      get playing() { return playing; },
      get count() { return list().length; },
      get title() { const l = list(); return l.length ? (l[((i % l.length) + l.length) % l.length].title || '') : ''; },
      get vol() { return vol; },
      setVol(v) { vol = v; Store.set('musicVol', v); if (playing && !fadeT) audio.volume = v; },
      set onChange(f) { onChange = f; },
    };
  })();

  async function render() {
    el = document.getElementById('view-writing');
    counts = await io.list();
    const text = await io.read(day);
    lastText = text;
    const prompt = (Store.get('prompts', {}))[day];
    const isToday = day === Dates.today();
    el.innerHTML = `
      <div class="wr">
        <div class="glass wr-main">
          <div class="wr-top">
            <div><div class="eyebrow">${isToday ? 'Today · ' : ''}${esc(Dates.nice(day, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }))}</div><h1>300 Words</h1></div>
            <button class="btn ghost small" id="wrPromptBtn">${prompt ? 'Change prompt' : '✦ Give me a prompt'}</button>
          </div>
          <div id="wrPrompt"></div>
          <textarea class="wr-text" id="wrText" spellcheck="true" placeholder="Begin anywhere. Good or bad, it all counts. The only rule is to keep going…"></textarea>
          <div class="wr-foot"><span id="wrSaved">${api ? 'Saves by itself to Documents › Daily Writing' : 'Saves by itself'}</span>
            <div class="wr-tools">
              <button class="wr-pill ${keysOn ? 'on' : ''}" id="wrKeys" title="Soft typewriter sounds while you write"><span class="dot"></span>Typing sounds</button>
              <div class="wr-music" id="wrMusic"></div>
              <button class="wr-link" id="wrOpen">Show my writing folder</button>
            </div></div>
        </div>
        <div class="wr-side">
          <div class="glass wr-moon" id="wrMoon"><canvas id="wrMoonC"></canvas><div class="n" id="wrN"></div><div class="t" id="wrT"></div><div class="wr-bar"><div id="wrBar"></div></div></div>
          <div class="glass wr-cal" id="wrCal"></div>
        </div>
      </div>`;
    const ta = el.querySelector('#wrText');
    ta.value = text;
    ta.addEventListener('input', onInput);
    ta.addEventListener('keydown', onKeySound);
    el.querySelector('#wrKeys').addEventListener('click', (e) => {
      keysOn = !keysOn; Store.set('writeSounds', keysOn);
      e.currentTarget.classList.toggle('on', keysOn);
      if (keysOn) Sound.typeKey('enter');
      el.querySelector('#wrText').focus();
    });
    Music.onChange = paintMusic;
    paintMusic();
    el.querySelector('#wrPromptBtn').addEventListener('click', () => showPrompt(true));
    el.querySelector('#wrOpen').addEventListener('click', () => io.open(day));
    if (prompt) showPrompt(false);
    paintCount(count(text), false);
    paintCal();
    if (isToday) setTimeout(() => { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }, 350);
  }

  function showPrompt(pickNew) {
    const all = Store.get('prompts', {});
    let p = all[day];
    if (pickNew || !p) {
      const list = PROMPTS[cat];
      let next = list[Math.floor(Math.random() * list.length)];
      if (list.length > 1) while (p && next === p.text) next = list[Math.floor(Math.random() * list.length)];
      p = { cat, text: next };
      all[day] = p; Store.set('prompts', all);
      Sound.chime(2);
    }
    const box = el.querySelector('#wrPrompt');
    box.innerHTML = `<div class="wr-prompt"><div class="eyebrow">${esc(p.cat)} prompt</div><div class="p">${esc(p.text)}</div>
      <div class="row">${Object.keys(PROMPTS).map((c) => `<button class="chip-cat ${c === cat ? 'on' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}
      <span style="flex:1"></span><button class="btn ghost small" id="wrAnother">Another one</button><button class="btn ghost small" id="wrHide">Hide</button></div></div>`;
    box.querySelectorAll('[data-cat]').forEach((b) => b.addEventListener('click', () => { cat = b.dataset.cat; Store.set('promptCat', cat); showPrompt(true); }));
    box.querySelector('#wrAnother').addEventListener('click', () => showPrompt(true));
    box.querySelector('#wrHide').addEventListener('click', () => { const a = Store.get('prompts', {}); delete a[day]; Store.set('prompts', a); box.innerHTML = ''; el.querySelector('#wrPromptBtn').textContent = '✦ Give me a prompt'; });
    el.querySelector('#wrPromptBtn').textContent = 'Change prompt';
  }

  function onKeySound(e) {
    if (!keysOn || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key;
    let kind;
    if (k === ' ') kind = 'space';
    else if (k === 'Enter') kind = 'enter';
    else if (k === 'Backspace' || k === 'Delete') kind = 'back';
    else if (k.length === 1) kind = 'key';
    else return;
    const now = performance.now();
    if (now - lastKey < 28) return;
    lastKey = now;
    Sound.typeKey(kind);
  }

  function paintMusic() {
    const box = el && el.querySelector('#wrMusic');
    if (!box) return;
    const on = Music.playing;
    box.className = 'wr-music' + (on ? ' on' : '');
    box.innerHTML = `<button class="wr-pill ${on ? 'on' : ''}" id="wrMusicBtn" title="Calm music to help you focus"><span class="dot"></span>Focus music</button>
      ${on ? `<span class="wr-track" title="${esc(Music.title)}">${esc(Music.title)}</span>
      ${Music.count > 1 ? '<button class="wr-skip" id="wrSkip" title="Next song">›</button>' : ''}
      <input type="range" class="wr-vol" id="wrVol" min="0" max="1" step="0.01" value="${Music.vol}" title="Volume">` : ''}`;
    box.querySelector('#wrMusicBtn').addEventListener('click', () => {
      if (Music.playing) { Music.stop(); Store.set('focusMusic', false); }
      else if (Music.start()) Store.set('focusMusic', true);
      else B.toast('Focus music is on its way. It arrives in a little update soon ✦', 3200);
    });
    const sk = box.querySelector('#wrSkip'); if (sk) sk.addEventListener('click', () => Music.skip(1));
    const v = box.querySelector('#wrVol'); if (v) v.addEventListener('input', () => Music.setVol(+v.value));
  }

  function onInput(e) {
    const t = e.target.value;
    const n = count(t);
    paintCount(n, true);
    clearTimeout(saveTimer);
    el.querySelector('#wrSaved').textContent = 'Saving…';
    saveTimer = setTimeout(async () => {
      await io.write(day, t);
      lastText = t;
      counts[day] = n;
      const s = el && el.querySelector('#wrSaved'); if (s) s.textContent = api ? 'Saved to Documents › Daily Writing ✓' : 'Saved ✓';
      paintCal();
    }, 600);
  }

  function paintCount(n, live) {
    const k = Math.min(1, n / GOAL);
    Sky.drawMoon(el.querySelector('#wrMoonC'), 0.02 + k * 0.48, 140);
    el.querySelector('#wrN').innerHTML = `${n}<small> / ${GOAL}</small>`;
    el.querySelector('#wrBar').style.width = k * 100 + '%';
    const left = GOAL - n;
    el.querySelector('#wrT').textContent = n === 0 ? 'A new moon. Let’s fill it.' : n < GOAL ? (left <= 50 ? `Almost full · ${left} to go` : `${left} words to a full moon`) : 'Full moon. You wrote today ✦';
    el.querySelector('#wrMoon').classList.toggle('full', n >= GOAL);
    if (live && n >= GOAL && !celebrated[day] && (counts[day] || 0) < GOAL) {
      celebrated[day] = true;
      Sound.bowl(262); setTimeout(() => Sound.sparkle(), 400);
      B.burstAt(el.querySelector('#wrMoonC'), 34, 170);
      B.toast('300 words. You did it, Bubsy ✦', 3000);
    }
  }

  function paintCal() {
    const box = el.querySelector('#wrCal');
    const [y, m] = month.split('-').map(Number);
    const first = new Date(y, m - 1, 1), days = new Date(y, m, 0).getDate();
    const lead = first.getDay();
    const today = Dates.today();
    let cells = ['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d) => `<div class="dow">${d}</div>`).join('');
    for (let i = 0; i < lead; i++) cells += '<div></div>';
    for (let d = 1; d <= days; d++) {
      const k = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const n = counts[k] || 0, fut = Dates.diff(k, today) > 0;
      cells += `<div class="c ${n >= GOAL ? 'done' : n > 0 ? 'some' : ''} ${k === today ? 'today' : ''} ${k === day ? 'sel' : ''} ${fut ? 'future' : 'can'}" data-k="${k}" title="${n ? n + ' words' : ''}">${d}</div>`;
    }
    const streak = B.streak((k) => (counts[k] || 0) >= GOAL);
    const monthWords = Object.entries(counts).filter(([k]) => k.startsWith(month)).reduce((a, [, n]) => a + n, 0);
    const daysDone = Object.values(counts).filter((n) => n >= GOAL).length;
    box.innerHTML = `<div class="head"><button id="calPrev">‹</button><h3>${first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h3><button id="calNext">›</button></div>
      <div class="cal">${cells}</div>
      <div class="wr-stats"><div>${streak}<span>Day streak</span></div><div>${daysDone}<span>Full moons</span></div><div>${monthWords.toLocaleString()}<span>Words this month</span></div></div>`;
    box.querySelector('#calPrev').addEventListener('click', () => { const d = new Date(y, m - 2, 1); month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; paintCal(); });
    box.querySelector('#calNext').addEventListener('click', () => { const d = new Date(y, m, 1); month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; paintCal(); });
    box.querySelectorAll('.c.can').forEach((c) => c.addEventListener('click', async () => {
      await flush();
      day = c.dataset.k; Sound.tap(); render();
    }));
  }
  async function flush() {
    if (!saveTimer) return;
    clearTimeout(saveTimer); saveTimer = null;
    const ta = el && el.querySelector('#wrText');
    if (ta && ta.value !== lastText) { await io.write(day, ta.value); counts[day] = count(ta.value); lastText = ta.value; }
  }
  window.addEventListener('beforeunload', () => { flush(); });

  // keep the home card up to date without reading files every time
  let todayCount = 0;
  io.list().then((c) => { counts = c; todayCount = c[Dates.today()] || 0; });
  function status() {
    const n = counts[Dates.today()] || 0;
    const s = B.streak((k) => (counts[k] || 0) >= GOAL);
    return { text: n >= GOAL ? 'Wrote today ✦' : n ? `${n} of 300 words` : 'Today’s page is blank', done: n >= GOAL, extra: s ? `${s} day streak` : '' };
  }

  B.views.writing = {
    render,
    onShow() {
      if (Dates.diff(day, Dates.today()) !== 0 && !lastText) day = Dates.today(); month = day.slice(0, 7); render();
      if (Store.get('focusMusic', false) && !Music.playing) Music.start();
    },
    onHide() { if (Music.playing) Music.stop(600); return flush(); },
    status,
  };
})();
