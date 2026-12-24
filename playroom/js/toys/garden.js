/* =========================================================
   Toy 13 - Garden
   Tap the soil to plant a seed. Slide the rain cloud over the
   sprouts (or tap the sun) and they grow. Tap a flower to hear
   it sing; pull it up to pick it. Butterflies come to visit.
   ========================================================= */
(function () {
  'use strict';
  const PR = window.PR = window.PR || {};
  PR.toys = PR.toys || {};

  const TAU = Math.PI * 2;
  const KEY = 'garden';
  const C = n => PR.color(n);
  const KINDS = ['sunflower', 'tulip', 'daisy', 'puff', 'mushroom'];
  const COLORS = ['pink', 'coral', 'lilac', 'sky', 'peach', 'butter'];
  const TALL = { sunflower: 3.3, tulip: 2.3, daisy: 2.0, puff: 2.7, mushroom: 1.3 };
  const MAX = 16;

  let root, canvas, ctx, raf = 0, last = 0, clock = 0, nextKind = 0;
  let W = 0, H = 0, U = 40, soilY = 0;
  let plants = [], drops = [], petals = [], flies = [], cloud, sun, worm;
  const holds = new Map();
  const L = PR.util.listeners();
  let saveDeb = null;

  // Plants store positions as fractions, so they survive a resize
  const px = p => p.x * W;
  const py = p => soilY + p.d * (H - soilY);
  const topOf = p => py(p) - TALL[p.kind] * U * p.s * p.g;
  const grown = p => p.g >= 1;

  // ---------- Things that happen ----------
  function plant(x, y) {
    if (plants.length >= MAX) popPlant(plants[0]);
    plants.push({
      x: PR.util.clamp(x / W, 0.03, 0.97), d: PR.util.clamp((y - soilY) / (H - soilY), 0.12, 0.8),
      kind: KINDS[nextKind++ % KINDS.length], c: PR.util.pick(COLORS), s: PR.util.rand(0.85, 1.1),
      g: 0.06, sing: 0, ph: Math.random() * TAU, bloomed: false
    });
    if (Math.abs(worm.x * W - x) < U * 1.7) { worm.out = false; worm.timer = 4; }
    PR.audio.plop();
    burst(x, y, ['wood-d', 'wood'], 6);
    saveDeb();
  }

  function burst(x, y, cols, n) {
    for (let i = 0; i < (PR.reduced ? Math.ceil(n / 3) : n); i++) {
      petals.push({ x, y, vx: PR.util.rand(-2.6, 2.6) * U, vy: PR.util.rand(-4, -1) * U, c: PR.util.pick(cols), life: PR.util.rand(0.8, 1.5), rot: Math.random() * TAU, r: PR.util.rand(0.08, 0.17) * U });
    }
  }

  function popPlant(p, x, y) {
    plants.splice(plants.indexOf(p), 1);
    flies.forEach(f => { if (f.on === p) f.on = null; });
    burst(x == null ? px(p) : x, y == null ? topOf(p) : y, [p.c, p.c + '-d', 'butter'], 16);
  }

  function rain(sec) {
    if (cloud.rain <= 0) PR.audio.rain();
    cloud.rain = Math.max(cloud.rain, sec);
  }

  function sing(p) {
    p.sing = 1;
    const step = Math.floor((1 - topOf(p) / H) * 9) + Math.round(p.x * 3);
    PR.audio.instrument(['butter', 'mint', 'pink', 'sky', 'lilac'][KINDS.indexOf(p.kind)], PR.audio.freqOf(step));
    burst(px(p), topOf(p), ['butter', p.c], 4);
  }

  function plantAt(x, y) {
    let best = null, bd = U * 0.95;
    plants.forEach(p => {
      if (p.g < 0.25) return;
      const top = topOf(p), bottom = py(p);
      const cy = PR.util.clamp(y, top, bottom);
      const d = Math.hypot(px(p) - x, cy - y) - (y < top + U * 0.6 ? U * 0.25 : 0);
      if (d < bd) { bd = d; best = p; }
    });
    return best;
  }

  // ---------- Input ----------
  function down(e) {
    e.preventDefault();
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    const p = PR.util.local(e, canvas);
    PR.fx.ripple(root, p.x, p.y, C('paper'));
    if (Math.hypot((p.x - cloud.x) / 1.7, p.y - cloud.y) < U * 1.15) {
      holds.set(e.pointerId, { cloud: true, ox: cloud.x - p.x, oy: cloud.y - p.y });
      cloud.held = true;
      rain(2.5);
      return;
    }
    if (Math.hypot(p.x - sun.x, p.y - sun.y) < U * 1.5) {
      sun.glow = 2.5;
      PR.audio.sparkle();
      return;
    }
    const f = flies.find(b => Math.hypot(b.x - p.x, b.y - p.y) < U * 0.7);
    if (f) { f.on = null; f.wait = 0; f.scare = 1.2; PR.audio.tweet(); return; }
    if (worm.up > 0.3 && Math.hypot(p.x - worm.x * W, p.y - worm.y) < U) {
      worm.giggle = 1; worm.timer = 1.2;
      PR.audio.boing();
      return;
    }
    const pl = plantAt(p.x, p.y);
    if (pl) {
      sing(pl);
      holds.set(e.pointerId, { plant: pl, sx: p.x, sy: p.y });
      return;
    }
    if (p.y > soilY) plant(p.x, p.y);
    else { PR.audio.soft(1.3); for (let i = 0; i < 2; i++) burst(p.x, p.y, ['paper'], 2); }
  }

  function move(e) {
    const h = holds.get(e.pointerId);
    if (!h) return;
    const p = PR.util.local(e, canvas);
    if (h.cloud) {
      cloud.x = PR.util.clamp(p.x + h.ox, U, W - U);
      cloud.y = PR.util.clamp(p.y + h.oy, U * 1.1, soilY - U * 2.4);
      rain(0.8);
      return;
    }
    if (!h.picked && h.plant.g > 0.6 && plants.includes(h.plant) && h.sy - p.y > U * 0.9) {
      h.picked = true; h.plant.held = { x: p.x, y: p.y };
      PR.audio.up(); PR.audio.pop(0.8);
      burst(px(h.plant), py(h.plant), ['wood-d'], 6);
    }
    if (h.picked) h.plant.held = { x: p.x, y: p.y };
  }

  function up(e) {
    const h = holds.get(e.pointerId);
    if (!h) return;
    holds.delete(e.pointerId);
    if (h.cloud) { cloud.held = false; return; }
    if (h.picked && plants.includes(h.plant)) {
      popPlant(h.plant, h.plant.held.x, h.plant.held.y);
      PR.audio.sparkle();
      saveDeb();
    }
  }

  // ---------- Update ----------
  function update(dt) {
    clock += dt;
    sun.glow = Math.max(0, sun.glow - dt);
    // cloud: drifts by itself when nobody is holding it
    if (!cloud.held && !PR.reduced) cloud.x += Math.sin(clock * 0.15) * U * 0.12 * dt;
    if (cloud.rain > 0) {
      cloud.rain -= dt;
      cloud.sound -= dt;
      if (cloud.sound <= 0) { PR.audio.rain(); cloud.sound = 1.2; }
      if (Math.random() < dt * 50) drops.push({ x: cloud.x + PR.util.rand(-1.5, 1.5) * U, y: cloud.y + U * 0.5, end: soilY + PR.util.rand(0.05, 0.8) * (H - soilY) });
    } else cloud.sound = 0;
    for (let i = drops.length - 1; i >= 0; i--) { drops[i].y += U * 11 * dt; if (drops[i].y > drops[i].end) drops.splice(i, 1); }

    plants.forEach(p => {
      p.sing = Math.max(0, p.sing - dt * 1.4);
      if (p.held || grown(p)) return;
      const wet = cloud.rain > 0 && Math.abs(px(p) - cloud.x) < U * 2;
      p.g = Math.min(1, p.g + dt * (0.018 + (wet ? 0.4 : 0) + (sun.glow > 0 ? 0.16 : 0)));
      if (grown(p) && !p.bloomed) {
        p.bloomed = true; p.sing = 1;
        PR.audio.chime(KINDS.indexOf(p.kind));
        burst(px(p), topOf(p), [p.c, 'butter', 'paper'], 10);
        saveDeb();
      }
    });

    // one butterfly for every two flowers in bloom, up to four
    const open = plants.filter(p => grown(p) && !p.held);
    const want = Math.min(4, Math.ceil(open.length / 2));
    if (flies.length < want) flies.push({ x: -U, y: PR.util.rand(0.2, 0.6) * H, c: PR.util.pick(COLORS), on: null, wait: 0, ph: Math.random() * TAU, scare: 0, bee: flies.length === 2, tx: W / 2, ty: H / 3 });
    flies.forEach(f => {
      f.scare = Math.max(0, f.scare - dt);
      f.wait -= dt;
      if (f.wait <= 0) {
        f.on = f.scare > 0 || !open.length ? null : PR.util.pick(open);
        f.wait = PR.util.rand(4, 8);
        f.tx = PR.util.rand(0.1, 0.9) * W; f.ty = PR.util.rand(0.15, 0.5) * H;
      }
      if (f.on && !open.includes(f.on)) f.on = null;
      const tx = f.on ? px(f.on) : f.tx, ty = f.on ? topOf(f.on) - U * (f.on.kind === 'mushroom' ? 0.45 : 0.95) * f.on.s : f.ty;
      const d = Math.hypot(tx - f.x, ty - f.y);
      f.rest = d < U * 0.2 && !!f.on;
      const sp = Math.min(1, dt * (f.scare > 0 ? 3 : 1.3));
      f.x += (tx - f.x) * sp + (f.rest ? 0 : Math.sin(clock * 3 + f.ph) * U * 0.9 * dt);
      f.y += (ty - f.y) * sp + (f.rest ? 0 : Math.cos(clock * 4 + f.ph) * U * 1.1 * dt);
    });

    worm.timer -= dt;
    if (worm.timer <= 0) {
      worm.out = !worm.out;
      worm.timer = worm.out ? 5 : PR.util.rand(4, 9);
      if (worm.out) {
        // only where the soil is clear, so it never steals a tap from a flower
        const free = Array.from({ length: 12 }, () => PR.util.rand(0.08, 0.92))
          .filter(x => plants.every(p => Math.abs(p.x - x) * W > U * 1.7));
        if (free.length) worm.x = free[0]; else worm.out = false;
      }
    }
    worm.up += ((worm.out ? 1 : 0) - worm.up) * Math.min(1, dt * 5);
    worm.giggle = Math.max(0, worm.giggle - dt);
    worm.y = soilY + (H - soilY) * 0.62 - U * 0.35;

    for (let i = petals.length - 1; i >= 0; i--) {
      const q = petals[i];
      q.life -= dt;
      if (q.life <= 0) { petals.splice(i, 1); continue; }
      q.x += q.vx * dt; q.y += q.vy * dt; q.vy += U * 6 * dt; q.vx *= Math.exp(-1.5 * dt); q.rot += dt * 4;
    }
  }

  // ---------- Drawing ----------
  function paint(fill, lw) {
    if (fill) { ctx.fillStyle = C(fill); ctx.fill(); }
    if (lw) { ctx.lineWidth = lw; ctx.strokeStyle = C('ink'); ctx.stroke(); }
  }
  function oval(x, y, rx, ry, fill, lw, rot) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot || 0, 0, TAU); paint(fill, lw); }

  function face(s, happy) {
    const k = C('ink');
    ctx.strokeStyle = k; ctx.fillStyle = k; ctx.lineCap = 'round'; ctx.lineWidth = Math.max(1.6, s * 0.12);
    [-1, 1].forEach(d => {
      ctx.beginPath();
      if (happy) { ctx.arc(d * s * 0.36, 0, s * 0.15, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); }
      else { ctx.arc(d * s * 0.36, -s * 0.08, s * 0.12, 0, TAU); ctx.fill(); }
    });
    if (happy) oval(0, s * 0.34, s * 0.15, s * 0.19, 'ink');
    else { ctx.beginPath(); ctx.arc(0, s * 0.12, s * 0.24, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke(); }
  }

  function drawPlant(p) {
    const lw = Math.max(2.2, U * 0.06), ink = C('ink');
    const g = p.g, h = TALL[p.kind] * U * p.s * g;
    const sway = Math.sin(clock * 1.3 + p.ph) * U * 0.1 * g + Math.sin(clock * 16) * p.sing * U * 0.12;
    ctx.save();
    if (p.held) { ctx.translate(p.held.x, p.held.y + h); ctx.rotate(Math.sin(clock * 5) * 0.06); }
    else ctx.translate(px(p), py(p));
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (!p.held) oval(0, 0, U * 0.34, U * 0.12, 'wood-d');

    if (p.kind === 'mushroom') {
      const w = U * p.s * (0.25 + 0.75 * g), y = -h;
      ctx.beginPath(); ctx.moveTo(-w * 0.32, 0); ctx.quadraticCurveTo(-w * 0.2, y * 0.5, -w * 0.28, y * 0.6); ctx.lineTo(w * 0.28, y * 0.6); ctx.quadraticCurveTo(w * 0.2, y * 0.5, w * 0.32, 0); ctx.closePath();
      paint('paper', lw);
      ctx.save(); ctx.translate(sway * 0.5, 0);
      ctx.beginPath(); ctx.moveTo(-w * 0.85, y * 0.5); ctx.quadraticCurveTo(-w * 0.8, y * 1.15, 0, y * 1.15); ctx.quadraticCurveTo(w * 0.8, y * 1.15, w * 0.85, y * 0.5); ctx.quadraticCurveTo(0, y * 0.36, -w * 0.85, y * 0.5); ctx.closePath();
      paint(p.c === 'butter' ? 'coral' : p.c, lw);
      [[-0.45, 0.72, 0.13], [0.42, 0.68, 0.11], [0.02, 0.98, 0.12]].forEach(q => oval(w * q[0], y * q[1], w * q[2], w * q[2] * 0.8, 'paper'));
      if (g > 0.6) { ctx.translate(0, y * 0.68); face(w * 0.42, p.sing > 0); }
      ctx.restore(); ctx.restore();
      return;
    }

    // stem + leaves
    const tx = sway, ty = -h;
    [[ink, U * 0.2], [C('sage-d'), U * 0.12]].forEach(([c, w]) => {
      ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(0, ty * 0.5, tx, ty); ctx.stroke();
    });
    const leaf = U * 0.42 * Math.min(1, g * 1.4);
    [-1, 1].forEach((d, i) => {
      const y = ty * (0.28 + i * 0.16);
      ctx.beginPath(); ctx.moveTo(0, y); ctx.quadraticCurveTo(d * leaf * 0.5, y - leaf, d * leaf * 1.3, y - leaf * 0.5); ctx.quadraticCurveTo(d * leaf * 0.8, y + leaf * 0.25, 0, y); paint('sage', lw * 0.85);
    });
    // the bloom opens in the last half of growing; before that it is a bud
    const o = PR.util.clamp((g - 0.45) / 0.55, 0, 1);
    ctx.translate(tx, ty);
    ctx.rotate(sway / U * 0.5);
    if (o <= 0) { oval(0, 0, U * 0.15, U * 0.2, 'sage', lw * 0.85); ctx.restore(); return; }
    const s = U * p.s * (0.3 + 0.7 * o) * (1 + p.sing * 0.12);
    if (p.kind === 'tulip') {
      ctx.beginPath(); ctx.moveTo(-s * 0.5, -s * 0.55); ctx.lineTo(-s * 0.2, -s * 0.25); ctx.lineTo(0, -s * 0.7); ctx.lineTo(s * 0.2, -s * 0.25); ctx.lineTo(s * 0.5, -s * 0.55);
      ctx.quadraticCurveTo(s * 0.68, s * 0.42, 0, s * 0.42); ctx.quadraticCurveTo(-s * 0.68, s * 0.42, -s * 0.5, -s * 0.55); ctx.closePath(); paint(p.c, lw);
      if (o > 0.6) { ctx.translate(0, s * 0.08); face(s * 0.38, p.sing > 0); }
    } else if (p.kind === 'puff') {
      for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; oval(Math.cos(a) * s * 0.42, Math.sin(a) * s * 0.42, s * 0.24, s * 0.24, p.c, lw); }
      oval(0, 0, s * 0.5, s * 0.5, p.c);
      if (o > 0.6) face(s * 0.42, p.sing > 0);
    } else {
      const sf = p.kind === 'sunflower', n = sf ? 12 : 8, col = sf ? 'butter-d' : p.c;
      for (let i = 0; i < n; i++) {
        ctx.save(); ctx.rotate(i / n * TAU); oval(0, -s * 0.55, s * (sf ? 0.17 : 0.21), s * 0.32, col, lw * 0.85); ctx.restore();
      }
      oval(0, 0, s * 0.4, s * 0.4, sf ? 'wood' : 'butter', lw);
      if (o > 0.6) face(s * 0.34, p.sing > 0);
    }
    ctx.restore();
  }

  function drawFly(f) {
    const s = U * 0.42, lw = Math.max(2, U * 0.05);
    const flap = PR.reduced ? 0.8 : 0.35 + 0.65 * Math.abs(Math.sin(clock * (f.rest ? 2.5 : 13) + f.ph));
    ctx.save(); ctx.translate(f.x, f.y);
    if (f.bee) {
      ctx.globalAlpha = 0.85; [-1, 1].forEach(d => oval(d * s * 0.25, -s * 0.55, s * 0.28, s * 0.45 * flap + s * 0.1, 'paper', lw, d * 0.4)); ctx.globalAlpha = 1;
      ctx.beginPath(); ctx.ellipse(0, 0, s * 0.75, s * 0.52, 0, 0, TAU); paint('butter');
      ctx.save(); ctx.clip(); ctx.fillStyle = C('ink'); ctx.fillRect(-s * 0.38, -s, s * 0.22, s * 2); ctx.fillRect(s * 0.02, -s, s * 0.22, s * 2); ctx.restore();
      ctx.beginPath(); ctx.ellipse(0, 0, s * 0.75, s * 0.52, 0, 0, TAU); paint(null, lw);
      oval(s * 0.5, -s * 0.08, s * 0.08, s * 0.08, 'ink');
    } else {
      [-1, 1].forEach(d => {
        oval(d * s * 0.5 * flap, -s * 0.32, s * 0.5 * flap, s * 0.5, f.c, lw, d * 0.35);
        oval(d * s * 0.4 * flap, s * 0.3, s * 0.36 * flap, s * 0.34, f.c + '-d', lw, d * -0.35);
      });
      oval(0, 0, s * 0.13, s * 0.5, 'ink');
      ctx.lineWidth = lw * 0.8; ctx.strokeStyle = C('ink');
      ctx.beginPath(); ctx.moveTo(0, -s * 0.4); ctx.quadraticCurveTo(-s * 0.1, -s * 0.8, -s * 0.3, -s * 0.85); ctx.moveTo(0, -s * 0.4); ctx.quadraticCurveTo(s * 0.1, -s * 0.8, s * 0.3, -s * 0.85); ctx.stroke();
    }
    ctx.restore();
  }

  function draw() {
    const lw = Math.max(3, U * 0.07);
    const g = ctx.createLinearGradient(0, 0, 0, soilY);
    g.addColorStop(0, C('day')); g.addColorStop(1, '#F3FAF0');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // hills
    ctx.globalAlpha = 0.8;
    oval(W * 0.2, soilY + U, W * 0.4, U * 3.4, 'grass'); oval(W * 0.78, soilY + U, W * 0.45, U * 2.8, 'sage');
    ctx.globalAlpha = 1;
    // sun
    ctx.save(); ctx.translate(sun.x, sun.y);
    const sg = 1 + Math.min(1, sun.glow) * 0.16;
    ctx.scale(sg, sg); ctx.rotate(clock * (sun.glow > 0 ? 0.9 : 0.12));
    ctx.strokeStyle = C('butter-d'); ctx.lineWidth = U * 0.14; ctx.lineCap = 'round';
    for (let i = 0; i < 10; i++) { ctx.rotate(TAU / 10); ctx.beginPath(); ctx.moveTo(0, -U * 1.12); ctx.lineTo(0, -U * 1.4); ctx.stroke(); }
    ctx.restore();
    ctx.save(); ctx.translate(sun.x, sun.y); ctx.scale(sg, sg); oval(0, 0, U * 0.9, U * 0.9, 'butter', lw); face(U * 0.55, sun.glow > 0); ctx.restore();

    // grass strip, then soil
    ctx.fillStyle = C('grass'); ctx.fillRect(0, soilY - U * 0.32, W, U * 0.5);
    ctx.beginPath(); ctx.moveTo(-10, H + 10);
    for (let i = 0; i <= 26; i++) ctx.lineTo(i / 26 * (W + 20) - 10, soilY + Math.sin(i * 1.1) * U * 0.07);
    ctx.lineTo(W + 10, H + 10); ctx.closePath(); paint('wood', lw);
    for (let i = 0; i < 22; i++) oval(((i * 0.137 + 0.03) % 1) * W, soilY + (H - soilY) * (0.2 + ((i * 0.37) % 0.7)), U * 0.09, U * 0.05, 'wood-d');

    // worm
    if (worm.up > 0.03) {
      const s = U * 0.36, x = worm.x * W, base = soilY + (H - soilY) * 0.62;
      ctx.save(); ctx.beginPath(); ctx.rect(x - U, 0, U * 2, base); ctx.clip();
      const wob = Math.sin(clock * (worm.giggle > 0 ? 24 : 3)) * s * (worm.giggle > 0 ? 0.35 : 0.12), y = base - worm.up * U * 0.85;
      ctx.lineCap = 'round';
      [['ink', s * 1.5], ['pink', s * 1.5 - lw * 1.6]].forEach(([c, w]) => { ctx.strokeStyle = C(c); ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x, base + s * 2); ctx.quadraticCurveTo(x, y + s, x + wob, y); ctx.stroke(); });
      ctx.translate(x + wob, y); face(s * 0.85, worm.giggle > 0); ctx.restore();
      oval(x, base, U * 0.45, U * 0.12, 'wood-d');
    }

    plants.filter(p => !p.held).sort((a, b) => a.d - b.d).forEach(drawPlant);

    // rain + cloud
    ctx.strokeStyle = C('sky-d'); ctx.lineWidth = Math.max(3, U * 0.08); ctx.lineCap = 'round';
    drops.forEach(d => { ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(d.x - U * 0.04, d.y + U * 0.24); ctx.stroke(); });
    ctx.save(); ctx.translate(cloud.x, cloud.y);
    const cs = 1 + (cloud.held ? 0.06 : 0) + Math.sin(clock * 2) * 0.012; ctx.scale(cs, cs);
    const col = cloud.rain > 0 ? 'sky' : 'paper';
    const puffs = [[-0.95, 0.12, 0.62], [-0.2, -0.3, 0.82], [0.65, -0.05, 0.72], [1.2, 0.2, 0.48]];
    puffs.forEach(q => oval(q[0] * U, q[1] * U, q[2] * U, q[2] * U, col, lw * 2));
    puffs.forEach(q => oval(q[0] * U, q[1] * U, q[2] * U, q[2] * U, col));
    ctx.translate(0, U * 0.12); face(U * 0.5, cloud.held); ctx.restore();

    flies.forEach(drawFly);
    plants.filter(p => p.held).forEach(drawPlant);
    petals.forEach(q => { ctx.globalAlpha = Math.min(1, q.life * 2); oval(q.x, q.y, q.r, q.r * 0.6, q.c, 0, q.rot); });
    ctx.globalAlpha = 1;
  }

  function frame(t) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (t - last) / 1000 || 0.016);
    last = t;
    update(dt);
    draw();
  }

  function resize() {
    const oldW = W, oldH = H;
    const f = PR.util.fitCanvas(canvas);
    ctx = f.ctx; W = f.w; H = f.h;
    U = Math.min(W * 0.07, H * 0.11);
    soilY = H * 0.74;
    sun = Object.assign(sun || { glow: 0 }, { x: W - U * 1.9, y: U * 1.9 });
    if (!cloud) cloud = { x: W * 0.42, y: U * 1.9, rain: 0, sound: 0, held: false };
    else if (oldW) { cloud.x *= W / oldW; cloud.y *= H / oldH; flies.forEach(b => { b.x *= W / oldW; b.y *= H / oldH; }); }
  }

  // ---------- State ----------
  function save() {
    PR.store.set(KEY, { n: nextKind, plants: plants.map(p => ({ x: +p.x.toFixed(4), d: +p.d.toFixed(3), kind: p.kind, c: p.c, s: +p.s.toFixed(2), g: +p.g.toFixed(3) })) });
  }
  function restore() {
    const st = PR.store.get(KEY, null);
    const list = st && Array.isArray(st.plants) ? st.plants : [
      { x: 0.24, d: 0.3, kind: 'sunflower', c: 'butter', s: 1, g: 1 },
      { x: 0.36, d: 0.5, kind: 'tulip', c: 'pink', s: 1, g: 0.35 },
      { x: 0.7, d: 0.35, kind: 'daisy', c: 'lilac', s: 1, g: 1 }
    ];
    nextKind = (st && +st.n) || 3;
    plants = list.filter(p => p && KINDS.includes(p.kind) && COLORS.includes(p.c)).slice(-MAX).map(p => ({
      x: PR.util.clamp(+p.x || 0.5, 0.03, 0.97), d: PR.util.clamp(+p.d || 0.4, 0.12, 0.8), kind: p.kind, c: p.c,
      s: PR.util.clamp(+p.s || 1, 0.7, 1.3), g: PR.util.clamp(+p.g || 0.06, 0.06, 1), sing: 0, ph: Math.random() * TAU, bloomed: p.g >= 1
    }));
  }

  PR.toys.garden = {
    init(container) {
      root = container;
      canvas = document.createElement('canvas');
      canvas.className = 'toy-canvas';
      root.appendChild(canvas);
      W = H = 0; cloud = sun = null; clock = 0;
      drops = []; petals = []; flies = [];
      worm = { x: 0.55, y: 0, up: 0, out: false, timer: 3, giggle: 0 };
      saveDeb = PR.util.debounce(save, 800);
      resize();
      restore();
      L.on(canvas, 'pointerdown', down);
      L.on(canvas, 'pointermove', move);
      L.on(canvas, 'pointerup', up);
      L.on(canvas, 'pointercancel', up);
      L.on(window, 'resize', resize);
      last = performance.now();
      raf = requestAnimationFrame(frame);
    },
    save,
    destroy() {
      cancelAnimationFrame(raf);
      saveDeb.cancel();
      save();
      L.off();
      holds.clear();
      if (canvas) canvas.remove();
      plants = []; drops = []; petals = []; flies = [];
      root = canvas = ctx = null;
    }
  };
})();
