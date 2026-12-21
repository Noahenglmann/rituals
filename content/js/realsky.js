/* The real sky, live: the stars, planets, Moon, Sun and Milky Way exactly where they are right now above her.
   Everything is worked out on her Mac (astro.js) from the Yale Bright Star Catalogue and NASA's Deep Star Maps;
   nothing is sent anywhere. The view faces the equator (south from the northern half of the world), horizon
   along the bottom, straight up near the top, and turns towards the sun or moon when one is up.
   Battery: what barely moves (faint stars, planets, Moon, Sun, Milky Way) is painted on its own canvas only every
   15 seconds; each frame draws just the bright stars, for their twinkle. */
(function () {
  const { Store } = B, R = Math.PI / 180, PAD = 12;
  const deep = document.getElementById('skyDeep'), D = deep.getContext('2d');
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

  // ---------- where she is ----------
  function place() {
    const p = Store.get('skyPlace', null);
    if (p) return p;
    // until she says otherwise: the main city of her Mac's time zone
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '', z = (window.ZONES || {})[tz];
    if (z) return { name: tz.split('/').pop().replace(/_/g, ' '), lat: z[0], lon: z[1], auto: true };
    return { name: 'your time zone', lat: 47, lon: -new Date(new Date().getFullYear(), 0, 1).getTimezoneOffset() / 4, auto: true };
  }

  // ---------- the stars ----------
  const COL = [[-9, '170,191,255'], [0, '202,215,255'], [0.3, '248,247,255'], [0.6, '255,244,234'], [1, '255,214,170'], [1.4, '255,200,130']];
  const S = window.STARS || [], N = S.length / 4;
  const SV = new Float32Array(N * 3), SM = new Float32Array(N), SC = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    const v = Astro.vec(S[i * 4], S[i * 4 + 1]); SV.set(v, i * 3); SM[i] = S[i * 4 + 2];
    const bv = S[i * 4 + 3]; let c = 0; for (let k = 0; k < COL.length; k++) if (bv >= COL[k][0]) c = k; SC[i] = c;
  }
  // soft round glows, painted once per colour and stamped
  const sprites = {};
  function glow(c) {
    if (sprites[c]) return sprites[c];
    const e = document.createElement('canvas'); e.width = e.height = 64;
    const g = e.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, `rgba(${c},1)`); r.addColorStop(0.13, `rgba(${c},0.95)`); r.addColorStop(0.24, `rgba(${c},0.3)`); r.addColorStop(0.5, `rgba(${c},0.07)`); r.addColorStop(1, `rgba(${c},0)`);
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    return (sprites[c] = e);
  }

  // ---------- the Milky Way (NASA) ----------
  let mw = null, mwAsked = false;
  function loadMW() {
    if (mwAsked) return; mwAsked = true;
    const x = new XMLHttpRequest(); x.open('GET', 'img/milkyway.jpg'); x.responseType = 'blob';
    x.onload = () => x.response && createImageBitmap(x.response).then((bm) => {
      const c = document.createElement('canvas'); c.width = bm.width; c.height = bm.height;
      const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bm, 0, 0);
      mw = { w: c.width, h: c.height, d: g.getImageData(0, 0, c.width, c.height).data }; painted = 0;
    }).catch(() => {});
    x.send();
  }
  const mwC = document.createElement('canvas');
  function paintMW(cam, star, strength) {
    const q = 6, w = Math.ceil((cam.W + PAD * 2) / q), h = Math.ceil((cam.H + PAD * 2) / q);
    mwC.width = w; mwC.height = h;
    const g = mwC.getContext('2d'), im = g.createImageData(w, h), o = im.data, d = mw.d;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      // the screen point, back to a direction above her, back to a place among the stars
      const px = (x * q + q / 2 - PAD - cam.cx) / cam.k, py = -(y * q + q / 2 - PAD - cam.cy) / cam.k;
      const rr = (px * px + py * py) / 4, f = (1 - rr) / (1 + rr), a = px / (1 + rr), b = py / (1 + rr);
      const e = f * cam.f[0] + a * cam.r[0] + b * cam.u[0], n = f * cam.f[1] + a * cam.r[1] + b * cam.u[1], z = f * cam.f[2] + a * cam.r[2] + b * cam.u[2];
      if (z < 0.01) continue;
      const X = star[0][0] * e + star[1][0] * n + star[2][0] * z, Y = star[0][1] * e + star[1][1] * n + star[2][1] * z, Z = star[0][2] * e + star[1][2] * n + star[2][2] * z;
      let u = 0.5 - Math.atan2(Y, X) / (2 * Math.PI); u -= Math.floor(u);
      const fx = u * mw.w - 0.5, fy = clamp((0.5 - Math.asin(clamp(Z, -1, 1)) / Math.PI) * mw.h - 0.5, 0, mw.h - 1.01);
      const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
      const i0 = (y0 * mw.w + ((x0 + mw.w) % mw.w)) * 4, i1 = (y0 * mw.w + ((x0 + 1) % mw.w)) * 4, dn = mw.w * 4;
      const s = (c) => (d[i0 + c] * (1 - tx) + d[i1 + c] * tx) * (1 - ty) + (d[i0 + dn + c] * (1 - tx) + d[i1 + dn + c] * tx) * ty;
      const cr = s(0), cg = s(1), cb = s(2), m = Math.max(cr, cg, cb, 1), i = (y * w + x) * 4;
      // to the eye it is a pale silver band, so most of the camera's colour is taken out; fades into the horizon haze
      const wh = (c) => (0.45 * c / m + 0.55) * 255;
      o[i] = wh(cr) * 0.92; o[i + 1] = wh(cg) * 0.97; o[i + 2] = wh(cb); o[i + 3] = m * strength * smooth(0.02, 0.4, z);
    }
    g.putImageData(im, 0, 0);
    D.imageSmoothingQuality = 'high'; D.globalAlpha = 1;
    D.drawImage(mwC, 0, 0, w * q, h * q);
  }

  // ---------- the view ----------
  // which way we look: towards the equator, turning part of the way to the sun by day and the moon by night,
  // so whichever is up is in the picture. It turns as slowly as they do.
  function facing(sky, lat) {
    const base = lat >= 0 ? 180 : 0, day = smooth(-7, -1, sky.sun.alt);
    const lean = (b) => { const d = ((b.az - base + 540) % 360) - 180, a = Math.abs(d); return Math.sign(d) * Math.min(a, 120) * 0.62 * smooth(180, 140, a) * smooth(-8, 4, b.alt); };
    return (base + lean(sky.sun) * day + lean(sky.moon) * (1 - day) + 360) % 360;
  }
  function camera(W, H, A) {
    const h = 43, sA = Math.sin(A * R), cA = Math.cos(A * R), sh = Math.sin(h * R), ch = Math.cos(h * R);
    return { W, H, cx: W / 2, cy: H / 2, k: H / (4 * Math.tan(22.5 * R)), f: [sA * ch, cA * ch, sh], r: [cA, -sA, 0], u: [-sA * sh, -cA * sh, ch] };
  }
  function project(c, v) {
    const f = v[0] * c.f[0] + v[1] * c.f[1] + v[2] * c.f[2]; if (f < -0.6) return null;
    const k = (2 * c.k) / (1 + f);
    return [c.cx + k * (v[0] * c.r[0] + v[1] * c.r[1] + v[2] * c.r[2]), c.cy - k * (v[0] * c.u[0] + v[1] * c.u[1] + v[2] * c.u[2])];
  }
  // the air near the horizon dims things (in magnitudes)
  const haze = (alt) => 0.2 * (1 / (Math.sin(Math.max(alt, 0) * R) + 0.15 * Math.pow(Math.max(alt, 0) + 3.885, -1.253)) - 1);
  // the faintest star the eye can make out: none by day, more and more as the sun sinks to 18 degrees below, fewer under a bright moon
  function faintest(sun, moonAlt, illum) {
    const P = [[0, -4.2], [-4, -1.5], [-6, 0.8], [-9, 3], [-12, 4.6], [-18, 6.1]];
    let m = P[P.length - 1][1];
    if (sun >= 0) m = P[0][1]; else for (let i = 1; i < P.length; i++) if (sun > P[i][0]) { const [a, b] = [P[i - 1], P[i]]; m = a[1] + (b[1] - a[1]) * (sun - a[0]) / (b[0] - a[0]); break; }
    return m - 1.5 * illum * illum * smooth(-1, 20, moonAlt) * smooth(-6, -14, sun);
  }

  let painted = 0, size = '', bright = [], last = null;
  function look(date) { const p = place(); return Astro.at(date, p.lat, p.lon); }

  function paint(W, H) {
    const date = Sky.now(), p = place(), sky = Astro.at(date, p.lat, p.lon), cam = camera(W, H, facing(sky, p.lat));
    const dpr = Math.min(1.5, window.devicePixelRatio || 1), w = W + PAD * 2, h = H + PAD * 2;
    if (deep.width !== Math.round(w * dpr) || deep.height !== Math.round(h * dpr)) { deep.width = Math.round(w * dpr); deep.height = Math.round(h * dpr); deep.style.width = w + 'px'; deep.style.height = h + 'px'; }
    D.setTransform(dpr, 0, 0, dpr, 0, 0); D.clearRect(0, 0, w, h);
    const ph = Astro.phase(date), illum = (1 - Math.cos(ph * 2 * Math.PI)) / 2, lim = faintest(sky.sun.alt, sky.moon.alt, illum);
    last = { sky, cam, lim, place: p };
    const milky = smooth(3.8, 6, lim);
    if (milky > 0.02) { if (mw) paintMW(cam, sky.star, milky * 0.46); else loadMW(); }
    D.translate(PAD, PAD);
    const day = smooth(-4, 8, sky.sun.alt);
    if (sky.sun.alt > -9) sun(cam, sky.sun);
    // the moon's disc hides the stars behind it (it is drawn several times larger than life so its phase can be seen)
    const mp = sky.moon.alt > -4 ? project(cam, sky.moon.v) : null, MR = 24;
    bright = [];
    const M = sky.star, m0 = M[0], m1 = M[1], m2 = M[2];
    const put = (v, alt, mag, col, planet) => {
      const seen = lim - mag - haze(alt); if (seen <= 0) return;
      const q = project(cam, v); if (!q || q[0] < -20 || q[0] > W + 20 || q[1] < -20 || q[1] > H + 20) return;
      if (mp && Math.hypot(q[0] - mp[0], q[1] - mp[1]) < MR) return;
      const a = clamp(0.24 + 0.2 * seen), sz = Math.max(0, 5.8 - mag);
      if (mag < 3.3 || planet) bright.push({ x: q[0], y: q[1], r: (planet ? 0.7 : 0.5) + 0.36 * sz, a, img: glow(col), tw: planet ? 0.04 : 0.12 + 0.3 * smooth(45, 5, alt), s: 1.3 + (bright.length * 0.37) % 2.4, t: (bright.length * 2.4) % 6.283 });
      else { const r = 0.32 + 0.21 * sz; D.globalAlpha = a; D.fillStyle = `rgb(${col})`; if (r < 0.7) D.fillRect(q[0] - r, q[1] - r, r * 2, r * 2); else { D.beginPath(); D.arc(q[0], q[1], r, 0, 6.283); D.fill(); } }
    };
    if (lim > -2) for (let i = 0, j = 0; i < N; i++, j += 3) {
      if (SM[i] > lim) continue;
      const x = SV[j], y = SV[j + 1], z = SV[j + 2], up = m2[0] * x + m2[1] * y + m2[2] * z; if (up < 0.005) continue;
      put([m0[0] * x + m0[1] * y + m0[2] * z, m1[0] * x + m1[1] * y + m1[2] * z, up], Math.asin(Math.min(1, up)) / R, SM[i], COL[SC[i]][1]);
    }
    const PC = { Mercury: '235,225,215', Venus: '255,252,240', Mars: '255,170,120', Jupiter: '255,240,215', Saturn: '250,228,180' };
    for (const q of sky.planets) if (q.alt > 0) put(q.v, q.alt, q.mag, PC[q.name], true);
    D.globalAlpha = 1;
    if (mp) moon(cam, sky, mp, ph, illum, day, MR);
    // the horizon glows where the sun is
    const e = project(cam, [Math.sin(sky.sun.az * R), Math.cos(sky.sun.az * R), 0]);
    document.documentElement.style.setProperty('--sunx', (e ? clamp((e[0] / W + 0.1) / 1.2, 0, 1) * 100 : 50).toFixed(1) + '%');
  }

  function sun(cam, s) {
    const q = project(cam, s.v); if (!q) return;
    const up = smooth(-9, 1, s.alt), low = 1 - smooth(0, 18, s.alt), c = [255, Math.round(246 - 70 * low), Math.round(220 - 105 * low)].join(',');
    const Rr = 320, g = D.createRadialGradient(q[0], q[1], 0, q[0], q[1], Rr);
    g.addColorStop(0, `rgba(${c},${0.5 * up})`); g.addColorStop(0.12, `rgba(${c},${0.24 * up})`); g.addColorStop(0.4, `rgba(${c},${0.07 * up})`); g.addColorStop(1, `rgba(${c},0)`);
    D.fillStyle = g; D.fillRect(q[0] - Rr, q[1] - Rr, Rr * 2, Rr * 2);
    const disc = smooth(-1.2, 0.6, s.alt); if (disc <= 0) return;
    const r = 15, d = D.createRadialGradient(q[0], q[1], 0, q[0], q[1], r * 1.5);
    d.addColorStop(0, `rgba(255,253,244,${0.95 * disc})`); d.addColorStop(0.55, `rgba(${c},${0.9 * disc})`); d.addColorStop(1, `rgba(${c},0)`);
    D.fillStyle = d; D.beginPath(); D.arc(q[0], q[1], r * 1.5, 0, 6.283); D.fill();
  }

  let disc = null, discP = -1;
  document.addEventListener('moon:ready', () => { disc = null; painted = 0; });
  function moon(cam, sky, q, ph, illum, day, r) {
    const up = smooth(-4, 3, sky.moon.alt), gr = 80 + illum * 170;
    const g = D.createRadialGradient(q[0], q[1], r * 0.8, q[0], q[1], gr);
    g.addColorStop(0, `rgba(214,232,255,${(0.05 + 0.24 * illum) * up * (1 - 0.8 * day)})`); g.addColorStop(1, 'rgba(214,232,255,0)');
    D.fillStyle = g; D.beginPath(); D.arc(q[0], q[1], gr, 0, 6.283); D.fill();
    if (!disc || Math.abs(discP - ph) > 0.002) { disc = document.createElement('canvas'); Sky.drawMoon(disc, ph, Math.round(r * 2 / 0.84)); discP = ph; }
    // turn it so its bright side faces the real sun: a point a little way from the moon towards the sun
    const m = sky.moon.v, s = sky.sun.v, t = project(cam, m.map((x, i) => x + s[i] * 0.02));
    let turn = t ? Math.atan2(t[1] - q[1], t[0] - q[0]) : 0; if (ph > 0.5) turn += Math.PI;
    if (illum > 0.985) turn = 0;                                            // full: no bright side to turn
    const z = r / 0.84;
    D.save(); D.translate(q[0], q[1]); D.rotate(turn);
    // by day the dark part of the moon is lost in the blue, so only its light is added
    if (day > 0.3) D.globalCompositeOperation = 'lighter';
    D.globalAlpha = up * (0.86 - 0.36 * day); D.drawImage(disc, -z, -z, z * 2, z * 2); D.restore();
  }

  // ---------- called by the sky's own clock (sky.js), so it rests whenever that does ----------
  let ox = 1e9, oy = 0;
  function frame(ctx, W, H, now, mx, my) {
    const key = W + 'x' + H, every = B.power && B.power.still ? 60000 : 15000;
    if (!painted || key !== size || now - painted > every) { painted = now; size = key; paint(W, H); }
    const dx = -mx * 7, dy = -my * 5;                                       // the whole sky leans a little with the pointer
    if (Math.abs(dx - ox) + Math.abs(dy - oy) > 0.05) { ox = dx; oy = dy; deep.style.transform = `translate(${dx.toFixed(2)}px, ${dy.toFixed(2)}px)`; }
    const t = now / 1000;
    for (const s of bright) {
      ctx.globalAlpha = s.a * (1 - s.tw * (0.5 + 0.5 * Math.sin(t * s.s + s.t) * Math.sin(t * s.s * 0.63 + s.t * 2)));
      const d = s.r * 4; ctx.drawImage(s.img, s.x + ox - d, s.y + oy - d, d * 2, d * 2);
    }
    ctx.globalAlpha = 1;
  }

  function apply() { api.on = Store.get('skyMode', 'real') === 'real'; painted = 0; document.body.classList.toggle('sky-real', api.on); Sky.refresh(); }
  const WINDS = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
  const api = window.RealSky = {
    way() { const p = place(); return WINDS[Math.round(facing(look(Sky.now()), p.lat) / 45) % 8]; },
    on: false, frame, look, place, get last() { return last; }, project: (v) => project(last.cam, v),
    repaint() { painted = 0; },
    setMode(m) { Store.set('skyMode', m); apply(); },
    setPlace(p) { Store.set('skyPlace', p); painted = 0; Sky.refresh(); },
  };
  apply();
})();
