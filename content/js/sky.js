/* The night sky behind everything, plus a little real astronomy (moon phase, signs). */
(function () {
  // ---------- starfield ----------
  const cv = document.getElementById('stars');
  const ctx = cv.getContext('2d');
  let W = 0, H = 0, dpr = 1, stars = [], shooters = [], mx = 0, my = 0, tmx = 0, tmy = 0;
  const tints = ['255,255,255', '255,255,255', '255,255,255', '200,255,236', '190,222,255', '255,240,210'];
  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = cv.clientWidth; H = cv.clientHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    const n = Math.round((W * H) / 4200);
    stars = Array.from({ length: n }, () => ({
      x: Math.random() * W, y: Math.random() * H,
      r: Math.random() < 0.92 ? 0.3 + Math.random() * 0.9 : 1.2 + Math.random() * 1.1,
      a: 0.25 + Math.random() * 0.75, t: Math.random() * Math.PI * 2, s: 0.4 + Math.random() * 1.6,
      c: tints[Math.floor(Math.random() * tints.length)], z: 0.2 + Math.random() * 0.8,
    }));
  }
  window.addEventListener('resize', resize);
  window.addEventListener('mousemove', (e) => { tmx = (e.clientX / W - 0.5) * 2; tmy = (e.clientY / H - 0.5) * 2; });
  let last = 0, nextShoot = performance.now() + 4000;
  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden || now - last < 33) return;
    last = now;
    mx += (tmx - mx) * 0.04; my += (tmy - my) * 0.04;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const t = now / 1000;
    for (const s of stars) {
      const tw = 0.55 + 0.45 * Math.sin(t * s.s + s.t);
      const x = s.x - mx * 10 * s.z, y = s.y - my * 8 * s.z;
      ctx.fillStyle = `rgba(${s.c},${(s.a * tw).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(x, y, s.r, 0, 6.283); ctx.fill();
      if (s.r > 1.5) {
        ctx.fillStyle = `rgba(${s.c},${(0.12 * tw).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(x, y, s.r * 4, 0, 6.283); ctx.fill();
      }
    }
    if (now > nextShoot) {
      nextShoot = now + 7000 + Math.random() * 12000;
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
  resize(); requestAnimationFrame(frame);

  // time-of-day tint
  function tint() {
    const h = new Date().getHours();
    document.body.classList.remove('tod-dawn', 'tod-day', 'tod-dusk', 'tod-night');
    document.body.classList.add('tod-' + (h >= 5 && h < 10 ? 'dawn' : h >= 10 && h < 17 ? 'day' : h >= 17 && h < 21 ? 'dusk' : 'night'));
  }
  tint(); setInterval(tint, 60000);

  // ---------- astronomy ----------
  const SYNODIC = 29.530588853;
  const NEW_MOON = Date.UTC(2000, 0, 6, 18, 14) / 86400000;
  const SIGNS = ['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces'];
  const SIGN_GLYPH = ['♈︎', '♉︎', '♊︎', '♋︎', '♌︎', '♍︎', '♎︎', '♏︎', '♐︎', '♑︎', '♒︎', '♓︎'];
  function moon(date = new Date()) {
    const days = date.getTime() / 86400000;
    const age = (((days - NEW_MOON) % SYNODIC) + SYNODIC) % SYNODIC;
    const phase = age / SYNODIC; // 0 new, 0.5 full
    const illum = (1 - Math.cos(phase * 2 * Math.PI)) / 2;
    const waxing = phase < 0.5;
    const name = illum < 0.03 ? 'New Moon' : illum > 0.97 ? 'Full Moon' : Math.abs(illum - 0.5) < 0.04 ? (waxing ? 'First Quarter' : 'Last Quarter')
      : (waxing ? 'Waxing ' : 'Waning ') + (illum < 0.5 ? 'Crescent' : 'Gibbous');
    // moon's ecliptic longitude (good to a degree or so)
    const d = days - 10957.5; // days since J2000
    const rad = Math.PI / 180;
    const L = 218.316 + 13.176396 * d, M = 134.963 + 13.064993 * d;
    const lon = (((L + 6.289 * Math.sin(M * rad)) % 360) + 360) % 360;
    const sign = Math.floor(lon / 30);
    const toFull = ((0.5 - phase + 1) % 1) * SYNODIC;
    const toNew = ((1 - phase) % 1) * SYNODIC;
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

  window.Sky = { moon, sunSign, drawMoon };
})();
