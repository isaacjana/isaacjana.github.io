/* =========================================================
   Playroom - app.js
   Navigation (floor <-> toy), home button, state saving,
   grown-up area, play timer and PWA registration.
   Loads last: every toy has registered itself by then.
   ========================================================= */
(function () {
  'use strict';
  const PR = window.PR = window.PR || {};
  PR.toys = PR.toys || {};

  // ---------- The toys on the floor ----------
  // Order = reading order on the floor. rot/bob keep every tile a little different.
  const TOYS = [
    { id: 'blocks',  name: 'Wobbly Blocks',  bg: 'pink',   rot: -6, bob: 5.2 },
    { id: 'doodle',  name: 'Doodle Pad',     bg: 'lilac',  rot: 4,  bob: 6.1 },
    { id: 'fish',    name: 'Fish Tank',      bg: 'sky',    rot: -3, bob: 5.9 },
    { id: 'blobs',   name: 'Sound Blobs',    bg: 'mint',   rot: 3,  bob: 5.6 },
    { id: 'bubbles', name: 'Bubbles',        bg: 'sky',    rot: 5,  bob: 6.0 },
    { id: 'animals', name: 'Animal Friends', bg: 'butter', rot: 3,  bob: 5.4 },
    { id: 'garden',  name: 'Garden',         bg: 'mint',   rot: -4, bob: 6.3 },
    { id: 'town',    name: 'Tiny Town',      bg: 'sky',    rot: -4, bob: 6.4 },
    { id: 'monster', name: 'Monster Maker',  bg: 'lilac',  rot: 5,  bob: 5.5 },
    { id: 'busy',    name: 'Busy Board',     bg: 'peach',  rot: -5, bob: 5.0, toy: 'busyboard' },
    { id: 'wheel',   name: 'Spin Wheel',     bg: 'pink',   rot: 4,  bob: 5.7 },
    { id: 'marbles', name: 'Marble Run',     bg: 'teal',   rot: -3, bob: 5.8 },
    { id: 'kitchen', name: 'Soup Kitchen',   bg: 'peach',  rot: 4,  bob: 6.2 },
    { id: 'twinkle', name: 'Twinkle',        bg: 'night',  rot: -4, bob: 6.6 },
    { id: 'shapes',  name: 'Shape Puzzle',   bg: 'butter', rot: 3,  bob: 5.1 },
    { id: 'piano',   name: 'Piano',          bg: 'coral',  rot: -5, bob: 5.3 }
  ];
  const tileEls = {};
  let hiddenToys = [];

  const $ = id => document.getElementById(id);
  let home, tilesEl, stage, toyEl, homeBtn, grownBtn, grown;
  let current = null;
  let busy = false;

  function buildFloor() {
    $('floorArt').innerHTML = PR.art.floor(1600, 900);
    TOYS.forEach((t, i) => {
      const b = document.createElement('button');
      b.className = 'tile';
      b.dataset.id = t.id;
      b.setAttribute('aria-label', t.name);
      b.style.setProperty('--rot', t.rot + 'deg');
      b.style.setProperty('--bob', t.bob + 's');
      b.style.setProperty('--delay', (-i * 0.9) + 's');
      const inner = document.createElement('div');
      inner.className = 'tile-inner';
      inner.innerHTML = PR.art.tiles[t.id]();
      b.appendChild(inner);
      b.addEventListener('pointerdown', () => {
        b.classList.add('press');
        PR.audio.tap(1 + (i % 8) * 0.12);
      });
      const unpress = () => b.classList.remove('press');
      b.addEventListener('pointerup', unpress);
      b.addEventListener('pointerleave', unpress);
      b.addEventListener('pointercancel', unpress);
      b.addEventListener('click', () => open(t, b));
      tilesEl.appendChild(b);
      tileEls[t.id] = b;
    });
    layoutFloor();
    window.addEventListener('resize', layoutFloor);
  }

  // Lay the visible toys out in loose rows, picking whichever row count
  // gives the biggest tiles for this screen (phone, tablet, either way up).
  function layoutFloor() {
    const shown = TOYS.filter(t => !hiddenToys.includes(t.id));
    TOYS.forEach(t => { tileEls[t.id].hidden = !shown.includes(t); });
    const W = window.innerWidth, H = window.innerHeight, n = shown.length;
    let rows = 1, cell = 0;
    for (let r = 1; r <= n; r++) {
      const c = Math.min(W * 0.96 / Math.ceil(n / r), H * 0.95 / r);
      if (c > cell) { cell = c; rows = r; }
    }
    cell = Math.min(cell, Math.min(W, H) * 0.42);
    // Leftover toys go to the middle rows first, so the edges stay airy
    const counts = Array(rows).fill(Math.floor(n / rows));
    const middleOut = counts.map((_, i) => i).sort((a, b) => Math.abs(a - (rows - 1) / 2) - Math.abs(b - (rows - 1) / 2));
    for (let i = 0; i < n % rows; i++) counts[middleOut[i]]++;
    tilesEl.style.setProperty('--tile', (cell * 0.92).toFixed(1) + 'px');
    let k = 0;
    counts.forEach((count, row) => {
      for (let i = 0; i < count; i++, k++) {
        const el = tileEls[shown[k].id];
        const slack = Math.max(0, H * 0.95 / rows - cell);
        const wob = (k % 2 ? 1 : -1) * Math.min(cell * 0.05 + slack * 0.2, cell * 0.12);
        const edge = cell * 0.5;
        const y = PR.util.clamp((row + 0.5) * H / rows + wob, edge, H - edge);
        // the first row leaves room for the grown-up dots in the corner
        el.style.left = ((i + 0.5) * (row ? W : W - 44) / count).toFixed(1) + 'px';
        el.style.top = y.toFixed(1) + 'px';
      }
    });
  }

  function goFullscreen() {
    try {
      const standalone = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone;
      if (standalone || document.fullscreenElement || document.webkitFullscreenElement) return lockLandscape();
      const el = document.documentElement;
      const req = el.requestFullscreen || el.webkitRequestFullscreen;
      if (!req) return;
      const p = req.call(el, { navigationUI: 'hide' });
      if (p && p.then) p.then(lockLandscape).catch(() => {});
    } catch (e) { /* ignore */ }
  }
  function lockLandscape() {
    try {
      if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {});
    } catch (e) { /* ignore */ }
  }

  function tileTransform(tileEl) {
    const r = tileEl.getBoundingClientRect();
    const sx = r.width / window.innerWidth, sy = r.height / window.innerHeight;
    return `translate(${r.left}px, ${r.top}px) scale(${sx}, ${sy})`;
  }

  function open(t, tileEl) {
    if (current || busy) return;
    const toy = PR.toys[t.toy || t.id];
    if (!toy) return;
    busy = true;
    PR.audio.unlock();
    PR.audio.sparkle();
    goFullscreen();

    stage.style.setProperty('--toy-bg', PR.color(t.bg));
    stage.classList.remove('anim');
    stage.style.transform = tileTransform(tileEl);
    stage.style.borderRadius = '45%';
    stage.style.pointerEvents = 'none';
    stage.hidden = false;
    toyEl.style.transition = 'none';
    toyEl.style.opacity = '0';
    current = { t, toy, tileEl };
    try { toy.init(toyEl); } catch (e) { console.error(e); }

    void stage.offsetWidth; // reflow so the transition runs
    stage.classList.add('anim');
    stage.style.transform = 'none';
    stage.style.borderRadius = '0';
    toyEl.style.transition = 'opacity 300ms ease 200ms';
    toyEl.style.opacity = '1';
    home.classList.add('dim');
    document.body.classList.add('in-toy');

    setTimeout(() => {
      stage.style.pointerEvents = '';
      stage.classList.remove('anim');
      homeBtn.hidden = false;
      busy = false;
      // Toys may want a re-measure once the zoom has finished
      window.dispatchEvent(new Event('resize'));
    }, PR.reduced ? 30 : 540);
  }

  function saveCurrent() {
    if (current && current.toy.save) {
      try { current.toy.save(); } catch (e) { /* ignore */ }
    }
  }

  function close() {
    if (!current || busy) return;
    busy = true;
    PR.audio.down();
    saveCurrent();
    homeBtn.hidden = true;
    stage.style.pointerEvents = 'none';
    const c = current;
    stage.classList.add('anim');
    stage.style.transform = tileTransform(c.tileEl);
    stage.style.borderRadius = '45%';
    toyEl.style.transition = 'opacity 200ms ease';
    toyEl.style.opacity = '0';
    home.classList.remove('dim');
    document.body.classList.remove('in-toy');

    setTimeout(() => {
      try { c.toy.destroy(); } catch (e) { console.error(e); }
      toyEl.innerHTML = '';
      stage.hidden = true;
      stage.classList.remove('anim');
      current = null;
      busy = false;
    }, PR.reduced ? 30 : 540);
  }

  // ---------- Grown-up area ----------
  const SETTINGS = ['muted', 'volume', 'lock', 'hidden', 'timer'];
  let holdTimer = 0;
  function setupGrown() {
    grownBtn.innerHTML = PR.art.icons.grown();
    const start = e => {
      e.preventDefault();
      grownBtn.classList.add('holding');
      clearTimeout(holdTimer);
      holdTimer = setTimeout(() => {
        grownBtn.classList.remove('holding');
        PR.timer.wake();
        openGrown();
      }, 3000);
    };
    const cancel = () => { clearTimeout(holdTimer); grownBtn.classList.remove('holding'); };
    grownBtn.addEventListener('pointerdown', start);
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => grownBtn.addEventListener(ev, cancel));

    $('grownClose').addEventListener('click', () => { grown.hidden = true; });
    grown.addEventListener('click', e => { if (e.target === grown) grown.hidden = true; });

    const vol = $('volume');
    vol.addEventListener('input', () => { PR.audio.setVolume(vol.value / 100); });
    vol.addEventListener('change', () => {
      PR.store.set('volume', vol.value / 100);
      PR.audio.unlock(); PR.audio.chime(2);
    });

    // Which toys are out on the floor (at least one always stays)
    const picker = $('toyPicker');
    TOYS.forEach(t => {
      const label = document.createElement('label');
      label.className = 'g-toy';
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.dataset.id = t.id;
      const art = document.createElement('span');
      art.className = 'g-toy-art';
      art.innerHTML = PR.art.tiles[t.id]();
      const name = document.createElement('span');
      name.textContent = t.name;
      label.append(box, art, name);
      picker.appendChild(label);
      box.addEventListener('change', () => {
        const next = box.checked ? hiddenToys.filter(id => id !== t.id) : hiddenToys.concat(t.id);
        if (next.length >= TOYS.length) { box.checked = true; return; }
        hiddenToys = next;
        PR.store.set('hidden', hiddenToys);
        layoutFloor();
      });
    });

    $('timer').addEventListener('click', e => {
      const b = e.target.closest('[data-min]');
      if (b) PR.timer.set(+b.dataset.min);
    });

    const toggle = $('soundToggle');
    toggle.addEventListener('change', () => {
      PR.store.set('muted', !toggle.checked);
      PR.audio.setMuted(!toggle.checked);
      if (toggle.checked) { PR.audio.unlock(); PR.audio.chime(2); }
    });

    const clearBtn = $('clearData');
    let confirmT = 0;
    clearBtn.addEventListener('click', () => {
      if (!clearBtn.classList.contains('confirm')) {
        clearBtn.classList.add('confirm');
        clearBtn.textContent = 'Tap again to erase everything';
        confirmT = setTimeout(resetClear, 4000);
        return;
      }
      clearTimeout(confirmT);
      // Wipe what the child made, keep the grown-up's settings
      const keep = SETTINGS.map(k => [k, PR.store.get(k, null)]);
      PR.store.clearAll();
      keep.forEach(([k, v]) => { if (v != null) PR.store.set(k, v); });
      resetClear();
      clearBtn.textContent = 'All cleared ✓';
      setTimeout(resetClear, 1800);
      renderGallery();
    });
    function resetClear() {
      clearBtn.classList.remove('confirm');
      clearBtn.textContent = 'Clear all toys & pictures';
    }
  }

  function openGrown() {
    $('soundToggle').checked = !PR.audio.isMuted();
    $('lockToggle').checked = PR.lock.on;
    $('volume').value = Math.round(PR.store.get('volume', 1) * 100);
    $('toyPicker').querySelectorAll('input').forEach(b => { b.checked = !hiddenToys.includes(b.dataset.id); });
    PR.timer.render();
    renderGallery();
    grown.hidden = false;
  }

  function renderGallery() {
    const wrap = $('gallery');
    const items = PR.gallery.list();
    wrap.innerHTML = '';
    $('galleryEmpty').hidden = items.length > 0;
    items.slice().reverse().forEach(item => {
      const d = new Date(item.t || Date.now());
      const card = document.createElement('div');
      card.className = 'g-item';
      const img = document.createElement('img');
      img.src = item.png;
      img.alt = 'Picture from ' + d.toLocaleString();
      const actions = document.createElement('div');
      actions.className = 'g-actions';
      const a = document.createElement('a');
      a.className = 'g-btn small';
      a.href = item.png;
      a.download = 'playroom-' + d.toISOString().slice(0, 16).replace(/[:T]/g, '-') + '.png';
      a.textContent = 'Download';
      const del = document.createElement('button');
      del.className = 'g-btn small g-danger';
      del.textContent = 'Delete';
      del.addEventListener('click', () => {
        PR.gallery.remove(item.id);
        renderGallery();
      });
      actions.append(a, del);
      card.append(img, actions);
      wrap.appendChild(card);
    });
  }

  // ---------- Play timer: a gentle bedtime instead of a hard stop ----------
  // Counts only while the playroom is open and in front. The light dims for
  // the last minute, then a sleeping moon covers the toys until a grown-up
  // holds the corner dots.
  PR.timer = {
    minutes: 0, used: 0, asleep: false,
    set(min) {
      this.minutes = min;
      this.used = 0;
      PR.store.set('timer', min);
      this.render();
    },
    render() {
      $('timer').querySelectorAll('[data-min]').forEach(b => {
        const on = +b.dataset.min === this.minutes;
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', on);
      });
    },
    tick() {
      if (!this.minutes || this.asleep || document.hidden || !grown.hidden) return;
      this.used++;
      const left = this.minutes * 60 - this.used;
      document.body.classList.toggle('dusk', left <= 60);
      if (left > 0 || busy) return;
      this.asleep = true;
      close();
      const s = $('sleep');
      s.innerHTML = PR.art.sleepScene();
      s.hidden = false;
      document.body.classList.add('asleep');
      [4, 3, 2, 1, 0].forEach((n, i) => setTimeout(() => { if (this.asleep) PR.audio.note(n, { dur: 1.4, vol: 0.12 }); }, 700 + i * 700));
    },
    wake() {
      this.asleep = false;
      this.used = 0;
      $('sleep').hidden = true;
      document.body.classList.remove('dusk', 'asleep');
    }
  };

  // ---------- Guard rails: no zoom, scroll, menus or selection ----------
  function guardRails() {
    const inGrown = e => e.target && e.target.closest && e.target.closest('.grown-card');
    document.addEventListener('contextmenu', e => e.preventDefault());
    document.addEventListener('dblclick', e => e.preventDefault(), { passive: false });
    document.addEventListener('selectstart', e => { if (!inGrown(e)) e.preventDefault(); });
    document.addEventListener('touchmove', e => { if (!inGrown(e)) e.preventDefault(); }, { passive: false });
    ['gesturestart', 'gesturechange', 'gestureend'].forEach(ev =>
      document.addEventListener(ev, e => e.preventDefault(), { passive: false }));
    document.addEventListener('wheel', e => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });
    document.addEventListener('keydown', e => {
      if (!grown.hidden) { if (e.key === 'Escape') grown.hidden = true; return; }
      if (PR.lock.on) {
        // Keyboard mashing: swallow every key (reload, back, close-tab shortcuts...)
        e.preventDefault();
        return;
      }
      if (e.key === 'Escape') close();
    });
    // Sound needs a user gesture before it can start
    document.addEventListener('pointerdown', () => {
      const c = PR.audio.ctx;
      if (!c || c.state !== 'running') PR.audio.unlock();
    }, true);
    // Save whenever the app is hidden or closed
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { saveCurrent(); PR.audio.sleep(); } else PR.audio.wake();
    });
    window.addEventListener('pagehide', saveCurrent);
  }

  // ---------- Baby lock: make it hard to leave by accident ----------
  // A web page can't block the OS Home gesture (that needs Guided Access /
  // App pinning), but it can trap Back, re-enter full screen and warn on close.
  PR.lock = {
    on: true,
    armed: false,
    set(on) {
      this.on = !!on;
      PR.store.set('lock', this.on);
      if (this.on) this.arm();
    },
    // Keep a spare history entry so Back lands on it instead of leaving.
    // Browsers ignore entries added without a tap, so re-arm on taps too.
    arm() {
      if (!this.on || this.armed) return;
      try { history.pushState({ prLock: 1 }, ''); this.armed = true; } catch (e) { /* ignore */ }
    }
  };

  function setupLock() {
    const L = PR.lock;
    L.on = PR.store.get('lock', true) !== false;
    const grownOpen = () => grown && !grown.hidden;

    window.addEventListener('popstate', () => {
      if (!L.on) return;
      L.armed = false;
      // Back inside a toy just means "go to the floor"
      if (current) close();
      L.arm();
    });

    // Every tap: re-arm the Back trap and climb back into full screen
    document.addEventListener('pointerdown', () => {
      if (!L.on) return;
      L.arm();
      if (!grownOpen()) goFullscreen();
    }, true);

    window.addEventListener('beforeunload', e => {
      if (!L.on || grownOpen()) return;
      e.preventDefault();
      e.returnValue = '';
    });

    const toggle = $('lockToggle');
    toggle.addEventListener('change', () => L.set(toggle.checked));

    L.arm();
  }

  function boot() {
    home = $('home'); tilesEl = $('tiles'); stage = $('stage'); toyEl = $('toy');
    homeBtn = $('homeBtn'); grownBtn = $('grownBtn'); grown = $('grown');

    PR.audio.setMuted(PR.store.get('muted', false));
    PR.audio.setVolume(PR.store.get('volume', 1));
    const hid = PR.store.get('hidden', []);
    hiddenToys = Array.isArray(hid) ? hid.filter(id => TOYS.some(t => t.id === id)) : [];
    if (hiddenToys.length >= TOYS.length) hiddenToys = [];
    PR.timer.minutes = +PR.store.get('timer', 0) || 0;
    setInterval(() => PR.timer.tick(), 1000);
    homeBtn.innerHTML = PR.art.icons.home();
    homeBtn.addEventListener('click', close);
    buildFloor();
    setupGrown();
    setupLock();
    guardRails();

    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }
  }

  PR.app = { open: id => { const t = TOYS.find(x => x.id === id); if (t) open(t, tileEls[id]); }, close };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
