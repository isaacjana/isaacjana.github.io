/* =========================================================
   Bao Bao - grown.js
   The grown-ups' corner: settings, recording your own voice,
   the bedtime timer and the baby lock.
   ========================================================= */
(function () {
  'use strict';
  const BB = window.BB, $ = id => document.getElementById(id);
  const W = BB.words, S = BB.sound;

  const G = BB.grown = { lock: true, minutes: 0, used: 0, armed: false };

  // ---------- Open: hold the corner for two seconds ----------
  let hold = 0;
  function corner() {
    const b = $('corner');
    const start = e => { e.preventDefault(); b.classList.add('holding'); clearTimeout(hold); hold = setTimeout(() => { b.classList.remove('holding'); open(); }, 2000); };
    const stop = () => { clearTimeout(hold); b.classList.remove('holding'); };
    b.addEventListener('pointerdown', start);
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(n => b.addEventListener(n, stop));
    $('grownClose').addEventListener('click', close);
    $('grown').addEventListener('pointerdown', e => { if (e.target === $('grown')) close(); });
  }
  function open() {
    BB.game.pointers.forEach(p => BB.game.lift(p)); BB.game.pointers.clear();
    wakeUp(); render(); $('grown').hidden = false; $('card').focus({ preventScroll: true });
  }
  function close() { stopRec(); $('grown').hidden = true; BB.game.lastTouch = BB.clock.t; $('corner').blur(); }
  G.open = open;

  // ---------- Controls ----------
  const chips = (id, fn) => $(id).addEventListener('click', e => { const b = e.target.closest('button'); if (b) { fn(b.dataset.v); render(); } });
  const mark = (id, v) => $(id).querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === String(v)));

  function render() {
    $('volume').value = Math.round(BB.store.get('volume', 0.8) * 100);
    mark('lang', W.lang); mark('timer', G.minutes); mark('sleepSound', BB.store.get('sleepSound', 'lullaby'));
    $('lock').checked = G.lock;
    $('listen').checked = BB.ears.on || BB.store.get('listen', false);
    const names = { zh: 'Mandarin', ms: 'Malay' };
    const missing = names[W.lang] && !W.voiceFor(W.lang);
    $('langNote').hidden = !missing;
    if (missing) $('langNote').textContent = `This device has no ${names[W.lang]} voice, so Bao stays quiet unless you record the words below.`;
    words();
  }

  // ---------- Your voice ----------
  let rec = null;
  function words() {
    const box = $('words'), groups = {};
    Object.keys(W.TABLE).forEach(id => { (groups[W.TABLE[id][3]] = groups[W.TABLE[id][3]] || []).push(id); });
    const n = Object.keys(W.clips).length;
    $('recCount').textContent = n ? `${n} recorded` : '';
    box.textContent = '';
    for (const g in groups) {
      const h = document.createElement('h3'); h.textContent = g; box.appendChild(h);
      const ul = document.createElement('ul'); box.appendChild(ul);
      groups[g].forEach(id => {
        const li = document.createElement('li'), has = !!W.clips[id], text = W.text(id, W.lang === 'off' ? 'en' : W.lang);
        const label = document.createElement('span'); label.textContent = text; li.appendChild(label);
        if (W.lang !== 'en' && W.lang !== 'off') { const sm = document.createElement('small'); sm.textContent = W.text(id, 'en'); label.append(' ', sm); }
        const btn = (cls, name, icon, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.setAttribute('aria-label', `${name}: ${text}`); b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${icon}</svg>`; b.addEventListener('click', () => fn(b, li)); li.appendChild(b); return b; };
        if (has) {
          btn('ic', 'Play', '<path d="M8 5.5v13l11-6.5z"/>', () => W.playClip(W.clips[id]));
          btn('ic', 'Delete', '<path d="M6 7h12l-1 13H7zM9 4h6l1 2H8z"/>', () => { W.dropClip(id).catch(() => {}); words(); });
        }
        btn('ic rec', has ? 'Record again' : 'Record', '<circle cx="12" cy="12" r="6.5"/>', (b, row) => record(id, b, row));
        ul.appendChild(li);
      });
    }
  }
  const say = msg => { const m = $('recNote'); m.textContent = msg || ''; m.hidden = !msg; };
  function stopRec() { if (rec) { const r = rec; rec = null; if (r.stop) r.stop(); } }
  async function record(id, btn, row) {
    if (rec) { const same = rec.id === id; stopRec(); if (same) return; }
    if (!W.mic.able) { say('Recording needs a secure (https) page and a microphone.'); return; }
    const me = rec = { id, stop: null }; say('');
    try {
      const r = await W.record(3, l => row.style.setProperty('--l', Math.min(1, l * 9).toFixed(2)));
      if (rec !== me) { r.stop(); return; }
      me.stop = r.stop; row.classList.add('on'); btn.setAttribute('aria-label', 'Stop recording');
      const clip = await r.done;
      if (rec === me) rec = null;
      if (!clip) { say('That was very quiet. Try again a little closer.'); words(); return; }
      await W.saveClip(id, clip).catch(() => say('Saved for now, but this device would not keep it.'));
      W.playClip(clip); words();
    } catch (e) {
      if (rec === me) rec = null;
      say(e && e.name === 'NotAllowedError' ? 'The microphone is blocked. Allow it for this page in your browser settings.' : 'The microphone could not start.');
      words();
    }
  }

  // ---------- Bedtime timer ----------
  // Counts only while the app is in front. When it ends, Bao goes to bed and stays there.
  G.tick = function (sec) {
    if (!G.minutes || BB.game.locked || !$('grown').hidden || BB.game.id === 'start') return;
    G.used += sec;
    if (G.used < G.minutes * 60) return;
    BB.game.locked = true;
    document.body.classList.add('bed');
    if (BB.game.id !== 'sleep') BB.game.go('sleep'); else BB.game.fit();
  };
  function wakeUp() {
    G.used = 0;
    if (!BB.game.locked) return;
    BB.game.locked = false; document.body.classList.remove('bed');
    BB.game.go('home');
  }

  // ---------- Baby lock ----------
  function full() {
    try {
      if (matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone || document.fullscreenElement) return;
      const f = document.documentElement.requestFullscreen; if (!f) return;
      const r = f.call(document.documentElement, { navigationUI: 'hide' }); if (r && r.catch) r.catch(() => {});
    } catch (e) { /* ignore */ }
  }
  function arm() { if (!G.lock || G.armed) return; try { history.pushState({ bao: 1 }, ''); G.armed = true; } catch (e) { /* ignore */ } }
  function locks() {
    window.addEventListener('popstate', () => { if (!G.lock) return; G.armed = false; if (!$('grown').hidden) close(); arm(); });
    window.addEventListener('beforeunload', e => { if (!G.lock || !$('grown').hidden || !document.body.classList.contains('begun')) return; e.preventDefault(); e.returnValue = ''; });
    // Browsers only allow full screen once a finger lifts
    $('view').addEventListener('pointerup', () => { if (G.lock) { arm(); full(); } });
    const inPanel = e => e.target.closest && e.target.closest('.card');
    document.addEventListener('contextmenu', e => e.preventDefault());
    document.addEventListener('selectstart', e => { if (!inPanel(e)) e.preventDefault(); });
    document.addEventListener('touchmove', e => { if (!inPanel(e)) e.preventDefault(); }, { passive: false });
    ['gesturestart', 'gesturechange', 'dblclick'].forEach(n => document.addEventListener(n, e => e.preventDefault(), { passive: false }));
    document.addEventListener('wheel', e => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('grown').hidden) close(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { BB.words.quiet(); S.sleep(); } else S.wake(); });
  }

  G.init = function () {
    // Inside another page's frame the lock can't work and would only get in the way
    G.lock = window.top === window.self && BB.store.get('lock', true) !== false;
    G.minutes = +BB.store.get('timer', 0) || 0;
    corner(); locks();
    $('volume').addEventListener('input', e => { const v = e.target.value / 100; BB.store.set('volume', v); S.setVolume(v); S.setMuted(v <= 0); });
    $('volume').addEventListener('change', () => { S.unlock(); S.thing.spark(2); });
    chips('lang', v => { W.lang = v; BB.store.set('lang', v); W.busyUntil = 0; if (v !== 'off') W.say('strawberry', { must: true }); });
    chips('timer', v => { G.minutes = +v; G.used = 0; BB.store.set('timer', G.minutes); });
    chips('sleepSound', v => { BB.store.set('sleepSound', v); if (BB.game.id === 'sleep') S.bedtime.start(v); });
    $('lock').addEventListener('change', e => { G.lock = e.target.checked; BB.store.set('lock', G.lock); });
    $('listen').addEventListener('change', async e => {
      const on = e.target.checked; $('listenNote').hidden = true;
      if (!on) { BB.ears.disable(); BB.store.set('listen', false); return; }
      try { if (!(await BB.ears.enable())) throw new Error('none'); BB.store.set('listen', true); } catch (x) {
        e.target.checked = false; BB.store.set('listen', false); $('listenNote').hidden = false;
        $('listenNote').textContent = x && x.name === 'NotAllowedError' ? 'The microphone is blocked. Allow it for this page in your browser settings.' : 'The microphone could not start on this device.';
      }
    });
    // If listening was on last time, ask again on the first touch
    if (BB.store.get('listen', false)) $('view').addEventListener('pointerup', () => BB.ears.enable().catch(() => {}), { once: true });
    let sure = 0;
    $('reset').addEventListener('click', e => {
      const b = e.currentTarget;
      if (!sure) { sure = setTimeout(() => { sure = 0; b.textContent = 'Start fresh'; }, 4000); b.textContent = 'Tap again to erase recordings and Bao’s colour'; return; }
      clearTimeout(sure); sure = 0;
      W.dropAll(); ['color', 'ate', 'hides'].forEach(k => BB.store.remove(k));
      BB.bao.tint(BB.BAO_WHITE, { now: true }); b.textContent = 'Done'; setTimeout(() => { b.textContent = 'Start fresh'; }, 1600); words();
    });
    W.onvoices = () => { if (!$('grown').hidden) render(); };
    W.loadClips().then(() => { if (!$('grown').hidden) words(); });
  };
})();
