// The lighter for the burn ritual: a brushed-chrome flip-top lighter with "Bubsy" engraved on it.
// She clicks it to flip the lid open, then clicks to strike the wheel. It takes a few tries to catch
// (a different number each time). The flame is drawn live on the graphics chip, so it never loops.
// Once lit, it carries its flame to the bottom of the page and sets it alight there.
(function () {
  'use strict';

  const SVG = `
<svg class="lt-svg" viewBox="0 0 120 200" width="120" height="200" aria-hidden="true">
  <defs>
    <linearGradient id="ltChrome" x1="0" x2="1" y1="0" y2="0">
      <stop offset="0" stop-color="#5b6166"/><stop offset="0.07" stop-color="#a9afb4"/><stop offset="0.17" stop-color="#eef1f3"/>
      <stop offset="0.27" stop-color="#c3c8cc"/><stop offset="0.42" stop-color="#8d9398"/><stop offset="0.58" stop-color="#dfe3e6"/>
      <stop offset="0.7" stop-color="#f7f9fa"/><stop offset="0.8" stop-color="#a2a8ad"/><stop offset="0.93" stop-color="#6d7378"/><stop offset="1" stop-color="#4a4f53"/>
    </linearGradient>
    <linearGradient id="ltInsert" x1="0" x2="1" y1="0" y2="0">
      <stop offset="0" stop-color="#4c5156"/><stop offset="0.2" stop-color="#b7bcc0"/><stop offset="0.45" stop-color="#7c8287"/>
      <stop offset="0.7" stop-color="#d2d6d9"/><stop offset="1" stop-color="#4f5459"/>
    </linearGradient>
    <linearGradient id="ltShade" x1="0" x2="0" y1="0" y2="1">
      <stop offset="0" stop-color="#fff" stop-opacity="0.35"/><stop offset="0.12" stop-color="#fff" stop-opacity="0"/>
      <stop offset="0.85" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.35"/>
    </linearGradient>
    <linearGradient id="ltWarm" x1="0" x2="0" y1="0" y2="1">
      <stop offset="0" stop-color="#ffb25a" stop-opacity="0.55"/><stop offset="1" stop-color="#ff8a3a" stop-opacity="0"/>
    </linearGradient>
    <filter id="ltBrush" x="0" y="0" width="1" height="1">
      <feTurbulence type="fractalNoise" baseFrequency="0.9 0.012" numOctaves="2" seed="7" result="t"/>
      <feColorMatrix in="t" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.22 0" result="w"/>
      <feComposite in="w" in2="SourceGraphic" operator="in" result="wb"/>
      <feBlend in="SourceGraphic" in2="wb" mode="screen"/>
    </filter>
    <clipPath id="ltWheelClip"><rect x="82" y="47" width="11" height="15" rx="2"/></clipPath>
  </defs>
  <ellipse cx="60" cy="194" rx="44" ry="5" fill="#000" opacity="0.35"/>
  <!-- the chimney insert, seen once the lid is open -->
  <g class="lt-insert">
    <rect x="30" y="44" width="50" height="40" rx="2" fill="url(#ltInsert)"/>
    <g fill="#16181a" opacity="0.9">
      <circle cx="37" cy="55" r="2.6"/><circle cx="46" cy="55" r="2.6"/><circle cx="64" cy="55" r="2.6"/><circle cx="73" cy="55" r="2.6"/>
      <circle cx="37" cy="64" r="2.6"/><circle cx="46" cy="64" r="2.6"/><circle cx="64" cy="64" r="2.6"/><circle cx="73" cy="64" r="2.6"/>
      <circle cx="37" cy="73" r="2.6"/><circle cx="46" cy="73" r="2.6"/><circle cx="64" cy="73" r="2.6"/><circle cx="73" cy="73" r="2.6"/>
    </g>
    <rect x="30" y="44" width="50" height="40" rx="2" fill="url(#ltShade)"/>
    <rect x="53" y="38" width="5" height="8" rx="2" fill="#3a2f27"/><rect x="53.6" y="38" width="3.6" height="3" rx="1.5" fill="#1d1712"/>
    <rect x="80" y="44" width="15" height="22" rx="2" fill="url(#ltInsert)"/>
    <g clip-path="url(#ltWheelClip)"><rect x="82" y="40" width="11" height="40" fill="#3b3f43"/>
      <g class="lt-teeth" stroke="#c9ced2" stroke-width="0.9" opacity="0.8">
        <path d="M82 41h11M82 44h11M82 47h11M82 50h11M82 53h11M82 56h11M82 59h11M82 62h11M82 65h11M82 68h11M82 71h11M82 74h11"/>
      </g></g>
    <rect x="82" y="47" width="11" height="15" rx="2" fill="url(#ltShade)"/>
    <circle cx="87.5" cy="54.5" r="1.4" fill="#e8ecee"/>
  </g>
  <!-- the case -->
  <g class="lt-body">
    <rect x="22" y="84" width="76" height="106" rx="9" fill="url(#ltChrome)" filter="url(#ltBrush)"/>
    <rect x="22" y="84" width="76" height="106" rx="9" fill="url(#ltShade)"/>
    <rect x="22.5" y="84.5" width="75" height="105" rx="8.5" fill="none" stroke="#fff" stroke-opacity="0.25"/>
    <path d="M26 86h68" stroke="#2b2f33" stroke-width="1.2" opacity="0.7"/>
    <g class="lt-engrave">
      <path d="M44 117 q16 -6 32 0" fill="none" stroke="#fff" stroke-opacity="0.55" stroke-width="0.7" transform="translate(0 0.7)"/>
      <path d="M44 117 q16 -6 32 0" fill="none" stroke="#33383c" stroke-opacity="0.7" stroke-width="0.7"/>
      <text x="60" y="145" text-anchor="middle" class="lt-name lt-name-hi">Bubsy</text>
      <text x="60" y="144.3" text-anchor="middle" class="lt-name">Bubsy</text>
      <g transform="translate(60 162)"><path d="M-3 0a3.4 3.4 0 1 0 3.2 -4.6a2.7 2.7 0 1 1 -3.2 4.6z" fill="#2f3438" opacity="0.65"/></g>
    </g>
    <rect class="lt-warm" x="22" y="84" width="76" height="60" rx="9" fill="url(#ltWarm)" opacity="0"/>
  </g>
  <!-- the lid, hinged at the right -->
  <g class="lt-lid">
    <path d="M22 84 V49 a9 9 0 0 1 9 -9 H89 a9 9 0 0 1 9 9 V84 Z" fill="url(#ltChrome)" filter="url(#ltBrush)"/>
    <path d="M22 84 V49 a9 9 0 0 1 9 -9 H89 a9 9 0 0 1 9 9 V84 Z" fill="url(#ltShade)"/>
    <path d="M22.5 84 V49 a8.5 8.5 0 0 1 8.5 -8.5 H89 a8.5 8.5 0 0 1 8.5 8.5 V84" fill="none" stroke="#fff" stroke-opacity="0.3"/>
    <path d="M24 82.6h72" stroke="#1f2326" stroke-width="1.4" opacity="0.8"/>
    <rect x="96" y="70" width="4" height="16" rx="1.5" fill="#8d9398"/>
  </g>
</svg>`;

  // A lighter flame: a teardrop of glowing soot, white-gold in the heart and orange at its skin, a thin blue
  // ring of burning gas at the root, a darker cone of unburnt gas just over the wick, and a tip that tears
  // and flickers in the air. All noise, no images, so it never repeats.
  const FLAME_FS = `precision mediump float;
uniform vec2 uRes; uniform float uT, uI;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p) { return n(p) * 0.55 + n(p * 2.07 + 13.1) * 0.28 + n(p * 4.3 + 31.7) * 0.17; }
void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  float x = (uv.x - 0.5) * 2.0;
  float y = (uv.y - 0.06) / 0.9;
  float I = max(uI, 0.0), t = uT;
  // breathing height, a slow sway and quick licks that grow toward the top
  float H = max(0.05, I) * (0.93 + 0.07 * n(vec2(t * 5.3, 1.7)) + 0.03 * sin(t * 17.0));
  float yy = y / H;
  float Y = clamp(yy, 0.0, 1.2);
  float sway = (n(vec2(t * 0.9, 4.0)) - 0.5) * 0.55 + (n(vec2(t * 2.9, 8.0)) - 0.5) * 0.22;
  float lick = (fbm(vec2(Y * 3.2 - t * 6.5, x * 1.5 + t * 0.7)) - 0.5);
  float qx = x - sway * Y * Y * 0.8 - lick * 0.26 * pow(Y, 1.7);
  // teardrop: round at the root, drawn to a point
  float w = 0.62 * pow(clamp(Y + 0.03, 0.0, 1.0), 0.42) * pow(clamp(1.0 - Y, 0.0, 1.0), 0.62) + 0.004;
  float d = abs(qx) / w;
  float inside = smoothstep(1.0, 0.72, d) * smoothstep(-0.02, 0.02, yy);
  // the tip tears into tongues that come and go
  float tear = fbm(vec2(qx * 5.0, Y * 3.0 - t * 7.5));
  inside *= smoothstep(0.0, 0.35, (1.0 - Y) * 1.6 + tear * 0.9 - 0.25);
  // temperature: hottest low in the middle, cooling to orange at the skin and red-orange at the top
  float core = smoothstep(0.85, 0.0, d) * smoothstep(0.08, 0.3, Y) * smoothstep(0.92, 0.35, Y);
  vec3 col = mix(vec3(1.0, 0.38, 0.06), vec3(1.0, 0.66, 0.22), smoothstep(0.95, 0.2, Y));
  col = mix(col, vec3(1.0, 0.86, 0.55), core);
  col = mix(col, vec3(1.0, 0.97, 0.88), core * core * 0.7);
  float lum = inside * (0.65 + 0.55 * core) * (0.85 + 0.3 * fbm(vec2(qx * 3.0, Y * 2.0 - t * 4.0)));
  // the darker cone of gas that hasn't caught yet, right over the wick
  lum *= 1.0 - 0.55 * smoothstep(0.55, 0.0, d) * smoothstep(0.26, 0.04, Y);
  // the blue root
  float rr = length(vec2(qx / 0.5, (yy - 0.05) / 0.11));
  float blue = smoothstep(1.2, 0.6, rr) * smoothstep(0.2, 0.8, rr) * smoothstep(0.2, 0.0, yy) * smoothstep(-0.05, 0.02, yy);
  vec3 c = col * lum * 1.5 + vec3(0.16, 0.3, 1.0) * blue * 0.45;
  // a soft glow in the air around it
  float halo = exp(-length(vec2(x * 1.25, (y - 0.32 * H) * 0.8)) * 3.4) * 0.3 * I;
  c += vec3(1.0, 0.5, 0.16) * halo;
  c = vec3(1.0) - exp(-c * 1.5);      // gentle tone map, so the heart burns white without hard clipping
  gl_FragColor = vec4(c * min(1.0, I * 1.2), 0.0);
}`;

  function flameGL(canvas) {
    const gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false });
    if (!gl) return null;
    const mk = (t, s) => { const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); return sh; };
    const pr = gl.createProgram();
    gl.attachShader(pr, mk(gl.VERTEX_SHADER, 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }'));
    gl.attachShader(pr, mk(gl.FRAGMENT_SHADER, FLAME_FS)); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
    gl.useProgram(pr);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    const uRes = gl.getUniformLocation(pr, 'uRes'), uT = gl.getUniformLocation(pr, 'uT'), uI = gl.getUniformLocation(pr, 'uI');
    return {
      draw(t, I) { gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        gl.uniform2f(uRes, canvas.width, canvas.height); gl.uniform1f(uT, t); gl.uniform1f(uI, I); gl.drawArrays(gl.TRIANGLES, 0, 3); },
      dispose() { const e = gl.getExtension('WEBGL_lose_context'); if (e) e.loseContext(); },
    };
  }

  const S = 1.4;            // drawn size of the lighter
  const WICK = { x: 55.5 * S, y: 40 * S };
  const FLAME_W = Math.round(64 * S), FLAME_H = Math.round(108 * S);

  // rect: the page on screen. Resolves with where the flame touched the page (page coordinates).
  function run({ rect, alive }) {
    const el = document.createElement('div');
    el.className = 'lighter';
    el.innerHTML = SVG + `<canvas class="lt-flame"></canvas><canvas class="lt-sparks"></canvas><div class="lt-glow"></div><div class="lt-hint"></div>`;
    el.style.setProperty('--s', S);
    document.body.appendChild(el);
    const flameCv = el.querySelector('.lt-flame'), sparkCv = el.querySelector('.lt-sparks'), hint = el.querySelector('.lt-hint');
    const dpr = Math.min(2, devicePixelRatio || 1);
    flameCv.width = FLAME_W * dpr; flameCv.height = FLAME_H * dpr;
    Object.assign(flameCv.style, { width: FLAME_W + 'px', height: FLAME_H + 'px', left: (WICK.x - FLAME_W / 2) + 'px', top: (WICK.y - FLAME_H * 0.93) + 'px' });
    const SP = 240; sparkCv.width = SP * dpr; sparkCv.height = SP * dpr;
    Object.assign(sparkCv.style, { width: SP + 'px', height: SP + 'px', left: (87 * S - SP / 2) + 'px', top: (48 * S - SP / 2) + 'px' });
    const flame = flameGL(flameCv);
    const sx = sparkCv.getContext('2d'); sx.scale(dpr, dpr);

    // where it sits: in the middle of the page to start, the flame later reaching the page's lower edge
    const LW = 120 * S, LH = 200 * S;
    const place = (cx, wickY) => { el.style.left = (cx - WICK.x) + 'px'; el.style.top = (wickY - WICK.y) + 'px'; };
    // it rests to the right of the page
    const restX = Math.min(innerWidth - LW / 2 - 20, rect.right + LW / 2 + 40);
    place(restX, rect.top + rect.height * 0.42);
    const say = (t) => { hint.classList.remove('show'); setTimeout(() => { hint.textContent = t; if (t) hint.classList.add('show'); }, 220); };

    let I = 0, target = 0, sparks = [], raf = 0, t0 = performance.now(), dead = false, lastNow = t0;
    const loop = (now) => {
      if (dead) return;
      const dt = Math.min(0.05, (now - lastNow) / 1000); lastNow = now;
      I += (target - I) * Math.min(1, dt * (target > I ? 9 : 14));
      if (flame && (I > 0.003 || target > 0)) flame.draw((now - t0) / 1000, I);
      else if (flame) flame.draw(0, 0);
      el.style.setProperty('--fire', I.toFixed(3));
      // sparks off the wheel
      sx.clearRect(0, 0, SP, SP);
      if (sparks.length) {
        sx.globalCompositeOperation = 'lighter';
        for (let i = sparks.length - 1; i >= 0; i--) {
          const p = sparks[i];
          p.life -= dt * p.dec; if (p.life <= 0) { sparks.splice(i, 1); continue; }
          const ox = p.x, oy = p.y;
          p.vy += 260 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
          sx.strokeStyle = `rgba(255,${170 + 80 * p.life | 0},${90 + 120 * p.life | 0},${p.life})`;
          sx.lineWidth = 1.2 * p.life + 0.3; sx.beginPath(); sx.moveTo(ox, oy); sx.lineTo(p.x, p.y); sx.stroke();
        }
        sx.globalCompositeOperation = 'source-over';
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    const burst = (n) => {
      for (let i = 0; i < n; i++) {
        const a = -Math.PI * (0.55 + Math.random() * 0.5), v = 90 + Math.random() * 260;
        sparks.push({ x: SP / 2 - 6, y: SP / 2 - 6, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, dec: 1.6 + Math.random() * 2.2 });
      }
    };

    requestAnimationFrame(() => el.classList.add('in'));
    setTimeout(() => say('Click the lighter to open it'), 700);

    // how many strikes it takes to catch: 1 to 4, usually 2 or 3
    const r = Math.random(), needed = r < 0.18 ? 1 : r < 0.55 ? 2 : r < 0.85 ? 3 : 4;
    let state = 'closed', strikes = 0, busy = false;

    const lit = new Promise((resolve) => {
      const click = () => {
        if (busy || dead) return;
        if (state === 'closed') {
          state = 'open'; busy = true;
          Sound.lighterOpen();
          el.classList.add('open');
          say('');
          setTimeout(() => { busy = false; say('Now strike it'); }, 520);
        } else if (state === 'open') {
          busy = true; strikes++;
          el.classList.remove('strike'); void el.offsetWidth; el.classList.add('strike');
          if (strikes >= needed) {
            Sound.lighterLight(); burst(26);
            setTimeout(() => { target = 1.25; setTimeout(() => { target = 1; }, 260); }, 90);
            state = 'lit'; say('');
            el.style.cursor = 'default';
            setTimeout(() => { busy = false; resolve(); }, 900);
          } else {
            Sound.lighterFlick(); burst(10 + (Math.random() * 14 | 0));
            if (Math.random() < 0.5) { target = 0.3; setTimeout(() => { target = 0; }, 120); }   // a flash that doesn't take
            setTimeout(() => { busy = false; }, 260);
            if (strikes === 2) say('Again');
          }
        }
      };
      el.addEventListener('click', click);
      el.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); click(); } });
      el.tabIndex = 0;
      setTimeout(() => { try { el.focus({ preventScroll: true }); } catch {} }, 400);
    });

    return {
      el,
      // carry the flame to the page and touch it to the lower edge; resolves with that point (page coordinates)
      async touch() {
        await lit;
        if (dead || (alive && !alive())) return null;
        say('Drag the flame onto the page, or click to let it light itself');
        const tipOff = { x: WICK.x, y: WICK.y - FLAME_H * 0.62 };      // the hot tip of the flame, within the lighter
        return new Promise((resolve) => {
          let drag = null;
          const auto = async () => {
            const x = rect.width * (0.3 + Math.random() * 0.4), y = rect.height * 0.94;
            el.classList.add('moving'); say('');
            place(rect.left + x, rect.top + y + FLAME_H * 0.62);
            await new Promise((r2) => setTimeout(r2, 1500));
            resolve({ x, y });
          };
          const down = (e) => {
            if (e.button !== 0) return;
            e.preventDefault();
            const b = el.getBoundingClientRect();
            drag = { sx: e.clientX, sy: e.clientY, ox: e.clientX - b.left, oy: e.clientY - b.top, moved: false };
            el.setPointerCapture(e.pointerId);
          };
          const move = (e) => {
            if (!drag) return;
            if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 5) return;
            if (!drag.moved) { drag.moved = true; el.classList.add('dragging'); say(''); }
            el.style.left = (e.clientX - drag.ox) + 'px'; el.style.top = (e.clientY - drag.oy) + 'px';
            const tx = e.clientX - drag.ox + tipOff.x, ty = e.clientY - drag.oy + tipOff.y;
            el.classList.toggle('over', tx > rect.left && tx < rect.right && ty > rect.top && ty < rect.bottom);
          };
          const up = (e) => {
            if (!drag) return;
            const d = drag; drag = null; el.classList.remove('dragging');
            if (!d.moved) { cleanup(); return auto(); }
            const tx = e.clientX - d.ox + tipOff.x, ty = e.clientY - d.oy + tipOff.y;
            if (tx > rect.left + 4 && tx < rect.right - 4 && ty > rect.top + 4 && ty < rect.bottom - 4) {
              cleanup(); el.classList.remove('over');
              setTimeout(() => resolve({ x: tx - rect.left, y: ty - rect.top }), 700);   // hold the flame there a moment
            } else say('Bring the flame onto the page');
          };
          const cleanup = () => { el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); };
          el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up);
          el.style.cursor = 'grab';
        });
      },
      // after the page has caught: draw back, flip the lid shut, and fade away
      async away() {
        el.classList.add('leaving');
        el.style.top = (parseFloat(el.style.top) + 70) + 'px';
        await new Promise((r2) => setTimeout(r2, 1400));
        Sound.lighterClose(); el.classList.remove('open'); target = 0; I = 0;
        await new Promise((r2) => setTimeout(r2, 500));
        el.classList.add('gone');
        await new Promise((r2) => setTimeout(r2, 1300));
        this.dispose();
      },
      dispose() { dead = true; cancelAnimationFrame(raf); if (flame) flame.dispose(); el.remove(); },
    };
  }

  window.Lighter = { run };
})();
