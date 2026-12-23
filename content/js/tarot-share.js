/* A picture of a reading, to send to someone or keep. It's drawn here, at full size, from the reading itself:
   her question, the cards where they lay, and the names she'd like on it. */
(function () {
  const { Store, Dates, esc, api } = B;
  const { CARDS, SUITS } = TarotCards;
  const SHAPES = { square: ['Square', 1080, 1080], story: ['Story', 1080, 1920], wide: ['Wide', 1600, 1000] };
  const SERIF = '"Cormorant Garamond", Georgia, serif', SANS = 'Figtree, sans-serif';
  let v = null;

  // pictures read as data, because a canvas that has touched a file by its address can't be saved
  const cache = new Map();
  function pic(url) {
    if (!cache.has(url)) cache.set(url, new Promise((ok, no) => {
      const x = new XMLHttpRequest(); x.open('GET', url); x.responseType = 'blob';
      x.onerror = no;
      x.onload = () => { const f = new FileReader(); f.onerror = no; f.onload = () => { const im = new Image(); im.onload = () => ok(im); im.onerror = no; im.src = String(f.result).replace(/^data:[^;,]*/, 'data:' + (/\.svg$/.test(url) ? 'image/svg+xml' : 'image/webp')); }; f.readAsDataURL(x.response); };
      x.send();
    }));
    return cache.get(url);
  }
  const box = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
  function lines(g, text, max, most) {
    const out = []; let l = '';
    for (const t of text.split(/\s+/)) { const n = l ? l + ' ' + t : t; if (l && g.measureText(n).width > max) { out.push(l); l = t; } else l = n; }
    if (l) out.push(l);
    if (out.length > most) { out.length = most; let e = out[most - 1]; while (e && g.measureText(e + '…').width > max) e = e.slice(0, -1); out[most - 1] = e.trimEnd() + '…'; }
    return out;
  }
  function fit(g, text, max) { let t = text; while (t.length > 2 && g.measureText(t).width > max) t = t.slice(0, -2).trimEnd() + '…'; return t; }

  async function draw(cv, r, o) {
    const [, W, H] = SHAPES[o.shape], d = Tarot.deckOf(r.deck), g = cv.getContext('2d');
    const cards = r.cards, back = await pic(Tarot.back(d));
    const faces = await Promise.all(cards.map((c) => (c.up && Tarot.has(d, c.c) ? pic(Tarot.src(d, c.c)) : null)));
    await Promise.all(['500 40px ' + SERIF, 'italic 400 40px ' + SERIF, '600 20px ' + SANS].map((f) => document.fonts.load(f)));
    cv.width = W; cv.height = H; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    // night, with a few stars that are always the same for this reading
    const bg = g.createRadialGradient(W / 2, H * 0.42, 0, W / 2, H * 0.42, Math.hypot(W, H) * 0.56);
    bg.addColorStop(0, '#1d5063'); bg.addColorStop(0.55, '#0c2b3c'); bg.addColorStop(1, '#050f18'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    let s = (r.id % 2147483646) + 1; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(226,246,244,${0.08 + rnd() * 0.4})`; g.beginPath(); g.arc(rnd() * W, rnd() * H, 0.6 + rnd() * 1.5, 0, 7); g.fill(); }
    // the words on top
    const pad = o.shape === 'story' ? 150 : 76; let y = pad;
    g.fillStyle = '#9be8cf'; g.font = '600 23px ' + SANS; g.fillText(r.name, W / 2, y); y += 14;
    if (o.q && r.q) { g.fillStyle = '#eefaf7'; let px = 52; g.font = `italic 400 ${px}px ${SERIF}`; if (r.q.length > 90) { px = 40; g.font = `italic 400 ${px}px ${SERIF}`; } lines(g, r.q, W - 200, 3).forEach((l) => { y += px * 1.12; g.fillText(l, W / 2, y); }); y += 12; }
    // and the date underneath
    g.fillStyle = 'rgba(226,246,244,0.6)'; g.font = '500 21px ' + SANS;
    g.fillText(Dates.nice(r.d, { month: 'long', day: 'numeric', year: 'numeric' }), W / 2, H - (o.shape === 'story' ? 110 : 52));
    const A = { x: 60, y: y + 26, w: W - 120 }; A.h = H - (o.shape === 'story' ? 160 : 96) - A.y;
    // the cards, as they lay. One long row in a narrow picture is folded into shorter ones
    const main = cards.filter((c) => !c.x).length, spread = TarotSpreads.get(r.spread), lab = o.names ? 74 : 44;
    const size = (P) => { let h = 760, b; do { b = TarotSpreads.boxes(P, h, { ar: d.ar, lab, id: r.spread }); h -= 4; } while (h > 60 && (b.W > A.w || b.H > A.h)); return { ...b, h }; };
    let b = size(TarotSpreads.places(spread, main, cards.length));
    if (Math.max(...b.L.map((p) => p[1])) - b.y0 < b.h * 1.2) for (let k = 2; k <= 4; k++) {
      const n = cards.length, per = Math.ceil(n / k); if (per < 1 || n <= per) continue;
      const P = cards.map((_, i) => { const row = Math.floor(i / per), len = Math.min(per, n - row * per); return [(per - len) / 2 + (i % per), row, 0, 1]; });
      const t = size(P); if (t.h > b.h * 1.25) b = t;
    }
    const ox = A.x + (A.w - b.W) / 2 - b.x0, oy = A.y + (A.h - b.H) / 2 - b.y0, tags = [];
    b.L.forEach(([x, yy, w, h, t], i) => {
      const c = cards[i], cx = ox + x + w / 2, cy = oy + yy + h / 2, rad = Math.min(w, h) * 0.055; if (!c) return;
      g.save(); g.translate(cx, cy); if (t) g.rotate(Math.PI / 2);
      g.save(); g.shadowColor = 'rgba(0,0,0,0.6)'; g.shadowBlur = 34; g.shadowOffsetY = 14; g.fillStyle = '#0c2c3c'; box(g, -w / 2, -h / 2, w, h, rad); g.fill(); g.restore();
      box(g, -w / 2, -h / 2, w, h, rad); g.clip(); if (c.up && c.r) g.rotate(Math.PI);
      const im = c.up ? faces[i] : back;
      if (im) { const iw = im.naturalWidth || 583, ih = im.naturalHeight || 1000, k = Math.max(w / iw, h / ih); g.drawImage(im, -iw * k / 2, -ih * k / 2, iw * k, ih * k); }
      else { const C = CARDS[c.c]; g.fillStyle = '#123a4b'; g.fillRect(-w / 2, -h / 2, w, h); g.fillStyle = SUITS[C.suit].c; g.font = `400 ${w * 0.2}px ${SERIF}`; g.fillText(C.rank, 0, -h * 0.03); g.fillStyle = '#eefaf7'; g.font = `500 ${w * 0.11}px ${SERIF}`; lines(g, C.name, w * 0.85, 2).forEach((l, n) => g.fillText(l, 0, h * 0.08 + n * w * 0.12)); }
      g.restore();
      tags.push({ c, cx, y: t ? cy + w / 2 : oy + yy + h, w: t ? h : w, t });
    });
    tags.forEach(({ c, cx, y: ty, w, t }) => {
      const px = clampPx(w * 0.125);
      // as wide as the space to the next name along
      const room = Math.min(w * 2.2, 2 * Math.min(cx, W - cx) - 30, ...tags.filter((o) => o.c !== c && !o.t && Math.abs(o.y - ty) < lab + 10).map((o) => Math.abs(o.cx - cx) - 12));
      g.font = `500 ${px}px ${SERIF}`; const p = fit(g, c.p, room), nm = o.names && c.up ? CARDS[c.c].name + (c.r ? ', reversed' : '') : '';
      if (t) { g.font = `500 ${px * 0.9}px ${SERIF}`; const s2 = fit(g, nm ? `${c.p}: ${nm}` : c.p, w * 1.8), tw = g.measureText(s2).width; g.fillStyle = 'rgba(6,24,35,0.88)'; box(g, cx - tw / 2 - 12, ty + 7, tw + 24, px * 1.4, px * 0.7); g.fill(); g.fillStyle = '#eefaf7'; g.fillText(s2, cx, ty + 7 + px); return; }
      g.fillStyle = 'rgba(226,246,244,0.92)'; g.fillText(p, cx, ty + 8 + px);
      if (nm) { g.fillStyle = '#9be8cf'; let q = px * 0.78; do { g.font = `600 ${q}px ${SANS}`; q -= 1; } while (q > 11 && g.measureText(nm).width > room); g.fillText(fit(g, nm, room), cx, ty + 12 + px * 2); }
    });
  }
  const clampPx = (n) => Math.max(15, Math.min(30, n));

  function open(r) {
    if (!r || v) return;
    const set = Object.assign({ shape: 'square', q: true, names: true }, Store.get('tarotShare', {}));
    v = document.createElement('div'); v.className = 'da ts'; v.setAttribute('role', 'dialog'); v.setAttribute('aria-label', 'Share this reading');
    const sw = (k, t) => `<button class="tr-opt" data-k="${k}" aria-pressed="${set[k]}"><span><b>${t}</b></span><span class="switch ${set[k] ? 'on' : ''}"></span></button>`;
    v.innerHTML = `<div class="da-box"><div class="ts-pic"><canvas></canvas></div>
      <div class="ts-side"><button class="da-x" aria-label="Close">${I('x')}</button><h2>Share this reading</h2>
        <div class="tz-way ts-shape">${Object.entries(SHAPES).map(([k, x]) => `<button data-s="${k}" class="${k === set.shape ? 'on' : ''}">${x[0]}</button>`).join('')}</div>
        ${r.q ? sw('q', 'Show my question') : ''}${sw('names', 'Show the card names')}
        <div class="ts-do">${api && api.share ? `<button class="btn" id="tsShare">${I('share')}Share</button>` : ''}<button class="btn ghost" id="tsCopy">${I('copy')}Copy picture</button><button class="btn ghost" id="tsSave">${I('download')}${api && api.share ? 'Save to Downloads' : 'Save picture'}</button></div></div></div>`;
    document.body.appendChild(v);
    const cv = v.querySelector('canvas'); let job = Promise.resolve();
    const paint = () => { const o = { ...set }; job = job.catch(() => {}).then(() => v && draw(cv, r, o)); job.then(() => v && v.classList.add('ready'), () => v && B.toast('The picture couldn’t be drawn this time')); return job; };
    const change = (k, x) => { set[k] = x; Store.set('tarotShare', set); Sound.tap(); paint(); };
    v.querySelectorAll('[data-s]').forEach((b) => b.addEventListener('click', () => { v.querySelectorAll('[data-s]').forEach((x) => x.classList.toggle('on', x === b)); change('shape', b.dataset.s); }));
    v.querySelectorAll('[data-k]').forEach((b) => b.addEventListener('click', () => { const x = !set[b.dataset.k]; b.querySelector('.switch').classList.toggle('on', x); b.setAttribute('aria-pressed', x); change(b.dataset.k, x); }));
    const blob = async () => { await job; return new Promise((ok, no) => cv.toBlob((b) => (b ? ok(b) : no(new Error('empty'))), 'image/png')); };
    const name = `Tarot ${r.d} ${r.name}`.replace(/[^\p{L}\p{N} .,-]/gu, '').slice(0, 80) + '.png';
    const act = (id, f) => { const b = v.querySelector(id); if (b) b.addEventListener('click', async () => { if (b.disabled) return; b.disabled = true; try { await f(await blob()); } catch { B.toast('That didn’t work this time. Try again?'); } b.disabled = false; }); };
    act('#tsShare', async (x) => { await api.share.menu(await x.arrayBuffer(), name); });
    act('#tsCopy', async (x) => { if (api && api.share) await api.share.copy(await x.arrayBuffer()); else await navigator.clipboard.write([new ClipboardItem({ 'image/png': x })]); Sound.sparkle(); B.toast('Copied. Paste it anywhere you like'); });
    act('#tsSave', async (x) => {
      if (api && api.share) await api.share.save(await x.arrayBuffer(), name);
      else { const a = document.createElement('a'), u = URL.createObjectURL(x); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 60000); return; }
      Sound.sparkle(); B.toast('Saved to your Downloads');
    });
    const key = (e) => { e.stopImmediatePropagation(); if (e.key === 'Escape') { e.preventDefault(); shut(); } };
    const shut = () => { window.removeEventListener('keydown', key, true); const x = v; v = null; cache.clear(); x.classList.remove('show'); Sound.soft(); setTimeout(() => x.remove(), 300); };
    window.addEventListener('keydown', key, true);
    v.addEventListener('click', (e) => { if (e.target === v || e.target.closest('.da-x')) shut(); });
    paint(); requestAnimationFrame(() => requestAnimationFrame(() => v && v.classList.add('show')));
  }
  window.TarotShare = { open, draw, get isOpen() { return !!v; } };
})();
