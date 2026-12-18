// The lighter for the burn ritual: a deep green and brass flip-top lighter with "Bubsy" on it.
// She clicks it to flip the lid open, then clicks to strike the wheel. It takes a few tries to catch
// (a different number each time). The flame is drawn live on the graphics chip, so it never loops.
// Once lit, it carries its flame to the bottom of the page and sets it alight there.
(function () {
  'use strict';

  // The lighter is drawn from painted layers (all cut from one 680 x 900 frame, so they line up):
  // a soft shadow, the wick in its four states, the case with its chimney, the flint wheel, and the lid.
  const IMG = 'img/lighter/';
  const ART = `
<div class="lt-art" aria-hidden="true">
  <img class="lt-l lt-shadow" src="${IMG}shadow.webp" alt="">
  <img class="lt-l lt-wick w-fresh" src="${IMG}wick-fresh.webp" alt="">
  <img class="lt-l lt-wick w-burned" src="${IMG}wick-burned.webp" alt="">
  <img class="lt-l lt-wick w-lit" src="${IMG}wick-lit.webp" alt="">
  <img class="lt-l lt-wick w-ember" src="${IMG}wick-ember.webp" alt="">
  <img class="lt-l lt-body" src="${IMG}body.webp" alt="">
  <div class="lt-l lt-warm"></div>
  <div class="lt-l lt-wheel-clip"><img class="lt-l lt-wheel" src="${IMG}wheel.webp" alt=""></div>
  <img class="lt-l lt-fork" src="${IMG}fork.webp" alt="">
  <img class="lt-l lt-lid" src="${IMG}lid.webp" alt="">
</div>`;
  // decode the layers early so the lighter never pops in half drawn
  let preloaded = false;
  function preload() {
    if (preloaded) return; preloaded = true;
    ['shadow', 'wick-fresh', 'wick-burned', 'wick-lit', 'wick-ember', 'body', 'wheel', 'fork', 'lid'].forEach((n) => { const i = new Image(); i.src = IMG + n + '.webp'; if (i.decode) i.decode().catch(() => {}); });
  }

  // A lighter flame: a teardrop of glowing soot, white-gold in the heart and orange at its skin, a thin blue
  // ring of burning gas at the root, a darker cone of unburnt gas just over the wick, and a tip that tears
  // and flickers in the air. All noise, no images, so it never repeats.
  const FLAME_FS = `precision mediump float;
uniform vec2 uRes, uIn; uniform float uT, uI, uOff;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p) { return n(p) * 0.55 + n(p * 2.07 + 13.1) * 0.28 + n(p * 4.3 + 31.7) * 0.17; }
void main() {
  // the flame is drawn in a box over the wick; the canvas is larger, so the tip and the glow fade out
  // well before its edges and never get clipped
  vec2 U = gl_FragCoord.xy / uRes;
  vec2 uv = vec2((gl_FragCoord.x - (uRes.x - uIn.x) * 0.5) / uIn.x, (gl_FragCoord.y - uOff) / uIn.y);
  // the canvas also reaches a little below the wick, so the glow fades out over the chimney instead of stopping at a line
  float edge = smoothstep(0.0, 0.18, U.x) * smoothstep(1.0, 0.82, U.x) * smoothstep(1.0, 0.78, U.y) * smoothstep(0.0, uOff / uRes.y, U.y);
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
  float halo = exp(-length(vec2(x * 1.25, (y - 0.32 * H) * 0.8)) * 3.4) * 0.3 * I * smoothstep(-0.32, 0.06, y);
  c += vec3(1.0, 0.5, 0.16) * halo;
  c = vec3(1.0) - exp(-c * 1.5);      // gentle tone map, so the heart burns white without hard clipping
  c *= min(1.0, I * 1.2) * edge;
  // a proper premultiplied pixel (alpha as bright as its brightest channel). Alpha 0 with colour worked on
  // Apple Silicon but some Intel/AMD Macs drop such pixels, so the flame vanished there; the canvas adds
  // itself onto what's behind with plus-lighter, so it still glows the same
  gl_FragColor = vec4(c, clamp(max(c.r, max(c.g, c.b)), 0.0, 1.0));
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
    const uRes = gl.getUniformLocation(pr, 'uRes'), uIn = gl.getUniformLocation(pr, 'uIn'), uT = gl.getUniformLocation(pr, 'uT'), uOff = gl.getUniformLocation(pr, 'uOff'), uI = gl.getUniformLocation(pr, 'uI');
    return {
      draw(t, I) { gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        gl.uniform2f(uRes, canvas.width, canvas.height); gl.uniform2f(uIn, canvas.width / BOX_X, canvas.height / BOX_Y / (1 + BELOW)); gl.uniform1f(uOff, canvas.height * BELOW / (1 + BELOW)); gl.uniform1f(uT, t); gl.uniform1f(uI, I); gl.drawArrays(gl.TRIANGLES, 0, 3); },
      dispose() { const e = gl.getExtension('WEBGL_lose_context'); if (e) e.loseContext(); },
    };
  }

  const S = 1.55;                          // flame size
  const K = 0.3;                           // css px per pixel of the painted frame
  const LW = 680 * K, LH = 900 * K;
  const WICK = { x: 353 * K, y: 33 * K };  // top of the wick
  const WHEEL = { x: 566 * K, y: 210 * K };
  const FLAME_W = Math.round(64 * S), FLAME_H = Math.round(108 * S);
  const BOX_X = 2.2, BOX_Y = 1.6, BELOW = 0.2;   // the flame canvas is this much bigger than the flame box; BELOW is extra canvas under the wick

  // rect: the page on screen. Resolves with where the flame touched the page (page coordinates).
  function run({ rect, alive, instant }) {
    const el = document.createElement('div');
    el.className = 'lighter';
    el.innerHTML = ART + `<canvas class="lt-flame"></canvas><canvas class="lt-sparks"></canvas><div class="lt-glow"></div><div class="lt-hint"></div>`;
    preload();
    el.style.setProperty('--s', S);
    el.style.width = LW + 'px'; el.style.height = LH + 'px';
    el.style.setProperty('--wx', WICK.x + 'px'); el.style.setProperty('--wy', WICK.y + 'px');
    el.dataset.wick = Store().get('wickUsed', false) ? 'burned' : 'fresh';
    document.body.appendChild(el);
    const flameCv = el.querySelector('.lt-flame'), sparkCv = el.querySelector('.lt-sparks'), hint = el.querySelector('.lt-hint');
    const dpr = Math.min(2, devicePixelRatio || 1);
    const FCW = Math.round(FLAME_W * BOX_X), FCH = Math.round(FLAME_H * BOX_Y * (1 + BELOW));
    flameCv.width = FCW * dpr; flameCv.height = FCH * dpr;
    Object.assign(flameCv.style, { width: FCW + 'px', height: FCH + 'px', left: (WICK.x - FCW / 2) + 'px', top: (WICK.y + FLAME_H * 0.07 + FCH * BELOW / (1 + BELOW) - FCH) + 'px' });
    const SP = 240; sparkCv.width = SP * dpr; sparkCv.height = SP * dpr;
    Object.assign(sparkCv.style, { width: SP + 'px', height: SP + 'px', left: (WHEEL.x - 20 - SP / 2) + 'px', top: (WHEEL.y - 22 - SP / 2) + 'px' });
    const flame = flameGL(flameCv);
    const sx = sparkCv.getContext('2d'); sx.scale(dpr, dpr);

    // where it sits: in the middle of the page to start, the flame later reaching the page's lower edge
    const place = (cx, wickY) => { el.style.left = (cx - WICK.x) + 'px'; el.style.top = (wickY - WICK.y) + 'px'; };
    // it rests to the right of the page
    const rs = restSpot(rect);
    place(rs.left + WICK.x, rs.top + WICK.y);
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

    if (instant) {      // the little lighter from the page corner has already glided here: take its place without a fade
      el.style.transition = 'none'; el.classList.add('in'); void el.offsetWidth;
      requestAnimationFrame(() => { el.style.transition = ''; });
    } else requestAnimationFrame(() => el.classList.add('in'));
    setTimeout(() => say('Click the lighter to open it'), 700);

    // how many strikes it takes to catch: 1 to 4, usually 2 or 3
    const r = Math.random(), needed = r < 0.18 ? 1 : r < 0.55 ? 2 : r < 0.85 ? 3 : 4;
    let state = 'closed', strikes = 0, busy = false, wheelAng = 0;
    const wheel = el.querySelector('.lt-wheel');

    el.dataset.state = 'closed';
    const lit = new Promise((resolve) => {
      const click = () => {
        if (busy || dead) return;
        if (state === 'closed') {
          state = 'open'; busy = true; el.dataset.state = 'open';
          Sound.lighterOpen();
          el.classList.add('open');
          say('');
          setTimeout(() => { busy = false; say('Now strike it'); }, 520);
        } else if (state === 'open') {
          busy = true; strikes++;
          el.classList.remove('strike'); void el.offsetWidth; el.classList.add('strike');
          wheelAng -= 150 + Math.random() * 70;              // the wheel turns on and stays where her thumb left it
          wheel.style.transform = `rotate(${wheelAng}deg)`;
          if (strikes >= needed) {
            Sound.lighterLight(); burst(26);
            setTimeout(() => { target = 1.25; setTimeout(() => { target = 1; }, 260); }, 90);
            state = 'lit'; el.dataset.state = 'lit'; say(''); setTimeout(() => { el.dataset.wick = 'lit'; }, 90); Store().set('wickUsed', true);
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
      el._act = click;   // used by the Touch Bar buttons Open lighter and Flick lighter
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
          el.dataset.state = 'touch';
          // the Touch Bar button Burn page: the flame goes to the page by itself
          el._act = () => { if (el.dataset.state !== 'touch') return; el.dataset.state = 'burning'; cleanup(); auto(); };
        });
      },
      // after the page has caught: draw back, flip the lid shut, and fade away
      async away() {
        el.dataset.state = 'burning';
        el.classList.add('leaving');
        el.style.top = (parseFloat(el.style.top) + 70) + 'px';
        await new Promise((r2) => setTimeout(r2, 1200));
        target = 0;                                      // the flame dies down and the wick glows a moment
        await new Promise((r2) => setTimeout(r2, 260));
        el.dataset.wick = 'ember';
        await new Promise((r2) => setTimeout(r2, 520));
        Sound.lighterClose(); el.classList.remove('open'); el.classList.add('shut'); I = 0;
        await new Promise((r2) => setTimeout(r2, 500));
        el.classList.add('gone');
        await new Promise((r2) => setTimeout(r2, 1300));
        this.dispose();
      },
      dispose() { dead = true; cancelAnimationFrame(raf); if (flame) flame.dispose(); el.remove(); },
    };
  }

  const Store = () => (window.B && B.Store) || { get: (k, d) => d, set() {} };
  // where the lighter waits beside the pages before it is lit (its top left corner)
  function restSpot(rect) {
    const restX = Math.min(innerWidth - LW / 2 - 20, rect.right + LW / 2 + 40);
    return { left: restX - WICK.x, top: rect.top + rect.height * 0.42 - WICK.y };
  }

  // The little lighter that appears in the corner once she reaches the bottom of her page.
  // It floats beside the burn question, then glides to where the real one waits for the fire.
  function peek(onClick) {
    const el = document.createElement('div');
    el.className = 'lighter lt-peek';
    el.innerHTML = ART;
    el.style.width = LW + 'px'; el.style.height = LH + 'px';
    el.setAttribute('role', 'button'); el.setAttribute('aria-label', 'Burn this page'); el.title = 'Burn this page';
    el.tabIndex = -1;
    document.body.appendChild(el);
    preload();
    const to = (x, y, k) => { el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${k})`; };
    const corner = () => { const k = 0.4; to(innerWidth - LW * k - 30, innerHeight - LH * k - 26, k); };
    corner();
    el.addEventListener('click', () => { if (el.classList.contains('on')) onClick(); });
    addEventListener('resize', () => { if (el.dataset.at === 'corner') corner(); });
    return {
      el,
      show(on) {
        if (on) { el.dataset.wick = Store().get('wickUsed', false) ? 'burned' : 'fresh'; if (el.dataset.at !== 'corner') { el.style.transition = 'none'; corner(); void el.offsetWidth; el.style.transition = ''; } el.dataset.at = 'corner'; }
        el.classList.toggle('on', !!on);
      },
      corner() { el.dataset.at = 'corner'; corner(); },
      beside(box) {     // float at the side of the burn question
        const k = 0.62, r = box.getBoundingClientRect();
        el.dataset.at = 'side';
        to(Math.min(innerWidth - LW * k - 24, r.right + 48), r.top + r.height / 2 - LH * k / 2, k);
      },
      toBurn(rect) { const p = restSpot(rect); el.dataset.at = 'burn'; el.classList.add('slow'); to(p.left, p.top, 1); },
      hide() { el.classList.remove('on', 'slow'); el.dataset.at = ''; },
      get at() { return el.classList.contains('on') ? el.dataset.at : ''; },
    };
  }
  window.Lighter = { run, preload, peek, restSpot };
})();
