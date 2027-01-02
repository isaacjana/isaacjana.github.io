/* Bathroom: rub Bao to make foam, then tap the dipper to rinse him white again. */
(function () {
  'use strict';
  const BB = window.BB, T = window.THREE, V3 = T.Vector3, P = BB.props, S = BB.sound;
  const Y = 0.52;
  let tub, duck, dip, pour, drip, scrubs, rubs, duckV, duckY, hang, tilt, invite, stream;
  const tmp = new V3();

  const streamMat = () => new T.MeshStandardMaterial({ color: '#a8ebff', roughness: 0.1, transparent: true, opacity: 0.75 });
  const place = () => { hang = new V3(Math.min(1.3, BB.stage.view.halfW - 0.8), 2.66, 0.35); };

  function rinse() {
    if (pour) return;
    pour = true;
    const b = BB.bao, from = dip.position.clone(), over = new V3(0.62, 3.1, 0.1);
    const dirty = BB.bits.foam.length > 3 || BB.game.colored();
    S.thing.whoosh(); b.lookAt(over, 1.2);
    BB.clock.tween(0.45, k => { dip.position.lerpVectors(from, over, k); }, { owner: 'bath', ease: BB.ease.inOut, done() {
      S.thing.pour(); b.feel('bliss', 1.8); b.armsUp = 0.25;
      BB.clock.tween(0.25, k => { tilt = k * 1.75; }, { owner: 'bath' });
      stream.visible = true;
      BB.clock.tween(1.25, (k, r) => {
        const on = Math.min(1, r * 6), off = Math.max(0, (r - 0.72) / 0.28);
        const top = 2.95 - off * 1.35, bot = 2.95 - on * 1.35;
        stream.position.set(0.08, (top + bot) / 2, 0.15); stream.scale.set(1 + 0.1 * Math.sin(r * 60), Math.max(0.01, top - bot), 1);
      }, { owner: 'bath', ease: BB.ease.line, done: () => { stream.visible = false; } });
      for (let i = 0; i < 9; i++) BB.clock.after(0.16 + i * 0.11, () => {
        BB.bits.drops(b.crown.add(new V3(BB.rand(-0.3, 0.3), 0, 0.3)), 5, { v: 0.9, up: 0.6 });
        tub.ripple(BB.rand(-1, 1), BB.rand(0.9, 1.3), 0.5); b.squash(-0.5);
      }, 'bath');
      BB.clock.after(0.2, () => {
        BB.bits.clearFoam(true);
        if (BB.game.colored()) { b.tint(BB.BAO_WHITE, { from: 'top', dur: 1.3 }); BB.game.saveColor(null); BB.store.set('ate', []); }
      }, 'bath');
      BB.clock.after(1.25, () => {
        BB.clock.tween(0.3, k => { tilt = 1.75 * (1 - k); }, { owner: 'bath' });
        const at = dip.position.clone();
        BB.clock.tween(0.5, k => { dip.position.lerpVectors(at, hang, k); }, { owner: 'bath', ease: BB.ease.inOut, done: () => { pour = false; invite = 12; } });
      }, 'bath');
      // shake dry like a puppy
      BB.clock.after(1.65, () => {
        b.armsUp = 0;
        BB.talk('brr', { must: true, mood: 'chew', size: 0.07 });
        BB.clock.tween(0.75, (k, r) => { b.bob = Math.sin(r * 44) * 0.16 * (1 - r * 0.6); }, { owner: 'bath', ease: BB.ease.line, done: () => { b.bob = 0; } });
        for (let i = 0; i < 5; i++) BB.clock.after(i * 0.13, () => { tmp.set(b.pos.x, 1.6, 0.6); BB.bits.drops(tmp, 9, { v: 1.9, up: 1.1 }); }, 'bath');
        BB.clock.after(0.9, () => { BB.talk('yay', { must: true, mood: 'happy', hold: 1.2 }); if (dirty) { S.thing.twinkles(6); BB.bits.stars(b.crown, 12); BB.words.say('clean', { must: true, delay: 0.5 }); } }, 'bath');
        scrubs = 0;
      }, 'bath');
    } });
  }

  BB.scenes.bath = {
    bg: '#2f86e0',
    frame: v => (v.portrait ? { w: 4, h: 4.9, y: 1.45 } : { w: 5.2, h: 4.25, y: 1.42 }),
    enter() {
      const b = BB.bao;
      pour = false; tilt = 0; scrubs = 0; rubs = 0; duckV = 0; duckY = 0; invite = 5; drip = 0;
      place();
      tub = P.show(P.keep('tub', () => P.tub(1.62, 0.98)));
      duck = P.show(P.keep('duck', P.duck), { delay: 0.25, scale: 0.68 });
      dip = P.show(P.keep('dipper', P.dipper), { delay: 0.35, scale: 0.95 }); dip.position.copy(hang);
      stream = P.keep('stream', () => P.mesh(new T.CylinderGeometry(0.13, 0.2, 1, 16), streamMat())); BB.stage.scene.add(stream); stream.visible = false; stream.castShadow = stream.receiveShadow = false;
      b.rest('smile');
      b.leap({ x: 0, y: Y, z: -0.08 }, { h: 1.1, dur: 0.6, done: () => { S.thing.splash(1); BB.bits.drops(new V3(0, 1, 1), 26, { v: 1.5, up: 1.4 }); tub.ripple(0, 1, 2); BB.talk('wow', { must: true, mood: 'happy' }); } });
    },
    exit() {
      BB.clock.stopOwner('bath');
      const b = BB.bao; b.bob = 0; b.armsUp = 0;
      P.hide(tub); P.hide(duck); P.hide(dip); BB.stage.scene.remove(stream);
      BB.bits.clearFoam(true); BB.bits.clearFloating();
    },
    resize() { place(); if (!pour) dip.position.copy(hang); },
    down(p) {
      BB.stage.at(p.x, p.y, dip.position.z, tmp);
      if (!pour && Math.abs(tmp.x - dip.position.x - 0.15) < 0.8 && Math.abs(tmp.y - dip.position.y - 0.25) < 0.6) { rinse(); return true; }
      BB.stage.at(p.x, p.y, duck.position.z, tmp);
      if (Math.hypot(tmp.x - duck.position.x, tmp.y - duck.position.y - 0.15) < 0.4) {
        S.thing.squeak(); duckV = 2.6; tub.ripple(duck.position.x, duck.position.z, 1); BB.words.say('duck', { delay: 0.45 }); BB.bao.lookAt(duck.position, 1.2); BB.bits.drops(duck.position, 5);
        return true;
      }
      const bb = BB.bits.hitBubble(p.x, p.y);
      if (bb) { BB.bits.pop(bb); return true; }
      const hit = BB.bao.hit(BB.stage.ray(p.x, p.y));
      if (hit && hit.world.y > tub.h - 0.1) { p.rub = true; p.last = null; this.rub(p, hit); return true; }
      return false;
    },
    rub(p, hit) {
      const b = BB.bao;
      if (!hit || !hit.rest) return;
      if (p.last && p.last.distanceTo(hit.rest) < 0.13) return;
      p.last = hit.rest.clone();
      const keep = hit.zone === 'eye' || hit.zone === 'mouth';   // leave his face clear
      if (!keep) { BB.bits.addFoam(b, hit.rest); if (hit.rest.y > 0.75) BB.bits.addFoam(b, hit.rest.clone().multiplyScalar(1.14)); }
      S.thing.scrub(); b.lz.v += (p.dx || 0) * 0.03; b.sq.v -= 0.35;
      b.feel('bliss', 0.5);
      if (++rubs % 11 === 0) BB.talk('giggle', { mood: 'laugh' });
      if (++scrubs === 30) invite = 0;
      if (Math.random() < 0.3) BB.bits.bubble(hit.world.clone().add(new V3(0, 0.1, 0.3)), { s: BB.rand(0.08, 0.2) });
    },
    move(p) { if (p.rub) this.rub(p, BB.bao.hit(BB.stage.ray(p.x, p.y))); else { const bb = BB.bits.hitBubble(p.x, p.y); if (bb) BB.bits.pop(bb); } },
    empty(p) {
      BB.stage.at(p.x, p.y, 1.3, tmp);
      if (tmp.y < 1.25 && Math.abs(tmp.x) < 1.9) {
        S.thing.splash(0.8); tub.ripple(BB.clamp(tmp.x, -1.3, 1.3), 1.15, 1.6);
        BB.bits.drops(new V3(BB.clamp(tmp.x, -1.3, 1.3), 1, 1.25), 14, { up: 1.3 });
        BB.talk(Math.random() < 0.5 ? 'ooh' : 'giggle', { mood: 'laugh' });
      } else { BB.bits.bubble(tmp); S.thing.drip(); BB.bao.lookAt(tmp.clone(), 1.2); }
    },
    update(dt) {
      const t = BB.clock.t, wl = tub.h - 0.16;
      tub.update(dt);
      duckV -= 9 * dt; duckY += duckV * dt; if (duckY < 0) { duckY = 0; duckV = duckV < -1.4 ? -duckV * 0.35 : 0; }
      const a = -0.72 + Math.sin(t * 0.23) * 0.16;
      duck.position.set(Math.sin(a) * 1.33, wl + 0.06 + duckY + Math.sin(t * 2) * 0.025, Math.cos(a) * 1.33);
      duck.rotation.set(Math.sin(t * 1.7) * 0.06, a + 0.9 + Math.sin(t * 0.5) * 0.3, Math.sin(t * 2.3) * 0.07);
      invite -= dt;
      const w = invite < 0 && !pour ? Math.sin(t * 13) * 0.16 * BB.smooth(0, 0.3, -invite) : 0;
      if (invite < -0.9) invite = scrubs > 25 ? 2 : 9;
      dip.rotation.set(0, 0.25, tilt + w + Math.sin(t * 1.4) * 0.03); dip.water.visible = tilt < 0.6;
      drip -= dt;
      if (drip < 0) {
        drip = BB.rand(0.5, 1.1);
        const f = BB.bits.foam.length;
        if (f && Math.random() < 0.3 + f / 60) { BB.bao.spot(BB.pick(BB.bits.foam).rest, tmp); BB.bits.bubble(tmp); } else if (Math.random() < 0.25) BB.bits.bubble(new V3(BB.rand(-1.4, 1.4), wl + 0.1, 1.1), { s: BB.rand(0.07, 0.16) });
      }
    }
  };
})();
