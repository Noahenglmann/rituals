/* The real moon. NASA's Lunar Reconnaissance Orbiter colour map (public domain, NASA SVS 4720)
   wrapped onto a sphere and lit for the actual phase, with a soft terminator and a little earthshine.
   A small 1024px map loads with the app for every little moon; the detailed near-side maps load only when she opens
   the moon up close, and is let go again when she closes it. */
(function () {
  const RAD = Math.PI / 180;
  const maps = {};

  // read a map into pixels; a blob never taints the canvas, so this works from file:// too
  function load(name) {
    if (maps[name]) return maps[name];
    maps[name] = new Promise((resolve, reject) => {
      const x = new XMLHttpRequest();
      x.open('GET', 'img/' + name);
      x.responseType = 'blob';
      x.onload = () => {
        if (!x.response || (x.status && x.status !== 200)) return reject(new Error('moon map'));
        createImageBitmap(x.response).then((bm) => {
          // a chain of smaller copies, so a tiny moon samples a matching map and stays crisp, not grainy
          const levels = [];
          let w = bm.width, h = bm.height, src = bm;
          while (true) {
            const c = document.createElement('canvas'); c.width = w; c.height = h;
            const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, w, h);
            levels.push({ w, h, d: g.getImageData(0, 0, w, h).data });
            src = c;
            if (w <= 128 || name.startsWith('moon-near')) break; // the close-up maps need only full size
            w >>= 1; h >>= 1;
          }
          if (bm.close) bm.close();
          resolve(levels);
        }, reject);
      };
      x.onerror = () => reject(new Error('moon map'));
      x.send();
    });
    maps[name].catch(() => { delete maps[name]; });
    return maps[name];
  }

  // where the moon is in its wobble (libration) and how far away it is, for a given moment
  function geometry(date = new Date()) {
    const d = date.getTime() / 86400000 - 10957.5;
    const M = (134.963 + 13.064993 * d) * RAD, F = (93.272 + 13.22935 * d) * RAD, D = (297.85 + 12.190749 * d) * RAD;
    const l = -6.289 * Math.sin(M) + 1.274 * Math.sin(2 * D - M) * 0.2;
    const b = 6.68 * Math.sin(F);
    const km = 385001 - 20905 * Math.cos(M) - 3699 * Math.cos(2 * D - M) - 2956 * Math.cos(2 * D);
    return { l, b, km };
  }

  /* Paint the moon into an N x N square of pixels.
     phase: 0 new, 0.5 full. opts: l, b (libration, degrees), fill (disc share of the square). */
  function paint(levels, N, phase, opts = {}) {
    const R = (N / 2) * (opts.fill || 0.84), cx = N / 2, cy = N / 2;
    // the smallest map that still has a texel for every pixel across the disc
    let L = levels[levels.length - 1];
    for (let i = levels.length - 1; i >= 0; i--) { L = levels[i]; if (levels[i].w >= R * 4) break; }
    const W = L.w, H = L.h, T = L.d;
    const out = new ImageData(N, N), o = out.data;
    const a = phase * 2 * Math.PI, sx = Math.sin(a), sz = -Math.cos(a);
    const illum = (1 - Math.cos(a)) / 2;
    // earthshine is brightest on a thin crescent; a tiny moon gets a little more of it and a little more light,
    // so its shape still reads at calendar size
    const tiny = R < 24;
    const earth = (tiny ? 0.2 : 0.035) + 0.075 * (1 - illum) * (1 - illum);
    const gain = tiny ? 1.45 : R < 90 ? 1.18 : 1.12;
    const soft = Math.max(0.025, 1.6 / R); // the terminator's width: softer on a small moon
    const lb = (opts.b || 0) * RAD, ll = (opts.l || 0) * RAD, cb = Math.cos(lb), sb = Math.sin(lb);
    const x0 = Math.max(0, Math.floor(cx - R - 1)), x1 = Math.min(N, Math.ceil(cx + R + 1));
    for (let y = x0; y < x1; y++) {
      const ny = (cy - (y + 0.5)) / R;
      for (let x = x0; x < x1; x++) {
        const nx = (x + 0.5 - cx) / R, rr = nx * nx + ny * ny;
        if (rr > 1 + 2.5 / R) continue;
        const dist = Math.sqrt(rr);
        const cov = Math.min(1, Math.max(0, (1 - dist) * R + 0.5)); // smooth edge
        const nz = Math.sqrt(Math.max(0, 1 - rr));
        // turn the view by the libration, then read the map
        const y2 = ny * cb + nz * sb, z2 = -ny * sb + nz * cb;
        let u = (Math.atan2(nx, z2) + ll) / (2 * Math.PI) + 0.5;
        u -= Math.floor(u);
        const v = 0.5 - Math.asin(Math.max(-1, Math.min(1, y2))) / Math.PI;
        // bilinear sample
        const fx = u * W - 0.5, fy = Math.min(H - 1.001, Math.max(0, v * H - 0.5));
        const ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
        const xa = ((ix % W) + W) % W, xb = (xa + 1) % W, ya = iy * W * 4, yb = Math.min(H - 1, iy + 1) * W * 4;
        const p00 = ya + xa * 4, p10 = ya + xb * 4, p01 = yb + xa * 4, p11 = yb + xb * 4;
        // sunlight: Lommel-Seeliger, the reason a full moon looks flat and bright to the edge
        const mu0 = nx * sx + nz * sz;
        const lit = mu0 <= -soft ? 0 : mu0 >= soft ? 1 : (mu0 + soft) / (2 * soft);
        const ls = mu0 > 0 ? (2 * mu0) / (mu0 + nz + 0.02) : 0;
        const sun = lit * lit * (3 - 2 * lit) * Math.min(1.08, 0.18 + 0.9 * ls);
        const k = (sun * gain + earth * (1 - sun));
        const kr = k * (1 - 0.18 * earth / (k + 0.001)), kb = k * (1 + 0.25 * earth / (k + 0.001)); // earthshine is a touch blue
        const i = (y * N + x) * 4;
        for (let c = 0; c < 3; c++) {
          const t = (T[p00 + c] * (1 - tx) + T[p10 + c] * tx) * (1 - ty) + (T[p01 + c] * (1 - tx) + T[p11 + c] * tx) * ty;
          o[i + c] = Math.min(255, t * (c === 0 ? kr : c === 2 ? kb : k));
        }
        o[i + 3] = cov * 255;
      }
    }
    return out;
  }

  /* The close-up: a near-side disc baked from NASA's 16K colour map, plus a relief map from the
     LOLA laser altimeter (also NASA SVS 4720), so craters cast real light and shade along the terminator. */
  function paintNear(A, Nm, N, phase, fill = 0.98, part) {
    const S = A.w, ad = A.d, nd = Nm.d;
    const R = (N / 2) * fill, cx = N / 2, cy = N / 2;
    const out = (part && part.out) || new ImageData(N, N), o = out.data;
    const a = phase * 2 * Math.PI, sx = Math.sin(a), sz = -Math.cos(a);
    const illum = (1 - Math.cos(a)) / 2;
    const earth = 0.03 + 0.07 * (1 - illum) * (1 - illum);
    const soft = 0.03;
    const x0 = Math.max(0, Math.floor(cx - R - 1)), x1 = Math.min(N, Math.ceil(cx + R + 1));
    const ya = part ? Math.max(x0, part.y0) : x0, yb = part ? Math.min(x1, part.y1) : x1;
    for (let y = ya; y < yb; y++) {
      const ny = (cy - (y + 0.5)) / R;
      const fy = Math.min(S - 1.001, Math.max(0, ((1 - ny) / 2) * S - 0.5));
      const iy = Math.floor(fy), ty = fy - iy, ra = iy * S * 4, rb = Math.min(S - 1, iy + 1) * S * 4;
      for (let x = x0; x < x1; x++) {
        const nx = (x + 0.5 - cx) / R, rr = nx * nx + ny * ny;
        if (rr > 1 + 2.5 / R) continue;
        const cov = Math.min(1, Math.max(0, (1 - Math.sqrt(rr)) * R + 0.5));
        const nz = Math.sqrt(Math.max(0, 1 - rr));
        const fx = Math.min(S - 1.001, Math.max(0, ((nx + 1) / 2) * S - 0.5));
        const ix = Math.floor(fx), tx = fx - ix;
        const p00 = ra + ix * 4, p10 = p00 + 4, p01 = rb + ix * 4, p11 = p01 + 4;
        const w00 = (1 - tx) * (1 - ty), w10 = tx * (1 - ty), w01 = (1 - tx) * ty, w11 = tx * ty;
        // the ground's own tilt, from the relief map
        const gx = (nd[p00] * w00 + nd[p10] * w10 + nd[p01] * w01 + nd[p11] * w11) / 127.5 - 1;
        const gy = (nd[p00 + 1] * w00 + nd[p10 + 1] * w10 + nd[p01 + 1] * w01 + nd[p11 + 1] * w11) / 127.5 - 1;
        const gz = (nd[p00 + 2] * w00 + nd[p10 + 2] * w10 + nd[p01 + 2] * w01 + nd[p11 + 2] * w11) / 127.5 - 1;
        const mu0 = gx * sx + gz * sz;            // sunlight on the actual slope
        const ms = nx * sx + nz * sz;             // sunlight on the smooth sphere, for the terminator
        const lit = ms <= -soft ? 0 : ms >= soft ? 1 : (ms + soft) / (2 * soft);
        const ls = mu0 > 0 ? (2 * mu0) / (mu0 + nz + 0.02) : 0;
        const sun = lit * lit * (3 - 2 * lit) * Math.min(1.1, ls);
        const k = sun * 1.12 + earth * (1 - Math.min(1, sun * 4));
        const kr = k * (1 - 0.15 * earth / (k + 0.001)), kb = k * (1 + 0.22 * earth / (k + 0.001));
        const i = (y * N + x) * 4;
        o[i] = Math.min(255, (ad[p00] * w00 + ad[p10] * w10 + ad[p01] * w01 + ad[p11] * w11) * kr);
        o[i + 1] = Math.min(255, (ad[p00 + 1] * w00 + ad[p10 + 1] * w10 + ad[p01 + 1] * w01 + ad[p11 + 1] * w11) * k);
        o[i + 2] = Math.min(255, (ad[p00 + 2] * w00 + ad[p10 + 2] * w10 + ad[p01 + 2] * w01 + ad[p11 + 2] * w11) * kb);
        o[i + 3] = cov * 255;
      }
    }
    return out;
  }

  // the detailed moon is painted a few rows at a time between frames, so nothing on screen ever stalls
  function paintNearSoon(A, Nm, N, phase, alive) {
    const out = new ImageData(N, N);
    return new Promise((res) => {
      let y = 0;
      const step = () => {
        if (!alive()) return res(null);
        const t0 = performance.now();
        while (y < N && performance.now() - t0 < 7) { paintNear(A, Nm, N, phase, 0.98, { out, y0: y, y1: y + 24 }); y += 24; }
        if (y < N) requestAnimationFrame(step); else res(out);
      };
      requestAnimationFrame(step);
    });
  }

  // A small copy of the detailed moon, painted quietly in the background a few seconds after the app opens,
  // so the close-up can appear at once and the sharp one fades in over the very same picture.
  let preview = null;
  function prewarm() {
    if (preview) return;
    Promise.all([load('moon-near.jpg'), load('moon-near-n.jpg')]).then(([A, Nm]) => {
      const n = 640, ph = Sky.moon(new Date()).phase;
      return paintNearSoon(A[0], Nm[0], n, ph, () => true).then((img) => {
        const c = document.createElement('canvas'); c.width = c.height = n; c.getContext('2d').putImageData(img, 0, 0);
        preview = { c, ph, at: Date.now() };
      });
    }).catch(() => {});
  }
  setTimeout(() => { try { prewarm(); } catch {} }, 3500);

  let small = null;
  const ready = load('moon-1k.jpg').then((lv) => { small = lv; document.dispatchEvent(new Event('moon:ready')); return lv; });
  ready.catch(() => {});

  // draw onto a canvas that is `size` css pixels square; false if the map isn't loaded yet
  function draw(canvas, phase, size, opts) {
    if (!small) return false;
    const dpr = Math.min(2, window.devicePixelRatio || 1), N = Math.round(size * dpr);
    canvas.width = N; canvas.height = N;
    canvas.getContext('2d').putImageData(paint(small, N, phase, opts), 0, 0);
    return true;
  }
  // a little moon as an image (for the calendar), kept so each phase is only painted once
  const urls = new Map();
  function url(phase, px) {
    if (!small) return '';
    const key = Math.round(phase * 200) + ':' + px;
    if (!urls.has(key)) { const c = document.createElement('canvas'); draw(c, phase, px, { fill: 0.96 }); urls.set(key, c.toDataURL()); }
    return urls.get(key);
  }
  function img(phase, px, cls = '') {
    const u = url(phase, px);
    return u ? `<img class="moon-img ${cls}" src="${u}" width="${px}" height="${px}" alt="">` : '';
  }

  // ---------- the moon up close ----------
  const fmtDay = (d) => d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
  let view = null;
  function open() {
    if (view) return;
    if (window.Sound) (Sound.moon || Sound.soft)();
    const now = new Date(), m = Sky.moon(now), g = geometry(now);
    const full = new Date(now.getTime() + m.toFull * 86400000), nw = new Date(now.getTime() + m.toNew * 86400000);
    view = document.createElement('div');
    view.className = 'moonview';
    view.innerHTML = `<button class="mv-x" aria-label="Close">${window.I ? I('x') : '✕'}</button>
      <div class="mv-stage"><div class="mv-disc"><div class="mv-glow"></div><canvas class="mv-moon"></canvas><canvas class="mv-moon mv-hi"></canvas></div></div>
      <div class="mv-info">
        <div class="eyebrow">The moon right now</div>
        <h2>${m.name}</h2>
        <div class="mv-facts"><span><b>${Math.round(m.illum * 100)}%</b> lit</span><span><b>${m.age.toFixed(1)}</b> days old</span><span><b>${Math.round(g.km).toLocaleString()}</b> km away</span><span>Moon in <b>${m.sign}</b></span></div>
        <div class="mv-next">${m.name === 'Full Moon' ? 'Full tonight' : 'Next full moon · ' + fmtDay(full)}<br>Next new moon · ${fmtDay(nw)}</div>
        <div class="mv-credit">NASA Lunar Reconnaissance Orbiter colour and laser-mapped relief, lit for this moment</div>
      </div>`;
    document.body.appendChild(view);
    const cv = view.querySelector('.mv-moon'), hi = view.querySelector('.mv-hi'), disc = view.querySelector('.mv-disc');
    const close = () => {
      if (!view) return;
      const v = view; view = null;
      v.classList.add('closing');
      document.removeEventListener('keydown', onKey);
      clearInterval(tick);
      setTimeout(() => { v.remove(); }, 450);
    };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    view.querySelector('.mv-x').addEventListener('click', close);
    view.addEventListener('click', (e) => { if (e.target === view || e.target.classList.contains('mv-stage')) close(); });
    document.addEventListener('keydown', onKey);
    // the moon fills most of the height; never more than about 1800 pixels to paint
    const css = Math.round(innerWidth > 1100 ? Math.min(innerHeight * 0.84, innerWidth * 0.56) : Math.min(innerHeight * 0.6, innerWidth * 0.8));
    const dpr = Math.min(2, window.devicePixelRatio || 1), N = Math.min(1800, Math.round(css * dpr));
    disc.style.width = disc.style.height = css + 'px';
    // a quick, light first moon (a third of the pixels), shown at once; the detailed one fades in over it later
    const NL = Math.min(N, 640);
    cv.width = cv.height = NL; hi.width = hi.height = N;
    const render = (levels, c = cv, n = NL) => {
      const t = new Date(), mm = Sky.moon(t), gg = geometry(t);
      c.getContext('2d').putImageData(paint(levels, n, mm.phase, { l: gg.l, b: gg.b, fill: 0.98 }), 0, 0);
    };
    let near = null;
    const mine = view;
    const alive = () => view === mine;
    const renderNear = () => paintNearSoon(near[0], near[1], N, Sky.moon(new Date()).phase, alive).then((img) => {
      if (!img || !alive()) return;
      hi.getContext('2d').putImageData(img, 0, 0);
      requestAnimationFrame(() => hi.classList.add('in'));
    });
    if (preview && Date.now() - preview.at < 3 * 3600000) cv.getContext('2d').drawImage(preview.c, 0, 0, NL, NL);
    else if (small) render(small);
    // it grows out of the little moon on the Today page, to its place in the middle of the screen
    const from = document.getElementById('homeMoon');
    const fr = from && from.getBoundingClientRect(), to = disc.getBoundingClientRect();
    if (fr && fr.width && to.width) {
      const k = fr.width / to.width;
      disc.animate([
        { transform: `translate(${fr.left + fr.width / 2 - (to.left + to.width / 2)}px, ${fr.top + fr.height / 2 - (to.top + to.height / 2)}px) scale(${k})` },
        { transform: 'none' },
      ], { duration: 950, easing: 'cubic-bezier(.22,.8,.2,1)', fill: 'backwards' });
      from.style.visibility = 'hidden';
      setTimeout(() => { from.style.visibility = ''; }, 950);
    }
    requestAnimationFrame(() => view && view.classList.add('show'));
    // the detailed maps wait until it has finished arriving, so the move is never interrupted
    setTimeout(() => { if (alive()) Promise.all([load('moon-near.jpg'), load('moon-near-n.jpg')]).then(([A, Nm]) => {
      near = [A[0], Nm[0]];
      if (alive()) renderNear();
    }).catch(() => {}); }, 1050);
    // it keeps moving: repaint every ten minutes while she's looking
    const tick = setInterval(() => { if (view) { if (near) renderNear(); else render(small); } }, 600000);
  }

  // a large still moon (full screen writing): painted once from the detailed maps, then the maps are let go,
  // so nothing costs anything while she types
  function still(cv, css) {
    const dpr = Math.min(2, window.devicePixelRatio || 1), N = Math.min(1600, Math.round(css * dpr));
    cv.style.width = cv.style.height = css + 'px'; cv.width = cv.height = N;
    const t = new Date(), mm = Sky.moon(t), gg = geometry(t);
    if (small) cv.getContext('2d').putImageData(paint(small, N, mm.phase, { l: gg.l, b: gg.b, fill: 0.98 }), 0, 0);
    return Promise.all([load('moon-near.jpg'), load('moon-near-n.jpg')]).then(([A, Nm]) => {
      if (!cv.isConnected) return;
      cv.getContext('2d').putImageData(paintNear(A[0], Nm[0], N, Sky.moon(new Date()).phase), 0, 0);
      cv.classList.add('sharp');
    }).catch(() => {}).finally(() => { if (!view) { delete maps['moon-near.jpg']; delete maps['moon-near-n.jpg']; } });
  }

  window.Moon = { ready, draw, url, img, open, geometry, still };
})();
