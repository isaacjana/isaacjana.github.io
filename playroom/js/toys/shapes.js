/* =========================================================
   Toy 16 - Shape Puzzle
   Slide each shape into the hole that matches. The wrong hole
   just wobbles and the shape floats back. Fill the board and
   everybody dances, then a fresh set of shapes arrives.
   ========================================================= */
(function () {
  'use strict';
  const PR = window.PR = window.PR || {};
  PR.toys = PR.toys || {};

  const KEY = 'shapes.round';
  const C = n => PR.color(n);
  const COLORS = ['coral', 'butter', 'mint', 'sky', 'lilac', 'pink', 'peach', 'teal'];
  // Every shape fills a 100 x 100 box; f = [face x, face y, face size]
  const SHAPES = {
    circle: { d: 'M50 6 A44 44 0 1 1 49.9 6Z', f: [50, 52, 24] },
    square: { d: 'M18 10 H82 Q90 10 90 18 V82 Q90 90 82 90 H18 Q10 90 10 82 V18 Q10 10 18 10Z', f: [50, 52, 24] },
    triangle: { d: 'M44 13 Q50 4 56 13 L95 81 Q99 91 88 91 H12 Q1 91 5 81Z', f: [50, 64, 19] },
    star: { d: 'M50 5 L63 35 L96 38 L71 60 L78 93 L50 76 L22 93 L29 60 L4 38 L37 35Z', f: [50, 54, 17] },
    heart: { d: 'M50 92 C8 62 2 42 6 28 C14 4 42 6 50 26 C58 6 86 4 94 28 C98 42 92 62 50 92Z', f: [50, 46, 22] },
    moon: { d: 'M64 6 A46 46 0 1 0 95 68 A38 38 0 0 1 64 6Z', f: [36, 56, 15] },
    flower: { d: 'M50 24 A17 17 0 1 1 74.7 42 A17 17 0 1 1 65.3 71 A17 17 0 1 1 34.7 71 A17 17 0 1 1 25.3 42 A17 17 0 1 1 50 24Z', f: [50, 54, 17] },
    hexagon: { d: 'M28 10 H72 L96 50 L72 90 H28 L4 50Z', f: [50, 52, 23] },
    drop: { d: 'M50 4 Q86 46 86 62 A36 33 0 0 1 14 62 Q14 46 50 4Z', f: [50, 62, 21] },
    plus: { d: 'M34 8 H66 V34 H92 V66 H66 V92 H34 V66 H8 V34 H34Z', f: [50, 52, 19] }
  };
  const IDS = Object.keys(SHAPES);

  let root, wrap, board, round = 0, W = 0, H = 0, S = 100;
  let holes = [], pieces = [], done = false;
  const drags = new Map();
  const timers = [];
  const L = PR.util.listeners();
  const later = (fn, ms) => timers.push(setTimeout(fn, ms));

  function pieceSvg(id, col) {
    const s = SHAPES[id];
    const face = m => PR.art.faceSvg(s.f[0], s.f[1], s.f[2], m);
    return `<svg viewBox="-4 -4 108 108" aria-hidden="true"><path d="${s.d}" fill="${C(col)}" stroke="${C('ink')}" stroke-width="5" stroke-linejoin="round"/><g class="f-calm">${face()}</g><g class="f-wow">${face('wow')}</g></svg>`;
  }
  function holeSvg(id, col) {
    return `<svg viewBox="-4 -4 108 108" aria-hidden="true"><path d="${SHAPES[id].d}" fill="${C('wood-d')}" stroke="${C('ink')}" stroke-width="5" stroke-linejoin="round"/><path d="${SHAPES[id].d}" fill="${C(col)}" opacity=".62"/></svg>`;
  }

  // Three shapes to begin with, slowly growing to six
  const countFor = r => Math.min(6, 3 + Math.floor(r / 2));

  function newRound() {
    done = false;
    holes.concat(pieces).forEach(o => o.el.remove());
    drags.clear();
    const n = countFor(round);
    // early rounds stick to the easiest shapes
    const pool = round < 2 ? IDS.slice(0, 5) : IDS;
    const ids = PR.util.shuffle(pool).slice(0, n), cols = PR.util.shuffle(COLORS);
    const make = (cls, id, html) => {
      const el = document.createElement('div');
      el.className = cls;
      el.innerHTML = html;
      wrap.appendChild(el);
      return { id, el, x: 0, y: 0 };
    };
    holes = ids.map((id, i) => make('sh-hole', id, holeSvg(id, cols[i])));
    let order = PR.util.shuffle(ids.map((_, i) => i));
    pieces = order.map((i, slot) => Object.assign(make('sh-piece', ids[i], pieceSvg(ids[i], cols[i])), { slot, step: slot, home: null }));
    pieces.forEach((p, i) => { p.el.style.setProperty('--d', (-i * 0.7) + 's'); });
    layout();
    if (!PR.reduced) pieces.forEach((p, i) => { p.el.classList.add('arrive'); p.el.style.animationDelay = i * 90 + 'ms'; later(() => { p.el.classList.remove('arrive'); p.el.style.animationDelay = ''; }, 700 + i * 90); });
  }

  function place(o, x, y) {
    o.x = x; o.y = y;
    o.el.style.left = x + 'px';
    o.el.style.top = y + 'px';
  }

  function layout() {
    W = wrap.clientWidth; H = wrap.clientHeight;
    const n = holes.length;
    const pad = Math.min(W, H) * 0.04;
    const top = board.offsetTop, bh = board.offsetHeight;
    S = Math.min(bh * 0.72, (H - top - bh) * 0.74, (W - pad * 4) / n * 0.86);
    wrap.style.setProperty('--s', S.toFixed(1) + 'px');
    const step = Math.min((W - pad * 3) / n, S * 1.7), x0 = W / 2 - step * (n - 1) / 2;
    holes.forEach((h, i) => place(h, x0 + i * step, top + bh / 2));
    pieces.forEach(p => {
      p.hx = x0 + p.slot * step;
      p.hy = top + bh + (H - top - bh) * 0.5;
      if (p.home) place(p, p.home.x, p.home.y);
      else if (!p.held) place(p, p.hx, p.hy);
    });
  }

  function replay(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }

  // ---------- Input ----------
  function down(e) {
    e.preventDefault();
    const p = PR.util.local(e, wrap);
    let best = null, bd = S * 0.72;
    pieces.forEach(o => { const d = Math.hypot(o.x - p.x, o.y - p.y); if (!o.held && d < bd) { bd = d; best = o; } });
    if (!best) { PR.fx.ripple(root, p.x, p.y, C('paper')); PR.audio.tap(0.8); return; }
    if (best.home) { replay(best.el, 'giggle'); PR.audio.boop(best.step + 3); return; }
    try { wrap.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    best.held = true;
    best.el.classList.remove('arrive');
    best.el.classList.add('held');
    drags.set(e.pointerId, { o: best, ox: best.x - p.x, oy: best.y - p.y });
    PR.audio.up();
  }

  function nearestHole(o) {
    let best = null, bd = S * 0.7;
    holes.forEach(h => { if (h.full) return; const d = Math.hypot(h.x - o.x, h.y - o.y); if (d < bd) { bd = d; best = h; } });
    return best;
  }

  function move(e) {
    const d = drags.get(e.pointerId);
    if (!d) return;
    const p = PR.util.local(e, wrap);
    place(d.o, PR.util.clamp(p.x + d.ox, 0, W), PR.util.clamp(p.y + d.oy, 0, H));
    const h = nearestHole(d.o);
    holes.forEach(x => x.el.classList.toggle('hot', x === h));
  }

  function up(e) {
    const d = drags.get(e.pointerId);
    if (!d) return;
    drags.delete(e.pointerId);
    const o = d.o, h = nearestHole(o);
    o.held = false;
    o.el.classList.remove('held');
    holes.forEach(x => x.el.classList.remove('hot'));
    if (h && h.id === o.id) {
      h.full = true; o.home = h;
      place(o, h.x, h.y);
      o.el.classList.add('in');
      replay(o.el, 'giggle');
      const filled = pieces.filter(q => q.home).length;
      PR.audio.clack(0.8); PR.audio.chime(filled - 1);
      PR.fx.burst(root, h.x, h.y, null, 10);
      if (filled === pieces.length) party();
      return;
    }
    if (h) { replay(h.el, 'nope'); PR.audio.soft(0.9); } else PR.audio.down();
    place(o, o.hx, o.hy);
  }

  function party() {
    if (done) return;
    done = true;
    pieces.forEach((p, i) => {
      later(() => { p.el.classList.add('dance'); PR.audio.note(i + 2, { type: 'triangle', dur: 0.4 }); PR.fx.burst(root, p.x, p.y, null, 10); }, 500 + i * 170);
    });
    later(() => PR.audio.sparkle(), 700 + pieces.length * 170);
    later(() => { wrap.classList.add('swap'); PR.audio.whoosh(); }, 3000 + pieces.length * 170);
    later(() => {
      round++;
      PR.store.set(KEY, round);
      wrap.classList.remove('swap');
      newRound();
    }, 3500 + pieces.length * 170);
  }

  PR.toys.shapes = {
    init(container) {
      root = container;
      wrap = document.createElement('div');
      wrap.className = 'sh';
      board = document.createElement('div');
      board.className = 'sh-board';
      wrap.appendChild(board);
      root.appendChild(wrap);
      holes = []; pieces = [];
      round = Math.max(0, Math.floor(+PR.store.get(KEY, 0)) || 0);
      newRound();
      L.on(wrap, 'pointerdown', down);
      L.on(wrap, 'pointermove', move);
      L.on(wrap, 'pointerup', up);
      L.on(wrap, 'pointercancel', up);
      L.on(window, 'resize', layout);
    },
    save() { PR.store.set(KEY, done ? round + 1 : round); },
    destroy() {
      timers.splice(0).forEach(clearTimeout);
      L.off();
      drags.clear();
      if (wrap) wrap.remove();
      holes = []; pieces = [];
      root = wrap = board = null;
    }
  };
})();
