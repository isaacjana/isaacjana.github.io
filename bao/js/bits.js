/* =========================================================
   Bao Bao - bits.js
   Small flying things: crumbs, drops, hearts, stars, steam,
   soap foam and bubbles you can pop.
   ========================================================= */
(function () {
  'use strict';
  const BB = window.BB, T = window.THREE, R = BB.rand;
  const V3 = T.Vector3;
  const m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), s3 = new V3(), col = new T.Color();

  const bits = BB.bits = { pools: {}, bubbles: [], foam: [] };

  function pool(name, geo, mat, max, shadow) {
    const im = new T.InstancedMesh(geo, mat, max);
    im.instanceMatrix.setUsage(T.DynamicDrawUsage);
    im.frustumCulled = false; im.count = 0; im.castShadow = !!shadow;
    for (let i = 0; i < max; i++) im.setColorAt(i, col.set('#fff'));
    BB.stage.scene.add(im);
    return (bits.pools[name] = { im, max, list: [] });
  }

  bits.init = function () {
    const soft = (r, x) => new T.MeshStandardMaterial(Object.assign({ roughness: r }, x || {}));
    pool('dot', new T.SphereGeometry(1, 12, 9), soft(0.35), 160, true);
    pool('heart', BB.props.heartGeo, soft(0.35), 40);
    pool('star', BB.props.starGeo, soft(0.4, { emissive: '#ffffff', emissiveIntensity: 0.12 }), 60);
    pool('foam', new T.SphereGeometry(1, 14, 10), soft(0.9, { emissive: '#dff4ff', emissiveIntensity: 0.16 }), 130, true);
    // steam: soft-edged puffs that always face the camera
    const steam = new T.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: 0.55, map: (() => {
      const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(0.5, 'rgba(255,255,255,.4)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
      return new T.CanvasTexture(c);
    })() });
    pool('steam', new T.PlaneGeometry(2, 2), steam, 50).im.renderOrder = 5;
    // bubbles: a thin rainbow rim and a glint
    const bm = new T.ShaderMaterial({
      transparent: true, depthWrite: false,
      vertexShader: 'varying vec3 vN,vV; void main(){ mat4 im=modelViewMatrix*instanceMatrix; vec4 p=im*vec4(position,1.); vN=normalize(mat3(im)*normal); vV=normalize(-p.xyz); gl_Position=projectionMatrix*p; }',
      fragmentShader: `varying vec3 vN,vV; void main(){ vec3 n=normalize(vN); float f=1.-max(0.,dot(n,normalize(vV)));
        vec3 c=.72+.28*cos(6.2832*(f*1.1+n.y*.35+vec3(0.,.33,.67)));
        float g=smoothstep(.93,.97,dot(n,normalize(vec3(-.5,.62,.62))))+.5*smoothstep(.965,.985,dot(n,normalize(vec3(.5,-.5,.7))));
        gl_FragColor=vec4(mix(c,vec3(1.),g),clamp(pow(f,1.9)*.95+.07+g,0.,1.)); }`
    });
    pool('bubble', new T.SphereGeometry(1, 26, 18), bm, 26).im.renderOrder = 6;
  };

  const add = (name, o) => {
    const P = bits.pools[name];
    if (P.list.length >= P.max) P.list.shift();
    o.t = 0; o.r = o.r || [R(0, 6), R(0, 6), R(0, 6)]; o.w = o.w || [R(-4, 4), R(-4, 4), R(-4, 4)];
    P.list.push(o);
    return o;
  };
  const many = n => Math.max(1, Math.round(n * (BB.reduced ? 0.4 : 1)));

  // ---------- Bursts ----------
  bits.crumbs = (p, color, n, o) => {
    o = o || {};
    for (let i = 0; i < many(n || 8); i++) {
      const a = R(0, 6.28), v = R(0.8, 2.4) * (o.v || 1);
      add('dot', { p: p.clone(), v: new V3(Math.cos(a) * v, R(1, 3.4) * (o.up || 1), Math.abs(Math.sin(a)) * v * 0.8 + 0.3), g: 9, life: R(0.6, 1.1), s: R(0.03, 0.075) * (o.s || 1), c: Array.isArray(color) ? BB.pick(color) : color, floor: true });
    }
  };
  bits.drops = (p, n, o) => bits.crumbs(p, ['#aeeaff', '#d8f6ff', '#7fd5ff'], n, o);
  bits.hearts = (p, n) => {
    for (let i = 0; i < many(n || 4); i++) add('heart', { p: p.clone().add(new V3(R(-0.5, 0.5), R(-0.1, 0.3), R(0, 0.3))), v: new V3(R(-0.3, 0.3), R(0.7, 1.3), 0), g: -0.2, drag: 0.8, life: R(1.1, 1.8), s: R(0.07, 0.14), c: BB.pick(['#ff5470', '#ff8aa0', '#ff3d5a']), r: [0, R(-0.4, 0.4), R(-0.3, 0.3)], w: [0, R(-1, 1), R(-0.5, 0.5)], grow: true });
  };
  bits.stars = (p, n, o) => {
    o = o || {};
    n = many(n || 8);
    for (let i = 0; i < n; i++) { const a = i / n * 6.28 + R(0, 0.4), v = R(1.6, 3.2) * (o.v || 1); add('star', { p: p.clone(), v: new V3(Math.cos(a) * v, Math.sin(a) * v + 0.6, R(0.2, 1)), g: 2.6, drag: 1.6, life: R(0.7, 1.3), s: R(0.06, 0.13) * (o.s || 1), c: BB.pick(o.c || ['#ffd23f', '#ff7b54', '#ffffff', '#5cc8ff', '#a6e85c']), grow: true }); }
  };
  bits.steam = (p, n, o) => {
    o = o || {};
    for (let i = 0; i < many(n || 4); i++) add('steam', { p: p.clone().add(new V3(R(-1, 1) * (o.wide || 0.15), 0, R(-0.1, 0.1))), v: new V3(R(-0.25, 0.25), R(0.7, 1.4) * (o.v || 1), 0), g: -0.3, drag: 1.1, life: R(0.8, 1.5), s: R(0.16, 0.34) * (o.s || 1), c: '#ffffff', puff: true, r: [0, 0, 0], w: [0, 0, 0] });
  };

  // ---------- Bubbles you can pop ----------
  bits.bubble = (p, o) => {
    o = o || {};
    const b = add('bubble', { p: p.clone(), v: new V3(R(-0.3, 0.3), R(0.3, 0.6), 0), s: o.s || R(0.12, 0.3), life: o.life || 9, seed: R(0, 9), c: '#ffffff', bubble: true, w: [0, 0, 0], r: [0, 0, 0] });
    return b;
  };
  bits.pop = b => {
    b.dead = true;
    BB.sound.thing.pop();
    bits.stars(b.p, 5, { v: 0.6, s: 0.6 });
  };
  // Nearest bubble under the finger (a generous reach for small hands)
  bits.hitBubble = (x, y) => {
    const t = new V3();
    let best = null, bd = 1e9;
    for (const b of bits.pools.bubble.list) {
      if (b.dead) continue;
      BB.stage.at(x, y, b.p.z, t);
      const d = Math.hypot(t.x - b.p.x, t.y - b.p.y);
      if (d < b.s + 0.14 && d < bd) { bd = d; best = b; }
    }
    return best;
  };

  // ---------- Foam stuck on Bao ----------
  bits.addFoam = (bao, rest) => {
    if (bits.foam.length >= 120) return false;
    for (let i = 0; i < 2; i++) bits.foam.push({ rest: rest.clone().multiplyScalar(R(1, 1.05)).add(new V3(R(-0.13, 0.13), R(-0.1, 0.13), R(-0.04, 0.1))), s: 0, to: R(0.08, 0.2), bao, seed: R(0, 9) });
    return true;
  };
  bits.clearFoam = drop => { if (!drop) bits.foam.length = 0; else bits.foam.forEach(f => { f.gone = true; }); };

  const tmp = new V3();
  bits.update = function (dt) {
    for (const name in bits.pools) {
      if (name === 'foam') continue;
      const P = bits.pools[name], im = P.im;
      let n = 0;
      P.list = P.list.filter(b => {
        b.t += dt;
        if (b.dead || b.t > b.life) return false;
        if (b.bubble) {
          b.p.x += (b.v.x + Math.sin(b.t * 1.7 + b.seed) * 0.16) * dt; b.p.y += b.v.y * dt;
          b.v.x *= 1 - dt * 0.4;
          if (b.p.y > BB.stage.view.top + 0.6) return false;
          const k = Math.min(1, b.t * 5), w = 0.05 * Math.sin(b.t * 5 + b.seed);
          s3.set(b.s * k * (1 + w), b.s * k * (1 - w), b.s * k);
        } else {
          b.v.y -= b.g * dt;
          if (b.drag) b.v.multiplyScalar(1 - Math.min(0.9, b.drag * dt));
          b.p.addScaledVector(b.v, dt);
          if (b.floor && b.p.y < b.s && b.v.y < 0) { b.p.y = b.s; b.v.y *= -0.35; b.v.x *= 0.6; b.v.z *= 0.6; }
          const left = b.life - b.t;
          let k = Math.min(1, left * 4);
          if (b.grow) k *= Math.min(1, b.t * 7);
          if (b.puff) k = (0.5 + b.t / b.life * 1.4) * (0.3 + Math.sin(Math.min(1, b.t / b.life) * Math.PI));
          s3.setScalar(b.s * k);
        }
        e.set(b.r[0] + b.w[0] * b.t, b.r[1] + b.w[1] * b.t, b.r[2] + b.w[2] * b.t);
        if (b.puff) q.copy(BB.stage.camera.quaternion); else q.setFromEuler(e);
        m4.compose(b.p, q, s3); im.setMatrixAt(n, m4);
        col.set(b.c);
        im.setColorAt(n, col);
        n++;
        return true;
      });
      im.count = n; im.visible = n > 0;
      if (n) { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
    }
    const F = bits.pools.foam.im;
    let n = 0;
    bits.foam = bits.foam.filter(f => {
      f.s += ((f.gone ? 0 : f.to) - f.s) * BB.damp(f.gone ? 7 : 9, dt);
      if (f.gone) f.rest.y -= dt * 0.9;
      if (f.gone && f.s < 0.012) return false;
      f.bao.spot(f.rest, tmp);
      s3.setScalar(f.s * (1 + 0.05 * Math.sin(BB.clock.t * 2 + f.seed)) * f.bao.size.x);
      m4.compose(tmp, q.identity(), s3); F.setMatrixAt(n, m4); F.setColorAt(n, col.set('#ffffff'));
      n++;
      return true;
    });
    F.count = n; F.visible = n > 0;
    if (n) F.instanceMatrix.needsUpdate = true;
  };
  bits.clearFloating = () => { bits.pools.bubble.list.length = 0; };
})();
