/* =========================================================
   Bao Bao - props.js
   Everything Bao plays with, built from simple shapes and
   little painted textures. No image or model files.
   ========================================================= */
(function () {
  'use strict';
  const BB = window.BB, T = window.THREE;
  const V3 = T.Vector3;
  const P = BB.props = {};

  // ---------- Materials ----------
  const cache = {};
  const mat = P.mat = (color, rough, extra) => {
    const key = color + '|' + (rough == null ? 0.55 : rough);
    if (!extra && cache[key]) return cache[key];
    const m = new T.MeshStandardMaterial(Object.assign({ color, roughness: rough == null ? 0.55 : rough }, extra || {}));
    if (!extra) cache[key] = m;
    return m;
  };
  function mesh(geo, material, parent, x, y, z) {
    const m = new T.Mesh(geo, material);
    m.castShadow = m.receiveShadow = true;
    m.position.set(x || 0, y || 0, z || 0);
    if (parent) parent.add(m);
    return m;
  }
  P.mesh = mesh;
  const ball = (r, c, parent, x, y, z, rough) => mesh(P.sphere, mat(c, rough), parent, x, y, z).scale.setScalar(r) && parent.children[parent.children.length - 1];
  P.sphere = new T.SphereGeometry(1, 28, 20);
  const small = new T.SphereGeometry(1, 14, 10);
  const lathe = (pts, seg) => new T.LatheGeometry(pts.map(p => new T.Vector2(p[0], p[1])), seg || 48);

  function paint(w, h, draw, rep) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace;
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.anisotropy = 4;
    if (rep) t.repeat.set(rep[0], rep[1]);
    return t;
  }

  // ---------- Bamboo ----------
  const weave = paint(512, 512, (g, w) => {
    g.fillStyle = '#9a6a33'; g.fillRect(0, 0, w, w);
    const n = 16, s = w / n;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const over = (x + y) % 4 < 2;
      g.save(); g.translate(x * s + s / 2, y * s + s / 2);
      if (over) g.rotate(Math.PI / 2);
      const L = s * 1.06, H = s * 0.8, gr = g.createLinearGradient(-L / 2, 0, L / 2, 0);
      gr.addColorStop(0, '#b98443'); gr.addColorStop(0.5, '#f0cd8e'); gr.addColorStop(1, '#b98443');
      g.fillStyle = gr; g.fillRect(-L / 2, -H / 2, L, H);
      g.fillStyle = 'rgba(120,76,30,.28)';
      g.fillRect(-L / 2, -H * 0.14, L, 1.5); g.fillRect(-L / 2, H * 0.2, L, 1.5);
      g.restore();
    }
  });
  const strip = paint(1024, 128, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#f2d196'); gr.addColorStop(0.5, '#e5bb78'); gr.addColorStop(1, '#d09f5b');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 46; i++) {
      g.fillStyle = `rgba(${i % 3 ? '140,92,40' : '255,236,190'},${0.05 + Math.random() * 0.13})`;
      g.fillRect(0, Math.random() * h, w, 1 + Math.random() * 2);
    }
    // the overlap, laced shut
    g.fillStyle = 'rgba(120,74,30,.5)'; g.fillRect(w * 0.235, 0, 3, h);
    g.fillStyle = '#a9743a';
    for (let i = 0; i < 5; i++) { g.save(); g.translate(w * 0.255, h * (0.14 + i * 0.18)); g.rotate(0.35); g.fillRect(-15, -4, 30, 8); g.restore(); }
  });
  const slats = paint(512, 512, (g, w) => {
    g.fillStyle = '#7c5224'; g.fillRect(0, 0, w, w);
    for (let i = 0; i < 12; i++) {
      const gr = g.createLinearGradient(0, i * w / 12, 0, (i + 1) * w / 12);
      gr.addColorStop(0, '#c9964f'); gr.addColorStop(0.5, '#ecc687'); gr.addColorStop(1, '#bd8843');
      g.fillStyle = gr; g.fillRect(0, i * w / 12 + 3, w, w / 12 - 6);
    }
  });
  const bamboo = new T.MeshStandardMaterial({ map: strip, roughness: 0.7, side: T.DoubleSide });
  const lidTop = new T.MeshStandardMaterial({ map: weave, bumpMap: weave, bumpScale: 2, roughness: 0.75, side: T.DoubleSide });
  const inside = new T.MeshStandardMaterial({ map: slats, roughness: 0.8 });
  const edge = mat('#d8a863', 0.65);

  // Map a round lid as if looking straight down on a flat weave
  function planarUV(geo, k) {
    const p = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) * k + 0.5, p.getZ(i) * k + 0.5);
    return geo;
  }

  // A steamer basket: r = radius, h = wall height. Lid is a child you can lift.
  P.steamer = function (r, h) {
    const g = new T.Group();
    const wall = (rad, lo, hi) => mesh(lathe([[rad - 0.07, lo], [rad, lo], [rad, hi], [rad - 0.07, hi], [rad - 0.07, lo]], 64), bamboo, g);
    wall(r, 0, h);
    [0.05, h - 0.05].forEach(y => { const t = mesh(new T.TorusGeometry(r, 0.045, 10, 64), edge, g, 0, y, 0); t.rotation.x = Math.PI / 2; });
    const fl = mesh(planarUV(new T.CylinderGeometry(r - 0.06, r - 0.06, 0.05, 48), 0.5 / r), inside, g, 0, 0.1, 0);
    fl.castShadow = false;
    const lid = new T.Group();
    lid.position.y = h;
    mesh(lathe([[r - 0.06, 0], [r + 0.03, 0], [r + 0.03, 0.2], [r - 0.06, 0.2]], 64), bamboo, lid);
    const dome = lathe([[r - 0.01, 0.19], [r * 0.9, 0.25], [r * 0.6, 0.34], [r * 0.3, 0.385], [0.001, 0.4]].reverse(), 64);
    mesh(planarUV(dome, 0.42 / r), lidTop, lid);
    const rimT = mesh(new T.TorusGeometry(r, 0.05, 10, 64), edge, lid, 0, 0.2, 0); rimT.rotation.x = Math.PI / 2;
    const loop = mesh(new T.TorusGeometry(0.14, 0.042, 10, 28), edge, lid, 0, 0.42, 0);
    loop.scale.set(1.2, 1, 1);
    g.add(lid);
    g.lid = lid; g.r = r; g.h = h;
    return g;
  };

  // ---------- Food ----------
  const leafShape = (() => { const s = new T.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(0.5, 0.35, 1, 0); s.quadraticCurveTo(0.5, -0.35, 0, 0); return s; })();
  const leafGeo = new T.ExtrudeGeometry(leafShape, { depth: 0.04, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 8 });
  function leaf(parent, size, rz, ry, x, y, z, c) {
    const m = mesh(leafGeo, mat(c || '#4fa83d', 0.5), parent, x, y, z);
    m.scale.setScalar(size); m.rotation.set(0, ry || 0, rz || 0);
    return m;
  }
  const stem = (parent, x, y, z, h, r) => mesh(new T.CylinderGeometry((r || 0.03) * 0.8, r || 0.03, h, 8), mat('#6d8a35', 0.7), parent, x, y, z);

  const FOOD = P.food = {
    strawberry() {
      const g = new T.Group();
      const prof = [[0.001, -0.44], [0.1, -0.41], [0.22, -0.27], [0.33, -0.05], [0.37, 0.14], [0.32, 0.27], [0.18, 0.33], [0.001, 0.34]];
      mesh(lathe(new T.CatmullRomCurve3(prof.map(p => new V3(p[0], p[1], 0))).getPoints(22).map(p => [Math.max(0.001, p.x), p.y]), 36), mat('#ee2f3b', 0.35), g);
      const seeds = new T.InstancedMesh(small, mat('#ffd76a', 0.5), 45), m4 = new T.Matrix4(), q = new T.Quaternion(), up = new V3(0, 1, 0);
      g.add(seeds);
      for (let j = 0; j < 5; j++) for (let i = 0; i < 9; i++) {
        const y = -0.28 + j * 0.125, a = (i + (j % 2) / 2) / 9 * Math.PI * 2;
        const r = [0.215, 0.285, 0.34, 0.366, 0.355][j];
        seeds.setMatrixAt(j * 9 + i, m4.compose(new V3(Math.sin(a) * r, y, Math.cos(a) * r), q.setFromAxisAngle(up, a), new V3(0.017, 0.028, 0.012)));
      }
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; const l = leaf(g, 0.3, 0, a, 0, 0.33, 0, '#54ad3a'); l.rotation.set(Math.PI / 2, 0, a); l.rotation.order = 'YXZ'; l.rotation.set(-Math.PI / 2 + 0.25, a, 0); }
      stem(g, 0, 0.42, 0, 0.16);
      return g;
    },
    orange() {
      const g = new T.Group();
      const skin = paint(128, 128, c => { c.fillStyle = '#ff9420'; c.fillRect(0, 0, 128, 128); for (let i = 0; i < 260; i++) { c.fillStyle = i % 2 ? 'rgba(210,90,0,.28)' : 'rgba(255,200,110,.3)'; c.beginPath(); c.arc(Math.random() * 128, Math.random() * 128, 1.5, 0, 7); c.fill(); } }, [3, 2]);
      const m = mesh(P.sphere, new T.MeshStandardMaterial({ map: skin, roughness: 0.42 }), g); m.scale.set(0.4, 0.37, 0.4);
      ball(0.05, '#5b8a2c', g, 0, 0.36, 0);
      leaf(g, 0.36, 0.5, 0.3, 0.03, 0.37, 0);
      return g;
    },
    lemon() {
      const g = new T.Group();
      const prof = [[0.001, -0.47], [0.05, -0.45], [0.1, -0.37], [0.25, -0.24], [0.325, 0], [0.25, 0.24], [0.1, 0.36], [0.06, 0.42], [0.001, 0.43]];
      const m = mesh(lathe(new T.CatmullRomCurve3(prof.map(p => new V3(p[0], p[1], 0))).getPoints(26).map(p => [Math.max(0.001, p.x), p.y]), 36), mat('#ffdc26', 0.4), g);
      m.rotation.z = 1.15;
      leaf(g, 0.3, 0.9, 0, 0.36, 0.17, 0);
      return g;
    },
    peas() {
      const g = new T.Group();
      const pod = new T.Group(); g.add(pod); pod.rotation.set(0.35, 0, 0.22);
      [-0.27, 0, 0.27].forEach((x, i) => { ball(i === 1 ? 0.185 : 0.165, '#8fdb52', pod, x, 0.05, 0.05, 0.35); });
      const half = new T.SphereGeometry(1, 30, 16, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5);
      const shell = mesh(half, mat('#3f9b36', 0.45, { side: T.DoubleSide }), pod, 0, 0.06, 0.02); shell.scale.set(0.58, 0.25, 0.235);
      const s = stem(pod, -0.6, 0.12, 0, 0.16, 0.03); s.rotation.z = 0.9;
      return g;
    },
    blueberry() {
      const g = new T.Group();
      const m = ball(0.36, '#4a6fd8', g, 0, 0, 0, 0.5); m.scale.y = 0.335;
      const crown = new T.Group(); crown.position.set(0.05, 0.3, 0.12); crown.rotation.x = 0.4; g.add(crown);
      const hole = mesh(new T.CircleGeometry(0.1, 20), mat('#20306e', 0.8), crown, 0, 0.022, 0); hole.rotation.x = -Math.PI / 2; hole.castShadow = false;
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; const c = mesh(small, mat('#33509f', 0.6), crown, Math.sin(a) * 0.115, 0.02, Math.cos(a) * 0.115); c.scale.set(0.05, 0.035, 0.05); }
      leaf(g, 0.32, 0.35, 0.4, -0.3, 0.2, -0.1); leaf(g, 0.26, 2.5, -0.3, -0.2, 0.24, -0.1);
      return g;
    },
    grapes() {
      const g = new T.Group();
      const rows = [[4, 0.22, 0.2], [5, 0.05, 0.22], [3, -0.13, 0.14], [1, -0.29, 0]];
      rows.forEach(([n, y, r], j) => { for (let i = 0; i < n; i++) { const a = (i + j * 0.4) / n * Math.PI * 2 + 0.5; ball(0.135, i % 2 ? '#9a4fd6' : '#8540c4', g, Math.sin(a) * r, y, Math.cos(a) * r, 0.28); } });
      ball(0.13, '#8540c4', g, 0, 0.1, 0.0, 0.28);
      stem(g, 0, 0.4, 0, 0.2);
      leaf(g, 0.36, 0.25, 0.2, 0.0, 0.38, 0.02);
      return g;
    }
  };

  P.plate = function () {
    const g = new T.Group();
    mesh(lathe([[0.001, 0], [0.34, 0], [0.38, 0.03], [0.56, 0.1], [0.58, 0.125], [0.54, 0.13], [0.36, 0.06], [0.001, 0.05]], 48), mat('#fbf7ee', 0.25), g);
    const ring = mesh(new T.TorusGeometry(0.515, 0.014, 8, 48), mat('#2f66c4', 0.3), g, 0, 0.124, 0); ring.rotation.x = Math.PI / 2;
    return g;
  };

  // ---------- Bath ----------
  P.tub = function (r, h) {
    const g = new T.Group();
    const staves = paint(1024, 128, (c, w, ht) => {
      const n = 22;
      for (let i = 0; i < n; i++) {
        const k = 0.86 + Math.random() * 0.2;
        c.fillStyle = `rgb(${226 * k | 0},${158 * k | 0},${92 * k | 0})`; c.fillRect(i * w / n, 0, w / n, ht);
        c.fillStyle = 'rgba(90,48,16,.55)'; c.fillRect(i * w / n, 0, 3, ht);
        for (let j = 0; j < 4; j++) { c.fillStyle = 'rgba(120,66,26,.16)'; c.fillRect(i * w / n + 6 + Math.random() * 34, 0, 1.5, ht); }
      }
    });
    const wood = new T.MeshStandardMaterial({ map: staves, roughness: 0.7, side: T.DoubleSide });
    mesh(lathe([[r * 0.86, 0], [r, h], [r - 0.1, h], [r * 0.86 - 0.1, 0.05]], 72), wood, g);
    const rimT = mesh(new T.TorusGeometry(r - 0.05, 0.075, 12, 72), mat('#e0a061', 0.6), g, 0, h, 0); rimT.rotation.x = Math.PI / 2;
    [0.22, 0.72].forEach(k => { const t = mesh(new T.TorusGeometry(r * (0.86 + 0.14 * k) + 0.005, 0.04, 8, 72), mat('#f2c230', 0.28, { metalness: 0.35 }), g, 0, h * k, 0); t.rotation.x = Math.PI / 2; t.scale.z = 1.5; });
    // water: a disc that ripples
    const ring = new T.BufferGeometry(), pos = [0, 0, 0], idx = [], R = 10, S = 48;
    for (let j = 1; j <= R; j++) for (let i = 0; i < S; i++) { const a = i / S * Math.PI * 2, q = (r - 0.1) * j / R; pos.push(Math.sin(a) * q, 0, Math.cos(a) * q); }
    for (let i = 0; i < S; i++) idx.push(0, 1 + i, 1 + (i + 1) % S);
    for (let j = 1; j < R; j++) for (let i = 0; i < S; i++) { const a = 1 + (j - 1) * S + i, b = 1 + (j - 1) * S + (i + 1) % S, c = a + S, d = b + S; idx.push(a, c, b, b, c, d); }
    ring.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); ring.setIndex(idx); ring.computeVertexNormals();
    const water = mesh(ring, new T.MeshStandardMaterial({ color: '#8fe3ff', roughness: 0.12, transparent: true, opacity: 0.86 }), g, 0, h - 0.16, 0);
    water.castShadow = false;
    const rip = [];
    g.water = water;
    g.ripple = (x, z, k) => { rip.push({ x, z, t: 0, k: k || 1 }); if (rip.length > 6) rip.shift(); };
    g.update = dt => {
      const p = ring.attributes.position, t = BB.clock.t;
      rip.forEach(q => { q.t += dt; });
      while (rip.length && rip[0].t > 2) rip.shift();
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), z = p.getZ(i);
        let y = Math.sin(x * 3.1 + t * 1.7) * 0.012 + Math.cos(z * 3.7 - t * 1.3) * 0.012;
        for (const q of rip) { const d = Math.hypot(x - q.x, z - q.z), f = d - q.t * 1.9; y += 0.11 * q.k * Math.exp(-f * f * 9 - q.t * 1.6) * Math.cos(f * 9); }
        p.setY(i, y);
      }
      p.needsUpdate = true; ring.computeVertexNormals();
    };
    g.r = r; g.h = h;
    return g;
  };

  const eyes = (parent, x, y, z, s, c) => [-1, 1].map(k => {
    const e = ball(s, c || '#17090d', parent, x * k, y, z, 0.2);
    e.scale.set(s * 0.9, s * 1.1, s * 0.5); e.castShadow = false;
    const h = ball(s * 0.34, '#ffffff', parent, x * k - s * 0.28, y + s * 0.42, z + s * 0.42, 0.2); h.castShadow = false;
    return e;
  });

  P.duck = function () {
    const g = new T.Group(), y = '#ffcf24';
    const b = ball(0.36, y, g, 0, 0.06, 0, 0.3); b.scale.set(0.34, 0.25, 0.42);
    const tail = ball(0.12, y, g, 0, 0.18, -0.37, 0.3); tail.scale.set(0.12, 0.08, 0.17); tail.rotation.x = 0.7;
    const head = new T.Group(); head.position.set(0, 0.4, 0.16); g.add(head);
    ball(0.245, y, head, 0, 0, 0, 0.3);
    const bill = ball(0.1, '#ff7a1c', head, 0, -0.05, 0.24, 0.3); bill.scale.set(0.125, 0.045, 0.12);
    eyes(head, 0.1, 0.05, 0.205, 0.042);
    [-1, 1].forEach(k => { const w = ball(0.1, '#f7bd12', g, 0.31 * k, 0.1, -0.03, 0.35); w.scale.set(0.06, 0.13, 0.22); w.rotation.x = 0.2; });
    g.head = head;
    return g;
  };

  // A gayung: the plastic dipper from every Malaysian bathroom
  P.dipper = function () {
    const g = new T.Group(), c = mat('#ff4f5e', 0.3, { side: T.DoubleSide });
    mesh(lathe([[0.001, 0], [0.33, 0], [0.36, 0.03], [0.42, 0.55], [0.45, 0.57], [0.43, 0.59], [0.39, 0.55], [0.33, 0.05], [0.001, 0.04]], 40), c, g);
    const h = mesh(new T.CapsuleGeometry(0.07, 0.75, 6, 14), c, g, 0.84, 0.47, 0); h.rotation.z = Math.PI / 2; h.scale.z = 1.5;
    const w = mesh(new T.CircleGeometry(0.39, 32), mat('#8fe3ff', 0.15), g, 0, 0.46, 0); w.rotation.x = -Math.PI / 2; w.castShadow = false;
    g.water = w;
    return g;
  };

  // ---------- Play ----------
  P.ball = function () {
    const tex = paint(512, 256, (c, w, h) => {
      ['#ff4f5e', '#fff7ea', '#ffc31f', '#fff7ea', '#3fa4f4', '#fff7ea'].forEach((q, i) => { c.fillStyle = q; c.fillRect(i * w / 6, 0, w / 6 + 1, h); });
      c.fillStyle = '#fff7ea'; c.fillRect(0, 0, w, 20); c.fillRect(0, h - 20, w, 20);
    });
    const g = new T.Group();
    const m = mesh(P.sphere, new T.MeshStandardMaterial({ map: tex, roughness: 0.28 }), g); m.scale.setScalar(0.42);
    g.skin = m;
    return g;
  };
  P.butterfly = function () {
    const g = new T.Group(), s = new T.Shape();
    s.moveTo(0, 0); s.bezierCurveTo(0.1, 0.35, 0.45, 0.42, 0.44, 0.16); s.bezierCurveTo(0.43, 0.02, 0.2, 0.0, 0.1, -0.02);
    s.bezierCurveTo(0.35, -0.04, 0.34, -0.3, 0.18, -0.28); s.bezierCurveTo(0.06, -0.26, 0.02, -0.1, 0, 0);
    const geo = new T.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.01, bevelSegments: 2, curveSegments: 10 });
    const wing = mat('#ffc31f', 0.45, { side: T.DoubleSide }), spot = mat('#ff5a3c', 0.5);
    g.wings = [1, -1].map(k => {
      const w = new T.Group(); w.scale.x = k; g.add(w);
      mesh(geo, wing, w);
      [[0.27, 0.2, 0.07], [0.19, -0.16, 0.05]].forEach(([x, y, r]) => { const d = mesh(small, spot, w, x, y, 0.012); d.scale.set(r, r, 0.016); });
      return w;
    });
    const b = mesh(new T.CapsuleGeometry(0.035, 0.26, 4, 10), mat('#3b2026', 0.6), g); b.castShadow = true;
    g.scale.setScalar(0.85);
    return g;
  };

  // ---------- Hide and seek friends (heads that pop up) ----------
  P.friend = {
    duck() { const g = P.duck(); g.scale.setScalar(1.15); return g; },
    cat() {
      const g = new T.Group(), c = '#ff9f45';
      const h = ball(0.5, c, g, 0, 0.3, 0); h.scale.set(0.52, 0.44, 0.44);
      [-1, 1].forEach(k => {
        const e = mesh(new T.CylinderGeometry(0.02, 0.17, 0.3, 4), mat(c), g, 0.3 * k, 0.7, 0); e.rotation.set(0, Math.PI / 4, -0.28 * k); e.rotation.order = 'ZYX';
        const i = mesh(new T.CylinderGeometry(0.01, 0.1, 0.19, 4), mat('#ffc9b5'), g, 0.3 * k, 0.69, 0.07); i.rotation.copy(e.rotation); i.rotation.order = 'ZYX';
        const m = ball(0.1, '#fff3e2', g, 0.075 * k, 0.2, 0.41); m.scale.set(0.1, 0.075, 0.06);
        [-0.05, 0.03].forEach((y, j) => { const w = mesh(new T.CylinderGeometry(0.008, 0.008, 0.3, 5), mat('#fff3e2'), g, 0.36 * k, 0.22 + y, 0.36); w.rotation.z = Math.PI / 2 + (j ? 0.15 : -0.1) * k; w.castShadow = false; });
      });
      const s = [0, -1, 1]; s.forEach(k => { const q = ball(0.05, '#e07a1c', g, 0.1 * k, 0.69 - Math.abs(k) * 0.02, 0.2); q.scale.set(0.028, 0.03, 0.14); });
      const n = ball(0.04, '#ff6b7d', g, 0, 0.25, 0.46); n.scale.set(0.045, 0.032, 0.03);
      eyes(g, 0.2, 0.34, 0.39, 0.062);
      return g;
    },
    frog() {
      const g = new T.Group(), c = '#63c94a';
      const h = ball(0.5, c, g, 0, 0.25, 0, 0.35); h.scale.set(0.56, 0.38, 0.45);
      [-1, 1].forEach(k => {
        ball(0.165, c, g, 0.25 * k, 0.56, 0.13, 0.35); ball(0.125, '#fffdf4', g, 0.25 * k, 0.58, 0.2, 0.25);
        const p = ball(0.06, '#17090d', g, 0.25 * k, 0.58, 0.315, 0.2); p.scale.z = 0.03;
        const r = ball(0.08, '#ff8b7a', g, 0.37 * k, 0.24, 0.32); r.scale.set(0.08, 0.055, 0.04);
      });
      const m = mesh(new T.TorusGeometry(0.2, 0.018, 8, 24, Math.PI), mat('#1f5a24'), g, 0, 0.3, 0.42); m.rotation.z = Math.PI; m.scale.y = 0.6;
      return g;
    },
    // Rhinoceros hornbill, the bird of Sarawak
    hornbill() {
      const g = new T.Group(), h = new T.Group(); g.add(h); h.rotation.y = -0.62;   // three-quarter view shows off the bill
      const b = ball(0.42, '#2f2b3d', h, 0, 0.18, 0, 0.5); b.scale.set(0.42, 0.47, 0.42);
      const chest = ball(0.3, '#fffaf0', h, 0, -0.04, 0.16, 0.6); chest.scale.set(0.29, 0.25, 0.29);
      const bill = new T.Group(); bill.position.set(0, 0.3, 0.34); bill.rotation.x = 0.16; h.add(bill);
      // long curved bill, yellow going to cream, with the red casque riding on top
      const path = new T.CatmullRomCurve3([new V3(0, 0, -0.06), new V3(0, 0.02, 0.2), new V3(0, -0.03, 0.42), new V3(0, -0.14, 0.58)]);
      const tube = new T.TubeGeometry(path, 24, 0.13, 18), p = tube.attributes.position;
      for (let j = 0; j <= 24; j++) { const c = path.getPointAt(j / 24), k = Math.pow(1 - j / 24, 0.6) * 0.95 + 0.05; for (let i = 0; i <= 18; i++) { const n = j * 19 + i; p.setXYZ(n, c.x + (p.getX(n) - c.x) * k * 0.8, c.y + (p.getY(n) - c.y) * k, c.z + (p.getZ(n) - c.z) * k); } }
      tube.computeVertexNormals();
      mesh(tube, mat('#ffc640', 0.35), bill);
      const cp = new T.CatmullRomCurve3([new V3(0, 0.1, -0.08), new V3(0, 0.17, 0.1), new V3(0, 0.25, 0.24), new V3(0, 0.38, 0.27)]);
      const cas = new T.TubeGeometry(cp, 20, 0.085, 14); mesh(cas, mat('#ff5a2c', 0.35), bill); ball(0.085, '#ff8a2c', bill, 0, 0.38, 0.27, 0.35);
      eyes(h, 0.2, 0.42, 0.33, 0.062);
      [-1, 1].forEach(k => {
        const c = ball(0.08, '#ff9a6b', h, 0.3 * k, 0.25, 0.3, 0.6); c.scale.set(0.07, 0.05, 0.04);
        const w = ball(0.2, '#201d2b', h, 0.4 * k, 0.08, 0, 0.5); w.scale.set(0.1, 0.27, 0.26);
        const e = ball(0.1, '#fffaf0', h, 0.2 * k, 0.425, 0.3, 0.5); e.scale.set(0.095, 0.11, 0.06); e.castShadow = false;
      });
      return g;
    }
  };

  // ---------- Bedtime ----------
  function starShape(r, k) {
    const s = new T.Shape(), pts = [];
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + Math.PI / 2, q = i % 2 ? r * k : r; pts.push([Math.cos(a) * q, Math.sin(a) * q]); }
    const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const st = mid(pts[9], pts[0]); s.moveTo(st[0], st[1]);
    pts.forEach((p, i) => { const m = mid(p, pts[(i + 1) % 10]); s.quadraticCurveTo(p[0], p[1], m[0], m[1]); });
    return s;
  }
  P.starGeo = new T.ExtrudeGeometry(starShape(1, 0.55), { depth: 0.18, bevelEnabled: true, bevelSize: 0.16, bevelThickness: 0.16, bevelSegments: 4, curveSegments: 5 });
  P.starGeo.translate(0, 0, -0.09);
  P.heartGeo = (() => {
    const s = new T.Shape();
    s.moveTo(0, -0.85); s.bezierCurveTo(-0.5, -0.45, -1, -0.05, -0.95, 0.4); s.bezierCurveTo(-0.9, 0.85, -0.25, 0.95, 0, 0.45);
    s.bezierCurveTo(0.25, 0.95, 0.9, 0.85, 0.95, 0.4); s.bezierCurveTo(1, -0.05, 0.5, -0.45, 0, -0.85);
    const g = new T.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: true, bevelSize: 0.14, bevelThickness: 0.16, bevelSegments: 4, curveSegments: 10 });
    g.translate(0, 0, -0.1); return g;
  })();
  P.star = function (size) {
    const m = mesh(P.starGeo, mat('#ffe08a', 0.4, { emissive: '#ffbe3d', emissiveIntensity: 0.75 }), null);
    m.castShadow = m.receiveShadow = false; m.scale.setScalar(size);
    return m;
  };
  P.moon = function () {
    const g = new T.Group(), s = new T.Shape();
    s.absarc(0, 0, 0.8, 1.002, 5.281, false);
    s.absarc(0.34, 0, 0.68, 4.847, 1.436, true);
    const geo = new T.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: true, bevelSize: 0.07, bevelThickness: 0.12, bevelSegments: 5, curveSegments: 40 });
    const m = mesh(geo, mat('#fff0b8', 0.5, { emissive: '#ffd873', emissiveIntensity: 0.55 }), g, 0, 0, -0.08); m.castShadow = m.receiveShadow = false;
    g.rotation.z = -0.35;
    return g;
  };
  // Knitted nightcap. Sits on Bao's pleats.
  P.nightcap = function () {
    const g = new T.Group();
    const knit = paint(256, 256, (c, w) => {
      for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#fff3e2' : '#ff5d6c'; c.fillRect(0, i * w / 8, w, w / 8 + 1); }
      c.fillStyle = 'rgba(70,10,40,.1)'; for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) { c.beginPath(); c.ellipse(x * 8 + 4, y * 8 + (x % 2) * 4, 1.4, 3.4, x % 2 ? 0.5 : -0.5, 0, 7); c.fill(); }
    });
    const m = new T.MeshStandardMaterial({ map: knit, roughness: 0.9, side: T.DoubleSide });
    const curve = new T.CatmullRomCurve3([new V3(0, 0, 0), new V3(0.03, 0.36, 0), new V3(0.3, 0.72, 0.04), new V3(0.82, 0.62, 0.12), new V3(1.08, 0.2, 0.2)]);
    const R = [0.74, 0.6, 0.36, 0.17, 0.05], S = 40, N = 36, fr = curve.computeFrenetFrames(S, false), pos = [], uv = [], idx = [];
    for (let j = 0; j <= S; j++) {
      const t = j / S, p = curve.getPointAt(t), k = t * 4, i0 = Math.min(3, k | 0), r = BB.lerp(R[i0], R[i0 + 1], k - i0);
      for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2, n = fr.normals[j], b = fr.binormals[j]; pos.push(p.x + (Math.cos(a) * n.x + Math.sin(a) * b.x) * r, p.y + (Math.cos(a) * n.y + Math.sin(a) * b.y) * r, p.z + (Math.cos(a) * n.z + Math.sin(a) * b.z) * r); uv.push(i / N * 3, t); }
    }
    for (let j = 0; j < S; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
    mesh(geo, m, g);
    const cuff = mesh(new T.TorusGeometry(0.73, 0.115, 14, 48), mat('#fff3e2', 0.95), g, 0, 0.02, 0); cuff.rotation.x = Math.PI / 2;
    ball(0.15, '#fff3e2', g, 1.09, 0.12, 0.2, 0.95);
    return g;
  };
  P.blanket = function (r) {
    const cloth = paint(256, 256, (c, w) => {
      c.fillStyle = '#5a7bf0'; c.fillRect(0, 0, w, w);
      c.fillStyle = 'rgba(255,255,255,.24)'; for (let i = 0; i < 4; i++) { c.fillRect(i * 64, 0, 32, w); c.fillRect(0, i * 64, w, 32); }
    }, [7, 3]);
    const S = 72, N = 14, pos = [], uv = [], idx = [];
    for (let j = 0; j <= N; j++) {
      const t = j / N;
      for (let i = 0; i <= S; i++) {
        const a = i / S * Math.PI * 2, wav = Math.sin(a * 9) * 0.035 * (1 - t);
        const rad = r * (1 - 0.06 * t - 0.2 * Math.pow(t, 6)) + wav, back = 0.5 - 0.5 * Math.cos(a);
        pos.push(Math.sin(a) * rad, t * (0.62 - 0.14 * back) + 0.02 * Math.sin(a * 5) * t, Math.cos(a) * rad * 1.02); uv.push(i / S, t * 0.5);
      }
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < S; i++) { const a = j * (S + 1) + i, b = a + S + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    return mesh(g, new T.MeshStandardMaterial({ map: cloth, roughness: 0.95, side: T.DoubleSide }), null);
  };

  // ---------- Showing and hiding ----------
  // Each prop is built once and reused, so hopping between rooms all day costs no memory.
  const kept = {};
  P.keep = (key, make) => kept[key] || (kept[key] = make());
  // Pop a prop into the scene with a springy scale; take it out again the same way.
  P.show = function (obj, o) {
    o = o || {};
    const s = o.scale || 1;
    BB.clock.stopOwner(obj);
    BB.stage.scene.add(obj);
    obj.scale.setScalar(0.001);
    BB.clock.tween(0.5, k => obj.scale.setScalar(Math.max(0.001, k * s)), { ease: BB.ease.back, delay: o.delay || 0, owner: obj });
    return obj;
  };
  P.hide = function (obj, o) {
    o = o || {};
    BB.clock.stopOwner(obj);
    const s = obj.scale.x;
    BB.clock.tween(0.24, k => obj.scale.setScalar(Math.max(0.001, s * (1 - k))), { ease: BB.ease.in, owner: obj, delay: o.delay || 0, done: () => { BB.stage.scene.remove(obj); if (o.done) o.done(); } });
  };
})();
