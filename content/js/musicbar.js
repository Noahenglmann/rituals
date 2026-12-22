/* The music bar at the bottom of the full-screen rooms (breathing, tarot): the track, back, play or pause,
   next and how loud. With { more: true } a button opens the whole sound panel (frequencies and effects too). */
(function () {
  const { Store, esc } = B;
  B.musicBar = function (box, { more = false } = {}) {
    function paint() {
      if (!box.isConnected) return document.removeEventListener('sound:change', paint);
      const T = window.Focus && Focus.Tracks;
      if (!T || !T.list.length) { box.style.display = 'none'; return; }
      const t = T.list.find((x) => x.file === T.cur);
      box.innerHTML = `
        <span class="br-m-ico">${I('music')}</span>
        <div class="br-m-t"><div class="eyebrow">${T.playing ? 'Playing' : 'Music'}</div><div class="br-m-name">${esc(t ? t.title : 'Choose a track')}</div></div>
        <button class="br-m-b" data-m="prev" aria-label="Previous track">${I('skip-back')}</button>
        <button class="br-m-b br-m-play" data-m="play" aria-label="${T.playing ? 'Pause' : 'Play'}">${I(T.playing ? 'pause' : 'play')}</button>
        <button class="br-m-b" data-m="next" aria-label="Next track">${I('skip-forward')}</button>
        <input type="range" class="sp-vol br-m-vol" min="0" max="1" step="0.01" value="${T.vol}" style="--p:${Math.round(T.vol * 100)}%" aria-label="Music volume">
        ${more ? `<button class="br-m-b br-m-more" data-more title="All music, frequencies and effects" aria-label="All music, frequencies and effects">${I('sliders-horizontal')}</button>` : ''}`;
      box.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => {
        const L = T.list, i = Math.max(0, L.findIndex((x) => x.file === T.cur));
        if (b.dataset.m === 'play') { if (T.playing) T.stop(); else if (!(T.cur && T.start())) T.pick(L[0].file); }
        else T.pick(L[(i + (b.dataset.m === 'next' ? 1 : L.length - 1)) % L.length].file);
        Store.set('focusMusic', !!T.playing || !!(Focus.Freqs && Focus.Freqs.playing));
        document.dispatchEvent(new Event('sound:change'));
      }));
      const v = box.querySelector('.br-m-vol');
      v.addEventListener('input', () => { v.style.setProperty('--p', Math.round(v.value * 100) + '%'); T.setVol(+v.value); });
      const m = box.querySelector('[data-more]');
      if (m) m.addEventListener('click', (e) => { e.stopPropagation(); SoundPanel.toggleAbove(box); });
    }
    document.addEventListener('sound:change', paint);
    paint();
  };
})();
