// Builds content/js/icons.js from lucide-static (ISC license). Run: node tools/gen-icons.js <lucide-static/icons dir>
const fs = require('fs'), path = require('path');
const dir = process.argv[2];
const names = 'send share copy rotate-3d pin minus image sparkle sparkles moon sun star spade heart diamond club grid-3x3 hexagon pen-line music volume-2 volume-x settings lock delete corner-down-left hand repeat arrow-left-right refresh-cw x check arrow-right waves circle telescope eclipse circle-dot wand-sparkles landmark infinity hand-heart flower-2 leaf sprout cloud moon-star orbit party-popper coins shield maximize-2 minimize-2 shuffle flame timer pause play square hash bomb flag eraser info eye eye-off'.split(' ');
const out = {};
for (const n of names) {
  const s = fs.readFileSync(path.join(dir, n + '.svg'), 'utf8');
  out[n] = s.slice(s.indexOf('>', s.indexOf('<svg')) + 1, s.lastIndexOf('</svg>')).replace(/\s*\n\s*/g, '').replace(/ \/>/g, '/>');
}
const js = `/* Icons from Lucide (lucide.dev), ISC License, Copyright (c) Lucide Icons and Contributors. */
(function () {
  const P = ${JSON.stringify(out)};
  const FILLED = { sparkle: 1, spade: 1, heart: 1, diamond: 1, club: 1, star: 1 };
  function I(name, cls = '') {
    const p = P[name]; if (!p) return '';
    const f = FILLED[name] ? 'fill="currentColor" stroke="currentColor" stroke-width="1.5"' : 'fill="none" stroke="currentColor" stroke-width="2"';
    return '<svg class="i i-' + name + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" ' + f + ' stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>';
  }
  // Any of these symbols written in the app's text is shown as the matching icon instead,
  // so nothing ever falls back to a system emoji.
  const GLYPHS = {
    '✦': 'sparkle', '✧': 'sparkles', '✶': 'sparkles', '★': 'star', '☾': 'moon', '☀': 'sun', '☼': 'sun',
    '♠': 'spade', '♥': 'heart', '♦': 'diamond', '♣': 'club', '♡': 'heart', '✚': 'grid-3x3', '⬡': 'hexagon', '⊞': 'hash', '✸': 'bomb', '⚑': 'flag',
    '✎': 'pen-line', '♪': 'music', '⚙': 'settings', '🔒': 'lock', '⌫': 'delete', '⏎': 'corner-down-left',
    '✋': 'hand', '⟲': 'repeat', '⇄': 'arrow-left-right', '↻': 'refresh-cw', '✕': 'x', '✓': 'check',
    '≈': 'waves', '○': 'circle', '⌂': 'telescope', '◐': 'eclipse', '◉': 'circle-dot', '☄': 'wand-sparkles',
    '⛩': 'landmark', '∞': 'infinity', '✺': 'hand-heart', '❀': 'flower-2', '❦': 'leaf', '✿': 'sprout', '☁': 'cloud',
  };
  const RE = new RegExp('(' + Object.keys(GLYPHS).map((g) => g.replace(/[.*+?^\${}()|[\\]\\\\]/g, '\\\\$&')).join('|') + ')[\\uFE0E\\uFE0F]?', 'g');
  const SKIP = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, INPUT: 1, svg: 1, SVG: 1, text: 1 };
  function fixText(node) {
    const t = node.nodeValue;
    RE.lastIndex = 0;
    if (!RE.test(t)) return;
    for (let p = node.parentNode; p && p !== document.body; p = p.parentNode) if (SKIP[p.nodeName] || p.namespaceURI === 'http://www.w3.org/2000/svg') return;
    const span = document.createElement('span');
    span.className = 'ig';
    const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    RE.lastIndex = 0;
    span.innerHTML = esc(t).replace(RE, (m, g) => I(GLYPHS[g]));
    const frag = document.createDocumentFragment();
    while (span.firstChild) frag.appendChild(span.firstChild);
    node.parentNode.replaceChild(frag, node);
  }
  function scan(root) {
    if (root.nodeType === 3) return fixText(root);
    if (root.nodeType !== 1 || SKIP[root.nodeName]) return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const list = []; let n; while ((n = w.nextNode())) list.push(n);
    list.forEach(fixText);
  }
  function start() {
    scan(document.body);
    new MutationObserver((ms) => { for (const m of ms) { if (m.type === 'characterData') fixText(m.target); else m.addedNodes.forEach(scan); } })
      .observe(document.body, { childList: true, subtree: true, characterData: true });
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
  window.I = I;
})();
`;
fs.writeFileSync(path.join(__dirname, '../content/js/icons.js'), js);
console.log('icons:', names.length);
