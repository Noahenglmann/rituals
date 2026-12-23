/* The account: Bubsy's first launch (she chooses a password, once), signing in again on a new Mac, and the card in Settings. */
(function () {
  const { Store, esc } = B;
  const MIN = 8;
  let box = null;
  const oops = (e) => e.message === 'no' ? 'That password isn’t right. Try once more.' : e.message === 'slow' ? 'That’s a lot of tries. Take a break and try again in 15 minutes.' : 'Couldn’t reach the internet. Check it and try again.';

  function shut() { if (!box) return; const b = box; box = null; b.classList.remove('show'); setTimeout(() => b.remove(), 500); }
  function page(html) {
    if (!box) {
      box = document.createElement('div'); box.className = 'welcome'; document.body.appendChild(box);
      box.addEventListener('keydown', (e) => e.stopPropagation());   // nothing typed here reaches the games behind
    }
    box.innerHTML = `<div class="glass wl-card" role="dialog" aria-modal="true">${html}</div>`;
    requestAnimationFrame(() => box && box.classList.add('show'));
    const f = box.querySelector('input:not([readonly]), .btn'); if (f) setTimeout(() => f.focus({ preventScroll: true }), 60);
    return (q, fn) => { const x = box.querySelector(q); if (x) x.addEventListener('click', () => { Sound.tap(); fn(x); }); };
  }
  const later = () => { shut(); B.toast('You can do this any time in Settings', 2800); };
  const field = (id, label, auto) => `<label class="wl-f"><span>${label}</span><input type="password" id="${id}" autocomplete="${auto}" spellcheck="false"></label>`;
  const show = `<label class="wl-show"><input type="checkbox" id="wlShow"> Show what I’m typing</label>`;
  function form(run) {
    const f = box.querySelector('form'), err = box.querySelector('.wl-err'), go = f.querySelector('.btn'), label = go.textContent;
    const eye = box.querySelector('#wlShow');
    if (eye) eye.addEventListener('change', () => f.querySelectorAll('.wl-f input').forEach((i) => { if (i.id !== 'wlUser' && i.id !== 'wlName') i.type = eye.checked ? 'text' : 'password'; }));
    f.addEventListener('submit', async (e) => {
      e.preventDefault(); if (go.disabled) return;
      err.textContent = ''; go.disabled = true; go.textContent = 'One moment…';
      try { await run((m) => { const x = new Error('say'); x.say = m; throw x; }); }
      catch (x) { Sound.soft(); if (f.isConnected) err.textContent = x.say || oops(x); }
      if (f.isConnected) { go.disabled = false; go.textContent = label; }
    });
  }
  const val = (id) => box.querySelector('#' + id).value;

  // ---- the first launch, one small step at a time ----
  function hello() {
    const on = page(`<div class="big-ico">✦</div><h2>Hi Bubsy</h2>
      <p>You and noah can now play side by side in Rituals. Let’s set up your account. It takes about a minute, and you only do it once.</p>
      <div class="actions"><button class="btn" id="wlGo">Let’s do it</button><button class="btn ghost" id="wlNo">Not now</button></div>`);
    on('#wlGo', promise); on('#wlNo', later);
  }
  function promise() {
    const on = page(`<div class="eyebrow">Step 1 of 2</div><h2>What your account keeps</h2>
      <div class="wl-keep"><b>${I('check')} Saved</b><p>Your game scores and your calendar, so they’re safe if you ever change Macs.</p></div>
      <div class="wl-keep never"><b>${I('lock')} Never saved</b><p>Your pages. Anything you write in Daily Page stays on this Mac and is never saved to the account. noah only sees a page if you press send on it yourself.</p></div>
      <p class="wl-small">While Rituals is open, you and noah can see when the other is here and which tab they’re in. You can hide your Daily Word board whenever you like. Chats and notes you send each other aren’t kept in the account either.</p>
      <div class="actions"><button class="btn" id="wlGo">Sounds good</button></div>`);
    on('#wlGo', async (b) => {
      b.disabled = true;
      try { const s = await Duo.state('bubsy'); if (s.state === 'new') choose(); else if (s.state === 'set') signIn('bubsy'); else taken(); }
      catch (e) { b.disabled = false; B.toast(oops({}), 2800); }
    });
  }
  function choose() {
    page(`<div class="eyebrow">Step 2 of 2</div><h2>Choose your password</h2>
      <form><label class="wl-f"><span>Username</span><input type="text" id="wlUser" value="Bubsy" readonly tabindex="-1" autocomplete="username"></label>
      <label class="wl-f"><span>The name noah sees (change it if you like)</span><input type="text" id="wlName" value="Bubsy" maxlength="16" autocomplete="off" spellcheck="false"></label>
      ${field('wlA', 'Password', 'new-password')}${field('wlB', 'Same password again', 'new-password')}${show}
      <p class="wl-small">At least ${MIN} characters. Three words you like together work well. You’ll stay signed in, so you’ll hardly ever need it.</p>
      <div class="wl-err" role="alert"></div><div class="actions"><button class="btn">Save my password</button></div></form>`);
    box.querySelector('#wlA').focus();
    form(async (say) => {
      const a = val('wlA'), name = val('wlName'); if (a.length < MIN) say(`A little longer, please: at least ${MIN} characters.`);
      if (a !== val('wlB')) say('Those two don’t match. Type it again in both boxes.');
      try { await Duo.setup(a); } catch (e) { if (e.message === 'no') return taken(); throw e; }
      Duo.name = name; done();
    });
  }
  function done() {
    Sound.sparkle();
    const on = page(`<div class="big-ico">♡</div><h2>You’re all set</h2>
      <p>You’re signed in, and you’ll stay signed in. noah’s Rituals will ask him to say yes, and then you’ll see each other here.</p>
      <div class="actions"><button class="btn" id="wlGo">Lovely</button></div>`);
    on('#wlGo', shut);
  }
  function taken() {
    const on = page(`<div class="big-ico">✦</div><h2>Ask noah for a hand</h2><p>Your account is waiting for noah to say yes. Once he has, come back here and sign in.</p>
      <div class="actions"><button class="btn" id="wlGo">Okay</button></div>`);
    on('#wlGo', shut);
  }
  function signIn(user) {
    const name = user === 'noah' ? 'noah' : 'Bubsy';
    const on = page(`<div class="eyebrow">Welcome back</div><h2>Sign in</h2>
      <form><label class="wl-f"><span>Username</span><input type="text" id="wlUser" value="${name}" readonly tabindex="-1" autocomplete="username"></label>
      ${field('wlA', 'Password', 'current-password')}${show}
      <p class="wl-small">${user === 'noah' ? 'First time? Use your setup code as the password.' : 'Forgot it? noah can let you choose a new one from his Settings.'}</p>
      <div class="wl-err" role="alert"></div><div class="actions"><button class="btn">Sign in</button><button type="button" class="btn ghost" id="wlNo">Not now</button></div></form>
      <button class="wl-link" id="wlSwap">I’m ${user === 'noah' ? 'Bubsy' : 'noah'}</button>`);
    box.querySelector('#wlA').focus();
    on('#wlNo', later); on('#wlSwap', () => signIn(user === 'noah' ? 'bubsy' : 'noah'));
    form(async () => {
      try { await Duo.login(user, val('wlA')); } catch (e) { if (user !== 'noah' || e.message !== 'no') throw e; await Duo.code(val('wlA')); }
      Sound.sparkle(); shut(); B.toast(`Welcome back, ${name} ✦`);
    });
  }
  async function open() {
    let s = {}; try { s = await Duo.state('bubsy'); } catch (e) {}
    if (s.state === 'set') signIn('bubsy'); else if (s.state === 'waiting') taken(); else hello();
  }

  function rename() {
    const on = page(`<h2>What should ${Duo.peerName} see you as?</h2><form><label class="wl-f"><span>Your name</span><input type="text" id="wlName" value="${esc(Duo.name)}" maxlength="16" autocomplete="off" spellcheck="false"></label>
      <div class="actions"><button class="btn">Save</button><button type="button" class="btn ghost" id="wlNo">Cancel</button></div></form>`);
    on('#wlNo', shut); box.querySelector('#wlName').select();
    box.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); Duo.name = val('wlName'); Sound.sparkle(); shut(); B.toast(`${Duo.peerName} sees you as ${Duo.name}`, 2400); });
  }

  // ---- changing the password, and signing out (on purpose only) ----
  function change() {
    const on = page(`<h2>Choose a new password</h2><form>${field('wlA', 'New password', 'new-password')}${field('wlB', 'Same password again', 'new-password')}${show}
      <div class="wl-err" role="alert"></div><div class="actions"><button class="btn">Save</button><button type="button" class="btn ghost" id="wlNo">Cancel</button></div></form>`);
    on('#wlNo', shut);
    form(async (say) => {
      const a = val('wlA'); if (a.length < MIN) say(`At least ${MIN} characters, please.`); if (a !== val('wlB')) say('Those two don’t match.');
      await Duo.password(a); Sound.sparkle(); shut(); B.toast('Your new password is saved ✦');
    });
  }
  function leave() {
    const on = page(`<h2>Sign out of this Mac?</h2><p>You’d need your password to get back in, and you and ${esc(Duo.peerName)} won’t see each other until you do. Your scores and pages stay on this Mac.</p>
      <form><label class="wl-f"><span>To sign out, type <b>sign out</b></span><input type="text" id="wlOut" autocomplete="off" spellcheck="false"></label>
      <div class="wl-err" role="alert"></div><div class="actions"><button type="button" class="btn" id="wlNo">Stay signed in</button><button class="btn ghost" id="wlBye">Sign out</button></div></form>`);
    on('#wlNo', shut);
    box.querySelector('form').addEventListener('submit', async (e) => {
      e.preventDefault();
      if (val('wlOut').trim().toLowerCase() !== 'sign out') { Sound.soft(); box.querySelector('.wl-err').textContent = 'Type the two words “sign out” first.'; return; }
      Store.set('duoAsked', 9); await Duo.logout(); shut();
    });
  }

  // ---- the card in Settings ----
  let paint = null;
  function card(el) {
    if (!Duo.ready) return;
    paint = () => {
      if (!el.isConnected) return;
      el.hidden = false;
      const body = el.querySelector('.duo-set'), p = Duo.peer, n = Duo.peerName;
      let html = `<div class="set-row duo-sw"><div class="g">Play together</div><button class="switch ${Duo.off ? '' : 'on'}" id="acOff" role="switch" aria-checked="${!Duo.off}" aria-label="Play together"></button></div>`;
      if (Duo.off) html += '<p>It’s all off: no connection, no dots, no chats, no invitations. Your account and scores are kept for when you want it back.</p>';
      else if (Duo.waiting) html += '<p>You’re signed in as Bubsy. noah still has to say yes on his Mac, and then you’ll see each other.</p>';
      else if (Duo.signedOut) html += `<p>${Duo.declined ? 'noah wasn’t sure that was you. Set it up again and let him know.' : 'Sign in to see each other in Rituals and keep your scores safe.'}</p><button class="btn small" id="acIn">Set up or sign in</button>`;
      else html += `<p>Signed in as <b>${Duo.name}</b>. ${!Duo.live ? 'Connecting…' : p.online ? `${n} is here now.` : p.paired ? `${n} isn’t here right now.` : `${n} hasn’t set up an account yet.`}</p>
        <p>Your account keeps your game scores and calendar. Your pages are never saved to it.</p>
        ${p.ask ? '<div class="duo-ask"><p>Someone just set up Bubsy’s account. Was it her?</p><button class="btn small" id="acYes">Yes, that’s Bubsy</button> <button class="btn ghost small" id="acNo">No</button></div>' : ''}
        ${p.paired ? `<button class="btn small" id="acNote">Write ${n} a note</button> ` : ''}<button class="btn ghost small" id="acName">Change my name</button> <button class="btn ghost small" id="acPw">Choose a new password</button> ${Duo.me === 'noah' && p.paired ? '<button class="btn ghost small" id="acReset">Bubsy forgot hers</button>' : ''}
        <div><button class="wl-link" id="acOut">Sign out of this Mac</button></div>`;
      if (html === body.dataset.was) return; body.dataset.was = html; body.innerHTML = html;
      const on = (q, f) => { const x = body.querySelector(q); if (x) x.addEventListener('click', () => { Sound.tap(); f(x); }); };
      on('#acOff', () => { Duo.off = !Duo.off; paint(); });
      on('#acIn', open); on('#acPw', change); on('#acName', rename); on('#acNote', () => Together.write()); on('#acOut', leave);
      on('#acYes', () => answer(true)); on('#acNo', () => answer(false));
      on('#acReset', () => {
        B.modal(`<h2>Let Bubsy choose a new password?</h2><p>Her old one stops working. She stays signed in wherever she is now, and her scores are kept. You’ll be asked to say yes when she’s done.</p>
          <div class="actions"><button class="btn" id="acDo">Yes</button><button class="btn ghost" data-close>Cancel</button></div>`);
        document.getElementById('acDo').onclick = async () => { B.closeModal(); try { await Duo.reset(); B.toast('Done. She can choose a new one now.', 2800); } catch (e) { B.toast(oops({}), 2800); } };
      });
    };
    paint();
  }
  async function answer(yes) { try { await Duo.approve(yes); if (yes) { Sound.sparkle(); B.toast('Bubsy is in ✦'); } } catch (e) { B.toast(oops({}), 2800); } }

  const inTheWay = () => document.getElementById('modalBack').classList.contains('show') || !!document.querySelector('.nt, .fl, .burn-canvas');

  // noah's question, when she has set hers up
  let asked = false;
  let askT = 0;
  Duo.onChange(() => { if (paint) paint(); ask(); });
  function ask() {
    clearTimeout(askT);
    if (!Duo.peer.ask) { asked = false; return; }
    if (asked) return;
    if (inTheWay()) { askT = setTimeout(ask, 1500); return; }   // something else is being asked: wait for it, don't skip this
    asked = true; Sound.chime(2);
    B.modal(`<div class="big-ico">♡</div><h2>Did Bubsy just set up her account?</h2><p>Someone chose a password for Bubsy. Check with her first, then say yes so you can see each other.</p>
      <div class="actions"><button class="btn" id="dqYes">Yes, that’s her</button><button class="btn ghost" id="dqNo">No</button></div>`);
    document.getElementById('dqYes').onclick = () => { B.closeModal(); answer(true); };
    document.getElementById('dqNo').onclick = () => { B.closeModal(); answer(false); };
  }

  // the first few launches with this in it: offer to set it up
  const tries = Store.get('duoAsked', 0);
  if (Duo.ready && !Duo.off && B.api && Duo.signedOut && tries < 3) {
    const first = () => { if (!Duo.signedOut || box) return; if (inTheWay()) { setTimeout(first, 1500); return; } Store.set('duoAsked', tries + 1); open(); };
    setTimeout(first, 1200);
  }
  window.Account = { open, card };
})();
