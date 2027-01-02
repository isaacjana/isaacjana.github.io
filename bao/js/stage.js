/* =========================================================
   Bao Bao - stage.js
   Renderer, camera, lights and the coloured paper backdrop.
   Each room is one big sheet of colour; changing rooms wipes
   the next colour out from wherever you tapped.
   ========================================================= */
(function () {
  'use strict';
  const BB = window.BB, T = window.THREE;
  const V3 = T.Vector3;

  const stage = BB.stage = {
    scene: new T.Scene(),
    camera: new T.PerspectiveCamera(28, 1, 0.5, 60),
    renderer: null,
    w: 1, h: 1,
    // What fits on screen around z = 0, in world units (nav already taken off)
    view: { halfW: 2, halfH: 2, top: 4, portrait: false },
    inset: { left: 0, bottom: 0 },
    frame: { w: 3.6, h: 3.5, y: 1.05 },
    cam: { dist: 9, y: 1.05 },
    shake: 0
  };
  const scene = stage.scene, camera = stage.camera;
  const ray = new T.Raycaster();
  const tmp = new V3();

  // ---------- Backdrop ----------
  const bgU = {
    uA: { value: new T.Color('#2b9a80') }, uB: { value: new T.Color('#2b9a80') },
    uO: { value: new T.Vector2() }, uR: { value: 0 },
    uRes: { value: new T.Vector2(1, 1) }, uC: { value: new T.Vector2(0.5, 0.4) }, uDim: { value: 0 }
  };
  const bg = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
    uniforms: bgU, depthTest: false, depthWrite: false, toneMapped: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: `
      varying vec2 vUv; uniform vec3 uA,uB; uniform vec2 uO,uRes,uC; uniform float uR,uDim;
      float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      void main(){
        vec2 px = vUv*uRes;   // in CSS pixels, so the wipe starts right under the finger
        float k = 1.-smoothstep(uR-1.5, uR+1.5, distance(px,uO));
        vec3 c = mix(uA,uB,k);
        float s = min(uRes.x,uRes.y);
        vec2 q = (px-uC*uRes)/s;
        float pool = exp(-dot(q*vec2(1.,1.35),q*vec2(1.,1.35))*2.1);
        float fall = smoothstep(.25,1.25,length(q));
        c = c*(1.+.16*pool) + vec3(.035)*pool;
        c *= 1.-.2*fall;
        c *= 1.-uDim;
        c += (h(px)-.5)/160.;
        gl_FragColor = vec4(c,1.);
      }`
  }));
  bg.frustumCulled = false; bg.renderOrder = -100;
  scene.add(bg);
  // The shader writes straight to the screen, so keep these colours in display space
  const disp = hex => { const c = new T.Color(); c.set(hex); c.convertLinearToSRGB(); return c; };

  // ---------- Lights ----------
  const key = new T.DirectionalLight('#fff3e2', 2.35);
  key.position.set(-3.6, 7.5, 5.2);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -4, near: 1, far: 18 });
  key.shadow.radius = 5; key.shadow.bias = -0.0006; key.shadow.normalBias = 0.03;
  const hemi = new T.HemisphereLight('#ffffff', '#2b9a80', 1.9);
  const rim = new T.DirectionalLight('#ffffff', 0.9);
  rim.position.set(4, 4, -5);
  scene.add(key, hemi, rim);
  stage.key = key; stage.hemi = hemi; stage.rim = rim;

  // Floor: only the shadow shows
  const floorMat = new T.ShadowMaterial({ opacity: 0.3, color: '#0c3a31' });
  const floor = new T.Mesh(new T.PlaneGeometry(40, 30), floorMat);
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
  scene.add(floor);

  const light = { night: 0, to: 0 }, warm = new T.Color('#ffe9d2');   // paper bounces its colour, but not enough to tint him green
  let ground = new T.Color('#2b9a80'), groundTo = new T.Color('#2b9a80');

  stage.setBg = function (hex, from, instant) {
    const col = disp(hex);
    groundTo.set(hex);
    if (instant) { bgU.uA.value.copy(col); bgU.uB.value.copy(col); bgU.uR.value = 0; ground.copy(groundTo); return; }
    if (bgU.uR.value > 0) bgU.uA.value.copy(bgU.uB.value);
    const o = from || { x: stage.w / 2, y: stage.h * 0.6 };
    bgU.uB.value.copy(col);
    bgU.uO.value.set(o.x, stage.h - o.y);
    const far = Math.hypot(Math.max(o.x, stage.w - o.x), Math.max(o.y, stage.h - o.y)) + 4;
    bgU.uR.value = 0.001;
    BB.clock.stopOwner('wipe');
    BB.clock.tween(BB.reduced ? 0.05 : 0.7, k => { bgU.uR.value = Math.max(0.001, k * far); }, {
      ease: BB.ease.inOut, owner: 'wipe',
      done() { bgU.uA.value.copy(col); bgU.uR.value = 0; }
    });
  };
  // 0 = bright studio, 1 = moonlight
  stage.setNight = v => { light.to = v; };
  stage.setDim = v => { bgU.uDim.value = v; };

  // ---------- Size and framing ----------
  stage.init = function (canvas) {
    const r = stage.renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    r.toneMapping = T.NeutralToneMapping;
    r.toneMappingExposure = 1;
    r.shadowMap.enabled = true;
    r.shadowMap.type = T.PCFSoftShadowMap;
    stage.maxDpr = Math.min(2, window.devicePixelRatio || 1);
    stage.dpr = stage.maxDpr;
    r.setPixelRatio(stage.dpr);
  };
  stage.resize = function () {
    const r = stage.renderer;
    stage.w = window.innerWidth; stage.h = window.innerHeight;
    r.setSize(stage.w, stage.h, false);
    bgU.uRes.value.set(stage.w, stage.h);
    camera.aspect = stage.w / stage.h;
    stage.place(1);
  };
  // Work out how far back the camera must be so the room fits beside the nav
  stage.place = function (k) {
    const f = stage.frame, c = stage.cam, t = Math.tan(camera.fov * Math.PI / 360);
    const cw = Math.max(80, stage.w - stage.inset.left), ch = Math.max(80, stage.h - stage.inset.bottom);
    const need = Math.max(f.h * (stage.h / ch), f.w * (stage.h / cw)) / (2 * t);
    c.dist = BB.lerp(c.dist, need, k);
    c.y = BB.lerp(c.y, f.y, k);
    // Rooms lay themselves out for where the camera is heading, not where it is now
    const per = 2 * need * t / stage.h;
    const v = stage.view;
    v.halfW = cw * per / 2; v.halfH = ch * per / 2;
    v.top = f.y + v.halfH; v.bottom = f.y - v.halfH;
    v.portrait = cw < ch;
    const tilt = 0.2;
    camera.position.set(0, c.y + Math.sin(tilt) * c.dist, Math.cos(tilt) * c.dist);
    if (stage.shake > 0.001) camera.position.x += Math.sin(BB.clock.t * 60) * stage.shake * 0.05;
    camera.lookAt(0, c.y, 0);
    camera.setViewOffset(stage.w, stage.h, -stage.inset.left / 2, stage.inset.bottom / 2, stage.w, stage.h);
    camera.updateMatrixWorld();
    tmp.set(0, 0.5, 0).project(camera);
    bgU.uC.value.set((tmp.x + 1) / 2, (tmp.y + 1) / 2);
  };

  stage.update = function (dt) {
    stage.place(BB.damp(4.5, dt));
    stage.shake *= Math.exp(-6 * dt);
    light.night += (light.to - light.night) * BB.damp(1.8, dt);
    const n = light.night;
    ground.lerp(groundTo, BB.damp(5, dt));
    hemi.groundColor.copy(ground).lerp(warm, 0.76);
    hemi.intensity = 2.1 - n * 0.75;
    key.intensity = 2.5 - n * 1.15;
    key.color.setRGB(1, 0.9 - n * 0.12, 0.77 + n * 0.22);
    hemi.color.setRGB(1 - n * 0.3, 1 - n * 0.26, 1);
    rim.intensity = 0.9 + n * 0.5;
    floorMat.color.copy(ground).multiplyScalar(0.12);
  };
  stage.render = () => stage.renderer.render(scene, camera);

  // ---------- Pointer to world ----------
  const ndc = new T.Vector2(), plane = new T.Plane();
  stage.ray = function (x, y) {
    ndc.set(x / stage.w * 2 - 1, 1 - y / stage.h * 2);
    ray.setFromCamera(ndc, camera);
    return ray;
  };
  // Where the finger meets an upright sheet at depth z
  stage.at = function (x, y, z, out) {
    stage.ray(x, y);
    plane.set(tmp.set(0, 0, 1), -(z || 0));
    return ray.ray.intersectPlane(plane, out || new V3()) || (out || new V3()).set(0, 1, z || 0);
  };
  // Where it meets a sheet facing the camera through a point
  stage.atFacing = function (x, y, point, out) {
    stage.ray(x, y);
    camera.getWorldDirection(tmp);
    plane.setFromNormalAndCoplanarPoint(tmp, point);
    return ray.ray.intersectPlane(plane, out || new V3()) || out.copy(point);
  };
  stage.onFloor = function (x, y, out) {
    stage.ray(x, y);
    plane.set(tmp.set(0, 1, 0), 0);
    return ray.ray.intersectPlane(plane, out || new V3());
  };
  stage.toScreen = function (p) {
    tmp.copy(p).project(camera);
    return { x: (tmp.x + 1) / 2 * stage.w, y: (1 - tmp.y) / 2 * stage.h };
  };
})();
