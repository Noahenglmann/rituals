/* Hold a stone today: pick a stone to carry an intention through the day.
   Pictures: content/stones/<id>.png when they exist, otherwise a drawn gem in the stone's colours. */
(function () {
  const STONES = [
    { id: 'clear-quartz', note: 'B', name: 'Clear quartz', intention: 'Clarity', line: 'I see my path clearly.', shape: 'point', c: ['#ffffff', '#cfe6f2', '#8fb3c9'],
      what: 'Clear quartz is pure silicon dioxide, one of the most common minerals on Earth. It grows as six-sided crystals that end in a point.',
      history: 'The word crystal comes from the Greek krystallos, meaning ice, because the ancient Greeks believed clear quartz was water frozen so hard it could never melt. It was carved into crystal balls for scrying, and today its steady vibration keeps time inside quartz watches.',
      use: 'Often called the master healer, clear quartz is said to amplify whatever intention you hold with it. Carry it when you want to think clearly and see the next step.' },
    { id: 'rose-quartz', note: 'F', name: 'Rose quartz', intention: 'Love and self-compassion', line: 'I am gentle with myself.', shape: 'tumble', c: ['#ffe3ec', '#f5a9c0', '#d77898'],
      what: 'Rose quartz is a soft pink quartz. Its colour comes from tiny traces of minerals inside the crystal, which also give it a cloudy, glowing look.',
      history: 'It has been carved into beads and charms for thousands of years. A Greek legend tells that Aphrodite cut herself on a briar while rushing to save Adonis, and their blood stained white quartz pink.',
      use: 'Known as the stone of love, it is held to open the heart, starting with love for yourself. Carry it on days when you need softness.' },
    { id: 'amethyst', note: 'A', name: 'Amethyst', intention: 'Calm', line: 'I am at peace.', shape: 'cluster', c: ['#efdcff', '#b07ee0', '#6d3fa6'],
      what: 'Amethyst is purple quartz. Its colour comes from traces of iron inside the crystal, deepened by natural radiation in the earth over millions of years.',
      history: 'Its name comes from the Greek amethystos, meaning not drunk. The Greeks believed it kept the mind clear, and carved wine cups from it. Later, bishops wore it in their rings, and it is February’s birthstone.',
      use: 'Amethyst is the classic stone of calm, said to quiet a busy mind and help with rest. Hold it when you want to slow down.' },
    { id: 'citrine', note: 'E', name: 'Citrine', intention: 'Abundance and success', line: 'I welcome abundance.', shape: 'point', c: ['#fff4c4', '#f2c34e', '#c98a1e'],
      what: 'Citrine is golden yellow quartz. Natural citrine is rare, and much of what you find is amethyst that the earth or a jeweller has gently heated.',
      history: 'Its name comes from the French citron, meaning lemon. Shopkeepers traditionally kept a piece in the till, which earned it the nickname “the merchant’s stone”. It is one of November’s birthstones.',
      use: 'Citrine is linked to sunshine, abundance and success. Carry it when you’re working towards something and want to feel open to good things.' },
    { id: 'black-tourmaline', note: 'C', name: 'Black tourmaline', intention: 'Protection', line: 'I am safe and protected.', shape: 'column', c: ['#5a6068', '#25292e', '#0b0d10'],
      what: 'Black tourmaline, also called schorl, grows as long, striped columns. It is one of the most common tourmalines in the world.',
      history: 'The name comes from the Sinhalese turmali, a word gem traders in Sri Lanka used for mixed stones. When warmed, tourmaline becomes electrically charged, and 18th-century Dutch traders used it to pull ash out of their pipes.',
      use: 'It is the best known protection stone, said to absorb heavy energy and keep you grounded. Carry it into days that feel crowded or tense.' },
    { id: 'green-aventurine', note: 'F', name: 'Green aventurine', intention: 'Luck and opportunity', line: 'I am open to new opportunities.', shape: 'tumble', c: ['#d8f7df', '#64c48a', '#2c8455'],
      what: 'Green aventurine is quartz filled with tiny flakes of green mica, which make it sparkle softly when it catches the light.',
      history: 'Its name comes from the Italian a ventura, meaning by chance, after a sparkling glass made by accident in Venice in the 1700s. The stone was named after the glass, which is why it is tied to luck.',
      use: 'Often called the stone of opportunity, it is carried for luck and fresh chances. Hold it when you want to say yes to something new.' },
    { id: 'tigers-eye', note: 'E', name: 'Tiger’s eye', intention: 'Courage and confidence', line: 'I act with courage.', shape: 'tumble', c: ['#f2c779', '#b9792c', '#5b3512'],
      what: 'Tiger’s eye is quartz that has grown around fine mineral fibres. As you turn it, a band of light glides across the stone, like the eye of a cat.',
      history: 'Ancient Egyptians set it in the eyes of statues to suggest a watchful, all-seeing gaze, and Roman soldiers are said to have carried it into battle for bravery.',
      use: 'Tiger’s eye is the stone of courage and self-belief. Carry it on a day when you need to be brave or stand a little taller.' },
    { id: 'carnelian', note: 'D', name: 'Carnelian', intention: 'Motivation and creativity', line: 'I take action today.', shape: 'tumble', c: ['#ffc7a1', '#e76a35', '#9d2f12'],
      what: 'Carnelian is a warm orange-red chalcedony, a kind of quartz made of crystals too small to see, coloured by iron.',
      history: 'People have treasured it for thousands of years. Ancient Egyptians made it into amulets, and Romans carved it into signet rings because hot sealing wax doesn’t stick to it.',
      use: 'Carnelian is the stone of motivation and creative fire. Hold it when you want to begin something, make something, or simply get moving.' },
    { id: 'lapis-lazuli', note: 'G', name: 'Lapis lazuli', intention: 'Truth and wisdom', line: 'I speak my truth.', shape: 'tumble', c: ['#7fa2ff', '#2846b4', '#122062'],
      what: 'Lapis lazuli is a deep blue rock, mostly the mineral lazurite, often flecked with gold-coloured pyrite like stars in a night sky.',
      history: 'It has been mined in the mountains of Afghanistan for over 6,000 years. It lines the eyes and stripes of Tutankhamun’s golden mask, and was ground into ultramarine, the precious blue that Renaissance painters saved for the robes of saints.',
      use: 'Lapis is the stone of truth and wisdom, linked to the throat and third eye. Carry it when you want to speak honestly and trust what you know.' },
    { id: 'moonstone', note: 'A', name: 'Moonstone', intention: 'New beginnings', line: 'I begin again.', shape: 'round', c: ['#ffffff', '#e4ecf5', '#a9c6ea'],
      what: 'Moonstone is a feldspar made of thin layers. Light scatters between them, giving it a soft blue sheen that seems to float under the surface.',
      history: 'The Romans believed moonstone was formed from frozen moonlight. It is sacred in Hindu tradition, and Art Nouveau jewellers loved it for its glow.',
      use: 'Linked to the moon’s cycles, moonstone is the stone of new beginnings and gentle intuition. Hold it when you’re starting a fresh chapter.' },
    { id: 'smoky-quartz', note: 'C', name: 'Smoky quartz', intention: 'Letting go', line: 'I release what no longer serves me.', shape: 'point', c: ['#e8d6c2', '#8a6a4e', '#3e2c1f'],
      what: 'Smoky quartz is quartz that natural radiation deep in the earth has darkened, from a pale haze to rich chocolate brown.',
      history: 'It is Scotland’s national gem, set into kilt pins and called cairngorm after the mountains where it was found. In 12th-century China, judges wore flat panes of smoky quartz as early sunglasses to hide their expressions.',
      use: 'Smoky quartz is the stone of release, said to gently draw out worry and help you let go. Carry it when you’re ready to put something down.' },
    { id: 'hematite', note: 'C', name: 'Hematite', intention: 'Focus and grounding', line: 'I am grounded and focused.', shape: 'round', c: ['#eef1f5', '#8c949e', '#2f343a'],
      what: 'Hematite is iron oxide. Polished, it shines like silver metal, and it feels surprisingly heavy in your hand.',
      history: 'Its name comes from the Greek haima, meaning blood, because the powdered stone is deep red. That red powder is ochre, one of the first paints humans used on cave walls.',
      use: 'Hematite is the grounding stone, said to bring scattered thoughts back down to earth. Hold it when you need to focus.' },
    { id: 'selenite', note: 'B', name: 'Selenite', intention: 'Cleansing and reset', line: 'I clear my energy and start fresh.', shape: 'wand', c: ['#ffffff', '#eef3f6', '#c4d2db'],
      what: 'Selenite is a clear, satiny form of gypsum. It is soft enough to scratch with a fingernail and dissolves in water, so it is best kept dry.',
      history: 'It is named after Selene, the Greek goddess of the moon, for its soft glow. In the Cave of Crystals in Naica, Mexico, selenite beams grow up to 12 metres long.',
      use: 'Selenite is the stone of cleansing, said to clear stale energy and reset a space. Hold it when you want to begin the day fresh.' },
  ];
  const HZ = { C: 261.63, D: 293.66, E: 329.63, F: 349.23, G: 392.0, A: 440.0, B: 493.88 };
  const byId = (id) => STONES.find((s) => s.id === id);

  // A drawn gem, used until the stone pictures arrive.
  function gemSvg(s) {
    const [hi, mid, lo] = s.c, g = 'g' + s.id.replace(/\W/g, '');
    const defs = `<defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${hi}"/><stop offset=".55" stop-color="${mid}"/><stop offset="1" stop-color="${lo}"/></linearGradient>
      <radialGradient id="${g}s" cx=".35" cy=".3" r=".5"><stop offset="0" stop-color="#fff" stop-opacity=".85"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>`;
    const facet = 'fill="#fff" fill-opacity=".18"';
    const shapes = {
      point: `<path d="M50 6 L70 30 L70 86 L50 96 L30 86 L30 30 Z" fill="url(#${g})"/><path d="M50 6 L70 30 L50 38 Z" ${facet}/><path d="M50 38 L50 96" stroke="#fff" stroke-opacity=".25"/><path d="M30 30 L50 38 L70 30" fill="none" stroke="#fff" stroke-opacity=".35"/>`,
      column: `<path d="M36 10 L64 10 L72 22 L72 90 L28 90 L28 22 Z" fill="url(#${g})"/><path d="M36 22 V90 M50 22 V90 M64 22 V90" stroke="#fff" stroke-opacity=".12"/><path d="M28 22 L72 22" stroke="#fff" stroke-opacity=".25"/>`,
      wand: `<rect x="38" y="4" width="24" height="92" rx="6" fill="url(#${g})"/><path d="M44 8 V92 M50 6 V94 M56 8 V92" stroke="#fff" stroke-opacity=".35"/>`,
      round: `<ellipse cx="50" cy="52" rx="38" ry="36" fill="url(#${g})"/>`,
      tumble: `<path d="M22 46 C20 24 44 12 64 18 C84 24 86 50 78 68 C70 86 44 92 30 80 C20 72 23 60 22 46 Z" fill="url(#${g})"/>`,
      cluster: `<path d="M50 8 L62 30 L62 80 L38 80 L38 30 Z" fill="url(#${g})"/><path d="M26 34 L36 48 L36 84 L18 84 L18 48 Z" fill="url(#${g})" opacity=".9"/><path d="M74 30 L84 46 L84 84 L64 84 L64 46 Z" fill="url(#${g})" opacity=".9"/><path d="M50 8 L62 30 L50 34 Z" ${facet}/><rect x="12" y="80" width="78" height="10" rx="5" fill="${lo}" opacity=".7"/>`,
    };
    return `<svg viewBox="0 0 100 100" class="gem">${defs}${shapes[s.shape] || shapes.tumble}<ellipse cx="40" cy="34" rx="16" ry="12" fill="url(#${g}s)"/></svg>`;
  }
  // Picture of a stone: the PNG if it is there, the drawn gem if not.
  const HAS = {};
  function pic(s, cls = '') {
    return `<span class="stone-pic ${cls}" data-stone="${s.id}">${HAS[s.id] ? `<img src="stones/${s.id}.png" alt="">` : gemSvg(s)}</span>`;
  }
  // look for the stone pictures once; swap them in wherever they're already showing
  STONES.forEach((s) => {
    const im = new Image();
    im.onload = () => {
      HAS[s.id] = true;
      document.querySelectorAll(`.stone-pic[data-stone="${s.id}"]`).forEach((el) => { el.innerHTML = `<img src="stones/${s.id}.png" alt="">`; });
    };
    im.src = `stones/${s.id}.png`;
  });

  const today = () => B.Dates.today();
  // how long she holds each stone: stoneTime[day] is a list of { id, from, to } (ms); the open one has no 'to' yet
  const endOfDay = (d) => { const t = new Date(d + 'T00:00:00'); t.setDate(t.getDate() + 1); return t.getTime(); };
  function timeStop(at = Date.now()) {
    const T = B.Store.get('stoneTime', {}); let changed = false;
    for (const [d, list] of Object.entries(T)) for (const x of list) if (!x.to) { x.to = Math.min(at, endOfDay(d)); changed = true; }
    if (changed) B.Store.set('stoneTime', T);
  }
  function timeStart(id) {
    timeStop();
    const T = B.Store.get('stoneTime', {}), d = today();
    (T[d] = T[d] || []).push({ id, from: Date.now() });
    B.Store.set('stoneTime', T);
  }
  // milliseconds held per stone on a day
  function timeOn(d) {
    const out = {}, now = Date.now(), end = endOfDay(d);
    for (const x of (B.Store.get('stoneTime', {}))[d] || []) out[x.id] = (out[x.id] || 0) + Math.max(0, (x.to || Math.min(now, end)) - x.from);
    return out;
  }
  // the stone she held longest that day (days before timing began: the one she picked)
  function mostHeld(d) {
    const t = timeOn(d), ids = Object.keys(t);
    if (ids.length) return byId(ids.sort((a, b) => t[b] - t[a])[0]) || null;
    const l = [].concat((B.Store.get('stoneLog', {}))[d] || []);
    if (l.length) return byId(l[l.length - 1]) || null;
    const h = B.Store.get('stone', null); return h && h.day === d ? byId(h.id) || null : null;
  }
  function held() { const h = B.Store.get('stone', null); return h && h.day === today() ? byId(h.id) : null; }

  function detail(s) {
    const cur = held();
    const box = B.modal(`<div class="stone-detail" style="--sc:${s.c[1]}">
        <div class="sd-pic">${pic(s, 'big')}</div>
        <div class="eyebrow">${B.esc(s.intention)}</div>
        <h2>${B.esc(s.name)}</h2>
        <p class="sd-line">“${B.esc(s.line)}”</p>
        <div class="sd-text">
          <p>${B.esc(s.what)}</p>
          <h4>A little history</h4><p>${B.esc(s.history)}</p>
          <h4>Holding it today</h4><p>${B.esc(s.use)}</p>
        </div>
        <div class="actions">${cur && cur.id === s.id ? '<button class="btn ghost" data-close>Close</button><button class="btn ghost" id="sdLet">Set it down</button>' : `<button class="btn ghost" data-close>Not today</button><button class="btn" id="sdHold">Hold this stone today</button>`}</div>
      </div>`);
    const h = box.querySelector('#sdHold'); if (h) h.addEventListener('click', () => hold(s, box.querySelector('.sd-pic .stone-pic')));
    const l = box.querySelector('#sdLet'); if (l) l.addEventListener('click', () => { B.Store.set('stone', null); timeStop(); document.dispatchEvent(new Event('stone:change')); B.closeModal(); Sound.soft(); paintBadge(); refreshHome(); });
  }

  // Selecting a stone: it lifts out of the card and floats up to the top right, where it stays all day.
  function hold(s, fromEl) {
    B.Store.set('stone', { day: today(), id: s.id });
    document.dispatchEvent(new Event('stone:change'));
    timeStart(s.id);
    // every stone she holds is kept for the day, in the order she picked them up
    { const log = B.Store.get('stoneLog', {}), t = today(); const day = [].concat(log[t] || []).filter((x) => x !== s.id); day.push(s.id); log[t] = day; B.Store.set('stoneLog', log); }
    const from = fromEl.getBoundingClientRect();
    const fly = document.createElement('div');
    fly.className = 'stone-fly';
    fly.innerHTML = pic(s);
    Object.assign(fly.style, { left: from.left + 'px', top: from.top + 'px', width: from.width + 'px', height: from.height + 'px', '--sc': s.c[1] });
    document.body.appendChild(fly);
    B.closeModal();
    Sound.stoneOf(s.id, HZ[s.note] || 330);
    paintBadge(true);
    const badge = document.getElementById('stoneBadge');
    const to = badge.querySelector('.stone-pic').getBoundingClientRect();
    const dx = to.left + to.width / 2 - (from.left + from.width / 2), dy = to.top + to.height / 2 - (from.top + from.height / 2), k = to.width / from.width;
    fly.animate([
      { transform: 'translate(0,0) scale(1)', filter: 'drop-shadow(0 0 0 transparent)' },
      { transform: `translate(${dx * 0.35}px, ${dy * 0.15 - 60}px) scale(1.15)`, filter: `drop-shadow(0 0 30px ${s.c[1]})`, offset: 0.35 },
      { transform: `translate(${dx}px, ${dy}px) scale(${k})`, filter: `drop-shadow(0 0 14px ${s.c[1]})` },
    ], { duration: 1600, easing: 'cubic-bezier(.45,0,.2,1)', fill: 'forwards' }).onfinish = () => {
      fly.remove();
      badge.classList.add('arrive');
      B.burstAt(badge.querySelector('.stone-pic'), 16, 60);
      setTimeout(() => badge.classList.remove('arrive'), 1400);
      speak(s, badge);
    };
    refreshHome();
  }

  // The stone speaks: its words rise out of it, glowing in its colour, word by word, then sink back in.
  function speak(s, badge) {
    const old = document.querySelector('.stone-say'); if (old) old.remove();
    const at = badge.querySelector('.stone-pic').getBoundingClientRect();
    const el = document.createElement('div');
    el.className = 'stone-say';
    el.style.setProperty('--sc', s.c[1]);
    el.style.setProperty('--sc2', s.c[2] || s.c[1]);
    const words = (t, d0) => t.split(' ').map((w, i) => `<span style="animation-delay:${(d0 + i * 0.09).toFixed(2)}s">${B.esc(w)}</span>`).join(' ');
    const head = `You’re holding ${s.name} today.`;
    el.innerHTML = `<div class="ss-beam"></div><div class="ss-body"><div class="ss-h">${words(head, 0.35)}</div><div class="ss-l">${words(s.line, 0.45 + head.split(' ').length * 0.09)}</div></div>`;
    Object.assign(el.style, { right: Math.max(12, innerWidth - at.right - 6) + 'px', top: (at.bottom + 8) + 'px', '--ox': (at.left + at.width / 2) + 'px' });
    document.body.appendChild(el);
    const ox = el.getBoundingClientRect(); el.style.transformOrigin = `${at.left + at.width / 2 - ox.left}px -${at.height / 2 + 8}px`;
    requestAnimationFrame(() => el.classList.add('show'));
    setTimeout(() => { el.classList.remove('show'); el.classList.add('back'); }, 5600);
    setTimeout(() => el.remove(), 6800);
  }

  // the card's frequency switch: plays this stone's frequency, the same one as in Music > Frequencies
  const sFreq = (s) => s && (window.STONE_FREQS || {})[s.id];
  const freqOn = (s) => { const f = sFreq(s), F = window.Focus && Focus.Freqs; return !!(f && F && F.playing && F.cur === f.file); };
  function freqBtn(s) {
    const f = sFreq(s); if (!f) return '<span></span>';
    return `<button class="sb-freq" aria-pressed="false"><i class="sb-freq-sw"></i>${String(f.hz).replace(/\.0+$/, '')} Hz</button>`;
  }
  function syncFreq() {
    const b = document.querySelector('#stoneBadge .sb-freq'); if (!b) return;
    const on = freqOn(held()); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
    b.title = on ? 'Turn this stone’s frequency off' : 'Play this stone’s frequency';
  }
  function toggleFreq(s) {
    const f = sFreq(s), F = window.Focus && Focus.Freqs; if (!f || !F) return;
    const on = !freqOn(s);
    F.pick(on ? f.file : null);
    if (Sound.stepToggle) Sound.stepToggle('stoneFreq', on, 0.6);
    B.Store.set('focusMusic', F.playing || Focus.Tracks.playing || Focus.Fx.playing);
    syncFreq();
    document.dispatchEvent(new Event('sound:change'));
  }
  document.addEventListener('sound:change', syncFreq);

  function paintBadge(hidden) {
    let badge = document.getElementById('stoneBadge');
    const s = held();
    if (!s) { if (badge) badge.remove(); return; }
    if (!badge) {
      badge = document.createElement('div'); badge.id = 'stoneBadge'; document.body.appendChild(badge);
      // tapping the stone sounds its own tone; hovering shows a little card about it
      badge.addEventListener('click', (e) => {
        const x = held(); if (!x) return;
        if (e.target.closest('.sb-more')) { detail(x); return; }
        if (e.target.closest('.sb-freq')) { toggleFreq(x); return; }
        if (!e.target.closest('.sb-stone')) return;
        Sound.stoneTone(x.id, HZ[x.note] || 330);
        const pic = badge.querySelector('.sb-stone');
        pic.classList.remove('ring'); void pic.offsetWidth; pic.classList.add('ring');
      });
      // hovering only lifts it up (CSS); it sings only when she taps it
      // as the card's lines fade in (see .sb-card in stones.css), each one rings like glass
      // they play whenever the card actually comes up: only skipped if it's still showing from a moment ago
      let glassT = [];
      badge.addEventListener('mouseenter', () => {
        syncFreq();
        if (badge.classList.contains('waiting')) return;
        const card = badge.querySelector('.sb-card');
        if (card && parseFloat(getComputedStyle(card).opacity) > 0.35) return;
        glassT.forEach(clearTimeout);
        glassT = [300, 440, 580, 720, 860].map((ms, i) => setTimeout(() => Sound.glassLine(i), ms));
      });
      badge.addEventListener('mouseleave', () => { glassT.forEach(clearTimeout); glassT = []; });
    }
    // already showing this stone: leave it be, so its glow keeps breathing without a restart
    if (!hidden && badge.dataset.id === s.id && badge.dataset.pic === String(!!HAS[s.id])) return;
    badge.dataset.id = s.id; badge.dataset.pic = String(!!HAS[s.id]);
    badge.className = 'stone-badge' + (hidden ? ' waiting' : '');
    badge.style.setProperty('--sc', s.c[1]);
    badge.innerHTML = `<button class="sb-stone" aria-label="${B.esc(s.name)}">${pic(s)}</button>
      <div class="sb-card glass"><div class="sb-halo"></div><div class="eyebrow">${B.esc(s.intention)}</div><h4>${B.esc(s.name)}</h4>
        <p class="sb-line">“${B.esc(s.line)}”</p><p>${B.esc(s.use)}</p>
        <div class="sb-foot">${freqBtn(s)}<button class="sb-more">Read more</button></div></div>`;
    syncFreq();
    if (hidden) setTimeout(() => badge.classList.remove('waiting'), 1550);
  }

  // The section on the Today page.
  function section(force) {
    const s = force ? null : held();
    if (s) {
      return `<div class="glass stone-held" style="--sc:${s.c[1]}"><button class="sh-pic" data-stone-open="${s.id}">${pic(s)}</button>
        <div><div class="eyebrow">The stone you’re holding today</div><h3>${B.esc(s.name)} <span>· ${B.esc(s.intention)}</span></h3><p>“${B.esc(s.line)}”</p></div>
        <button class="btn ghost small" id="stoneChange">Choose another</button></div>`;
    }
    return `<div class="stones-pick">
        <div class="section-title"><h2>Hold a stone with you today</h2><span class="st-sub">Pick one to carry your intention through the day</span></div>
        <div class="stone-row">${STONES.map((x) => `<button class="stone-tile" data-stone-open="${x.id}" style="--sc:${x.c[1]}">${pic(x)}<b>${B.esc(x.name)}</b><span>${B.esc(x.intention)}</span></button>`).join('')}</div>
      </div>`;
  }
  function bind(root) {
    root.querySelectorAll('[data-stone-open]').forEach((b) => b.addEventListener('click', () => { Sound.tap(); detail(byId(b.dataset.stoneOpen)); }));
    const c = root.querySelector('#stoneChange');
    if (c) c.addEventListener('click', () => { Sound.tap(); const box = document.getElementById('stoneSection'); box.innerHTML = section(true); bind(box); });
  }
  function refreshHome() {
    const box = document.getElementById('stoneSection');
    if (box) { box.innerHTML = section(); bind(box); }
  }
  window.Stones = { STONES, held, timeOn, mostHeld, pic: (id) => pic(byId(id)), open: (id) => detail(byId(id)), hasPic: (id) => !!HAS[id], gemSvg: (id) => gemSvg(byId(id)), section: () => `<div id="stoneSection">${section()}</div>`, bind: () => { const b = document.getElementById('stoneSection'); if (b) bind(b); }, paintBadge };
  document.addEventListener('DOMContentLoaded', () => paintBadge());
  if (document.readyState !== 'loading') setTimeout(() => paintBadge(), 0);
})();
