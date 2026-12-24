/* =========================================================
   Toy 8 - Twinkle (for babies)
   A dark, calm sky. Touch or swipe to leave glowing stars
   and soft notes. Tap the moon for a lullaby. A chime plays
   and a shooting star slips by now and then.
   ========================================================= */
(function () {
  'use strict';
  const PR = window.PR = window.PR || {};
  PR.toys = PR.toys || {};

  const GLOW = ['butter', 'pink', 'sky', 'mint', 'lilac'];
  const LULLABY = [0, 0, 4, 4, 5, 5, 4, 3, 3, 2, 2, 1, 1, 0];

  let canvas, ctx, W = 0, H = 0, raf = 0, last = 0;
  let stars = [], idle = [], lastNote = null, ci = 0, chimeT = 4, hue = 0;
  let shoot = null, shootT = 5, hum = 0, humT = 0, moonGlow = 0;
  const moon = { x: 0, y: 0, r: 40 };
  const cleanups = [];
  let pointers = {};

  function on(target, ev, fn, opts) {
    target.addEventListener(ev, fn, opts);
    cleanups.push(() => target.removeEventListener(ev, fn, opts));
  }

  function burst(x, y, n, speed) {
    hue = (hue + 1) % GLOW.length;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, s = Math.random() * speed;
      stars.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, r: PR.util.rand(6, 16), life: PR.util.rand(1.4, 2.6), max: 2.6, c: GLOW[(hue + i) % GLOW.length], rot: Math.random() * 6.28 });
    }
  }

  function noteAt(x, y) {
    const step = Math.floor((1 - PR.util.clamp(y / H, 0, 0.999)) * 8);
    if (step === lastNote) return;
    lastNote = step;
    PR.audio.note(step, { type: 'sine', dur: 0.7, vol: 0.12 });
  }

  function down(e) {
    e.preventDefault();
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    const p = PR.util.local(e, canvas);
    pointers[e.pointerId] = p;
    lastNote = null;
    if (Math.hypot(p.x - moon.x, p.y - moon.y) < moon.r * 1.25) {
      if (!hum) { hum = LULLABY.length; humT = 0; }
      moonGlow = 1;
      burst(p.x, p.y, 6, 60);
      return;
    }
    noteAt(p.x, p.y);
    burst(p.x, p.y, 10, 120);
  }
  function move(e) {
    const q = pointers[e.pointerId];
    if (!q) return;
    const p = PR.util.local(e, canvas);
    if (Math.hypot(p.x - q.x, p.y - q.y) > 26) {
      burst(p.x, p.y, 2, 40);
      noteAt(p.x, p.y);
      pointers[e.pointerId] = p;
    }
  }
  function up(e) { delete pointers[e.pointerId]; }

  function star(x, y, r, rot) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const rr = i % 2 ? r * 0.45 : r;
      const a = rot + (i / 10) * 6.28;
      ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath();
  }

  function resize() {
    const f = PR.util.fitCanvas(canvas);
    ctx = f.ctx; W = f.w; H = f.h;
    moon.r = Math.min(W, H) * 0.11;
    moon.x = W - moon.r * 1.9; moon.y = moon.r * 1.9;
  }

  function drawMoon(dt) {
    const r = moon.r, k = PR.color('ink');
    moonGlow = Math.max(hum ? 0.7 : 0, moonGlow - dt);
    ctx.save();
    ctx.translate(moon.x, moon.y);
    ctx.fillStyle = PR.color('butter');
    [1.9, 1.45].forEach(q => { ctx.globalAlpha = 0.06 + moonGlow * 0.08; ctx.beginPath(); ctx.arc(0, 0, r * q, 0, 6.28); ctx.fill(); });
    ctx.globalAlpha = 1;
    if (hum && !PR.reduced) ctx.rotate(Math.sin(last / 500) * 0.12);
    ctx.lineWidth = Math.max(3, r * 0.08); ctx.strokeStyle = k; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.28); ctx.fill(); ctx.stroke();
    ctx.globalAlpha = 0.5; ctx.fillStyle = PR.color('butter-d');
    [[-0.5, -0.5, 0.14], [0.6, 0.45, 0.17], [0.45, -0.6, 0.1]].forEach(c => { ctx.beginPath(); ctx.arc(c[0] * r, c[1] * r, c[2] * r, 0, 6.28); ctx.fill(); });
    ctx.fillStyle = PR.color('pink-d');
    [-1, 1].forEach(d => { ctx.beginPath(); ctx.arc(d * r * 0.55, r * 0.2, r * 0.12, 0, 6.28); ctx.fill(); });
    ctx.globalAlpha = 1; ctx.lineWidth = Math.max(2.5, r * 0.07);
    [-1, 1].forEach(d => { ctx.beginPath(); ctx.arc(d * r * 0.34, -r * 0.08, r * 0.15, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke(); });
    ctx.beginPath();
    if (hum) { ctx.fillStyle = k; ctx.ellipse(0, r * 0.36, r * 0.1, r * 0.13, 0, 0, 6.28); ctx.fill(); }
    else { ctx.arc(0, r * 0.2, r * 0.2, 0.2 * Math.PI, 0.8 * Math.PI); ctx.stroke(); }
    ctx.restore();
  }

  function drawShootingStar(dt) {
    shootT -= dt;
    if (!shoot && shootT <= 0) {
      const v = Math.min(W, H) * 0.9;
      shoot = { x: PR.util.rand(0, W * 0.5), y: PR.util.rand(0, H * 0.25), vx: v, vy: v * 0.42, life: 1.3 };
      shootT = PR.util.rand(7, 13);
    }
    if (!shoot) return;
    const s = shoot;
    s.life -= dt;
    if (s.life <= 0) { shoot = null; return; }
    s.x += s.vx * dt; s.y += s.vy * dt;
    ctx.globalAlpha = Math.min(1, s.life * 1.6);
    const g = ctx.createLinearGradient(s.x, s.y, s.x - s.vx * 0.3, s.y - s.vy * 0.3);
    g.addColorStop(0, 'rgba(255,244,201,.9)'); g.addColorStop(1, 'rgba(255,244,201,0)');
    ctx.strokeStyle = g; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - s.vx * 0.3, s.y - s.vy * 0.3); ctx.stroke();
    ctx.fillStyle = '#FFF4C9'; star(s.x, s.y, 13, s.life * 5); ctx.fill();
    ctx.globalAlpha = 1;
  }

  function frame(t) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (t - last) / 1000 || 0.016);
    last = t;
    if (hum) {
      humT -= dt;
      if (humT <= 0) {
        const n = LULLABY[LULLABY.length - hum--];
        PR.audio.note(n, { dur: 1.1, vol: 0.16, attack: 0.05 });
        PR.audio.note(n + 5, { dur: 0.7, vol: 0.04, attack: 0.05 });
        burst(moon.x - moon.r, moon.y + moon.r * 0.6, 2, 70);
        humT = 0.55;
        chimeT = 4;
      }
    }
    chimeT -= dt;
    if (chimeT <= 0) {
      const s = LULLABY[ci++ % LULLABY.length];
      PR.audio.chime(s);
      burst(PR.util.rand(W * 0.1, W * 0.9), PR.util.rand(H * 0.15, H * 0.8), 4, 20);
      chimeT = ci % LULLABY.length === 0 ? 7 : 1.6;
    }
    ctx.fillStyle = '#262B52';
    ctx.fillRect(0, 0, W, H);
    idle.forEach(s => {
      s.ph += dt;
      s.x += s.vx * dt; if (s.x > W + 10) s.x = -10;
      ctx.globalAlpha = 0.35 + 0.35 * Math.sin(s.ph * 1.5);
      ctx.fillStyle = '#FFF4C9';
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.28); ctx.fill();
    });
    ctx.globalAlpha = 1;
    if (!PR.reduced) drawShootingStar(dt);
    drawMoon(dt);
    for (let i = stars.length - 1; i >= 0; i--) {
      const s = stars[i];
      s.life -= dt;
      if (s.life <= 0) { stars.splice(i, 1); continue; }
      s.x += s.vx * dt; s.y += s.vy * dt;
      s.vx *= 0.985; s.vy *= 0.985;
      s.rot += dt * 0.6;
      const a = Math.min(1, s.life / 1.2);
      ctx.globalAlpha = a * 0.9;
      ctx.fillStyle = PR.color(s.c);
      star(s.x, s.y, s.r * (0.6 + 0.4 * a), s.rot);
      ctx.fill();
      ctx.globalAlpha = a * 0.12;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r * 2.2, 0, 6.28); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  PR.toys.twinkle = {
    init(container) {
      canvas = document.createElement('canvas');
      canvas.className = 'toy-canvas';
      container.appendChild(canvas);
      resize();
      stars = []; pointers = {}; ci = 0; chimeT = 2; hum = 0; moonGlow = 0; shoot = null; shootT = 3;
      idle = [];
      for (let i = 0; i < 40; i++) idle.push({ x: Math.random() * W, y: Math.random() * H, r: PR.util.rand(1.5, 4), vx: PR.reduced ? 0 : PR.util.rand(2, 10), ph: Math.random() * 6 });
      on(canvas, 'pointerdown', down);
      on(canvas, 'pointermove', move);
      on(canvas, 'pointerup', up);
      on(canvas, 'pointercancel', up);
      on(window, 'resize', resize);
      last = performance.now();
      raf = requestAnimationFrame(frame);
    },
    save() {},
    destroy() {
      cancelAnimationFrame(raf);
      cleanups.splice(0).forEach(f => f());
      if (canvas) canvas.remove();
      stars = []; idle = [];
    }
  };
})();
