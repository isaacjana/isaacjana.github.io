/* =========================================================
   Bao Bao - bao.js
   The bun himself: shape, soft-body touch, painted face,
   colour that spreads through him, arms, feet and moods.
   ========================================================= */
(function () {
  'use strict';
  const BB = window.BB, T = window.THREE;
  const V3 = T.Vector3, clamp = BB.clamp, smooth = BB.smooth;

  const GRIPS = 5, SLOTS = GRIPS + 3;      // five fingers + belly + two cheeks
  const BASE = 0.8;                        // height of the bun's middle above the floor
  const WHITE = '#fffaf0';

  // ---------- Shape ----------
  const PLEATS = 13;
  const twist = phi => 1.25 * Math.max(0, 1.1 - phi);
  function bun(phi, th, out, pleats) {
    const s = Math.sin(phi), c = Math.cos(phi);
    let r = Math.pow(Math.max(0, s), 0.88);
    let y = c > 0 ? c * 0.93 : -0.74 * (1 - Math.pow(1 + c, 1.75));
    r *= 1.13 * (1 + 0.055 * smooth(0.3, -0.7, c));
    y += 0.1 * Math.exp(-Math.pow(phi / 0.2, 2));
    let crease = 0;
    if (pleats) {
      const mask = smooth(0.03, 0.26, phi) * (1 - smooth(0.5, 1.08, phi));
      let a = PLEATS * (th + twist(phi));
      a += 0.55 * Math.sin(a);              // folds lean over each other
      crease = mask * Math.pow(0.5 + 0.5 * Math.cos(a), 2.4);
      const lift = mask * 0.028 * (0.5 - 0.5 * Math.cos(a));
      r += lift - crease * 0.085 * Math.sin(phi + 0.35);
      y += lift - crease * 0.095 * Math.cos(phi * 0.8);
    }
    out.set(r * Math.sin(th), y, -r * Math.cos(th));
    return crease;
  }

  function bunGeometry(seg, rows, pleats) {
    const pos = [], nor = [], ao = [], idx = [];
    const p = new V3(), a = new V3(), b = new V3(), n = new V3(), e = 0.004;
    for (let j = 0; j <= rows; j++) {
      const phi = Math.PI * j / rows;
      for (let i = 0; i <= seg; i++) {
        const th = Math.PI * 2 * i / seg - twist(phi);   // columns follow the folds, so creases stay crisp
        const cr = bun(phi, th, p, pleats);
        pos.push(p.x, p.y, p.z);
        const ph = clamp(phi, 0.02, Math.PI - 0.02);
        bun(ph + e, th, a, pleats); bun(ph - e, th, b, pleats); a.sub(b);
        const q = new V3(), w = new V3();
        bun(ph, th + e, q, pleats); bun(ph, th - e, w, pleats); q.sub(w);
        n.crossVectors(q, a).normalize();
        if (j === 0) n.set(0, 1, 0);
        if (j === rows) n.set(0, -1, 0);
        nor.push(n.x, n.y, n.z);
        ao.push(1 - 0.55 * cr - 0.2 * smooth(-0.35, -0.74, p.y));
      }
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) {
      const k = j * (seg + 1) + i, m = k + seg + 1;
      idx.push(k, k + 1, m, k + 1, m + 1, m);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    g.setAttribute('bb', new T.Float32BufferAttribute(pos.slice(), 3));
    g.setAttribute('ao', new T.Float32BufferAttribute(ao, 1));
    g.setIndex(idx);
    return g;
  }
  // Limbs carry their place on the body so colour washes through them too
  function limbGeometry(sx, sy, sz, dy, at) {
    const g = new T.SphereGeometry(1, 24, 18);
    g.scale(sx, sy, sz); g.translate(0, dy, 0);
    const p = g.attributes.position, bb = [], ao = [];
    for (let i = 0; i < p.count; i++) { bb.push(p.getX(i) + at.x, p.getY(i) + at.y, p.getZ(i) + at.z); ao.push(1); }
    g.setAttribute('bb', new T.Float32BufferAttribute(bb, 3));
    g.setAttribute('ao', new T.Float32BufferAttribute(ao, 1));
    return g;
  }
  const SHOULDER = new V3(1.0, -0.08, 0.42), HIP = new V3(0.42, -0.72, 0.62);
  let geo = null;
  function shared() {
    if (geo) return geo;
    return (geo = {
      hi: bunGeometry(182, 84, true), lo: bunGeometry(104, 52, true), proxy: bunGeometry(28, 20, false),
      arm: limbGeometry(0.2, 0.3, 0.2, -0.19, SHOULDER), foot: limbGeometry(0.27, 0.17, 0.33, 0, HIP)
    });
  }

  // ---------- Shader: squish + paint ----------
  const DEFORM = `
    uniform vec4 uGP[${SLOTS}]; uniform vec3 uGD[${SLOTS}];
    vec3 bbDeform(vec3 p, inout vec3 n){
      mat3 J = mat3(1.); vec3 q = p;
      for(int i=0;i<${SLOTS};i++){
        float R = uGP[i].w; if(R<=0.) continue;
        vec3 d = p-uGP[i].xyz; float w = exp(-dot(d,d)/(R*R));
        q += uGD[i]*w;
        J += outerProduct(uGD[i], d*(-2.*w/(R*R)));
      }
      n = normalize(mat3(cross(J[1],J[2]),cross(J[2],J[0]),cross(J[0],J[1]))*n + n*1e-4);
      return q;
    }`;
  const PAINT_HEAD = `
    varying vec3 vBB; varying float vAO;
    uniform vec3 uC0,uC1,uSpO; uniform float uSp,uRain,uTime,uBlush,uRosy;
    uniform vec4 uEye,uMouth; uniform vec2 uGaze; uniform float uFace;
    vec3 bbHue(float h){ return clamp(abs(fract(h+vec3(0.,.6667,.3333))*6.-3.)-1.,0.,1.); }
    float bbEll(vec2 p, vec2 r){ return (length(p/r)-1.)*min(r.x,r.y); }
    float bbArc(vec2 p, float a, float c, float th){
      float x = clamp(p.x,-a,a), t = x/a;
      float s = -2.*c*t/a;
      return length(vec2(p.x-x,(p.y-c*(.6-t*t))/sqrt(1.+s*s))) - th;
    }
    float bbSeg(vec2 p, vec2 a, vec2 b, float th){ vec2 q=p-a,d=b-a; return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.))-th; }
    float bbIn(float d){ float w = max(fwidth(d),1e-4); return 1.-smoothstep(-w*.75,w*.75,d); }
    vec3 bbTint(){
      float ang = atan(vBB.x,-vBB.z);
      float d = distance(vBB,uSpO)+.05*sin(ang*5.+uTime*3.)+.03*sin(ang*11.-uTime*2.);
      float k = 1.-smoothstep(uSp-.1,uSp+.02,d);
      vec3 c1 = mix(uC1, pow(mix(vec3(1.),bbHue(ang/6.2832+vBB.y*.42-uTime*.06),.62),vec3(1.6)), uRain);
      return mix(uC0,c1,k);
    }
    float bbGloss=0.;
    void bbEye(inout vec3 c, vec2 p, float h, float side){
      vec3 ink = vec3(.022,.008,.012);
      float ch = uEye.w, open = smoothstep(.14,.24,h)*(1.-ch);
      vec2 g = p-uGaze*vec2(.03,.022);
      float e = bbIn(bbEll(g,vec2(.09,.122*max(h,.05))))*open;
      c = mix(c,ink,e); bbGloss = max(bbGloss,e);
      vec2 hp = p-uGaze*vec2(.045,.03);
      c = mix(c,vec3(1.),bbIn(bbEll(hp-vec2(-.026,.042*h),vec2(.03,.032*min(1.,h*1.2))))*open);
      c = mix(c,vec3(.9),bbIn(length(hp-vec2(.026,-.045*h))-.013)*open);
      float arc = bbIn(bbArc(p,.088,uEye.z*.085,.02))*(1.-open)*(1.-ch);
      c = mix(c,ink,arc);
      vec2 m = vec2(p.x*side,p.y);
      float v = min(bbSeg(m,vec2(-.04,0.),vec2(.07,.06),.021),bbSeg(m,vec2(-.04,0.),vec2(.07,-.06),.021));
      c = mix(c,ink,bbIn(v)*ch);
    }
    vec3 bbFace(vec3 c){
      if(uFace<.5 || vBB.z<0.) return c;
      vec2 f = vec2(atan(vBB.x,vBB.z)*1.1, vBB.y+.02);
      vec3 rosy = mix(c*vec3(1.,.5,.5), vec3(1.,.28,.3), .35);
      float bl = exp(-dot((vec2(abs(f.x)-.63,f.y+.15))/vec2(.17,.125),(vec2(abs(f.x)-.63,f.y+.15))/vec2(.17,.125)));
      c = mix(c,rosy,bl*(.38+.5*uBlush));
      c = mix(c,rosy,uRosy*.6*exp(-dot(f,f)*1.1));
      bbEye(c,f-vec2(-.37,.05),uEye.x,-1.);
      bbEye(c,f-vec2(.37,.05),uEye.y,1.);
      // mouth
      vec2 p = f-vec2(0.,-.1); float w=uMouth.x,o=uMouth.y,s=uMouth.z;
      float x = clamp(p.x,-w,w), t = x/w, cap = sqrt(max(0.,1.-t*t));
      float base = s*(t*t-.5), hi = base+o*.32*cap, lo = base-o*.68*cap;
      float dy = p.y<lo ? lo-p.y : (p.y>hi ? p.y-hi : 0.);
      float d = length(vec2(p.x-x,dy));
      float lip = bbIn(d-.019), ins = o>.03 ? bbIn(-min(min(hi-p.y,p.y-lo), (w-abs(p.x))*.6)+.004) : 0.;
      c = mix(c,vec3(.03,.008,.012),lip);
      vec3 inside = mix(vec3(.2,.012,.03),vec3(.42,.03,.06),smoothstep(hi,lo,p.y));
      float tg = bbIn(bbEll(p-vec2(0.,lo-.015),vec2(w*.72,o*.42)));
      inside = mix(inside,vec3(.95,.24,.27),tg*uMouth.w);
      vec2 tq = abs(p-vec2(.0,base-o*.68+.03+.012))-vec2(.026,.02);
      float tooth = bbIn(length(max(tq,0.))-.014)*smoothstep(.1,.16,o);
      inside = mix(inside,vec3(1.,.97,.9),tooth);
      return mix(c,inside,ins*lip);
    }`;

  function dress(mat, u, squish) {
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\n attribute vec3 bb; attribute float ao; varying vec3 vBB; varying float vAO;' + (squish ? DEFORM : ''))
        .replace('#include <beginnormal_vertex>', squish
          ? 'vec3 objectNormal = vec3(normal); vec3 bbP = bbDeform(position,objectNormal); vBB=bb; vAO=ao;'
          : '#include <beginnormal_vertex>\n vBB=bb; vAO=ao;')
        .replace('#include <begin_vertex>', squish ? 'vec3 transformed = bbP;' : '#include <begin_vertex>');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\n' + PAINT_HEAD)
        .replace('#include <color_fragment>', `
          vec3 bbC = bbTint();
          bbC *= mix(mix(vec3(.78,.56,.5),bbC,.35),vec3(1.),vAO);
          diffuseColor.rgb = bbFace(bbC);`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness,.22,bbGloss);')
        .replace('#include <emissivemap_fragment>', `
          // light soaking through dough: a warm edge where light turns to shade
          float bbNL = dot(normal, normalize((viewMatrix*vec4(-3.6,7.5,5.2,0.)).xyz));
          float bbSoak = smoothstep(-.75,.1,bbNL)*(1.-smoothstep(.0,.6,bbNL));
          float bbRim = pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.6);
          totalEmissiveRadiance += diffuseColor.rgb*(vec3(.17,.085,.06)*bbSoak + .13*bbRim)*(1.-bbGloss)*uSoak;`)
        .replace('uniform float uFace;', 'uniform float uFace,uSoak;');
    };
    mat.customProgramCacheKey = () => 'bao' + (squish ? 1 : 0);
    return mat;
  }

  // ---------- Moods: where every face muscle should be ----------
  const M = (o) => Object.assign({ open: 1, arc: 0, chev: 0, mw: 0.1, mo: 0, ms: 0.05, tong: 1, blush: 0.35, arms: 0 }, o);
  const MOODS = {
    calm: M({}),
    happy: M({ arc: 1, mw: 0.15, mo: 0.13, ms: 0.07, blush: 0.9 }),
    smile: M({ mw: 0.15, ms: 0.085, blush: 0.6 }),
    laugh: M({ arc: 1, mw: 0.19, mo: 0.26, ms: 0.07, blush: 1, arms: 0.4 }),
    wow: M({ open: 1.16, mw: 0.075, mo: 0.15, ms: 0 }),
    ahh: M({ open: 1.1, mw: 0.19, mo: 0.36, ms: 0.01, arms: 0.25 }),
    chew: M({ arc: 0.9, mw: 0.11, mo: 0.02, ms: 0.03, blush: 0.9 }),
    sour: M({ chev: 1, mw: 0.13, mo: 0.035, ms: -0.09, blush: 1, arms: 0.3 }),
    sleepy: M({ open: 0.42, mw: 0.08, ms: 0.02 }),
    asleep: M({ arc: -1, mw: 0.042, mo: 0.06, ms: 0, blush: 0.6, tong: 0 }),
    yawn: M({ arc: -1, mw: 0.13, mo: 0.36, ms: 0, blush: 0.6, arms: 0.9 }),
    sing: M({ open: 0.95, mw: 0.1, mo: 0.2, ms: 0.01, blush: 0.8 }),
    bliss: M({ arc: 1, mw: 0.11, ms: 0.06, blush: 1 }),
    puff: M({ open: 1.1, mw: 0.05, mo: 0.03, ms: 0, blush: 1 }),
    sneeze: M({ arc: -1, mw: 0.11, mo: 0.24, ms: -0.02 })
  };

  // ---------- Bao ----------
  const _a = new V3(), _b = new V3(), _q = new T.Quaternion();

  class Bao {
    constructor(o) {
      o = o || {};
      const g = shared();
      this.group = new T.Group();
      this.tilt = new T.Group();           // leans and squashes around the feet
      this.group.add(this.tilt);
      const vec = (n, C) => Array.from({ length: n }, () => new C());
      this.u = {
        uGP: { value: vec(SLOTS, T.Vector4) }, uGD: { value: vec(SLOTS, V3) },
        uC0: { value: new T.Color(WHITE) }, uC1: { value: new T.Color(WHITE) },
        uSpO: { value: new V3(0, -0.15, 1.1) }, uSp: { value: 9 }, uRain: { value: 0 }, uTime: { value: 0 },
        uBlush: { value: 0.35 }, uRosy: { value: 0 }, uEye: { value: new T.Vector4(1, 1, 0, 0) },
        uMouth: { value: new T.Vector4(0.1, 0, 0.05, 1) }, uGaze: { value: new T.Vector2() }, uFace: { value: 1 }, uSoak: { value: 1 }
      };
      const skin = dress(new T.MeshStandardMaterial({ roughness: 0.62 }), this.u, true);
      const limb = dress(new T.MeshStandardMaterial({ roughness: 0.62 }), Object.assign({}, this.u, { uFace: { value: 0 } }), false);
      const depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking });
      const u = this.u;
      depth.onBeforeCompile = sh => {
        sh.uniforms.uGP = u.uGP; sh.uniforms.uGD = u.uGD;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + DEFORM)
          .replace('#include <begin_vertex>', 'vec3 bbN=vec3(0.,0.,1.); vec3 transformed = bbDeform(position,bbN);');
      };
      this.body = new T.Mesh(o.lite ? g.lo : g.hi, skin);
      this.body.customDepthMaterial = depth;
      this.body.castShadow = this.body.receiveShadow = true;
      this.body.position.y = BASE; this.body.frustumCulled = false;
      this.proxy = new T.Mesh(g.proxy, new T.MeshBasicMaterial());
      this.proxy.visible = false; this.proxy.position.y = BASE;
      const mk = ge => { const m = new T.Mesh(ge, limb); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.tilt.add(m); return m; };
      this.armL = mk(g.arm); this.armR = mk(g.arm); this.footL = mk(g.foot); this.footR = mk(g.foot);
      this.tilt.add(this.body, this.proxy);
      this.limbs = [this.armL, this.armR, this.footL, this.footR];

      const S = (x, k, d) => new BB.Spring(x, k, d);
      this.sq = S(0, 260, 11); this.lx = S(0, 120, 10); this.lz = S(0, 120, 10);
      this.yaw = S(0, 60, 11); this.size = S(1, 120, 13); this.puffy = S(0, 130, 12);
      this.belly = S(0, 150, 10); this.cheek = S(0, 200, 12);
      this.aL = S(0, 90, 10); this.aR = S(0, 90, 10); this.fL = S(0, 120, 11); this.fR = S(0, 120, 11);
      this.springs = [this.sq, this.lx, this.lz, this.yaw, this.size, this.puffy, this.belly, this.cheek, this.aL, this.aR, this.fL, this.fR];
      this.grips = Array.from({ length: GRIPS }, () => ({ id: null, on: false, held: false, p: new V3(), n: new V3(), d: new V3(), v: new V3(), to: new V3(), r: 0.45 }));

      this.face = Object.assign({}, MOODS.calm);
      this.base = 'calm'; this.mood = null; this.moodEnd = 0;
      this.pos = new V3(); this.leapJob = null;
      this.gaze = new T.Vector2(); this.gazeTo = new T.Vector2(); this.watch = null; this.watchEnd = 0;
      this.blinkAt = 2; this.blink = 0; this.wink = [0, 0];
      this.talk = []; this.breath = Math.random() * 6; this.bob = 0;
      this.color = 'white'; this.seed = Math.random() * 10;
      this.armsUp = 0; this.busy = false; this.lively = true;
    }

    // ----- mood -----
    feel(name, sec) { this.mood = MOODS[name]; this.moodEnd = BB.clock.t + (sec || 1.2); }
    rest(name) { this.base = name; }
    // Move the mouth for a sound that lasts d seconds: beats of open/closed
    lips(d, beats, size) {
      const t = BB.clock.t;
      this.talk = [{ t0: t, t1: t + d, beats: beats || Math.max(1, Math.round(d / 0.2)), size: size || 0.2 }];
      return d;
    }
    lookAt(p, sec) { this.watch = p; this.watchEnd = BB.clock.t + (sec || 1.5); }

    // ----- colour -----
    tint(hex, o) {
      o = o || {};
      const u = this.u;
      // whatever is showing now becomes the underneath
      if (u.uRain.value > 0) u.uC0.value.set('#f6d8ee'); else u.uC0.value.copy(u.uC1.value);
      u.uRain.value = o.rainbow ? 1 : 0;
      u.uC1.value.set(hex);
      if (o.now) { u.uSp.value = 9; return; }
      const down = o.from === 'top';
      u.uSpO.value.set(0, down ? 3.2 : -0.15, down ? 0.2 : 1.1);
      const a = down ? 2 : 0, b = down ? 4.5 : 2.9;
      BB.clock.stop(this.spread);
      u.uSp.value = a;
      this.spread = BB.clock.tween(o.dur || 1.5, k => { u.uSp.value = BB.lerp(a, b, k); }, { ease: BB.ease.line, delay: o.delay || 0, done: () => { u.uSp.value = 9; if (o.done) o.done(); } });
    }

    // ----- touch -----
    // Ray against the un-squished bun: returns where on him it landed
    hit(raycaster) {
      this.group.updateMatrixWorld(true);
      const near = [];
      raycaster.intersectObjects(this.limbs, false, near);
      const body = raycaster.intersectObject(this.proxy, false)[0];
      const limb = near[0];
      if (limb && (!body || limb.distance < body.distance - 0.02)) {
        const i = this.limbs.indexOf(limb.object);
        return { zone: i < 2 ? 'hand' : 'foot', side: i % 2 ? 1 : -1, world: limb.point, limb: limb.object };
      }
      if (!body) return null;
      const p = this.proxy.worldToLocal(body.point.clone());
      const fx = Math.atan2(p.x, p.z) * 1.1, fy = p.y + 0.02;
      let zone = 'belly';
      if (p.y > 0.5) zone = 'head';
      else if (p.z > 0 && Math.hypot(Math.abs(fx) - 0.37, fy - 0.05) < 0.17) zone = 'eye';
      else if (p.z > 0 && Math.hypot(Math.abs(fx) - 0.66, fy + 0.14) < 0.24) zone = 'cheek';
      else if (p.z > 0 && Math.hypot(fx, (fy + 0.12) * 1.3) < 0.16) zone = 'mouth';
      return { zone, side: p.x < 0 ? -1 : 1, rest: p, normal: body.face.normal.clone(), world: body.point.clone() };
    }
    grab(id, rest, normal) {
      const g = this.grips.find(x => x.id === id) || this.grips.find(x => !x.on) || this.grips.find(x => !x.held);
      if (!g) return null;
      if (!g.on) { g.d.set(0, 0, 0); g.v.set(0, 0, 0); }
      g.id = id; g.on = g.held = true; g.p.copy(rest); g.n.copy(normal || _a.copy(rest).normalize()); g.r = 0.46;
      g.to.copy(g.n).multiplyScalar(-0.24);
      this.sq.v -= 0.9;
      return g;
    }
    // Pull so that the touched spot follows a world point
    pull(g, world) {
      this.proxy.worldToLocal(_b.copy(world));
      g.to.copy(_b).sub(g.p);
      const len = g.to.length(), soft = 1.15 * (1 - Math.exp(-len / 1.05));
      if (len > 0.001) g.to.multiplyScalar(soft / len);
      g.r = 0.46 + soft * 0.12;
      return soft;
    }
    release(g) { if (g) { g.held = false; g.id = null; g.to.set(0, 0, 0); } }
    releaseAll() { this.grips.forEach(g => this.release(g)); }
    // A quick jab that bounces back
    poke(rest, k) {
      const g = this.grab('poke' + Math.random(), rest, _a.copy(rest).normalize().clone());
      if (g) { g.to.multiplyScalar(k || 1); BB.clock.after(0.09, () => this.release(g)); }
    }
    // Same squish as the shader, for things stuck to him
    deform(p, out) {
      out.copy(p);
      const P = this.u.uGP.value, D = this.u.uGD.value;
      for (let i = 0; i < SLOTS; i++) {
        const R = P[i].w; if (R <= 0) continue;
        const dx = p.x - P[i].x, dy = p.y - P[i].y, dz = p.z - P[i].z;
        const w = Math.exp(-(dx * dx + dy * dy + dz * dz) / (R * R));
        out.x += D[i].x * w; out.y += D[i].y * w; out.z += D[i].z * w;
      }
      return out;
    }
    // World position of a spot on his skin
    spot(rest, out) { this.deform(rest, out); return this.body.localToWorld(out); }
    get mouth() { this.group.updateMatrixWorld(true); return this.body.localToWorld(new V3(0, -0.12, 1.12)); }
    get crown() { this.group.updateMatrixWorld(true); return this.body.localToWorld(new V3(0, 1.0, 0)); }

    // ----- moving -----
    squash(k) { this.sq.v += k; }
    // Jump in an arc to a spot. Lands with a squash.
    leap(to, o) {
      o = o || {};
      const from = this.pos.clone(), end = new V3(to.x, to.y || 0, to.z || 0);
      const h = o.h == null ? 0.55 : o.h, d = o.dur || 0.42;
      BB.clock.stop(this.leapJob);
      this.leapJob = null;
      this.sq.v -= 3.2;
      if (!o.quiet) BB.clock.after(0.05, () => BB.sound.thing.whoosh());
      this.leaping = true;
      if (Math.abs(end.x - from.x) > 0.3 && !o.facing) this.yaw.to = clamp((end.x - from.x) * 0.8, -0.8, 0.8);
      this.leapJob = BB.clock.tween(d, (k, t) => {
        this.pos.lerpVectors(from, end, t);
        this.pos.y += 4 * h * t * (1 - t);
        this.sq.to = t < 0.75 ? 0.14 : 0;
      }, {
        delay: 0.07, ease: BB.ease.line,
        done: () => {
          this.pos.copy(end); this.leaping = false; this.sq.to = 0;
          this.sq.v -= 2.6 + h * 2.2; this.yaw.to = 0;
          if (!o.quiet) BB.sound.thing.pat(0.6 + h * 0.5);
          if (o.done) o.done();
        }
      });
    }
    hop(h, done) { if (!this.leaping) this.leap(this.pos, { h: h || 0.35, dur: 0.34, done }); }
    // Hop along the floor in little bounces
    walk(x, z, done) {
      if (this.leaping) return;
      const dx = x - this.pos.x, dz = z - this.pos.z, far = Math.hypot(dx, dz);
      if (far < 0.12) { if (done) done(); return; }
      const step = Math.min(1, 0.95 / far);
      this.leap({ x: this.pos.x + dx * step, y: 0, z: this.pos.z + dz * step }, { h: 0.34, dur: 0.3, quiet: false, done: () => this.walk(x, z, done) });
    }
    wave() { this.waveEnd = BB.clock.t + 1.4; }
    clap() { this.clapEnd = BB.clock.t + 1.1; }

    update(dt) {
      const t = BB.clock.t, u = this.u;
      u.uTime.value = t;
      // springs, in small steps so they stay calm on slow phones
      const n = Math.max(1, Math.ceil(dt / 0.009)), h = dt / n;
      const waving = t < this.waveEnd, clapping = t < this.clapEnd;
      const up = Math.max(this.armsUp, this.face.arms);
      this.aL.to = clapping ? 0.55 + 0.12 * Math.sin(t * 26) : up;
      this.aR.to = clapping ? 0.55 + 0.12 * Math.sin(t * 26) : waving ? 0.95 + 0.25 * Math.sin(t * 15) : up;
      for (let i = 0; i < n; i++) {
        for (const s of this.springs) s.step(h);
        for (const g of this.grips) {
          if (!g.on) continue;
          const k = g.held ? 520 : 230, d = g.held ? 34 : 8.5;
          g.v.x += ((g.to.x - g.d.x) * k - g.v.x * d) * h;
          g.v.y += ((g.to.y - g.d.y) * k - g.v.y * d) * h;
          g.v.z += ((g.to.z - g.d.z) * k - g.v.z * d) * h;
          g.d.addScaledVector(g.v, h);
          if (!g.held && g.d.lengthSq() < 1e-5 && g.v.lengthSq() < 1e-3) g.on = false;
        }
      }
      this.sq.x = clamp(this.sq.x, -0.5, 0.6);

      // grips to shader; pulling also leans the whole bun
      const P = u.uGP.value, D = u.uGD.value;
      let px = 0, py = 0, pz = 0;
      this.grips.forEach((g, i) => {
        P[i].set(g.p.x, g.p.y, g.p.z, g.on ? g.r : 0); D[i].copy(g.d);
        if (g.on && g.held) { px += g.d.x; py += g.d.y; pz += g.d.z; }
      });
      const b = this.belly.x, c = this.cheek.x;
      P[GRIPS].set(0, -0.35, 1.0, Math.abs(b) > 0.002 ? 0.75 : 0); D[GRIPS].set(0, 0, b);
      P[GRIPS + 1].set(-0.75, -0.16, 0.82, Math.abs(c) > 0.002 ? 0.36 : 0); D[GRIPS + 1].set(-c * 0.7, 0, c * 0.7);
      P[GRIPS + 2].set(0.75, -0.16, 0.82, Math.abs(c) > 0.002 ? 0.36 : 0); D[GRIPS + 2].set(c * 0.7, 0, c * 0.7);
      this.lz.to = -px * 0.2; this.lx.to = pz * 0.06;
      if (!this.leaping) this.sq.to = clamp(py * 0.12, -0.2, 0.2) + (this.reach || 0);

      // body
      this.breath += dt * (this.base === 'asleep' ? 1.5 : 2.3);
      const br = Math.sin(this.breath) * (this.base === 'asleep' ? 0.032 : 0.013);
      const s = this.sq.x + br, pf = 1 + this.puffy.x, sz = this.size.x;
      const wide = 1 / Math.sqrt(Math.max(0.3, 1 + s));
      this.group.position.copy(this.pos);
      this.group.position.y += this.lift || 0;
      this.group.scale.setScalar(sz);
      this.tilt.scale.set(wide * pf, (1 + s) * pf, wide * pf);
      this.tilt.rotation.set(this.lx.x, this.yaw.x, this.lz.x + this.bob);

      // limbs ride on the squished skin
      const arm = (m, side, a) => {
        _a.set(SHOULDER.x * side, SHOULDER.y, SHOULDER.z);
        this.deform(_a, _b);
        m.position.set(_b.x, _b.y + BASE, _b.z);
        m.rotation.set(-0.25 - a * 0.5, 0, side * (0.5 + a * 1.9));
      };
      arm(this.armL, -1, this.aL.x); arm(this.armR, 1, this.aR.x);
      if (clapping) { this.armL.rotation.set(-1.5, 0, 0.5 + this.aL.x * 0.5); this.armR.rotation.set(-1.5, 0, -0.5 - this.aR.x * 0.5); }
      const foot = (m, side, k) => {
        m.position.set(HIP.x * side, 0.15 + Math.max(0, k) * 0.16 + (this.leaping ? -0.06 : 0), HIP.z + Math.max(0, k) * 0.16);
        m.rotation.set(-Math.max(0, k) * 0.7 + (this.leaping ? 0.5 : 0), side * 0.22, 0);
      };
      foot(this.footL, -1, this.fL.x); foot(this.footR, 1, this.fR.x);

      // face
      const goal = (t < this.moodEnd && this.mood) ? this.mood : MOODS[this.base];
      const k = BB.damp(15, dt), f = this.face;
      for (const key in f) f[key] += (goal[key] - f[key]) * k;
      if (t > this.blinkAt) { this.blink = 1; this.blinkAt = t + BB.rand(2, 5) * (this.base === 'sleepy' ? 0.5 : 1); if (Math.random() < 0.18) this.blinkAt = t + 0.28; }
      this.blink = Math.max(0, this.blink - dt * (this.base === 'sleepy' ? 2.6 : 7.5));
      const bl = 1 - smooth(0, 0.6, this.blink);
      const open = f.open * (1 - Math.min(1, Math.abs(f.arc)));
      this.wink[0] = Math.max(0, this.wink[0] - dt); this.wink[1] = Math.max(0, this.wink[1] - dt);
      u.uEye.value.set(open * bl * (this.wink[0] > 0 ? 0 : 1), open * bl * (this.wink[1] > 0 ? 0 : 1), this.wink[0] + this.wink[1] > 0 ? 0.9 : f.arc, smooth(0.35, 0.65, f.chev));
      let mo = f.mo, mw = f.mw;
      const sp = this.talk[0];
      if (sp) {
        if (t > sp.t1) this.talk.length = 0;
        else {
          const ph = (t - sp.t0) / (sp.t1 - sp.t0) * sp.beats, m = Math.pow(Math.abs(Math.sin(ph * Math.PI)), 0.7) * sp.size;
          mo = Math.max(mo * 0.45, m); mw = Math.max(mw, 0.09 + m * 0.2);
        }
      }
      if (this.level != null) { mo = this.level * 0.34; mw = 0.09 + this.level * 0.07; }
      u.uMouth.value.set(mw, mo, f.ms, f.tong);
      u.uBlush.value = f.blush;

      // gaze: at something, or a slow wander
      if (this.watch && t < this.watchEnd) {
        this.proxy.updateWorldMatrix(true, false);
        this.proxy.worldToLocal(_a.copy(this.watch));
        const z = Math.max(0.6, _a.z + 0.4);
        this.gazeTo.set(clamp(_a.x / z, -1.4, 1.4), clamp((_a.y - 0.1) / z, -1.2, 1.4));
        if (!this.leaping && this.lively) this.yaw.to = clamp((this.watch.x - this.pos.x) * 0.16, -0.42, 0.42);
      } else {
        this.watch = null;
        this.gazeTo.set(Math.sin(t * 0.37 + this.seed) * Math.sin(t * 0.9 + this.seed * 2) * 0.9, Math.sin(t * 0.5 + this.seed * 3) * 0.35);
        if (!this.leaping && this.lively) this.yaw.to = Math.sin(t * 0.33 + this.seed) * 0.1;
      }
      this.gaze.lerp(this.gazeTo, BB.damp(12, dt));
      u.uGaze.value.copy(this.gaze);
    }
  }

  BB.Bao = Bao;
  BB.BAO_WHITE = WHITE;
  BB.BAO_BASE = BASE;
})();
