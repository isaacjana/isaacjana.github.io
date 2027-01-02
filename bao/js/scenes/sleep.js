/* Bedtime: pat Bao to sleep under the stars. Lights, sounds and screen wind down with him. */
(function () {
  'use strict';
  const BB = window.BB, T = window.THREE, V3 = T.Vector3, P = BB.props, S = BB.sound;
  let bed, quilt, cap, moon, stars, z, step, asleepFor, nose, wake, shoot, pats;
  const tmp = new V3(), CROWN = new V3(0, 0.9, 0);

  async function keepAwake() { try { wake = await navigator.wakeLock.request('screen'); if (BB.game.id !== 'sleep') letSleep(); } catch (e) { wake = null; } }
  function letSleep() { try { if (wake) wake.release(); } catch (e) { /* ignore */ } wake = null; }
  function sky() {
    const v = BB.stage.view, land = !v.portrait;
    moon.position.set(-v.halfW * (land ? 0.72 : 0.5), v.top - (land ? 0.95 : 1.9), -2);
    const pts = land ? [[-0.42, 0.12], [-0.18, 0.05], [0.3, 0.07], [0.52, 0.2], [0.78, 0.08], [0.9, 0.34], [-0.9, 0.52], [0.68, 0.46]]
      : [[-0.05, 0.05], [0.35, 0.1], [0.75, 0.06], [0.1, 0.19], [0.55, 0.24], [0.84, 0.2], [-0.8, 0.27], [-0.2, 0.28]];
    stars.forEach((s, i) => { s.position.set(pts[i][0] * v.halfW, v.top - (land ? 0.25 : 1.0) - pts[i][1] * v.halfH * 2, -1.6); });
  }

  BB.scenes.sleep = {
    bg: '#2a3380',
    night: 1,
    frame: v => (v.portrait ? { w: 3.9, h: 5, y: 1.35 } : { w: 5, h: 4.15, y: 1.33 }),
    enter() {
      const b = BB.bao;
      z = 0; step = 0; asleepFor = 0; shoot = 9; pats = 0; wake = null;
      bed = P.show(P.keep('bed', () => { const g = P.steamer(1.55, 0.58); g.remove(g.lid); return g; }));
      quilt = P.keep('quilt', () => P.blanket(1.4)); quilt.position.set(0, 0.24, 0); quilt.visible = false; BB.stage.scene.add(quilt);
      cap = P.keep('cap', P.nightcap); cap.visible = false; BB.stage.scene.add(cap);
      moon = P.keep('moon', P.moon); P.show(moon, { delay: 0.3 });
      stars = Array.from({ length: 8 }, (_, i) => { const s = P.keep('star' + i, () => P.star(0.11)); s.userData = { v: 0, size: 0.11 + (i % 3) * 0.025 }; P.show(s, { delay: 0.3 + i * 0.07, scale: s.userData.size }); return s; });
      sky();
      nose = P.keep('nose', () => new T.Mesh(new T.SphereGeometry(1, 20, 16), new T.MeshStandardMaterial({ color: '#bfe8ff', roughness: 0.08, transparent: true, opacity: 0.55 }))); nose.visible = false; BB.stage.scene.add(nose);
      b.rest('calm');
      b.leap({ x: 0, y: 0.26, z: 0 }, { h: 0.8, dur: 0.55, done: () => {
        quilt.visible = cap.visible = true; S.thing.pat(0.5);
        BB.clock.tween(0.5, k => { quilt.scale.set(k, k, k); cap.scale.setScalar(k * 0.84); }, { ease: BB.ease.back, owner: 'sleep' });
      } });
      BB.clock.after(1.5, () => BB.talk('yawn', { must: true, mood: 'yawn', beats: 1, size: 0.36 }), 'sleep');
      BB.clock.after(3, () => BB.words.say('night', { must: true }), 'sleep');
      S.bedtime.start(BB.store.get('sleepSound', 'lullaby'));
      BB.clock.after(20 * 60, () => { S.bedtime.stop(30); letSleep(); }, 'sleep');
      keepAwake();
    },
    exit() {
      BB.clock.stopOwner('sleep'); S.bedtime.stop(1); letSleep();
      [bed, moon].concat(stars).forEach(o => P.hide(o));
      BB.stage.scene.remove(quilt, cap, nose); BB.stage.setDim(0);
      document.body.classList.remove('hush');
      const b = BB.bao, was = z >= 1; b.rest('calm');
      if (was) { b.feel('yawn', 1.1); BB.talk('yawn', { must: true, beats: 1, size: 0.3 }); }
    },
    resize() { sky(); },
    down(p) {
      BB.stage.at(p.x, p.y, -1.6, tmp);
      for (const s of stars) if (Math.hypot(tmp.x - s.position.x, tmp.y - s.position.y) < 0.38) {
        s.userData.v = 9; S.thing.bell([72, 74, 76, 79, 81, 84, 86, 88][stars.indexOf(s)], 1.6, { vol: 0.09 });
        BB.bits.stars(s.position, 4, { v: 0.4, s: 0.5, c: ['#ffe08a', '#ffffff'] });
        if (z < 1) BB.bao.lookAt(s.position, 1.5);
        return true;
      }
      if (Math.hypot(tmp.x - moon.position.x, tmp.y - moon.position.y) < 1) { [72, 76, 79].forEach((n, i) => S.thing.bell(n, 2, { at: i * 0.16, vol: 0.07 })); moon.userData.v = 1; return true; }
      const hit = BB.bao.hit(BB.stage.ray(p.x, p.y));
      if (hit) { p.pat = true; p.len = 0; this.pat(hit); return true; }
      return false;
    },
    move(p) { if (p.pat) { p.len += Math.hypot(p.dx, p.dy); if (p.len > 110) { p.len = 0; this.pat(BB.bao.hit(BB.stage.ray(p.x, p.y))); } } },
    pat(hit) {
      const b = BB.bao;
      if (hit && hit.rest) b.poke(hit.rest, 0.45);
      S.thing.pat(0.35); z += 0.05; pats++;
      if (z < 1) b.feel('bliss', 0.9);
      if (pats % 4 === 0) { BB.talk(z < 1 ? 'purr' : 'sigh', { beats: 1, size: 0.02 }); BB.bits.hearts(b.crown.add(new V3(0, 0.3, 0.4)), 1); }
    },
    empty() { S.thing.bell(BB.pick([60, 64, 67, 72]), 1.4, { vol: 0.05 }); },
    update(dt) {
      const b = BB.bao, t = BB.clock.t;
      if (z < 1) {
        z += dt / 48;
        if (step === 0 && z > 0.3) { step = 1; b.rest('sleepy'); b.lively = true; }
        if (step === 1 && z > 0.62) { step = 2; BB.talk('yawn', { must: true, mood: 'yawn', beats: 1, size: 0.36 }); }
      } else {
        if (step < 3) { step = 3; b.rest('asleep'); b.lively = false; BB.talk('sigh', { must: true, beats: 1, size: 0.05 }); }
        asleepFor += dt; z = 1;
        b.yaw.to = 0;
        nose.visible = true;
        const k = 0.5 + 0.5 * Math.sin(b.breath - 0.6);
        b.spot(tmp.set(0.16, -0.06, 1.1), nose.position); const s = 0.03 + 0.14 * k * k; nose.position.x += s * 0.6; nose.position.y += s * 0.2; nose.scale.setScalar(s);
        if (asleepFor > 20) document.body.classList.add('hush');
        BB.stage.setDim(0.55 * BB.smooth(20, 80, asleepFor));
      }
      b.bob = Math.sin(t * 0.9) * 0.03;
      b.spot(CROWN, cap.position); cap.position.y -= 0.1; cap.rotation.set(-0.06, b.yaw.x - 0.25, b.lz.x + b.bob);
      quilt.scale.y = (quilt.scale.x || 1) * (1 + Math.sin(b.breath) * 0.02);
      moon.userData.v = (moon.userData.v || 0) * (1 - dt * 1.5); moon.rotation.z = -0.35 + Math.sin(t * 0.6) * 0.05 + Math.sin(t * 9) * 0.15 * moon.userData.v;
      stars.forEach((s, i) => { const u = s.userData; u.v *= 1 - dt * 1.8; s.rotation.y += u.v * dt; s.rotation.z = Math.sin(t * 0.7 + i) * 0.12; s.material.emissiveIntensity = 0.75; if (s.scale.x > 0.09) s.scale.setScalar(u.size * (1 + 0.1 * Math.sin(t * 1.6 + i * 1.9) + u.v * 0.03)); });
      shoot -= dt;
      if (shoot < 0) {
        shoot = BB.rand(12, 22);
        const v = BB.stage.view, a = new V3(-v.halfW * 0.4, v.top - 0.3, -1.8);
        for (let i = 0; i < 14; i++) BB.clock.after(i * 0.03, () => BB.bits.stars(a.clone().add(new V3(i * 0.16, -i * 0.05, 0)), 1, { v: 0.1, s: 0.6 * (1 - i / 22), c: ['#fff6cf'] }), 'sleep');
        S.thing.bell(84, 1.2, { vol: 0.03 }); S.thing.bell(91, 1.2, { vol: 0.025, at: 0.15 });
      }
    }
  };
})();
