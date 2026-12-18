/* The little sound panel under the music button (top right): the app's own sounds,
   the typewriter keys, and the focus music and frequencies, all in one place. */
(function () {
  const btn = document.getElementById('soundToggle');
  const panel = document.createElement('div');
  panel.className = 'sp glass'; panel.id = 'soundPanel';
  document.body.appendChild(panel);
  let open = false;
  const esc = B.esc || ((s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]));

  function layer(L, name, id) {
    if (!L || !L.list.length) return '';
    return `<div class="sp-sec"><div class="sp-row"><span class="sp-h">${name}</span>
        <input type="range" class="sp-vol" data-vol="${id}" min="0" max="1" step="0.01" value="${L.vol}" aria-label="${name} volume"></div>
      <div class="sp-list"><button class="sp-opt ${!L.playing ? 'on' : ''}" data-pick="${id}" data-file="">Off</button>${L.list.map((t) => `<button class="sp-opt ${L.playing && L.cur === t.file ? 'on' : ''}" data-pick="${id}" data-file="${esc(t.file)}" title="${esc(t.note || '')}">${esc(t.title)}</button>`).join('')}</div></div>`;
  }
  function paint() {
    const F = window.Focus || {};
    panel.innerHTML = `
      <div class="sp-sec"><div class="sp-row"><span class="sp-t">App sounds</span><button class="switch ${Sound.on ? 'on' : ''}" id="spOn" aria-label="App sounds"></button></div>
        <div class="sp-row sp-sub ${Sound.on ? '' : 'dim'}"><span>Volume</span><input type="range" class="sp-vol" id="spVol" min="0" max="1" step="0.01" value="${Sound.vol}" aria-label="App sound volume"></div></div>
      <div class="sp-sec"><div class="sp-row"><span class="sp-t">Typing sounds</span><button class="switch ${Sound.typeOn ? 'on' : ''}" id="spType" aria-label="Typing sounds"></button></div>
        <div class="sp-row sp-sub ${Sound.typeOn ? '' : 'dim'}"><span>Volume</span><input type="range" class="sp-vol" id="spTypeVol" min="0" max="1" step="0.01" value="${Sound.typeVol}" aria-label="Typing volume"></div></div>
      ${layer(F.Tracks, 'Focus music', 't')}${layer(F.Freqs, 'Frequencies', 'f')}`;
    panel.querySelector('#spOn').addEventListener('click', () => { Sound.toggle(); paintBtn(); paint(); if (Sound.on) Sound.chime(2); });
    panel.querySelector('#spType').addEventListener('click', () => { Sound.setTypeOn(!Sound.typeOn); paint(); if (Sound.typeOn) Sound.typeKey('enter'); });
    const v = panel.querySelector('#spVol');
    v.addEventListener('input', () => Sound.setVol(+v.value));
    v.addEventListener('change', () => Sound.tap());
    const tv = panel.querySelector('#spTypeVol');
    tv.addEventListener('input', () => Sound.setTypeVol(+tv.value));
    tv.addEventListener('change', () => Sound.typeKey('key'));
    panel.querySelectorAll('[data-vol]').forEach((r) => r.addEventListener('input', () => (r.dataset.vol === 't' ? F.Tracks : F.Freqs).setVol(+r.value)));
    panel.querySelectorAll('[data-pick]').forEach((b) => b.addEventListener('click', () => {
      (b.dataset.pick === 't' ? F.Tracks : F.Freqs).pick(b.dataset.file || null);
      B.Store.set('focusMusic', F.Tracks.playing || F.Freqs.playing);
      document.dispatchEvent(new Event('sound:change'));
      setTimeout(paint, 50);
    }));
  }
  function paintBtn() { btn.classList.toggle('off', !Sound.on); btn.classList.toggle('on', open); }
  function setOpen(b) { open = b; if (open) paint(); panel.classList.toggle('show', open); paintBtn(); }
  btn.title = 'Sound';
  btn.addEventListener('click', (e) => { e.stopPropagation(); Sound.tap(); setOpen(!open); });
  document.addEventListener('click', (e) => { if (open && e.target.isConnected && !e.target.closest('#soundPanel')) setOpen(false); });
  document.addEventListener('keydown', (e) => { if (open && e.key === 'Escape') setOpen(false); });
  document.addEventListener('sound:change', () => { if (open) paint(); });
  paintBtn();
  window.SoundPanel = { paintBtn };
})();
