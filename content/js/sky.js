/* The night sky behind everything, plus a little real astronomy (moon phase, signs). */
(function () {
  // ---------- starfield ----------
  const cv = document.getElementById('stars');
  const ctx = cv.getContext('2d');
  let W = 0, H = 0, dpr = 1, stars = [], shooters = [], mx = 0, my = 0, tmx = 0, tmy = 0;
  const tints = ['255,255,255', '255,255,255', '255,255,255', '200,255,236', '190,222,255', '255,240,210'];
  function resize() {
    // stars are only dots: 1.5x is sharp enough and far lighter than 2x on Intel graphics
    dpr = Math.min(1.5, window.devicePixelRatio || 1);
    W = cv.clientWidth; H = cv.clientHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    const n = Math.round((W * H) / 4200);
    stars = Array.from({ length: n }, () => ({
      x: Math.random() * W, y: Math.random() * H,
      r: Math.random() < 0.92 ? 0.3 + Math.random() * 0.9 : 1.2 + Math.random() * 1.1,
      a: 0.25 + Math.random() * 0.75, t: Math.random() * Math.PI * 2, s: 0.4 + Math.random() * 1.6,
      c: tints[Math.floor(Math.random() * tints.length)], z: 0.2 + Math.random() * 0.8,
    })).sort((a, b) => (a.c < b.c ? -1 : a.c > b.c ? 1 : 0)); // group by tint: fewer colour changes per frame
    stars.forEach((st) => { st.fill = `rgb(${st.c})`; });
  }
  window.addEventListener('resize', resize);
  window.addEventListener('mousemove', (e) => { tmx = (e.clientX / W - 0.5) * 2; tmy = (e.clientY / H - 0.5) * 2; });
  let last = 0, nextShoot = performance.now() + 4000, paused = false, running = false;
  // about 24 fps for a gentle twinkle while she is using the app (15 on battery); 4 fps when she's sat still;
  // when the app is away (another app in front, hidden, minimized) the loop stops completely
  let battery = false;
  if (navigator.getBattery) navigator.getBattery().then((b) => { const f = () => { battery = !b.charging; }; f(); b.addEventListener('chargingchange', f); }).catch(() => {});
  const P = () => B.power || { away: false, still: false };
  // the aurora's slow drift (was a CSS animation, which made the screen redraw 60 times a second forever)
  const AU = [...document.querySelectorAll('.aurora')].map((el, i) => ({ el, p: [38, 46, 52][i], to: [[14, 8, 1.15], [-12, -10, 0.9], [-10, -6, 1.2]][i] }));
  // it moves a few pixels a second behind soft edges: a new spot every two seconds, glided there by a CSS transition
  let lastDrift = -1e9;
  function drift(now) {
    if (now - lastDrift < 2000) return;
    lastDrift = now;
    const t = now / 1000;
    for (const a of AU) {
      const ph = (t % (a.p * 2)) / a.p, k = ph < 1 ? ph : 2 - ph, e = k * k * (3 - 2 * k);   // ease in and out, back and forth
      a.el.style.transform = `translate(${(a.to[0] * e).toFixed(2)}vw, ${(a.to[1] * e).toFixed(2)}vh) scale(${(1 + (a.to[2] - 1) * e).toFixed(4)})`;
    }
  }
  // frames are asked for only when one is due (a timer, then one animation frame), so between them the
  // app asks the screen for nothing
  let timer = 0;
  const gap = () => (P().still ? 250 : battery ? 66 : 41);
  function start() { if (!running && !P().away && !paused) { running = true; clearTimeout(timer); requestAnimationFrame(frame); } }
  if (B.power) B.power.onChange((st) => { if (st.away) { running = false; clearTimeout(timer); } else start(); });
  function frame(now) {
    if (P().away || paused || !running) { running = false; return; }
    timer = setTimeout(() => { if (running) requestAnimationFrame(frame); }, Math.max(0, gap() - 8));
    last = now;
    const isReal = real();
    if (!isReal) drift(now);
    { const k = 1 - Math.pow(0.96, gap() / 41); mx += (tmx - mx) * k; my += (tmy - my) * k; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const t = now / 1000;
    const A = window.Sky && Sky.ambient;
    if (isReal) RealSky.frame(ctx, W, H, now, mx, my);
    else if (A && A.moon) drawBodies();
    const vis = A ? A.starVis : 1, newMoon = A && A.moon ? 1 - A.moon.illum : 0.5;
    let fill = '';
    if (!isReal) for (const s of stars) {
      // faint stars disappear first as the sky brightens or the moon is full
      const sv = s.r > 1.2 ? Math.min(1, vis * 1.3) : vis * (0.75 + 0.35 * newMoon);
      if (sv < 0.04) continue;
      const tw = (0.55 + 0.45 * Math.sin(t * s.s + s.t)) * Math.min(1, sv);
      const x = s.x - mx * 10 * s.z, y = s.y - my * 8 * s.z;
      if (s.fill !== fill) { fill = s.fill; ctx.fillStyle = fill; }
      ctx.globalAlpha = s.a * tw;
      if (s.r < 1) { ctx.fillRect(x - s.r, y - s.r, s.r * 2, s.r * 2); continue; } // tiny: a square is a dot
      ctx.beginPath(); ctx.arc(x, y, s.r, 0, 6.283); ctx.fill();
      if (s.r > 1.5) {
        ctx.globalAlpha = 0.12 * tw;
        ctx.beginPath(); ctx.arc(x, y, s.r * 4, 0, 6.283); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    if (now > nextShoot) {
      // more shooting stars on dark nights, almost none by day
      const dark = A ? A.night * (0.6 + 0.4 * newMoon) : 1;
      nextShoot = now + (5000 + Math.random() * 10000) / Math.max(0.15, dark) ;
      if (A && A.day > 0.7) return;
      const fromLeft = Math.random() < 0.5;
      shooters.push({ x: fromLeft ? Math.random() * W * 0.5 : W * 0.5 + Math.random() * W * 0.5, y: Math.random() * H * 0.4, vx: (fromLeft ? 1 : -1) * (9 + Math.random() * 5), vy: 3 + Math.random() * 3, life: 1 });
    }
    shooters = shooters.filter((m) => m.life > 0);
    for (const m of shooters) {
      m.x += m.vx; m.y += m.vy; m.life -= 0.025;
      const g = ctx.createLinearGradient(m.x, m.y, m.x - m.vx * 9, m.y - m.vy * 9);
      g.addColorStop(0, `rgba(230,255,248,${m.life})`); g.addColorStop(1, 'rgba(230,255,248,0)');
      ctx.strokeStyle = g; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(m.x, m.y); ctx.lineTo(m.x - m.vx * 9, m.y - m.vy * 9); ctx.stroke();
    }
  }
  // she chooses between the real sky (realsky.js) and this dreamy one in Settings
  const real = () => window.RealSky && RealSky.on;
  resize(); start();

  // ---------- astronomy ----------
  const SIGNS = ['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces'];
  const SIGN_GLYPH = ['', '', '', '', '', '', '', '', '', '', '', ''];
  function moon(date = new Date()) {
    const phase = Astro.phase(date); // 0 new, 0.5 full: the true angle between the moon and the sun
    const illum = (1 - Math.cos(phase * 2 * Math.PI)) / 2;
    const waxing = phase < 0.5;
    const name = illum < 0.03 ? 'New Moon' : illum > 0.97 ? 'Full Moon' : Math.abs(illum - 0.5) < 0.04 ? (waxing ? 'First Quarter' : 'Last Quarter')
      : (waxing ? 'Waxing ' : 'Waning ') + (illum < 0.5 ? 'Crescent' : 'Gibbous');
    const lon = Astro.moonEcl(date).lon;
    const sign = Math.floor(lon / 30);
    const toFull = Astro.daysTo(0.5, date), toNew = Astro.daysTo(0, date), age = -Astro.daysTo(0, date, -1);
    return { phase, illum, name, age, sign: SIGNS[sign], signGlyph: SIGN_GLYPH[sign], toFull, toNew };
  }
  function sunSign(date = new Date()) {
    const m = date.getMonth() + 1, d = date.getDate();
    const edges = [20, 19, 21, 20, 21, 21, 23, 23, 23, 23, 22, 22]; // day each month's 2nd sign starts
    const startIdx = [9, 10, 11, 0, 1, 2, 3, 4, 5, 6, 7, 8]; // sign at start of Jan, Feb, ...
    let i = startIdx[m - 1]; if (d >= edges[m - 1]) i = (i + 1) % 12;
    return { sign: SIGNS[i], glyph: SIGN_GLYPH[i] };
  }

  // ---------- draw a moon ----------
  function drawMoon(canvas, phase, size = 150) {
    if (window.Moon && Moon.draw(canvas, phase, size)) return; // the real NASA moon, once its map is loaded
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = size * dpr; canvas.height = size * dpr;
    const c = canvas.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const r = size * 0.42, cx = size / 2, cy = size / 2;
    // dark side with a faint earthshine
    c.fillStyle = '#16344a'; c.beginPath(); c.arc(cx, cy, r, 0, 6.283); c.fill();
    // lit part
    c.save();
    c.translate(cx, cy);
    if (phase > 0.5) c.scale(-1, 1);
    const p = phase > 0.5 ? 1 - phase : phase; // 0..0.5 waxing equivalent
    const rx = r * Math.cos(p * 2 * Math.PI);
    c.beginPath();
    c.arc(0, 0, r, -Math.PI / 2, Math.PI / 2, false);
    c.ellipse(0, 0, Math.abs(rx), r, 0, Math.PI / 2, -Math.PI / 2, rx > 0);
    c.closePath();
    const g = c.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r * 1.05);
    g.addColorStop(0, '#fbfff9'); g.addColorStop(0.6, '#dcefe9'); g.addColorStop(1, '#a9c9cf');
    c.fillStyle = g; c.fill();
    c.clip();
    // soft maria
    const spots = [[-0.25, -0.2, 0.28], [0.18, -0.32, 0.18], [0.25, 0.15, 0.22], [-0.1, 0.35, 0.16], [-0.42, 0.18, 0.12]];
    if (phase > 0.5) spots.forEach((s) => (s[0] = -s[0]));
    for (const [x, y, s] of spots) {
      const sg = c.createRadialGradient(x * r, y * r, 0, x * r, y * r, s * r);
      sg.addColorStop(0, 'rgba(120,150,160,0.32)'); sg.addColorStop(1, 'rgba(120,150,160,0)');
      c.fillStyle = sg; c.beginPath(); c.arc(x * r, y * r, s * r, 0, 6.283); c.fill();
    }
    c.restore();
    // rim light
    c.strokeStyle = 'rgba(220,255,245,0.18)'; c.lineWidth = 1;
    c.beginPath(); c.arc(cx, cy, r, 0, 6.283); c.stroke();
  }


  // ---------- living sky: follows the real time of day and the real moon ----------
  // The sun's height is worked out from the date and clock (assuming a mid-northern latitude and that the
  // time zone is centred on her longitude), so sunrise and sunset drift with the seasons like the real ones.
  let clock = () => new Date();
  const LAT = 47 * Math.PI / 180;
  function sunPos(date) {
    const start = new Date(date.getFullYear(), 0, 0);
    const doy = (date - start) / 86400000;
    const dec = -23.44 * Math.cos((2 * Math.PI / 365) * (doy + 10)) * Math.PI / 180;
    // solar noon falls at 12:00 standard time (13:00 when clocks go forward)
    const jan = new Date(date.getFullYear(), 0, 1).getTimezoneOffset(), dst = (jan - date.getTimezoneOffset()) / 60;
    const hours = date.getHours() + date.getMinutes() / 60 - dst;
    const ha = (hours - 12) * 15 * Math.PI / 180;
    const alt = Math.asin(Math.sin(LAT) * Math.sin(dec) + Math.cos(LAT) * Math.cos(dec) * Math.cos(ha));
    return { alt: alt * 180 / Math.PI, ha, dec, rising: hours < 12 };
  }
  function moonPos(date, m) {
    // the moon trails the sun by its age: about 50 minutes later each day
    const s = sunPos(date);
    const ha = s.ha - m.phase * 2 * Math.PI;
    const d2 = s.dec * Math.cos(m.phase * 2 * Math.PI);
    const alt = Math.asin(Math.sin(LAT) * Math.sin(d2) + Math.cos(LAT) * Math.cos(d2) * Math.cos(ha));
    return { alt: alt * 180 / Math.PI, ha: ((ha + Math.PI * 3) % (Math.PI * 2)) - Math.PI };
  }
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); };
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const css = (c) => `rgb(${c[0]},${c[1]},${c[2]})`;
  // palettes: [deep, mid, top glow]; night and day come from her colour scheme (theme.js)
  const PAL = {
    dawn: ['#07121f', '#1a2747', '#3d4f70'].map(hex),
    dusk: ['#070f1f', '#1d1c40', '#47355c'].map(hex),
  };
  const ambient = { sunAlt: -30, day: 0, twilight: 0, night: 1, rising: true, moon: null, moonAlt: -10, moonHa: 0, starVis: 1 };
  let lastTod = '';
  function updateAmbient() {
    const now = clock();
    const R = real() ? RealSky.look(now) : null, T = B.theme.sky(!!R);
    const s = R ? R.sun : sunPos(now), m = moon(now), mp = R ? { alt: R.moon.alt, ha: 0 } : moonPos(now, m);
    const day = smooth(-2, 12, s.alt);                 // full daylight once the sun is well up
    const night = 1 - smooth(-14, -4, s.alt);           // proper dark below about -12°
    const twilight = clamp(1 - day - night);            // the glowing in-between
    const warm = twilight * (1 - smooth(6, 14, s.alt)); // dawn/dusk colour strongest around sunrise/sunset
    const edge = s.rising ? PAL.dawn : PAL.dusk;
    const cols = [0, 1, 2].map((i) => {
      let c = T.night[i];
      c = mix(c, edge[i], clamp(twilight * 1.2));
      c = mix(c, T.day[i], day);
      return c;
    });
    const moonUp = smooth(-2, 8, mp.alt);
    // moonlight washes out the faintest stars; a new moon makes the sky its darkest
    const moonlight = m.illum * moonUp * (1 - day);
    const starVis = clamp((night + twilight * 0.55) * (1 - 0.3 * moonlight) + day * 0.08, 0.06, 1);
    Object.assign(ambient, { sunAlt: s.alt, day, twilight, night, warm, rising: s.rising, moon: m, moonAlt: mp.alt, moonHa: mp.ha, moonUp, moonlight, starVis });
    const r = document.documentElement.style;
    r.setProperty('--bg0', css(cols[0])); r.setProperty('--bg1', css(cols[1])); r.setProperty('--bg2', css(cols[2]));
    // horizon glow: rose-peach at dawn, amber-violet at dusk, a pale aqua haze by day
    const hz = s.rising ? [255, 170, 150] : [255, 160, 110];
    const hzA = warm * 0.32 + day * 0.07;
    const hzC = day > warm ? mix(hz, [150, 230, 230], day) : hz;
    r.setProperty('--horizon', `rgba(${hzC[0]},${hzC[1]},${hzC[2]},${hzA.toFixed(3)})`);
    r.setProperty('--aurora', (0.6 + night * 0.4 - day * 0.2 + (1 - m.illum) * night * 0.15).toFixed(3));
    r.setProperty('--moonlight', moonlight.toFixed(3));
    // glass picks up a little silver under a bright moon, and a little warmth at golden hour
    r.setProperty('--line', `rgba(${mix([255, 255, 255], [255, 226, 190], warm * 0.6).join(',')},${(0.12 + moonlight * 0.05 + warm * 0.03).toFixed(3)})`);
    const b = document.body.classList;
    const tod = day > 0.6 ? 'day' : night > 0.6 ? 'night' : s.rising ? 'dawn' : 'dusk';
    ['tod-dawn', 'tod-day', 'tod-dusk', 'tod-night'].forEach((c) => b.toggle(c, c === 'tod-' + tod));
    b.toggle('moon-new', m.illum < 0.05); b.toggle('moon-full', m.illum > 0.95);
    b.toggle('moon-waxing', m.phase < 0.5); b.toggle('moon-waning', m.phase >= 0.5);
    moonSprite = null; // redraw the sky moon with today's phase
    if (tod !== lastTod) { lastTod = tod; document.dispatchEvent(new CustomEvent('sky:tod', { detail: tod })); }
  }
  // a small moon (and sun) drawn into the sky, where they really are
  let moonSprite = null, spritePhase = -1;
  document.addEventListener('moon:ready', () => { moonSprite = null; });
  function skyMoon(phase) {
    if (moonSprite && Math.abs(spritePhase - phase) < 0.002) return moonSprite;
    const c = document.createElement('canvas');
    drawMoon(c, phase, 56);
    moonSprite = c; spritePhase = phase;
    return c;
  }
  function bodyXY(ha, alt) {
    // east (rising) on the left, west on the right; higher in the sky = nearer the top
    const x = W * (0.5 + ha / (Math.PI * 1.15));
    const y = H * (0.62 - clamp(alt / 70, -0.1, 1) * 0.54);
    return [x, y];
  }
  function drawBodies() {
    const a = ambient;
    // sun: a soft warm glow by day, sinking orange near the horizon
    if (a.sunAlt > -6) {
      const s = sunPos(clock());
      const [x, y] = bodyXY(s.ha, a.sunAlt);
      const vis = smooth(-6, 2, a.sunAlt) * 0.5;
      const low = 1 - smooth(0, 20, a.sunAlt);
      const col = mix([255, 244, 214], [255, 170, 110], low);
      const g = ctx.createRadialGradient(x, y, 0, x, y, 260);
      g.addColorStop(0, `rgba(${col.join(',')},${(vis * 0.55).toFixed(3)})`);
      g.addColorStop(0.12, `rgba(${col.join(',')},${(vis * 0.22).toFixed(3)})`);
      g.addColorStop(1, `rgba(${col.join(',')},0)`);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 260, 0, 6.283); ctx.fill();
    }
    // moon: its real phase, glowing in proportion to how full it is
    if (a.moon && a.moonUp > 0.01) {
      const [x, y] = bodyXY(a.moonHa, a.moonAlt);
      const vis = a.moonUp * (0.35 + 0.5 * (1 - a.day));
      const glowR = 90 + a.moon.illum * 180;
      const g = ctx.createRadialGradient(x, y, 0, x, y, glowR);
      g.addColorStop(0, `rgba(210,235,255,${(0.22 * a.moon.illum * vis).toFixed(3)})`);
      g.addColorStop(1, 'rgba(210,235,255,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, glowR, 0, 6.283); ctx.fill();
      ctx.globalAlpha = vis * 0.6;
      ctx.drawImage(skyMoon(a.moon.phase), x - 28, y - 28, 56, 56);
      ctx.globalAlpha = 1;
    }
  }
  setTimeout(updateAmbient, 0); setInterval(updateAmbient, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) updateAmbient(); });
  document.addEventListener('theme:change', updateAmbient);
  window.Sky = { refresh: updateAmbient, pause(b) { paused = !!b; if (!paused) start(); }, moon, sunSign, drawMoon, ambient, now: () => clock(), preview(d) { clock = d ? () => new Date(d) : () => new Date(); updateAmbient(); if (window.RealSky) RealSky.repaint(); } };
})();
