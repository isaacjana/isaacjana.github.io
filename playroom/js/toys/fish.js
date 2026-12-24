/* =========================================================
   Toy 12 - Fish Tank
   Tap the water to sprinkle food and the fish come swimming.
   Tap a fish and it does a happy loop. The crab, the seaweed
   and the treasure chest like to be tapped too.
   ========================================================= */
(function () {
  'use strict';
  const PR = window.PR = window.PR || {};
  PR.toys = PR.toys || {};

  const TAU = Math.PI * 2;
  const C = n => PR.color(n);
  const MAX_FOOD = 24;
  // kind changes the body shape and markings
  const SCHOOL = [
    { kind: 'round',  body: 'peach',  trim: 'coral',  size: 1.15 },
    { kind: 'stripe', body: 'butter', trim: 'sky-d',  size: 0.95 },
    { kind: 'long',   body: 'lilac',  trim: 'pink-d', size: 0.9 },
    { kind: 'puff',   body: 'pink',   trim: 'pink-d', size: 1.1 },
    { kind: 'round',  body: 'mint',   trim: 'mint-d', size: 0.7 },
    { kind: 'stripe', body: 'coral',  trim: 'paper',  size: 0.8 },
    { kind: 'long',   body: 'butter', trim: 'peach-d', size: 0.65 }
  ];

  let root, canvas, ctx, raf = 0, last = 0, clock = 0;
  let W = 0, H = 0, U = 40, sandY = 0;
  let fish = [], food = [], bubbles = [], weeds = [], crab, chest;
  const trails = new Map();
  const L = PR.util.listeners();

  // ---------- Set-up ----------
  function makeFish(d, i) {
    return Object.assign({
      x: PR.util.rand(W * 0.15, W * 0.85), y: PR.util.rand(H * 0.2, sandY * 0.8),
      vx: PR.util.rand(-30, 30), vy: 0, dir: i % 2 ? 1 : -1, face: i % 2 ? 1 : -1,
      tx: 0, ty: 0, wait: 0, loop: 0, chomp: 0, full: 0, ph: Math.random() * TAU, step: i
    }, d);
  }

  function resize() {
    const oldW = W, oldH = H;
    const f = PR.util.fitCanvas(canvas);
    ctx = f.ctx; W = f.w; H = f.h;
    U = Math.min(W * 0.075, H * 0.115);
    sandY = H * 0.86;
    if (oldW) {
      fish.concat(food, bubbles).forEach(o => { o.x *= W / oldW; o.y *= H / oldH; });
      if (crab) crab.x *= W / oldW;
    }
    weeds = [0.07, 0.13, 0.34, 0.87, 0.93].map((x, i) => ({
      x: W * x, h: U * [3.4, 2.4, 1.9, 2.8, 3.8][i], col: ['mint-d', 'sage-d', 'teal-d', 'sage-d', 'mint-d'][i], push: 0, step: i, ph: i * 1.7
    }));
    chest = Object.assign(chest || { open: 0, want: 0, timer: 0, puff: 0 }, { x: W * 0.68, y: sandY + U * 0.25 });
  }

  // ---------- Things that happen ----------
  function bubble(x, y, r) {
    if (bubbles.length > 70) return;
    bubbles.push({ x, y, r: r || PR.util.rand(0.08, 0.22) * U, ph: Math.random() * TAU, v: PR.util.rand(0.9, 1.7) * U });
  }
  function sprinkle(x, y) {
    for (let i = 0; i < 3 && food.length < MAX_FOOD; i++) {
      food.push({ x: x + PR.util.rand(-0.4, 0.4) * U, y: y + PR.util.rand(-0.2, 0.2) * U, ph: Math.random() * TAU, c: PR.util.pick(['coral-d', 'butter-d', 'mint-d', 'lilac-d']), rest: 0 });
    }
    PR.audio.pop(1.2 + Math.random() * 0.3);
  }

  function fishAt(x, y) {
    return fish.find(f => Math.hypot((f.x - x) / 1.25, f.y - y) < U * f.size * 0.95);
  }

  function down(e) {
    e.preventDefault();
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    const p = PR.util.local(e, canvas);
    trails.set(e.pointerId, p);
    PR.fx.ripple(root, p.x, p.y, C('paper'));

    const f = fishAt(p.x, p.y);
    if (f) {
      f.loop = 1;
      PR.audio.note(f.step, { type: 'triangle', dur: 0.35 });
      PR.audio.note(f.step + 2, { type: 'triangle', dur: 0.35, when: PR.audio.now() + 0.14 });
      for (let i = 0; i < 4; i++) bubble(f.x, f.y);
      return;
    }
    if (Math.abs(p.x - crab.x) < U * 1.1 && p.y > crab.y - U * 0.9) {
      crab.hop = 1; crab.dir *= -1;
      PR.audio.clack(1); setTimeout(() => PR.audio.clack(1.3), 110);
      return;
    }
    if (Math.abs(p.x - chest.x) < U * 1.2 && Math.abs(p.y - chest.y + U * 0.6) < U * 1.2) {
      chest.want = 1; chest.timer = 3; chest.puff = 0.9;
      PR.audio.creak(true);
      setTimeout(() => PR.audio.sparkle(), 220);
      return;
    }
    const w = weeds.find(s => Math.abs(s.x - p.x) < U * 0.5 && p.y > sandY - s.h);
    if (w) { w.push = 1; PR.audio.note(w.step, { dur: 0.6 }); bubble(w.x, sandY - w.h); return; }
    if (p.y > sandY) { PR.audio.soft(0.8); for (let i = 0; i < 5; i++) bubble(p.x, p.y); return; }
    sprinkle(p.x, p.y);
  }

  // Dragging a finger leaves a trail of bubbles and nudges the seaweed
  function move(e) {
    const q = trails.get(e.pointerId);
    if (!q) return;
    const p = PR.util.local(e, canvas);
    if (Math.hypot(p.x - q.x, p.y - q.y) < U * 0.45) return;
    bubble(p.x, p.y);
    if (Math.random() < 0.3) PR.audio.pop(1.4 + Math.random() * 0.4);
    weeds.forEach(s => { if (Math.abs(s.x - p.x) < U * 0.5 && p.y > sandY - s.h) s.push = 1; });
    trails.set(e.pointerId, p);
  }
  function up(e) { trails.delete(e.pointerId); }

  // ---------- Movement ----------
  function moveFish(f, dt) {
    // Head for the closest food, otherwise wander
    let best = null, bd = 1e9;
    food.forEach(o => { const d = Math.hypot(o.x - f.x, o.y - f.y); if (d < bd) { bd = d; best = o; } });
    f.wait -= dt;
    const speed = U * (best ? 3.6 : 1.1) * (PR.reduced ? 0.6 : 1);
    if (best) {
      f.tx = best.x; f.ty = best.y;
      if (bd < U * f.size * 0.75) {
        food.splice(food.indexOf(best), 1);
        f.chomp = 0.5; f.full = 1.6; f.wait = 0;
        PR.audio.munch();
      }
    } else if (f.wait <= 0 || Math.hypot(f.tx - f.x, f.ty - f.y) < U) {
      f.tx = PR.util.rand(U * 1.5, W - U * 1.5);
      f.ty = PR.util.rand(H * 0.14, sandY - U * 1.2);
      f.wait = PR.util.rand(3, 8);
    }
    const dx = f.tx - f.x, dy = f.ty - f.y, d = Math.hypot(dx, dy) || 1;
    const k = Math.min(1, dt * 2.2);
    f.vx += (dx / d * speed - f.vx) * k;
    f.vy += (dy / d * speed * 0.8 - f.vy) * k;
    // keep a little space between friends
    fish.forEach(o => {
      if (o === f) return;
      const ox = f.x - o.x, oy = f.y - o.y, od = Math.hypot(ox, oy) || 1, min = U * (f.size + o.size) * 0.85;
      if (od < min) { f.vx += ox / od * U * 3 * dt; f.vy += oy / od * U * 3 * dt; }
    });
    f.x += f.vx * dt; f.y += f.vy * dt;
    f.y = PR.util.clamp(f.y, U * 0.9, sandY - U * 0.6);
    if (Math.abs(f.vx) > U * 0.12) f.dir = f.vx > 0 ? 1 : -1;
    f.face += (f.dir - f.face) * Math.min(1, dt * 7);
    f.loop = Math.max(0, f.loop - dt * 1.2);
    f.chomp = Math.max(0, f.chomp - dt);
    f.full = Math.max(0, f.full - dt);
    if (Math.random() < dt * 0.12) bubble(f.x + f.dir * U * f.size, f.y);
  }

  function update(dt) {
    clock += dt;
    fish.forEach(f => moveFish(f, dt));
    for (let i = food.length - 1; i >= 0; i--) {
      const o = food[i];
      if (o.y < sandY) { o.y += U * 0.55 * dt; o.x += Math.sin(clock * 2 + o.ph) * U * 0.25 * dt; }
      else if ((o.rest += dt) > 6) food.splice(i, 1);
    }
    for (let i = bubbles.length - 1; i >= 0; i--) {
      const b = bubbles[i];
      b.y -= b.v * dt; b.x += Math.sin(clock * 3 + b.ph) * U * 0.3 * dt;
      if (b.y < -b.r) bubbles.splice(i, 1);
    }
    weeds.forEach(w => { w.push *= Math.exp(-1.6 * dt); });
    crab.x += crab.dir * U * 0.5 * dt * (crab.pause > 0 ? 0 : 1);
    crab.pause -= dt;
    if (crab.pause < -4) crab.pause = PR.util.rand(1, 3);
    if (crab.x < W * 0.18) crab.dir = 1;
    if (crab.x > W * 0.55) crab.dir = -1;
    crab.y = sandY + U * 0.55;
    crab.hop = Math.max(0, crab.hop - dt * 1.8);
    chest.timer -= dt;
    if (chest.timer <= 0) chest.want = 0;
    chest.open += (chest.want - chest.open) * Math.min(1, dt * 7);
    if (chest.puff > 0) { chest.puff -= dt; if (Math.random() < dt * 26) bubble(chest.x + PR.util.rand(-0.6, 0.6) * U, chest.y - U); }
    if (Math.random() < dt * 0.6) bubble(PR.util.rand(0, W), H);
  }

  // ---------- Drawing ----------
  function paint(fill, lw) {
    if (fill) { ctx.fillStyle = C(fill); ctx.fill(); }
    if (lw) { ctx.lineWidth = lw; ctx.strokeStyle = C('ink'); ctx.stroke(); }
  }
  function oval(x, y, rx, ry, fill, lw, rot) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot || 0, 0, TAU); paint(fill, lw); }

  function drawFish(f) {
    const s = U * f.size, lw = Math.max(2.5, U * 0.07);
    const wag = Math.sin(clock * (4 + Math.hypot(f.vx, f.vy) / U * 2) + f.ph);
    const rx = f.kind === 'long' ? 1.15 : f.kind === 'puff' ? 0.85 : 0.95;
    const ry = f.kind === 'long' ? 0.42 : f.kind === 'puff' ? 0.8 + f.chomp * 0.3 : 0.66;
    ctx.save();
    ctx.translate(f.x, f.y + Math.sin(clock * 1.6 + f.ph) * U * 0.08);
    if (f.loop > 0) ctx.rotate((1 - f.loop) * TAU * -Math.sign(f.dir));
    // squeeze through the turn instead of flipping in one frame
    ctx.scale((f.face < 0 ? -1 : 1) * Math.max(0.25, Math.abs(f.face)), 1);
    ctx.rotate(PR.util.clamp(f.vy / U * 0.12, -0.35, 0.35));
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // tail + fins
    ctx.beginPath();
    ctx.moveTo(-s * rx * 0.8, 0);
    ctx.quadraticCurveTo(-s * (rx + 0.3), -s * 0.5, -s * (rx + 0.55), -s * 0.45 + wag * s * 0.12);
    ctx.quadraticCurveTo(-s * (rx + 0.3), wag * s * 0.08, -s * (rx + 0.55), s * 0.45 + wag * s * 0.12);
    ctx.quadraticCurveTo(-s * (rx + 0.3), s * 0.5, -s * rx * 0.8, 0);
    paint(f.trim, lw);
    ctx.beginPath();
    ctx.moveTo(-s * 0.35, -s * ry * 0.85); ctx.quadraticCurveTo(-s * 0.1, -s * (ry + 0.42), s * 0.3, -s * ry * 0.88); ctx.closePath();
    paint(f.trim, lw);
    // body
    ctx.beginPath(); ctx.ellipse(0, 0, s * rx, s * ry, 0, 0, TAU);
    paint(f.body);
    ctx.save(); ctx.clip();
    if (f.kind === 'stripe') {
      [-0.55, -0.1].forEach(x => { ctx.fillStyle = C(f.trim); ctx.beginPath(); ctx.ellipse(s * x, 0, s * 0.13, s, 0, 0, TAU); ctx.fill(); });
    } else if (f.kind === 'puff') {
      [[-0.4, -0.3], [-0.55, 0.15], [-0.15, 0.45], [-0.1, -0.5]].forEach(q => oval(q[0] * s, q[1] * s, s * 0.09, s * 0.09, f.trim));
    } else {
      ctx.globalAlpha = 0.45; oval(0, s * ry, s * rx * 0.9, s * ry * 0.7, 'paper'); ctx.globalAlpha = 1;
    }
    ctx.restore();
    ctx.beginPath(); ctx.ellipse(0, 0, s * rx, s * ry, 0, 0, TAU); paint(null, lw);
    // little fin, eye, cheek, mouth
    ctx.save(); ctx.translate(-s * 0.12, s * 0.12); ctx.rotate(0.5 + wag * 0.25);
    oval(-s * 0.14, 0, s * 0.24, s * 0.13, f.trim, lw * 0.8);
    ctx.restore();
    const ex = s * (rx - 0.38), ey = -s * ry * 0.18;
    if (f.full > 0 || f.loop > 0) {
      ctx.lineWidth = lw; ctx.strokeStyle = C('ink');
      ctx.beginPath(); ctx.arc(ex, ey + s * 0.05, s * 0.12, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
    } else {
      oval(ex, ey, s * 0.12, s * 0.12, 'ink');
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ex + s * 0.04, ey - s * 0.04, s * 0.04, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 0.5; oval(ex - s * 0.12, ey + s * 0.27, s * 0.1, s * 0.08, 'pink-d'); ctx.globalAlpha = 1;
    if (f.chomp > 0) oval(ex + s * 0.2, ey + s * 0.24, s * 0.09, s * 0.05 + s * 0.08 * Math.abs(Math.sin(f.chomp * 18)), 'ink');
    else { ctx.lineWidth = lw * 0.8; ctx.strokeStyle = C('ink'); ctx.beginPath(); ctx.arc(ex + s * 0.12, ey + s * 0.16, s * 0.13, 0.15 * Math.PI, 0.75 * Math.PI); ctx.stroke(); }
    ctx.restore();
  }

  function drawCrab() {
    const s = U * 0.62, lw = Math.max(2.5, U * 0.06);
    const walk = crab.pause > 0 ? 0 : Math.sin(clock * 9);
    ctx.save();
    ctx.translate(crab.x, crab.y - Math.sin(Math.min(1, crab.hop) * Math.PI) * U * 0.7);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.lineWidth = lw * 1.3; ctx.strokeStyle = C('ink');
    [-1, 1].forEach(d => [0.35, 0.65, 0.9].forEach((k, i) => {
      ctx.beginPath(); ctx.moveTo(d * s * k * 0.8, s * 0.3);
      ctx.lineTo(d * s * (k + 0.35), s * 0.72 + walk * (i % 2 ? 1 : -1) * s * 0.08); ctx.stroke();
    }));
    const wave = crab.hop > 0 ? Math.sin(clock * 22) * 0.2 : 0;
    [-1, 1].forEach(d => {
      ctx.beginPath(); ctx.moveTo(d * s * 0.85, -s * 0.05); ctx.lineTo(d * s * 1.25, -s * (0.45 + wave)); ctx.stroke();
      oval(d * s * 1.3, -s * (0.65 + wave), s * 0.3, s * 0.24, 'coral', lw, d * 0.6);
    });
    oval(0, 0, s, s * 0.62, 'coral', lw);
    [-1, 1].forEach(d => {
      ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(d * s * 0.3, -s * 0.5); ctx.lineTo(d * s * 0.3, -s * 0.8); ctx.stroke();
      oval(d * s * 0.3, -s * 0.92, s * 0.19, s * 0.19, 'paper', lw * 0.8); oval(d * s * 0.3 + crab.dir * s * 0.05, -s * 0.92, s * 0.09, s * 0.09, 'ink');
    });
    ctx.lineWidth = lw; ctx.beginPath(); ctx.arc(0, -s * 0.05, s * 0.25, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    ctx.restore();
  }

  function drawChest() {
    const s = U, lw = Math.max(3, U * 0.07), o = chest.open;
    ctx.save();
    ctx.translate(chest.x, chest.y);
    ctx.lineJoin = 'round';
    if (o > 0.05) {
      ctx.globalAlpha = o * 0.5; oval(0, -s * 0.95, s * 1.25, s * 0.8, 'butter'); ctx.globalAlpha = 1;
    }
    // lid tips back
    ctx.save(); ctx.translate(0, -s * 0.75 - o * s * 0.42); ctx.scale(1, 1 - o * 0.25);
    ctx.beginPath(); ctx.moveTo(-s, 0); ctx.quadraticCurveTo(-s, -s * 0.62, 0, -s * 0.62); ctx.quadraticCurveTo(s, -s * 0.62, s, 0); ctx.closePath();
    paint('peach-d', lw); ctx.restore();
    if (o > 0.1) {
      ['butter', 'pink', 'sky', 'butter', 'mint'].forEach((c, i) => oval((i - 2) * s * 0.36, -s * 0.78 - (i % 2) * s * 0.12 * o, s * 0.22, s * 0.22, c, lw * 0.8));
    }
    ctx.beginPath(); ctx.rect(-s, -s * 0.75, s * 2, s * 0.95); paint('wood-d', lw);
    ctx.beginPath(); ctx.rect(-s * 0.62, -s * 0.75, s * 0.24, s * 0.95); ctx.rect(s * 0.38, -s * 0.75, s * 0.24, s * 0.95); paint('butter-d', lw * 0.7);
    oval(0, -s * 0.52, s * 0.2, s * 0.2, 'butter', lw * 0.8);
    ctx.restore();
  }

  function drawWeed(w) {
    const n = 7;
    const amp = U * (0.16 + w.push * 0.5);
    const pt = i => { const k = i / n; return [w.x + Math.sin(clock * (1.1 + w.push * 5) + w.ph + k * 3) * amp * k * 1.4, sandY + U * 0.35 - (w.h + U * 0.35) * k]; };
    [['ink', 0.4], [w.col, 0.26]].forEach(([c, th]) => {
      ctx.strokeStyle = C(c); ctx.lineWidth = U * th; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); for (let i = 0; i <= n; i++) ctx.lineTo(...pt(i)); ctx.stroke();
      for (let i = 1; i < n; i++) {
        const p = pt(i), d = i % 2 ? 1 : -1;
        ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(p[0] + d * U * 0.34, p[1] - U * 0.3); ctx.stroke();
      }
    });
  }

  function draw() {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#CDEBFA'); g.addColorStop(0.55, C('sky')); g.addColorStop(1, C('sky-d'));
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // slow light rays
    ctx.fillStyle = '#fff';
    for (let i = 0; i < 5; i++) {
      const x = W * (0.1 + i * 0.22) + Math.sin(clock * 0.3 + i) * W * 0.03;
      ctx.globalAlpha = 0.1 + 0.05 * Math.sin(clock * 0.7 + i * 2);
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + W * 0.07, 0); ctx.lineTo(x - W * 0.04, sandY); ctx.lineTo(x - W * 0.17, sandY); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // sand
    ctx.beginPath(); ctx.moveTo(-10, H + 10);
    for (let i = 0; i <= 24; i++) { const x = i / 24 * (W + 20) - 10; ctx.lineTo(x, sandY + Math.sin(i * 0.9) * U * 0.1); }
    ctx.lineTo(W + 10, H + 10); ctx.closePath(); paint('wood', Math.max(3, U * 0.07));
    [[0.22, 0.6, 'wood-d'], [0.46, 0.75, 'paper'], [0.8, 0.7, 'pink'], [0.57, 0.45, 'wood-d'], [0.96, 0.5, 'wood-d'], [0.05, 0.8, 'lilac']].forEach(q => oval(W * q[0], sandY + (H - sandY) * q[1], U * 0.12, U * 0.09, q[2]));
    weeds.forEach(drawWeed);
    drawChest();
    drawCrab();
    food.forEach(o => { ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(clock + o.ph); oval(0, 0, U * 0.12, U * 0.085, o.c, 2); ctx.restore(); });
    fish.slice().sort((a, b) => a.size - b.size).forEach(drawFish);
    bubbles.forEach(b => {
      ctx.globalAlpha = 0.45; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, TAU); ctx.fill();
      ctx.globalAlpha = 0.9; ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke();
    });
    ctx.globalAlpha = 1;
  }

  function frame(t) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (t - last) / 1000 || 0.016);
    last = t;
    update(dt);
    draw();
  }

  PR.toys.fish = {
    init(container) {
      root = container;
      canvas = document.createElement('canvas');
      canvas.className = 'toy-canvas';
      root.appendChild(canvas);
      crab = { x: 0, y: 0, dir: 1, hop: 0, pause: 0 };
      chest = null; W = H = 0;
      resize();
      crab.x = W * 0.3;
      fish = SCHOOL.map(makeFish);
      food = []; bubbles = []; clock = 0;
      L.on(canvas, 'pointerdown', down);
      L.on(canvas, 'pointermove', move);
      L.on(canvas, 'pointerup', up);
      L.on(canvas, 'pointercancel', up);
      L.on(window, 'resize', resize);
      last = performance.now();
      raf = requestAnimationFrame(frame);
    },
    save() {},
    destroy() {
      cancelAnimationFrame(raf);
      L.off();
      trails.clear();
      if (canvas) canvas.remove();
      fish = []; food = []; bubbles = [];
      root = canvas = ctx = null;
    }
  };
})();
