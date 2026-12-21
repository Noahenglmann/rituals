/* The little sound panel under the music button (top right): the app's own sounds
   and the focus music and frequencies, all in one place. */
(function () {
  const btn = document.getElementById('soundToggle');
  const panel = document.createElement('div');
  panel.className = 'sp glass'; panel.id = 'soundPanel';
  document.body.appendChild(panel);
  let open = false;
  const esc = B.esc || ((s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]));

  // a coloured volume slider: the part up to the thumb fills with the section's colours
  const slider = (attrs, v, label) => `<input type="range" class="sp-vol" ${attrs} min="0" max="1" step="0.01" value="${v}" style="--p:${Math.round(v * 100)}%" aria-label="${label}">`;
  const fill = (r) => r.style.setProperty('--p', Math.round(r.value * 100) + '%');

  function layer(L, name, id, cls) {
    if (!L || !L.list.length) return '';
    return `<div class="sp-sec ${cls} ${L.playing ? '' : 'off'}">
        <div class="sp-row"><span class="sp-t">${name}</span><button class="switch ${L.playing ? 'on' : ''}" data-sw="${id}" aria-label="${name}"></button></div>
        <div class="sp-row sp-sub"><span>Volume</span>${slider(`data-vol="${id}"`, L.vol, name + ' volume')}</div>
        <div class="sp-list">${L.list.map((t) => `<button class="sp-opt ${t.stone ? 'stone-opt' : ''} ${L.playing && L.cur === t.file ? 'on' : ''}" ${t.stone ? `style="--s1:${t.stone.c[0]};--s2:${t.stone.c[1]};--s3:${t.stone.c[2]}"` : ''} data-pick="${id}" data-file="${esc(t.file)}" title="${esc(t.note || '')}">${esc(t.title)}</button>`).join('')}</div></div>`;
  }
  function changed() {
    const F = window.Focus || {};
    B.Store.set('focusMusic', !!(F.Tracks && F.Tracks.playing) || !!(F.Freqs && F.Freqs.playing));
    document.dispatchEvent(new Event('sound:change'));
    setTimeout(paint, 50);
  }
  function paint() {
    const F = window.Focus || {};
    panel.innerHTML = `
      <div class="sp-sec sp-app ${Sound.on ? '' : 'off'}"><div class="sp-row"><span class="sp-t">App sounds</span><button class="switch ${Sound.on ? 'on' : ''}" id="spOn" aria-label="App sounds"></button></div>
        <div class="sp-row sp-sub"><span>Volume</span>${slider('id="spVol"', Sound.vol, 'App sound volume')}</div></div>
      ${layer(F.Tracks, 'Music', 't', 'sp-music')}${layer(F.Freqs, 'Frequencies', 'f', 'sp-freq')}`;
    panel.querySelector('#spOn').addEventListener('click', () => { Sound.toggle(); paintBtn(); paint(); if (Sound.on) Sound.chime(2); });
    const v = panel.querySelector('#spVol');
    v.addEventListener('input', () => { fill(v); Sound.setVol(+v.value); });
    v.addEventListener('change', () => Sound.tap());
    const L = (id) => (id === 't' ? F.Tracks : F.Freqs);
    panel.querySelectorAll('[data-vol]').forEach((r) => r.addEventListener('input', () => { fill(r); L(r.dataset.vol).setVol(+r.value); }));
    // the switch turns a layer on (the last thing she picked, or the first) and off again
    panel.querySelectorAll('[data-sw]').forEach((b) => b.addEventListener('click', () => {
      const x = L(b.dataset.sw);
      if (x.playing) x.stop(); else if (!(x.cur && x.start())) x.pick(x.list[0].file);
      changed();
    }));
    panel.querySelectorAll('[data-pick]').forEach((b) => b.addEventListener('click', () => {
      const x = L(b.dataset.pick);
      if (x.playing && x.cur === b.dataset.file) x.stop(); else x.pick(b.dataset.file);
      changed();
    }));
  }
  function paintBtn() { btn.classList.toggle('off', !Sound.on); btn.classList.toggle('on', open); }
  function place() { const r = btn.getBoundingClientRect(); panel.style.top = Math.round(r.bottom + 10) + 'px'; panel.style.right = Math.max(14, Math.round(innerWidth - r.right - 120)) + 'px'; }
  function setOpen(b) { open = b; if (open) { paint(); place(); } panel.classList.toggle('show', open); paintBtn(); }
  btn.title = 'Sound';
  btn.addEventListener('click', (e) => { e.stopPropagation(); Sound.nav('music'); setOpen(!open); });
  document.addEventListener('click', (e) => { if (open && e.target.isConnected && !e.target.closest('#soundPanel')) setOpen(false); });
  document.addEventListener('keydown', (e) => { if (open && e.key === 'Escape') setOpen(false); });
  document.addEventListener('sound:change', () => { if (open) paint(); });
  paintBtn();
  window.SoundPanel = { paintBtn };
})();
