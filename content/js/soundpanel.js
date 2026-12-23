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
  // Effects: like a layer, but she can stack several, and one Amount slider sets them all
  function effects(X) {
    if (!X || !X.list.length) return '';
    return `<div class="sp-sec sp-fx ${X.playing ? '' : 'off'}">
        <div class="sp-row"><span class="sp-t">Effects</span><button class="switch ${X.playing ? 'on' : ''}" data-fxsw aria-label="Effects"></button></div>
        <div class="sp-row sp-sub"><span>Amount</span>${slider('data-fxvol', X.vol, 'Effects amount')}</div>
        <div class="sp-list fx-list">${FxChips.html(X)}</div>
        <div class="fx-hint">Drag an effect, or swipe two fingers over it, to set how much. Tap to turn it on or off.</div></div>`;
  }
  function changed() {
    const F = window.Focus || {};
    B.Store.set('fxOn', !!(F.Fx && F.Fx.playing));
    B.Store.set('focusMusic', !!(F.Tracks && F.Tracks.playing) || !!(F.Freqs && F.Freqs.playing) || !!(F.Fx && F.Fx.playing));
    document.dispatchEvent(new Event('sound:change'));
    setTimeout(paint, 50);
  }
  // turn a whole layer on or off: on goes back to the last thing she picked, or the first
  function flip(x) {
    if (x.playing) x.stop();
    else if (x.toggle) { if (!x.start()) x.toggle(x.list[0].id); } else if (!(x.cur && x.start())) x.pick(x.list[0].file);
    changed();
  }
  function paint() {
    const F = window.Focus || {};
    const fx = effects(F.Fx);
    panel.classList.toggle('wide', !!fx);
    panel.innerHTML = `<div class="sp-cols"><div class="sp-col">
      <div class="sp-sec sp-app ${Sound.on ? '' : 'off'}"><div class="sp-row"><span class="sp-t">App sounds</span><button class="switch ${Sound.on ? 'on' : ''}" id="spOn" aria-label="App sounds"></button></div>
        <div class="sp-row sp-sub"><span>Volume</span>${slider('id="spVol"', Sound.vol, 'App sound volume')}</div></div>
      ${layer(F.Tracks, 'Music', 't', 'sp-music')}${layer(F.Freqs, 'Frequencies', 'f', 'sp-freq')}</div>
      ${fx ? `<div class="sp-col sp-col-fx">${fx}</div>` : ''}</div>`;
    panel.querySelector('#spOn').addEventListener('click', () => { Sound.toggle(); paintBtn(); paint(); if (Sound.on) Sound.chime(2); });
    const v = panel.querySelector('#spVol');
    v.addEventListener('input', () => { fill(v); Sound.setVol(+v.value); });
    v.addEventListener('change', () => Sound.tap());
    const L = (id) => (id === 't' ? F.Tracks : F.Freqs);
    panel.querySelectorAll('[data-vol]').forEach((r) => r.addEventListener('input', () => { fill(r); L(r.dataset.vol).setVol(+r.value); }));
    // the switch turns a layer on (the last thing she picked, or the first) and off again
    panel.querySelectorAll('[data-sw]').forEach((b) => b.addEventListener('click', () => {
      flip(L(b.dataset.sw));
    }));
    const X = F.Fx;
    const fv = panel.querySelector('[data-fxvol]');
    if (fv) fv.addEventListener('input', () => { fill(fv); X.setVol(+fv.value); Sound.stepTone('fxAmount', +fv.value); });
    const fs = panel.querySelector('[data-fxsw]');
    if (fs) fs.addEventListener('click', () => flip(X));
    const fxSec = panel.querySelector('.sp-fx');
    if (fxSec) FxChips.bind(fxSec, X, () => {
      fxSec.classList.toggle('off', !X.playing);
      const sw = fxSec.querySelector('[data-fxsw]'); if (sw) sw.classList.toggle('on', X.playing);
    }, () => { B.Store.set('fxOn', X.playing); B.Store.set('focusMusic', !!(F.Tracks && F.Tracks.playing) || !!(F.Freqs && F.Freqs.playing) || X.playing); });
    panel.querySelectorAll('[data-pick]').forEach((b) => b.addEventListener('click', () => {
      const x = L(b.dataset.pick);
      if (x.playing && x.cur === b.dataset.file) x.stop(); else x.pick(b.dataset.file);
      changed();
    }));
  }
  function paintBtn() { btn.classList.toggle('off', !Sound.on); btn.classList.toggle('on', open); }
  // above the music bar of a full-screen room, or under the button in the top bar
  let above = null;
  function place() {
    panel.classList.toggle('in-room', !!above); panel.style.bottom = panel.style.left = '';
    if (above) { const a = above.getBoundingClientRect(), w = panel.offsetWidth; panel.style.top = 'auto'; panel.style.right = 'auto'; panel.style.bottom = Math.round(innerHeight - a.top + 12) + 'px'; panel.style.left = Math.round(Math.max(14, Math.min(innerWidth - w - 14, a.left + a.width / 2 - w / 2))) + 'px'; return; }
    const r = btn.getBoundingClientRect(); panel.style.top = Math.round(r.bottom + 10) + 'px'; panel.style.right = Math.max(14, Math.round(innerWidth - r.right - 120)) + 'px'; }
  function setOpen(b) { if (b !== open) Sound.panel(b); open = b; if (open) { paint(); place(); } panel.classList.toggle('show', open); paintBtn(); }
  btn.title = 'Sound';
  btn.addEventListener('click', (e) => { e.stopPropagation(); if (!open) above = null; setOpen(!open); });
  document.addEventListener('click', (e) => { if (open && e.target.isConnected && !e.target.closest('#soundPanel')) setOpen(false); });
  document.addEventListener('keydown', (e) => { if (open && e.key === 'Escape') setOpen(false); });
  document.addEventListener('sound:change', () => { if (open) paint(); });
  paintBtn();
  window.SoundPanel = { paintBtn, flip, changed, get open() { return open; }, close() { setOpen(false); }, toggleAbove(el) { if (!open) above = el; setOpen(!open); } };
})();
