/* =========================================================
   Bao Bao - main.js
   Starts everything: rooms, touches, idle life, the loop.
   Loads last.
   ========================================================= */
(function () {
  'use strict';
  const BB = window.BB, T = window.THREE, V3 = T.Vector3;
  const stage = BB.stage, S = BB.sound, P = BB.props;
  const $ = id => document.getElementById(id);

  const ROOMS = [
    { id: 'home', name: 'Bao', bg: '#2b9a80' },
    { id: 'eat', name: 'Eat', bg: '#f2a516' },
    { id: 'bath', name: 'Bath', bg: '#2f86e0' },
    { id: 'hide', name: 'Hide and seek', bg: '#ef5b45' },
    { id: 'sing', name: 'Sing', bg: '#8250d6' },
    { id: 'sleep', name: 'Sleep', bg: '#2a3380' }
  ];

  const game = BB.game = {
    id: null, cur: null, pointers: new Map(), locked: false, lastTouch: 0, invites: 0,
    get touching() { return this.pointers.size > 0; },

    go(id, btn) {
      const next = BB.scenes[id], b = BB.bao;
      if (!next) return;
      if (this.id === id) { if (!b.leaping && id === 'home') { b.hop(0.5); BB.talk('hey', { mood: 'happy' }); b.wave(); } return; }
      const old = this.id;
      this.pointers.forEach(p => this.lift(p)); this.pointers.clear();
      if (this.cur) { this.cur.exit(); BB.clock.stopOwner(old); }
      BB.words.quiet();
      b.releaseAll(); b.level = null; b.reach = 0; b.armsUp = 0; b.lively = true;
      this.id = id; this.cur = next;
      const r = btn && btn.getBoundingClientRect();
      stage.setBg(next.bg, r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null, !old);
      stage.setNight(next.night || 0);
      document.body.dataset.room = id;
      document.querySelector('meta[name=theme-color]').content = next.bg;
      fit(); stage.place(0);
      next.enter();
      this.lastTouch = BB.clock.t; this.invites = 0;
      document.querySelectorAll('.nav button').forEach(x => x.setAttribute('aria-pressed', x.dataset.room === id));
    },

    // ----- Bao's colour is remembered between visits -----
    saveColor(c) { if (c) BB.store.set('color', c); else BB.store.remove('color'); },
    colored() { return !!BB.store.get('color', null); },

    // ----- pointers -----
    drop(id, x, y) {
      const p = { id, x, y, x0: x, y0: y, dx: 0, dy: 0 };
      this.lastTouch = BB.clock.t; this.invites = 0;
      this.pointers.set(id, p);
      const c = this.cur;
      if (c.down && c.down(p)) return p;
      if (BB.bits.hitBubble(x, y)) { BB.bits.pop(BB.bits.hitBubble(x, y)); return p; }
      if (c === BB.scenes.start) return p;
      const hit = !c.baoReady || c.baoReady() ? BB.bao.hit(stage.ray(x, y)) : null;
      if (hit) { BB.touch.down(p, hit); return p; }
      if (c.empty) c.empty(p); else this.nothing(p);
      return p;
    },
    slide(p, x, y) {
      p.dx = x - p.x; p.dy = y - p.y; p.x = x; p.y = y;
      this.lastTouch = BB.clock.t;
      if (this.cur.move) this.cur.move(p);
      if (p.grip) BB.touch.move(p);
      else if (p.blow) { p.blow += Math.hypot(p.dx, p.dy); if (p.blow > 70) { p.blow = 1; BB.bits.bubble(stage.at(x, y, 0.9, new V3()), { s: BB.rand(0.1, 0.22) }); S.thing.drip(); } }
    },
    lift(p) {
      if (this.cur.up) this.cur.up(p);
      BB.touch.up(p);
    },
    // Nothing there? Something still happens: bubbles in the air, and he hops to you on the floor
    nothing(p) {
      const b = BB.bao, f = stage.onFloor(p.x, p.y, new V3());
      if (f && f.z > -2.4 && f.z < 3.4) {
        const lim = Math.max(0.1, stage.view.halfW - 1.15);
        BB.bits.stars(f.clone().setY(0.15), 4, { v: 0.5, s: 0.7 }); S.thing.spark();
        b.walk(BB.clamp(f.x, -lim, lim), BB.clamp(f.z, -0.7, 0.45));
      } else {
        const at = stage.at(p.x, p.y, 0.9, new V3());
        for (let i = 0; i < 3; i++) BB.bits.bubble(at.clone().add(new V3(BB.rand(-0.2, 0.2), BB.rand(-0.1, 0.2), 0)), { s: BB.rand(0.12, 0.3) });
        p.blow = 1; S.thing.drip(); b.lookAt(at, 1.6);
      }
    }
  };

  // ---------- Left alone, he gets up to things ----------
  const IDLE = [
    b => { b.wave(); BB.talk('hey', { mood: 'happy', hold: 1.2 }); b.lookAt(new V3(0, 1.3, 9), 2); },
    b => { b.hop(0.4); BB.talk('yay', { mood: 'happy' }); },
    b => { b.lookAt(new V3(-3, 2.5, 3), 1.4); BB.talk('hm'); },
    b => { b.clap(); BB.talk('giggle', { mood: 'laugh' }); },
    b => { BB.clock.tween(1.8, (k, r) => { b.bob = Math.sin(r * 19) * 0.13 * Math.sin(r * Math.PI); }, { ease: BB.ease.line, owner: game.id, done: () => { b.bob = 0; } }); [60, 64, 67, 64].forEach((n, i) => S.thing.bell(n + 12, 0.5, { at: i * 0.36, vol: 0.06 })); b.feel('bliss', 1.8); }
  ];
  const idle = BB.bag(IDLE);
  function alone() {
    const c = game.cur, b = BB.bao;
    if (!c.idle || game.touching || b.leaping || document.hidden || !$('grown').hidden) return;
    const gap = game.invites < 3 ? 7 : 20;       // he asks a few times, then plays quietly
    if (BB.clock.t - game.lastTouch < gap * (game.invites + 1)) return;
    game.invites++;
    if (BB.isNight() && Math.random() < 0.4) BB.talk('yawn', { mood: 'yawn', beats: 1, size: 0.36 }); else idle()(b);
  }

  // ---------- Ears: he leans in, listens, and says it back ----------
  function setupEars() {
    const E = BB.ears, b = BB.bao;
    E.allowed = () => ['home', 'eat'].includes(game.id) && $('grown').hidden && !document.hidden;
    E.onstart = () => { b.lookAt(new V3(0, 1.2, 9), 4); b.feel('wow', 0.6); b.lx.to = 0.12; };
    E.onheard = (data, rate) => {
      E.hush(0.5); b.feel('smile', 0.5); game.lastTouch = BB.clock.t;
      BB.clock.after(0.22, () => {
        const r = E.echo(data, rate);
        b.squash(1);
        BB.clock.tween(r.dur, (k, raw) => { b.level = Math.min(1, r.lv[Math.min(r.lv.length - 1, Math.floor(raw * r.lv.length))] || 0); }, { ease: BB.ease.line, done: () => { b.level = null; b.feel('happy', 1); b.hop(0.25); } });
      });
    };
  }

  // ---------- Room buttons, drawn with the real props ----------
  function buildNav() {
    const nav = $('nav'), sc = new T.Scene(), cam = new T.PerspectiveCamera(24, 1, 0.1, 30), r = stage.renderer;
    const k = new T.DirectionalLight('#fff3e2', 2.6); k.position.set(-3, 6, 5); sc.add(k, new T.HemisphereLight('#ffffff', '#b98a6a', 2.1));
    const note = () => {
      const g = new T.Group(), m = P.mat('#ffdc3d', 0.35);
      [[-0.42, -0.55], [0.48, -0.38]].forEach(([x, y]) => { const h = P.mesh(P.sphere, m, g, x, y, 0); h.scale.set(0.3, 0.22, 0.2); h.rotation.z = 0.35; const s = P.mesh(new T.CylinderGeometry(0.065, 0.065, 1.15, 12), m, g, x + 0.23, y + 0.58, 0); s.castShadow = false; });
      const beam = P.mesh(new T.CapsuleGeometry(0.11, 0.84, 6, 12), m, g, 0.26, 0.68, 0); beam.rotation.z = -Math.PI / 2 + 0.19;
      return g;
    };
    const ICON = {
      home: () => { const b = new BB.Bao({ lite: true }); b.rest('happy'); b.blinkAt = 99; for (let i = 0; i < 40; i++) b.update(1 / 60); b.yaw.snap(0); b.group.position.y = 0; return [b.group, 0, 0.9, 7.2]; },
      eat: () => { const g = P.food.strawberry(); g.rotation.z = -0.22; return [g, 0, 0.04, 2.7]; },
      bath: () => { const g = P.duck(); g.rotation.y = -0.6; return [g, 0, 0.25, 2.9]; },
      hide: () => { const g = P.steamer(0.9, 0.6); g.lid.position.set(0.06, 0.72, 0); g.lid.rotation.z = -0.16; return [g, 0, 0.55, 6.2]; },
      sing: () => [note(), 0.05, 0.08, 4.3],
      sleep: () => [P.moon(), -0.02, 0, 4.6]
    };
    const size = 200;
    r.setPixelRatio(1); r.setSize(size, size, false); r.setClearColor(0, 0);
    ROOMS.forEach(room => {
      const b = document.createElement('button');
      b.type = 'button'; b.dataset.room = room.id; b.setAttribute('aria-label', room.name); b.setAttribute('aria-pressed', 'false');
      b.style.setProperty('--c', room.bg);
      const [obj, x, y, d] = ICON[room.id]();
      sc.add(obj); cam.position.set(x, y + d * 0.22, d); cam.lookAt(x, y, 0);
      r.render(sc, cam);
      const c = document.createElement('canvas'); c.width = c.height = size; c.getContext('2d').drawImage(r.domElement, 0, 0, size, size);
      sc.remove(obj);
      b.appendChild(c);
      b.addEventListener('pointerdown', () => { S.unlock(); b.classList.add('press'); });
      ['pointerup', 'pointerleave', 'pointercancel'].forEach(e => b.addEventListener(e, () => b.classList.remove('press')));
      b.addEventListener('click', () => { if (game.id === 'start') return; S.thing.pop(); game.go(room.id, b); });
      nav.appendChild(b);
    });
    r.setPixelRatio(stage.dpr);
  }

  // ---------- Sizes ----------
  function fit() {
    const land = window.innerWidth > window.innerHeight, nav = $('nav'), on = game.id && game.id !== 'start' && !game.locked;
    stage.inset.left = on && land ? nav.offsetLeft + nav.offsetWidth : 0;
    stage.inset.bottom = on && !land ? nav.offsetHeight : 0;
    const cw = window.innerWidth - stage.inset.left, ch = window.innerHeight - stage.inset.bottom;
    stage.view.portrait = cw < ch;
    if (game.cur) { const f = game.cur.frame(stage.view); stage.frame = f; }
  }
  game.fit = fit;
  let rt = 0;
  window.addEventListener('resize', () => {
    clearTimeout(rt);
    rt = setTimeout(() => { fit(); stage.resize(); if (game.cur && game.cur.resize) game.cur.resize(); }, 60);
  });

  // ---------- Input ----------
  function setupInput() {
    const c = $('view');
    c.addEventListener('pointerdown', e => {
      e.preventDefault(); S.unlock();
      if (game.pointers.size > 9) return;
      try { c.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ }
      document.body.classList.add('begun');
      game.drop(e.pointerId, e.clientX, e.clientY);
    });
    c.addEventListener('pointermove', e => { const p = game.pointers.get(e.pointerId); if (p) game.slide(p, e.clientX, e.clientY); });
    const end = e => { const p = game.pointers.get(e.pointerId); if (!p) return; game.pointers.delete(e.pointerId); game.lift(p); };
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(n => c.addEventListener(n, end));
    // Touch only counts as permission to play sound when the finger lifts
    ['pointerup', 'touchend', 'click'].forEach(n => window.addEventListener(n, () => S.unlock(), { capture: true, passive: true }));
    // Little fists on a keyboard: every key is a touch somewhere on screen
    window.addEventListener('keydown', e => {
      if (!$('grown').hidden || e.repeat) return;
      if (e.target.closest && e.target.closest('.nav') && (e.key === 'Enter' || e.key === ' ' || e.key === 'Tab')) return;
      if (e.key === 'Tab' && !BB.grown.lock) return;
      if (e.ctrlKey || e.metaKey || e.altKey) { if (BB.grown.lock) e.preventDefault(); return; }
      if (BB.grown.lock) e.preventDefault();
      S.unlock();
      const s = Math.random() < 0.65
        ? stage.toScreen(new V3(BB.bao.pos.x + BB.rand(-0.8, 0.8), BB.bao.pos.y + BB.rand(0.5, 1.5), 1))
        : { x: stage.inset.left + BB.rand(0.1, 0.9) * (stage.w - stage.inset.left), y: BB.rand(0.1, 0.9) * (stage.h - stage.inset.bottom) };
      const id = 'key' + e.code; if (game.pointers.has(id)) return;
      const p = game.drop(id, s.x, s.y);
      setTimeout(() => { if (game.pointers.get(id) === p) { game.pointers.delete(id); game.lift(p); } }, 130);
    });
  }

  // ---------- Loop ----------
  let last = 0, slow = 0, count = 0, idleT = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden) { last = now; return; }
    const raw = (now - last) / 1000; last = now;
    step(Math.min(0.05, Math.max(0.001, raw)));
    stage.render();
    // Drop resolution a notch if this phone can't keep up
    if (raw < 0.25) { slow += raw; count++; }
    if (count === 50) {
      const ms = slow / count * 1000; slow = count = 0;
      if (ms > 26 && stage.dpr > 1 && !BB.steady) { stage.dpr = Math.max(1, stage.dpr - 0.35); stage.renderer.setPixelRatio(stage.dpr); stage.resize(); } else if (ms > 34 && stage.key.shadow.mapSize.x > 512 && !BB.steady) { stage.key.shadow.mapSize.set(512, 512); if (stage.key.shadow.map) { stage.key.shadow.map.dispose(); stage.key.shadow.map = null; } }
    }
  }
  function step(dt) {
    BB.clock.step(dt);
    game.pointers.forEach(p => BB.touch.hold(p, dt));
    if (game.cur.update) game.cur.update(dt);
    BB.bao.update(dt);
    BB.bits.update(dt);
    stage.update(dt);
    idleT += dt; if (idleT > 0.5) { idleT = 0; alone(); BB.grown.tick(0.5); }
  }
  game.step = step;

  function boot() {
    try { stage.init($('view')); } catch (e) { $('nogl').hidden = false; return; }
    S.setVolume(BB.store.get('volume', 0.8)); S.setMuted(BB.store.get('volume', 0.8) <= 0);
    BB.words.lang = BB.store.get('lang', 'en');
    BB.words.loadClips();
    buildNav();
    BB.bits.init();
    const b = BB.bao = new BB.Bao();
    stage.scene.add(b.group);
    const c = BB.store.get('color', null);
    if (c && c.hex) b.tint(c.hex, { rainbow: c.rainbow, now: true });
    BB.grown.init();
    setupEars(); setupInput();
    fit(); stage.resize();
    game.go('start');
    stage.resize();
    if (BB.isNight()) document.body.classList.add('night');
    requestAnimationFrame(t => { last = t; frame(t); document.body.classList.add('ready'); });
    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
