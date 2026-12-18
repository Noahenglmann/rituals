// A real-looking page burn, drawn on the GPU.
// The page gets a "burn map" when the burn starts: when each spot catches. It is seeded at random,
// so the fire starts in different places and creeps in a different pattern every time.
// One shader then draws the scorch ahead of the flame, the glowing edge, the char and its cooling
// embers, the holes, the flames and the smoke. A small particle pass adds sparks and ash.
// Tuned for a 2018 Intel MacBook Pro: everything is texture lookups, no heavy maths per pixel,
// and the resolution steps down by itself if frames start to take too long.
(function () {
  'use strict';

  const VS = `attribute vec2 p; uniform vec2 uRes; varying vec2 vPx;
void main(){ gl_Position = vec4(p, 0.0, 1.0); vPx = vec2((p.x * 0.5 + 0.5) * uRes.x, (0.5 - p.y * 0.5) * uRes.y); }`;

  const FS = `precision highp float;
uniform sampler2D uPaper, uField, uNoise;
uniform vec2 uRes; uniform vec4 uRect; uniform float uT, uTime, uChar, uWind, uScale;
varying vec2 vPx;
float nz(vec2 p) { return texture2D(uNoise, p * 0.00390625).r; }
float fbm(vec2 p) { return nz(p) * 0.5 + nz(p * 2.03 + 17.0) * 0.25 + nz(p * 4.01 + 43.0) * 0.125 + nz(p * 8.07 + 91.0) * 0.0625; }
vec2 fieldAt(vec2 px) {
  vec2 uv = (px - uRect.xy) / uRect.zw;
  vec4 f = texture2D(uField, uv);
  float inside = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
  return vec2(f.r, f.g * inside);
}
vec3 heatCol(float h) {
  vec3 c = mix(vec3(0.35, 0.02, 0.0), vec3(0.95, 0.22, 0.02), smoothstep(0.0, 0.45, h));
  c = mix(c, vec3(1.0, 0.62, 0.16), smoothstep(0.4, 0.85, h));
  return mix(c, vec3(1.0, 0.93, 0.72), smoothstep(0.85, 1.5, h));
}
void main() {
  vec2 px = vPx / uScale;                        // work in CSS pixels whatever the resolution
  vec2 fm = fieldAt(px);
  float F = fm.x, m = fm.y;
  float n1 = fbm(px * 0.045);
  float d = F - uT + (nz(px * 0.8) - 0.5) * 0.008;   // > 0: not burnt yet
  // the paper lifts and curls as the heat reaches it
  float lift = m * smoothstep(0.04, 0.0, d) * step(0.0, d);
  vec2 g = vec2(fieldAt(px + vec2(2.0, 0.0)).x - F, fieldAt(px + vec2(0.0, 2.0)).x - F);
  vec2 gn = g / (length(g) + 1e-5);
  // heat shimmer near the flames
  float shim = (nz(vec2(px.x * 0.09, px.y * 0.09 + uTime * 5.0)) - 0.5) * 2.0 * smoothstep(0.06, 0.0, abs(d));
  vec2 puv = (px - uRect.xy - gn * lift * 6.0 + vec2(0.0, shim)) / uRect.zw;
  vec4 paper = texture2D(uPaper, puv);
  vec3 col = paper.rgb; float a = paper.a;
  // scorch: it browns and darkens in blotches ahead of the edge
  float sc = smoothstep(0.13, 0.0, d) * (0.5 + n1 * 0.9);
  col = mix(col, col * vec3(0.8, 0.56, 0.3), clamp(sc, 0.0, 1.0) * 0.6);
  col = mix(col, vec3(0.2, 0.1, 0.04), smoothstep(0.022, 0.0, d) * 0.9);
  col *= 1.0 + lift * (dot(gn, vec2(-0.6, -0.8)) * 0.45 - 0.2);
  // char: crackled black with a little grey sheen
  float burnt = smoothstep(0.003, -0.004, d);
  float crack = smoothstep(0.46, 0.5, abs(fbm(px * 0.11) - 0.47));
  vec3 charc = vec3(0.04, 0.034, 0.03) + vec3(0.07, 0.065, 0.06) * nz(px * 0.4) * crack;
  col = mix(col, charc, burnt);
  float charW = uChar * (0.7 + 0.7 * n1);
  float depth = clamp(-d / charW, 0.0, 1.0);
  // embers crawl through the char and cool as it ages
  float glint = smoothstep(0.58, 0.86, fbm(px * 0.2 + vec2(uTime * 0.25, -uTime * 0.6))) * pow(1.0 - depth, 1.6) * burnt;
  float flick = 0.8 + 0.4 * nz(px * 0.07 + vec2(0.0, uTime * 9.0));
  float ew = 0.0055 * (0.7 + 0.8 * nz(px * 0.09 + uTime * 1.7));
  float edge = exp(-d * d / (ew * ew)) * flick;
  float glow = exp(-max(0.0, -d) * 60.0) * burnt * 0.55;       // fresh char still glows
  // the char breaks up and falls away, leaving holes with a dull red rim
  float brk = -d - charW + (nz(px * 0.55) - 0.5) * 0.03;
  float gone = smoothstep(-0.006, 0.006, brk);
  float rim = exp(-brk * brk / 0.00006) * 0.5 * (1.0 - smoothstep(0.0, 0.15, -d - charW));
  float heat = (edge * 1.35 + glint * 1.1 + glow + rim) * m * (1.0 - gone * 0.9);
  a *= 1.0 - gone;
  vec3 outc = col * a + heatCol(heat) * heat;
  float outa = a;
  // flames and smoke: look below this pixel for the burning edge, the way real flames rise from it
  float fl = 0.0, sm = 0.0;
  float sway = (nz(vec2(px.y * 0.012 - uTime * 0.6, 3.0)) - 0.5);
  for (int k = 1; k <= 12; k++) {
    float fk = float(k);
    float off = fk * fk * 1.15 + fk * 2.5;
    vec2 sp = px + vec2((sway * 1.6 + uWind) * off * 0.5 + (nz(vec2(px.y * 0.07 + uTime * 4.0, fk * 9.0)) - 0.5) * off * 0.3, off);
    vec2 f = fieldAt(sp);
    float dd = f.x - uT;
    float e = exp(-dd * dd / 0.00018) * f.y;
    float w = exp(-off / 34.0);
    fl += e * w; sm += e * (1.0 - w);
  }
  float tongues = fbm(vec2(px.x * 0.05 + sway * 2.0, px.y * 0.035 + uTime * 2.6));
  float flame = fl * smoothstep(0.22, 0.7, tongues + fl * 0.12) * 0.7;
  float fh = clamp(flame, 0.0, 2.0);
  outc += heatCol(fh * 0.9) * fh * 0.9;
  float smoke = clamp(sm * 0.1, 0.0, 1.0) * smoothstep(0.3, 0.75, fbm(vec2(px.x * 0.02 + uTime * 0.15, px.y * 0.016 + uTime * 0.9))) * 0.4;
  outc = outc * (1.0 - smoke) + vec3(0.3, 0.29, 0.28) * smoke;
  outa = outa + smoke * (1.0 - outa);
  gl_FragColor = vec4(outc, outa);
}`;

  // The glass page turning into paper: a warm light sweeps out from the middle, the glass gives way
  // to the sheet behind it. One pass on the GPU, so it is smooth even on Intel graphics.
  const PIN_FS = `precision mediump float;
uniform sampler2D uGlass, uPaper, uNoise;
uniform vec2 uRes; uniform vec4 uRect; uniform float uK, uScale;
varying vec2 vPx;
float nz(vec2 p) { return texture2D(uNoise, p * 0.00390625).r; }
void main() {
  vec2 px = vPx / uScale;
  vec2 lp = px - uRect.xy, uv = lp / uRect.zw;
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) { gl_FragColor = vec4(0.0); return; }
  vec2 o = uRect.zw * vec2(0.5, 0.42);
  float far = length(vec2(max(o.x, uRect.z - o.x), max(o.y, uRect.w - o.y)) * vec2(1.0, 1.15));
  float thr = length((lp - o) * vec2(1.0, 1.15)) / far * 0.8 + (nz(lp / 90.0 + 11.0) * 0.6 + nz(lp / 40.0 + 37.0) * 0.4) * 0.22;
  float k = uK, t = -0.06 + 1.2 * (k * k * (3.0 - 2.0 * k));
  float d = thr - t;
  float pa = 1.0 - smoothstep(0.0, 0.04, d);
  float s = max(0.0, 1.0 - abs(d - 0.005) / 0.055); s = d > -0.05 && d < 0.06 ? s * s : 0.0;
  vec4 g = texture2D(uGlass, uv); g.rgb *= g.a; g *= max(0.0, 1.0 - k * 1.3);
  vec4 p = texture2D(uPaper, uv); p.rgb *= p.a; p *= pa;
  vec4 c = p + g * (1.0 - p.a);
  c.rgb += vec3(1.0, 0.84, 0.63) * s * 0.37 * max(p.a, 0.4);
  gl_FragColor = c;
}`;

  const PVS = `attribute vec4 aP; attribute vec2 aL; uniform vec2 uRes; uniform float uScale; varying vec2 vL; varying float vK;
void main(){ vec2 q = aP.xy * uScale / uRes; gl_Position = vec4(q.x * 2.0 - 1.0, 1.0 - q.y * 2.0, 0.0, 1.0); gl_PointSize = aP.z * uScale; vL = aL; vK = aP.w; }`;
  const PFS = `precision mediump float; varying vec2 vL; varying float vK;
void main(){
  vec2 c = gl_PointCoord - 0.5;
  if (vK < 0.5) {               // a spark: a hot dot that cools from white-gold to red
    float r = length(c); float a = smoothstep(0.5, 0.0, r); a *= a; float l = vL.x;
    vec3 col = mix(vec3(0.9, 0.18, 0.02), vec3(1.0, 0.85, 0.5), l);
    gl_FragColor = vec4(col * a * l * 1.6, 0.0);
  } else {                      // a flake of ash, turning as it drifts
    float s = sin(vL.y), co = cos(vL.y); vec2 q = vec2(c.x * co - c.y * s, c.x * s + c.y * co);
    float a = smoothstep(0.5, 0.38, abs(q.x)) * smoothstep(0.32, 0.2, abs(q.y + q.x * 0.3));
    a *= min(1.0, vL.x * 2.0) * 0.85;
    vec3 col = mix(vec3(0.07, 0.065, 0.06), vec3(0.8, 0.25, 0.04), smoothstep(0.62, 0.95, vL.x) * smoothstep(0.1, 0.3, abs(q.y)));
    gl_FragColor = vec4(col * a, a);
  }
}`;

  // seeded random numbers, so each burn is its own
  function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; }; }
  function vnoise(rand) {
    const P = new Float32Array(256 * 256); for (let i = 0; i < P.length; i++) P[i] = rand();
    const sm = (t) => t * t * (3 - 2 * t);
    const v = (x, y) => {
      const xi = Math.floor(x), yi = Math.floor(y), xf = sm(x - xi), yf = sm(y - yi);
      const X = xi & 255, Y = yi & 255, X1 = (X + 1) & 255, Y1 = (Y + 1) & 255;
      const a = P[Y * 256 + X], b = P[Y * 256 + X1], c = P[Y1 * 256 + X], d = P[Y1 * 256 + X1];
      return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
    };
    const fbm = (x, y) => v(x, y) * 0.5 + v(x * 2.1 + 5.2, y * 2.1 + 1.3) * 0.25 + v(x * 4.3 + 9.7, y * 4.3 + 3.1) * 0.15 + v(x * 8.9, y * 8.9) * 0.1;
    return { P, fbm };
  }

  // When each spot of the page catches (0 first, 1 last), plus where the paper is.
  // The slow part (the noise that makes the front wander) does not depend on where she lights it,
  // so it is worked out in small slices while she opens the lighter; lighting it is then instant.
  function burnField(W, H, paper, rand, fbm) {
    const C = 3, fw = Math.ceil(W / C), fh = Math.ceil(H / C);
    const mc = document.createElement('canvas'); mc.width = fw; mc.height = fh;
    const mx = mc.getContext('2d', { willReadFrequently: true }); mx.drawImage(paper, 0, 0, fw, fh);
    const alpha = mx.getImageData(0, 0, fw, fh).data;
    const S = Math.max(W, H);
    const warp = 0.06 + rand() * 0.1, sc = 2.2 + rand() * 2.5, finger = 0.12 + rand() * 0.14;
    const ox = rand() * 200, oy = rand() * 200;
    const QX = new Float32Array(fw * fh), QY = new Float32Array(fw * fh), N = new Float32Array(fw * fh);
    let j = 0;
    const f = { C, fw, fh, S, alpha, QX, QY, N, done: false };
    // works for about `ms` and returns true when everything is ready
    f.work = (ms) => {
      const end = performance.now() + ms;
      while (j < fh) {
        for (let i = 0; i < fw; i++) {
          const x = i * C, y = j * C, u = x / S, v = y / S, k = j * fw + i;
          QX[k] = x + (fbm(u * sc + ox, v * sc + oy) - 0.5) * warp * S * 2;
          QY[k] = y + (fbm(u * sc + oy + 31, v * sc + ox + 17) - 0.5) * warp * S * 2;
          N[k] = (fbm(u * 9 + ox, v * 9 + oy) - 0.5) * finger + (fbm(u * 30, v * 30) - 0.5) * 0.03;
        }
        j++;
        if (performance.now() > end) break;
      }
      return (f.done = j >= fh);
    };
    return f;
  }
  function burnMap(W, H, fld, rand, ignite) {
    while (!fld.work(1e9));
    const { C, fw, fh, S, alpha, QX, QY, N } = fld;
    // where it catches: one to three spots, usually low down or at an edge, a little apart in time
    const pts = [];
    const nIgn = ignite ? (rand() < 0.25 ? 2 : 1) : 1 + Math.floor(rand() * rand() * 3.2);
    if (ignite) pts.push({ x: ignite.x, y: ignite.y, delay: 0 });
    for (let i = pts.length; i < nIgn; i++) {
      const side = rand();
      let x, y;
      if (side < 0.55) { x = 0.1 + rand() * 0.8; y = 0.9 + rand() * 0.12; }          // bottom edge
      else if (side < 0.75) { x = rand() < 0.5 ? -0.02 + rand() * 0.1 : 0.92 + rand() * 0.1; y = 0.45 + rand() * 0.55; } // a side
      else if (side < 0.9) { x = rand() < 0.5 ? 0.02 : 0.98; y = rand() < 0.5 ? 0.98 : 0.02; } // a corner
      else { x = 0.25 + rand() * 0.5; y = 0.3 + rand() * 0.5; }                         // a spark lands in the middle
      pts.push({ x: x * W, y: y * H, delay: i === 0 ? 0 : (ignite ? 0.3 : 0.12) + rand() * 0.25 });
    }
    const upFast = 0.6 + rand() * 0.15;
    const F = new Float32Array(fw * fh);
    let max = 0, min = 1e9;
    for (let k = 0; k < F.length; k++) {
      const qx = QX[k], qy = QY[k];
      let best = 1e9;
      for (const p of pts) {
        const dy = qy - p.y, dx = qx - p.x;
        const dd = Math.hypot(dx, dy * (dy < 0 ? upFast : 1.35)) / S + p.delay;   // fire climbs faster than it falls
        if (dd < best) best = dd;
      }
      const f = best + N[k];
      F[k] = f;
      if (alpha[k * 4 + 3] > 20 && f < min) min = f;
    }
    // scale so the last few percent of the page catch together at 1 (no long wait for one stubborn corner)
    { const v = []; for (let k = 0; k < F.length; k += 7) if (alpha[k * 4 + 3] > 20) v.push(F[k]); v.sort((a, b) => a - b); max = v[Math.floor(v.length * 0.985)] || 1; }
    const R = new Float32Array(fw * fh * 4);
    for (let k = 0; k < F.length; k++) { R[k * 4] = Math.min(1, (F[k] - min) / (max - min)); R[k * 4 + 1] = alpha[k * 4 + 3] / 255; R[k * 4 + 3] = 1; }
    return { R, fw, fh, C };
  }

  function compile(gl, vs, fs) {
    const mk = (t, s) => { const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh)); return sh; };
    const pr = gl.createProgram(); gl.attachShader(pr, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, mk(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    return pr;
  }

  // prepare(opts) sets up the page's GPU canvas ahead of time: shaders compiled and warmed, textures
  // uploaded, the slow part of the burn map worked out in slices. It then shows the glass page turning
  // into paper (paperIn), and start() lights it without a hitch.
  // opts: rect (page rect on screen), paper (canvas, device px), dpr.
  // start opts: light (element whose opacity follows the fire), alive() -> false to stop early,
  // ignite {x, y} (where she lit it), ash (an ashField), duration (ms of spreading fire)
  function prepare(opts) {
    const { rect, paper } = opts;
    const W = Math.round(rect.width), H = Math.round(rect.height);
    const PAD = { l: 60, r: 60, t: 170, b: 30 };
    const CW = W + PAD.l + PAD.r, CH = H + PAD.t + PAD.b;
    const cv = document.createElement('canvas');
    cv.className = 'burn-canvas';
    Object.assign(cv.style, { left: (rect.left - PAD.l) + 'px', top: (rect.top - PAD.t) + 'px', width: CW + 'px', height: CH + 'px', transformOrigin: `${PAD.l + W / 2}px ${PAD.t + H / 2}px` });
    if (opts.transform) cv.style.transform = opts.transform;
    const gl = cv.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false, powerPreference: 'default' });
    if (!gl) return null;
    // keep the frame well inside 16 ms on Intel graphics: about a million pixels at most
    let scale = Math.min(opts.dpr || 1, 1.5, Math.sqrt(1.1e6 / (CW * CH)));
    const size = () => { cv.width = Math.round(CW * scale); cv.height = Math.round(CH * scale); gl.viewport(0, 0, cv.width, cv.height); };
    let prog, pprog, iprog;
    try { prog = compile(gl, VS, FS); pprog = compile(gl, PVS, PFS); iprog = compile(gl, VS, PIN_FS); } catch (e) { console.warn('burn shader', e); return null; }
    size();

    const seed = (Math.random() * 4294967295) >>> 0, rand = rng(seed);
    const { P, fbm } = vnoise(rand);
    const fld = burnField(W, H, paper, rand, fbm);

    const tex = (unit, filter, wrap) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap); return t; };
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    // 0: the paper
    tex(0, gl.LINEAR, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, paper);
    // 1: the burn map (float when the GPU allows it, otherwise 8-bit). Until it is lit: nothing burns.
    const fieldTex = tex(1, gl.LINEAR, gl.CLAMP_TO_EDGE);
    const fl = gl.getExtension('OES_texture_float') && gl.getExtension('OES_texture_float_linear');
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 0, 255]));
    // 2: tiling noise
    tex(2, gl.LINEAR, gl.REPEAT);
    { const b = new Uint8Array(256 * 256 * 4); for (let i = 0; i < P.length; i++) b[i * 4] = b[i * 4 + 1] = b[i * 4 + 2] = Math.round(P[i] * 255);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, b); }
    // 3: the glass page, for the turn into paper
    const glassTex = tex(3, gl.LINEAR, gl.CLAMP_TO_EDGE);
    if (opts.glass) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, opts.glass);

    const quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const U = {}; ['uPaper', 'uField', 'uNoise', 'uRes', 'uRect', 'uT', 'uTime', 'uChar', 'uWind', 'uScale'].forEach((n) => { U[n] = gl.getUniformLocation(prog, n); });
    const IU = {}; ['uGlass', 'uPaper', 'uNoise', 'uRes', 'uRect', 'uK', 'uScale'].forEach((n) => { IU[n] = gl.getUniformLocation(iprog, n); });
    const PU = { uRes: gl.getUniformLocation(pprog, 'uRes'), uScale: gl.getUniformLocation(pprog, 'uScale') };
    const aPos = gl.getAttribLocation(prog, 'p'), aIPos = gl.getAttribLocation(iprog, 'p'), aP = gl.getAttribLocation(pprog, 'aP'), aL = gl.getAttribLocation(pprog, 'aL');
    const MAXP = 700, pdata = new Float32Array(MAXP * 6), pbuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, pbuf); gl.bufferData(gl.ARRAY_BUFFER, pdata.byteLength, gl.DYNAMIC_DRAW);
    const wind = (rand() - 0.5) * 0.5, charW = 0.09 + rand() * 0.05;

    const drawIn = (k) => {
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(iprog); gl.disable(gl.BLEND);
      gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.enableVertexAttribArray(aIPos); gl.vertexAttribPointer(aIPos, 2, gl.FLOAT, false, 0, 0);
      gl.uniform1i(IU.uGlass, 3); gl.uniform1i(IU.uPaper, 0); gl.uniform1i(IU.uNoise, 2);
      gl.uniform2f(IU.uRes, cv.width, cv.height); gl.uniform4f(IU.uRect, PAD.l, PAD.t, W, H);
      gl.uniform1f(IU.uK, k); gl.uniform1f(IU.uScale, cv.width / CW);
      gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disableVertexAttribArray(aIPos);
    };
    const drawBurn = (T, time) => {
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(prog); gl.disable(gl.BLEND);
      gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.enableVertexAttribArray(aPos); gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
      gl.uniform1i(U.uPaper, 0); gl.uniform1i(U.uField, 1); gl.uniform1i(U.uNoise, 2);
      gl.uniform2f(U.uRes, cv.width, cv.height); gl.uniform4f(U.uRect, PAD.l, PAD.t, W, H);
      gl.uniform1f(U.uT, T); gl.uniform1f(U.uTime, time); gl.uniform1f(U.uChar, charW); gl.uniform1f(U.uWind, wind); gl.uniform1f(U.uScale, cv.width / CW);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.disableVertexAttribArray(aPos);
    };
    // warm the burn shader now (drivers finish compiling on first use), then show the glass page
    drawBurn(-1, 0); if (opts.glass) drawIn(0);
    document.body.appendChild(cv);
    // the noise for the burn map, a few milliseconds each frame
    let pump = 0;
    const work = () => { if (!fld.work(4)) pump = requestAnimationFrame(work); };
    pump = requestAnimationFrame(work);

    let disposed = false;
    const dispose = () => { if (disposed) return; disposed = true; cancelAnimationFrame(pump); const ext = gl.getExtension('WEBGL_lose_context'); cv.remove(); if (ext) ext.loseContext(); };

    // the glass page becomes the sheet of paper, settling as if laid on a table
    // settle: false lands it square, exactly where the page it becomes sits
    function paperIn(ms = 1500, o = {}) {
      const settle = o.settle !== false;
      cv.animate([
        { transform: 'perspective(1400px) rotateX(0deg) scale(1)', offset: 0 },
        { transform: 'perspective(1400px) rotateX(7deg) translateY(-6px) scale(0.985)', offset: 0.45 },
        { transform: settle ? 'perspective(1400px) rotateX(0deg) rotate(-0.6deg) scale(0.99)' : 'perspective(1400px) rotateX(0deg) scale(1)', offset: 1 },
      ], { duration: ms + 200, easing: 'cubic-bezier(.3,.7,.2,1)', fill: 'forwards' });
      return new Promise((res) => {
        let t0 = 0;
        const step = (now) => {
          if (disposed) return res();
          if (!t0) t0 = now;
          const k = Math.min(1, (now - t0) / ms);
          drawIn(k);
          if (k < 1) requestAnimationFrame(step);
          else { gl.deleteTexture(glassTex); res(); }
        };
        requestAnimationFrame(step);
      });
    }

    function start(o = {}) {
      const map = burnMap(W, H, fld, rand, o.ignite);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, fieldTex);
      if (fl) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, map.fw, map.fh, 0, gl.RGBA, gl.FLOAT, map.R);
      else { const b = new Uint8Array(map.R.length); for (let i = 0; i < b.length; i++) b[i] = Math.round(map.R[i] * 255); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, map.fw, map.fh, 0, gl.RGBA, gl.UNSIGNED_BYTE, b); }
      const SPREAD = o.duration || 25500, TAIL = 1800;
      const parts = [];
      const cellF = (i) => map.R[i * 4], cellM = (i) => map.R[i * 4 + 1];
      const nCells = map.fw * map.fh;
      let t0 = 0, endAt = 0, last = 0, frames = 0, stopped = false;
      const recent = [];
      return {
        canvas: cv,
        done: new Promise((res) => {
          const frame = (now) => {
            if (stopped || disposed) return res(false);
            if (o.alive && !o.alive()) { stopped = true; return res(false); }
            if (!t0) { t0 = now; last = now; }
            const s = now - t0, dt = Math.min(0.05, (now - last) / 1000); last = now;
            // keep it smooth: when frames start to miss 60 fps, draw at a lower resolution
            frames++;
            if (frames > 10) {
              recent.push(dt > 0.0205 ? 1 : 0); if (recent.length > 40) recent.shift();
              if (recent.length >= 20 && recent.reduce((a, b) => a + b, 0) > 6 && scale > 0.6) { scale *= 0.85; size(); recent.length = 0; }
            }
            const u = s / SPREAD;
            const T = -0.012 + 1.22 * (0.45 * u + 0.55 * u * u);      // slow to catch, then it takes hold
            // sparks from the burning edge, ash from char breaking away
            let onEdge = 0;
            for (let k = 0; k < 90; k++) {
              const i = (Math.random() * nCells) | 0; if (cellM(i) < 0.5) continue;
              const d = cellF(i) - T;
              const x = (i % map.fw) * map.C + PAD.l, y = ((i / map.fw) | 0) * map.C + PAD.t;
              if (Math.abs(d) < 0.012) {
                onEdge++;
                if (parts.length < MAXP && Math.random() < 0.35) parts.push({ x, y, vx: (Math.random() - 0.5) * 30 + wind * 60, vy: -(20 + Math.random() * 60), life: 1, dec: 0.35 + Math.random() * 0.6, sz: 2 + Math.random() * 2.6, k: 0, rot: 0, w: 0 });
              } else if (d < -charW * 0.85 && d > -charW * 1.05 && Math.random() < (o.ash ? 0.14 : 0.09)) {
                const vx = (Math.random() - 0.5) * 14 + wind * 30, vy = -(8 + Math.random() * 26);
                if (o.ash) o.ash.add(rect.left - PAD.l + x, rect.top - PAD.t + y, vx, vy);
                else if (parts.length < MAXP) parts.push({ x, y, vx, vy, life: 1, dec: 0.18 + Math.random() * 0.25, sz: 4 + Math.random() * 7, k: 1, rot: Math.random() * 6.28, w: (Math.random() - 0.5) * 4 });
              }
            }
            let n = 0, nAsh = 0;
            for (let i = parts.length - 1; i >= 0; i--) {
              const p = parts[i];
              p.life -= p.dec * dt; if (p.life <= 0 || p.y < -20) { parts.splice(i, 1); continue; }
              const tw = Math.sin(now / 260 + p.x * 0.05) * (p.k ? 10 : 22);
              p.vy -= (p.k ? 6 : 34) * dt; p.vx += (tw + wind * 20) * dt;
              if (p.k) p.vy += Math.max(0, 1 - p.life * 1.6) * 30 * dt;   // old ash starts to fall
              p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.w * dt;
              if (p.k) nAsh++;
            }
            // ash first (normal blend), sparks on top (light)
            for (let pass = 1; pass >= 0; pass--) for (const p of parts) if (p.k === pass) {
              const q = n * 6; pdata[q] = p.x; pdata[q + 1] = p.y; pdata[q + 2] = p.sz * (p.k ? 1 : 0.6 + p.life * 0.6); pdata[q + 3] = p.k; pdata[q + 4] = p.life; pdata[q + 5] = p.rot; n++;
            }
            drawBurn(T, s / 1000);
            if (n) {
              gl.useProgram(pprog); gl.enable(gl.BLEND);
              gl.bindBuffer(gl.ARRAY_BUFFER, pbuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, pdata.subarray(0, n * 6));
              gl.enableVertexAttribArray(aP); gl.vertexAttribPointer(aP, 4, gl.FLOAT, false, 24, 0);
              gl.enableVertexAttribArray(aL); gl.vertexAttribPointer(aL, 2, gl.FLOAT, false, 24, 16);
              gl.uniform2f(PU.uRes, cv.width, cv.height); gl.uniform1f(PU.uScale, cv.width / CW);
              gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
              if (nAsh) gl.drawArrays(gl.POINTS, 0, nAsh);
              gl.blendFunc(gl.ONE, gl.ONE);
              if (n > nAsh) gl.drawArrays(gl.POINTS, nAsh, n - nAsh);
              gl.disableVertexAttribArray(aP); gl.disableVertexAttribArray(aL);
            }
            if (o.light) o.light.style.opacity = (Math.min(1, onEdge / 9) * (0.75 + Math.random() * 0.25)).toFixed(2);
            if (T > 1 + charW * 1.45 + 0.04 && !endAt) endAt = s;
            if (!endAt || s < endAt + TAIL) requestAnimationFrame(frame); else res(true);
          };
          requestAnimationFrame(frame);
        }),
        stop() { stopped = true; },
        dispose,
      };
    }
    return { canvas: cv, paperIn, start, dispose };
  }
  // all in one, for a page that is already paper
  function run(opts) {
    const pr = prepare(opts); if (!pr) return null;
    return pr.start(opts);
  }

  // Ash that stays in the air after the burn. It drifts on its own, and moving the mouse through it
  // blows it around. Drawn with plain 2D canvas: a few hundred small flakes is light work.
  function ashField() {
    const cv = document.createElement('canvas'); cv.className = 'ash-field';
    const dpr = Math.min(1.5, devicePixelRatio || 1);   // small dark flakes: no need for full retina
    let W = 0, H = 0;
    const size = () => { W = innerWidth; H = innerHeight; cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px'; };
    size(); addEventListener('resize', size);
    document.body.appendChild(cv);
    const cx = cv.getContext('2d');
    const MAX = 520, flakes = [];
    let mx = -1e4, my = -1e4, mvx = 0, mvy = 0, lastMove = 0, raf = 0, dead = false, fade = 1, fading = false, last = performance.now();
    const shape = () => { const n = 5 + (Math.random() * 3 | 0), pts = []; for (let i = 0; i < n; i++) { const a = i / n * 6.283 + Math.random() * 0.6, r = 0.55 + Math.random() * 0.45; pts.push([Math.cos(a) * r, Math.sin(a) * r * (0.45 + Math.random() * 0.4)]); } return pts; };
    const add = (x, y, vx, vy) => {
      if (flakes.length >= MAX) flakes.splice(0, 1);
      const g = Math.random() < 0.2 ? 70 + Math.random() * 60 : 14 + Math.random() * 30;
      flakes.push({ x, y, vx, vy, r: Math.random() < 0.3 ? 1 + Math.random() * 1.2 : 2.5 + Math.random() * 6, rot: Math.random() * 6.28, w: (Math.random() - 0.5) * 2, heat: Math.random() < 0.5 ? 0.5 + Math.random() * 0.5 : 0, pts: shape(),
        c: `rgb(${g + 6},${g + 2},${g})`, ph: Math.random() * 100, lift: 1 });
    };
    const onMove = (e) => {
      const now = performance.now(), dt = Math.max(8, now - lastMove);
      if (mx > -1e3) { mvx = mvx * 0.5 + (e.clientX - mx) / dt * 1000 * 0.5; mvy = mvy * 0.5 + (e.clientY - my) / dt * 1000 * 0.5; }
      mx = e.clientX; my = e.clientY; lastMove = now;
    };
    addEventListener('pointermove', onMove);
    const step = (now) => {
      if (dead) return;
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (now - lastMove > 60) { mvx *= 0.85; mvy *= 0.85; }
      if (fading) fade = Math.max(0, fade - dt / 3.5);
      if (!flakes.length && !fading) { raf = requestAnimationFrame(step); return; }
      cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, W, H);
      const t = now / 1000, R = 150;
      for (const f of flakes) {
        // rising heat fades; then it just floats, turning slowly in the still air
        f.lift = Math.max(0, f.lift - dt * 0.12);
        const drift = Math.sin(t * 0.4 + f.ph) * 6, bob = Math.cos(t * 0.31 + f.ph * 1.7) * 4;
        f.vx += (drift - f.vx * 0.6) * dt; f.vy += ((-14 * f.lift + bob + (1 - f.lift) * 1.5) - f.vy * 0.6) * dt;
        // the mouse: a soft breath that pushes flakes along the way it moves, swirling them a little
        const dx = f.x - mx, dy = f.y - my, d2 = dx * dx + dy * dy;
        if (d2 < R * R) {
          const k = 1 - Math.sqrt(d2) / R, sp = Math.hypot(mvx, mvy);
          if (sp > 20) {
            f.vx += (mvx * 0.9 + dx * 2) * k * k * dt * 3; f.vy += (mvy * 0.9 + dy * 2) * k * k * dt * 3;
            f.w += (Math.random() - 0.5) * k * 8 * dt * 10;
          }
        }
        f.vx *= Math.pow(0.35, dt); f.vy *= Math.pow(0.35, dt); f.w *= Math.pow(0.6, dt);
        f.x += f.vx * dt; f.y += f.vy * dt; f.rot += f.w * dt;
        if (f.x < -20) f.x = W + 20; if (f.x > W + 20) f.x = -20; if (f.y < -20) f.y = H + 20; if (f.y > H + 20) f.y = -20;
        f.heat = Math.max(0, f.heat - dt * 0.08);
        // draw: a curled flake, darker in the middle, its edge lit as it turns
        const sh = Math.abs(Math.sin(f.rot * 0.7 + f.ph));
        cx.save(); cx.translate(f.x, f.y); cx.rotate(f.rot); cx.scale(f.r, f.r * (0.35 + 0.65 * sh));
        cx.beginPath(); f.pts.forEach((p, i) => (i ? cx.lineTo(p[0], p[1]) : cx.moveTo(p[0], p[1]))); cx.closePath();
        cx.globalAlpha = 0.9 * fade; cx.fillStyle = f.c; cx.fill();
        cx.globalAlpha = (0.18 + sh * 0.35) * fade; cx.lineWidth = 0.16; cx.strokeStyle = '#c9c3bb'; cx.stroke();
        if (f.heat > 0.02) {   // a last ember still glowing in it
          cx.globalCompositeOperation = 'lighter'; cx.globalAlpha = f.heat * (0.6 + 0.4 * Math.sin(t * 9 + f.ph)) * fade;
          cx.fillStyle = '#ff7a2a'; cx.beginPath(); cx.arc(f.pts[0][0] * 0.4, f.pts[0][1] * 0.4, 0.28, 0, 6.283); cx.fill();
          cx.globalCompositeOperation = 'source-over';
        }
        cx.restore();
      }
      cx.globalAlpha = 1;
      if (fading && fade <= 0) return api.dispose();
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    const api = {
      add,
      count: () => flakes.length,
      // a soft breath outward from (x, y): flakes near it are pushed away and set turning, more the closer they are
      gust(x, y, strength = 1, reach = 420) {
        for (const f of flakes) {
          const dx = f.x - x, dy = f.y - y, d = Math.hypot(dx, dy) || 1;
          if (d > reach) continue;
          const k = Math.pow(1 - d / reach, 1.4) * strength * (0.7 + Math.random() * 0.6);
          f.vx += dx / d * 260 * k; f.vy += dy / d * 200 * k - 30 * k;
          f.w += (Math.random() - 0.5) * 10 * k;
        }
      },
      // sprinkle a few more where the page was, so the air is full when the fire is done
      scatter(rect, n) { for (let i = 0; i < n; i++) add(rect.left + Math.random() * rect.width, rect.top + Math.random() * rect.height * 0.9, (Math.random() - 0.5) * 10, -(4 + Math.random() * 10)); },
      fadeOut() { fading = true; return new Promise((res) => setTimeout(res, 3600)); },
      dispose() { dead = true; cancelAnimationFrame(raf); removeEventListener('pointermove', onMove); removeEventListener('resize', size); cv.remove(); },
    };
    return api;
  }

  window.BurnGL = { prepare, run, ashField };
})();
