/* Breathing: a small circle on Today that breathes slowly by itself, and a full-screen room she can
   step into, with a big breathing light, a choice of rhythm and her focus music at the bottom. */
(function () {
  const { Store, esc } = B;
  // each rhythm is a list of [words, size of the light, seconds]
  const RHYTHMS = {
    calm: { name: 'Calm', note: 'In 4 · hold 2 · out 6', steps: [['Breathe in', 1, 4], ['Hold', 1, 2], ['Breathe out', 0.5, 6]] },
    box: { name: 'Box', note: 'In 4 · hold 4 · out 4 · hold 4', steps: [['Breathe in', 1, 4], ['Hold', 1, 4], ['Breathe out', 0.5, 4], ['Rest', 0.5, 4]] },
    sleep: { name: 'Sleep', note: 'In 4 · hold 7 · out 8', steps: [['Breathe in', 1, 4], ['Hold', 1, 7], ['Breathe out', 0.5, 8]] },
  };

  // the little one on Today
  function mini() {
    return `<button class="br-mini" id="breatheBtn" title="Breathe" aria-label="Breathe">
      <span class="br-mini-orb"><span></span></span><span class="br-mini-t">Breathe</span></button>`;
  }

  let view = null, timer = 0, n = 0, breaths = 0, rhythm = 'calm', began = 0;

  // each sitting goes in her calendar: Store 'breaths'[day] = [{ r: rhythm, s: seconds, b: breaths, at: 'HH:MM' }]
  function keep() {
    if (!began || breaths < 2) { began = 0; return; }
    const s = Math.round((Date.now() - began) / 1000), d = B.Dates.today(), all = Store.get('breaths', {});
    const at = new Date(began), hm = `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
    (all[d] = all[d] || []).push({ r: rhythm, s, b: breaths, at: hm });
    Store.set('breaths', all); began = 0;
    B.played('breathe');
  }

  function open() {
    if (view) return;
    view = document.createElement('div');
    view.className = 'breathview';
    const rk = RHYTHMS[Store.get('breathRhythm', 'calm')] ? Store.get('breathRhythm', 'calm') : 'calm';
    view.innerHTML = `
      <button class="mv-x br-x" aria-label="Close">${I('x')}</button>
      <div class="br-stage">
        <div class="br-ring"></div>
        <div class="br-orb" id="brOrb"></div>
        <div class="br-words"><div class="br-say" id="brSay">Settle in</div><div class="br-count" id="brCount">&nbsp;</div></div>
      </div>
      <div class="br-rhythms">${Object.entries(RHYTHMS).map(([k, r]) => `<button class="br-r ${k === rk ? 'on' : ''}" data-r="${k}" title="${r.note}"><b>${r.name}</b><span>${r.note}</span></button>`).join('')}</div>
      <div class="br-music glass" id="brMusic"></div>`;
    document.body.appendChild(view);
    document.body.classList.add('breathing');
    requestAnimationFrame(() => requestAnimationFrame(() => view && view.classList.add('show')));
    view.querySelector('.br-x').addEventListener('click', close);
    view.querySelectorAll('[data-r]').forEach((b) => b.addEventListener('click', () => {
      Store.set('breathRhythm', b.dataset.r);
      view.querySelectorAll('[data-r]').forEach((x) => x.classList.toggle('on', x === b));
      Sound.tap(); restart(b.dataset.r);
    }));
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('sound:change', paintMusic);
    paintMusic();
    Sound.soft && Sound.soft();
    restart(rk, 1200);
  }

  function restart(rk, delay = 500) {
    clearTimeout(timer); keep(); n = 0; breaths = 0; rhythm = rk;
    const orb = view.querySelector('#brOrb'), ring = view.querySelector('.br-ring'), say = view.querySelector('#brSay'), count = view.querySelector('#brCount');
    const steps = RHYTHMS[rk].steps;
    say.textContent = 'Settle in'; count.innerHTML = '&nbsp;';
    orb.style.transitionDuration = '1.2s'; orb.style.transform = 'scale(0.5)'; ring.style.transitionDuration = '1.2s'; ring.style.transform = 'scale(0.5)';
    const step = () => {
      if (!view) return;
      const [words, scale, s] = steps[n % steps.length];
      if (!began) began = Date.now();
      if (n % steps.length === 0) { breaths++; count.textContent = breaths === 1 ? 'First breath' : `${breaths} breaths`; Sound.bowl && Sound.bowl(196); }
      say.classList.remove('in'); void say.offsetWidth; say.textContent = words; say.classList.add('in');
      say.style.setProperty('--s', s + 's');
      orb.style.transitionDuration = s + 's'; orb.style.transform = `scale(${scale})`;
      ring.style.transitionDuration = s + 's'; ring.style.transform = `scale(${scale === 1 ? 1.18 : 0.5})`;
      view.classList.toggle('full', scale === 1);
      n++;
      timer = setTimeout(step, s * 1000);
    };
    timer = setTimeout(step, delay);
  }

  // her focus music: the track, back, play or pause, next, and how loud
  function paintMusic() {
    if (!view) return;
    const box = view.querySelector('#brMusic');
    const T = window.Focus && Focus.Tracks;
    if (!T || !T.list.length) { box.style.display = 'none'; return; }
    const t = T.list.find((x) => x.file === T.cur);
    box.innerHTML = `
      <span class="br-m-ico">${I('music')}</span>
      <div class="br-m-t"><div class="eyebrow">${T.playing ? 'Playing' : 'Music'}</div><div class="br-m-name">${esc(t ? t.title : 'Choose a track')}</div></div>
      <button class="br-m-b" data-m="prev" aria-label="Previous track">${I('skip-back')}</button>
      <button class="br-m-b br-m-play" data-m="play" aria-label="${T.playing ? 'Pause' : 'Play'}">${I(T.playing ? 'pause' : 'play')}</button>
      <button class="br-m-b" data-m="next" aria-label="Next track">${I('skip-forward')}</button>
      <input type="range" class="sp-vol br-m-vol" min="0" max="1" step="0.01" value="${T.vol}" style="--p:${Math.round(T.vol * 100)}%" aria-label="Music volume">`;
    box.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => {
      const L = T.list, i = Math.max(0, L.findIndex((x) => x.file === T.cur));
      if (b.dataset.m === 'play') { if (T.playing) T.stop(); else if (!(T.cur && T.start())) T.pick(L[0].file); }
      else T.pick(L[(i + (b.dataset.m === 'next' ? 1 : L.length - 1)) % L.length].file);
      Store.set('focusMusic', !!T.playing || !!(Focus.Freqs && Focus.Freqs.playing));
      document.dispatchEvent(new Event('sound:change'));
    }));
    const v = box.querySelector('.br-m-vol');
    v.addEventListener('input', () => { v.style.setProperty('--p', Math.round(v.value * 100) + '%'); T.setVol(+v.value); });
  }

  function onKey(e) { if (e.key === 'Escape') { e.stopPropagation(); close(); } }

  function close() {
    if (!view) return;
    clearTimeout(timer); keep();
    const v = view; view = null;
    document.removeEventListener('keydown', onKey, true);
    document.removeEventListener('sound:change', paintMusic);
    v.classList.remove('show'); v.classList.add('closing');
    document.body.classList.remove('breathing');
    setTimeout(() => v.remove(), 600);
  }

  window.Breath = { mini, open, close, RHYTHMS, get open_() { return !!view; } };
})();
