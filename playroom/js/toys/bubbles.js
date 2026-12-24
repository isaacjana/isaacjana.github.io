/* =========================================================
   Toy 7 - Bubbles (for babies)
   Big soft bubbles drift upward. Touch anywhere to pop the
   nearest one, or sweep a finger through them. Some hold a
   little surprise; rainbow ones burst into baby bubbles.
   ========================================================= */
(function () {
  'use strict';
  const PR = window.PR = window.PR || {};
  PR.toys = PR.toys || {};

  const COLORS = ['pink', 'sky', 'mint', 'butter', 'lilac', 'peach'];
  const MAX = 11;
  const GIFTS = ['star', 'heart', 'flower', 'fish'];

  let canvas, ctx, W = 0, H = 0, raf = 0, last = 0, spawnT = 0;
  let bubbles = [], bits = [], gifts = [];
  const fingers = new Map();
  const cleanups = [];

  function on(target, ev, fn, opts) {
    target.addEventListener(ev, fn, opts);
    cleanups.push(() => target.removeEventListener(ev, fn, opts));
  }

  function spawn(x, y, size) {
    const base = Math.min(W, H);
    const r = base * (size || PR.util.rand(0.09, 0.17));
    const luck = Math.random();
    bubbles.push({
      x: x == null ? PR.util.rand(r, W - r) : x,
      y: y == null ? H + r : y,
      r, vy: PR.util.rand(14, 30) * (base / 400),
      ph: Math.random() * 6.28, sway: PR.util.rand(8, 22),
      c: PR.util.pick(COLORS), age: 0,
      rainbow: !size && luck < 0.1,
      gift: !size && luck > 0.68 ? PR.util.pick(GIFTS) : null
    });
  }

  function pop(b) {
    bubbles.splice(bubbles.indexOf(b), 1);
    PR.audio.pop(PR.util.clamp(1.6 - b.r / (Math.min(W, H) * 0.2), 0.6, 1.5));
    const n = PR.reduced ? 5 : 12;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.28;
      bits.push({ x: b.x, y: b.y, vx: Math.cos(a) * PR.util.rand(60, 160), vy: Math.sin(a) * PR.util.rand(60, 160), life: 0.6, c: b.c });
    }
  }

  function release(b) {
    pop(b);
    if (b.rainbow) {
      PR.audio.sparkle();
      for (let i = 0; i < 6; i++) spawn(b.x + Math.cos(i * 1.05) * b.r * 0.8, b.y + Math.sin(i * 1.05) * b.r * 0.8, 0.05);
    }
    if (b.gift) {
      gifts.push({ kind: b.gift, x: b.x, y: b.y, r: b.r * 0.5, age: 0, c: b.c });
      PR.audio.chime(GIFTS.indexOf(b.gift) + 1);
    }
  }

  // Little drawings that float free when their bubble pops
  function drawGift(kind, x, y, r, rot) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(rot);
    ctx.lineWidth = Math.max(2.5, r * 0.12); ctx.lineJoin = 'round'; ctx.strokeStyle = PR.color('ink');
    ctx.beginPath();
    if (kind === 'star') {
      for (let i = 0; i < 10; i++) { const k = i % 2 ? r * 0.5 : r, a = -Math.PI / 2 + i * Math.PI / 5; ctx.lineTo(Math.cos(a) * k, Math.sin(a) * k); }
      ctx.closePath(); ctx.fillStyle = PR.color('butter');
    } else if (kind === 'heart') {
      ctx.moveTo(0, r * 0.9); ctx.bezierCurveTo(-r * 1.4, 0, -r * 0.8, -r * 1.05, 0, -r * 0.35); ctx.bezierCurveTo(r * 0.8, -r * 1.05, r * 1.4, 0, 0, r * 0.9);
      ctx.fillStyle = PR.color('coral');
    } else if (kind === 'fish') {
      ctx.moveTo(r * 0.45, 0); ctx.lineTo(r, -r * 0.5); ctx.lineTo(r, r * 0.5); ctx.closePath();
      ctx.moveTo(r * 0.6, 0); ctx.ellipse(-r * 0.15, 0, r * 0.75, r * 0.52, 0, 0, 6.28); ctx.fillStyle = PR.color('peach');
    } else {
      for (let i = 0; i < 5; i++) { const a = i * 1.2566; ctx.moveTo(Math.cos(a) * r * 0.55 + r * 0.42, Math.sin(a) * r * 0.55); ctx.arc(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, r * 0.42, 0, 6.28); }
      ctx.fillStyle = PR.color('lilac');
    }
    ctx.stroke(); ctx.fill();
    if (kind === 'flower') { ctx.fillStyle = PR.color('butter'); ctx.beginPath(); ctx.arc(0, 0, r * 0.36, 0, 6.28); ctx.fill(); }
    ctx.fillStyle = PR.color('ink');
    ctx.beginPath();
    if (kind === 'fish') ctx.arc(-r * 0.5, -r * 0.1, r * 0.09, 0, 6.28);
    else { ctx.arc(-r * 0.2, -r * 0.04, r * 0.08, 0, 6.28); ctx.arc(r * 0.2, -r * 0.04, r * 0.08, 0, 6.28); }
    ctx.fill();
    ctx.restore();
  }

  // Sweeping: pop whatever the finger really touches (but not a brand new one)
  function move(e) {
    if (!fingers.has(e.pointerId)) return;
    const p = PR.util.local(e, canvas);
    bubbles.filter(b => b.age > 0.35 && Math.hypot(b.x - p.x, b.y - p.y) < b.r).forEach(release);
  }
  function up(e) { fingers.delete(e.pointerId); }

  function down(e) {
    e.preventDefault();
    fingers.set(e.pointerId, true);
    const p = PR.util.local(e, canvas);
    let best = null, bd = 1e9;
    bubbles.forEach(b => {
      const d = Math.hypot(b.x - p.x, b.y - p.y);
      if (d < b.r * 1.5 && d < bd) { bd = d; best = b; }
    });
    if (best) release(best);
    else { spawn(p.x, p.y); PR.audio.soft(1.3); PR.fx.ripple(canvas.parentNode, e.clientX, e.clientY, PR.color('sky-d')); }
  }

  function resize() {
    const f = PR.util.fitCanvas(canvas);
    ctx = f.ctx; W = f.w; H = f.h;
  }

  function frame(t) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (t - last) / 1000 || 0.016);
    last = t;
    spawnT -= dt;
    if (spawnT <= 0 && bubbles.length < MAX) { spawn(); spawnT = PR.util.rand(0.5, 1.1); }

    ctx.clearRect(0, 0, W, H);
    for (let i = bubbles.length - 1; i >= 0; i--) {
      const b = bubbles[i];
      b.age += dt;
      b.y -= b.vy * dt;
      b.x += Math.sin(b.age * 1.2 + b.ph) * b.sway * dt;
      if (b.y < -b.r) { bubbles.splice(i, 1); continue; }
      const grow = Math.min(1, b.age * 3);
      const r = b.r * (0.6 + 0.4 * grow);
      const g = ctx.createRadialGradient(b.x - r * 0.3, b.y - r * 0.3, r * 0.1, b.x, b.y, r);
      g.addColorStop(0, 'rgba(255,255,255,.9)');
      if (b.rainbow) ['pink', 'butter', 'mint', 'sky', 'lilac'].forEach((c, k) => g.addColorStop(0.35 + k * 0.16, PR.color(c)));
      else { g.addColorStop(0.5, PR.color(b.c)); g.addColorStop(1, PR.color(b.c + '-d')); }
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(b.x, b.y, r, 0, 6.28); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.lineWidth = 4; ctx.strokeStyle = PR.color('ink');
      ctx.stroke();
      if (b.gift) drawGift(b.gift, b.x, b.y, r * 0.5, Math.sin(b.age * 1.5 + b.ph) * 0.2);
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      ctx.beginPath(); ctx.ellipse(b.x - r * 0.38, b.y - r * 0.4, r * 0.18, r * 0.1, -0.7, 0, 6.28); ctx.fill();
    }
    for (let i = gifts.length - 1; i >= 0; i--) {
      const q = gifts[i];
      q.age += dt;
      if (q.age > 1.8) { gifts.splice(i, 1); continue; }
      ctx.globalAlpha = Math.min(1, (1.8 - q.age) * 1.6);
      drawGift(q.kind, q.x, q.y - q.age * q.r * 0.9, q.r * (1 + Math.min(1, q.age * 3) * 0.7), PR.reduced ? 0 : Math.sin(q.age * 6) * 0.3);
    }
    ctx.globalAlpha = 1;
    for (let i = bits.length - 1; i >= 0; i--) {
      const p = bits[i];
      p.life -= dt;
      if (p.life <= 0) { bits.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 120 * dt;
      ctx.globalAlpha = Math.min(1, p.life * 2);
      ctx.fillStyle = PR.color(p.c + '-d');
      ctx.beginPath(); ctx.arc(p.x, p.y, 5, 0, 6.28); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  PR.toys.bubbles = {
    init(container) {
      canvas = document.createElement('canvas');
      canvas.className = 'toy-canvas';
      container.appendChild(canvas);
      resize();
      bubbles = []; bits = []; gifts = []; spawnT = 0; fingers.clear();
      for (let i = 0; i < 5; i++) { spawn(); bubbles[i].y = PR.util.rand(H * 0.2, H * 0.9); bubbles[i].age = 1; }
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
      bubbles = []; bits = [];
    }
  };
})();
