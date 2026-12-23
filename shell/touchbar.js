// The Touch Bar (MacBook Pros that have one). The page decides what's on it (content/js/touchbar.js) and sends a
// list of items; this only draws them and reports what she touches.
//   { type: 'button', id, label, png, color, enabled }
//   { type: 'strip', id, items: [{ png }] }                       a strip she can swipe along; each item is a drawn chip
//   { type: 'pop', id, label, png, slider: { id, label, value } } a button that opens a full-width slider (0 to 100)
//   { type: 'tabs', id, items: [label], sel }
//   { type: 'space', size }
// Pictures are drawn at twice their size, for the Touch Bar's sharp screen.
// When the same items come again only what changed is touched, so a slider or a strip she's using isn't pulled away.
const { TouchBar, nativeImage } = require('electron');

const HOLD = 700; // ms: while she drags a slider, don't push values back at it

function create(setBar, send) {
  const { TouchBarButton, TouchBarSpacer, TouchBarSlider, TouchBarScrubber, TouchBarSegmentedControl, TouchBarPopover } = TouchBar;
  const pics = new Map();
  let shape = '', live = {};

  function pic(url) {
    if (!url) return undefined;
    let i = pics.get(url);
    if (!i) {
      i = nativeImage.createFromBuffer(Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'), { scaleFactor: 2 });
      if (pics.size > 600) pics.clear();
      pics.set(url, i);
    }
    return i.isEmpty() ? undefined : i;
  }
  const chips = (p) => p.items.map((x) => ({ icon: pic(x.png) }));

  function make(p) {
    const it = { p, bar: null };
    live[p.id] = it;
    if (p.type === 'button') {
      it.bar = new TouchBarButton({ icon: pic(p.png), iconPosition: 'left', label: p.label || '', accessibilityLabel: p.name || p.label || '', enabled: p.enabled !== false, backgroundColor: p.color, click: () => send(p.id) });
    } else if (p.type === 'strip') {
      it.bar = new TouchBarScrubber({
        items: chips(p), mode: 'free', continuous: false, overlayStyle: 'outline',
        select: (i) => {
          const x = it.p.items[i];
          if (x) send(p.id, x.id);
          // macOS reports a tap only when it lands on something new: loading the strip again lets her tap the same chip twice
          setTimeout(() => { if (live[p.id] === it) it.bar.items = chips(it.p); }, 160);
        },
      });
    } else if (p.type === 'tabs') {
      it.bar = new TouchBarSegmentedControl({ segments: p.items.map((label) => ({ label })), selectedIndex: p.sel, mode: 'single', change: (i) => send(p.id, i) });
    } else if (p.type === 'pop') {
      const s = p.slider;
      it.slider = new TouchBarSlider({ label: s.label, minValue: 0, maxValue: 100, value: s.value, change: (v) => { it.used = Date.now(); send(s.id, v); } });
      it.bar = new TouchBarPopover({ label: p.label || '', icon: pic(p.png), showCloseButton: true, items: new TouchBar({ items: [it.slider] }) });
    } else it.bar = new TouchBarSpacer({ size: p.size || 'small' });
    return it.bar;
  }

  function update(p) {
    const it = live[p.id], was = it.p, bar = it.bar;
    it.p = p;
    if (p.type === 'button') {
      if (p.label !== was.label) { bar.label = p.label || ''; }
      if ((p.name || p.label) !== (was.name || was.label)) bar.accessibilityLabel = p.name || p.label || '';
      if (p.png !== was.png) bar.icon = pic(p.png);
      if (p.color !== was.color) bar.backgroundColor = p.color;
      if (p.enabled !== was.enabled) bar.enabled = p.enabled !== false;
    } else if (p.type === 'strip') {
      if (p.items.map((x) => x.png).join() !== was.items.map((x) => x.png).join()) bar.items = chips(p);
    } else if (p.type === 'tabs') {
      if (p.sel !== bar.selectedIndex) bar.selectedIndex = p.sel;
    } else if (p.type === 'pop') {
      if (p.slider.label !== was.slider.label) it.slider.label = p.slider.label;
      if (p.slider.value !== it.slider.value && Date.now() - (it.used || 0) > HOLD) it.slider.value = p.slider.value;
    }
  }

  return function show(items) {
    // a popover's own label can't change without closing it, so a new one counts as a new item
    const s = items.map((p) => [p.type, p.id, p.type === 'pop' ? p.label : '', p.type === 'tabs' ? p.items.length : '', p.type === 'space' ? p.size : ''].join(':')).join('|');
    if (s === shape) return items.forEach((p) => { if (p.type !== 'space') update(p); });
    live = {};
    shape = '';
    setBar(new TouchBar({ items: items.map(make), escapeItem: null }));
    shape = s;
  };
}

module.exports = { create };
