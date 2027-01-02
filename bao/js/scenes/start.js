/* The closed steamer. First tap: two eyes peek out. Second tap: BOO! */
(function () {
  'use strict';
  const BB = window.BB, V3 = window.THREE.Vector3, P = BB.props;
  let pot, lift, taps, next, ready, peek;
  BB.scenes.start = {
    bg: '#2b9a80',
    frame: () => ({ w: 3.9, h: 4.3, y: 1.35 }),
    enter() {
      taps = 0; next = 1.2; ready = true;
      pot = P.steamer(1.45, 1.35);
      BB.stage.scene.add(pot);
      lift = new BB.Spring(0, 150, 11); peek = new BB.Spring(0.02, 150, 13);
      const b = BB.bao;
      b.pos.set(0, 0.02, 0); b.size.snap(0.94); b.lively = false; b.rest('calm');
    },
    exit() { P.hide(pot); BB.bao.lively = true; BB.bao.size.to = 1; },
    // Browsers allow sound only once a finger lifts, so the lid answers on release (or a long press)
    down(p) { p.open = BB.clock.after(0.4, () => { p.open = null; this.tap(); }, 'start'); return true; },
    up(p) { if (p.open) { BB.clock.stop(p.open); p.open = null; BB.clock.after(0.05, () => this.tap(), 'start'); } },
    tap() {
      if (!ready) return;
      const b = BB.bao;
      if (taps++ === 0) {
        BB.sound.thing.lid(true); lift.to = 1.02; peek.to = 0.84; b.lookAt(new V3(0, 1, 9), 3); b.feel('wow', 2.6);   // the lid rides up on his head
        BB.clock.after(0.12, () => BB.talk('hm', { must: true }), 'start');
        BB.clock.after(3.2, () => { if (taps === 1) { lift.to = 0; peek.to = 0.02; taps = 0; BB.sound.thing.lid(false); } }, 'start');
      } else {
        ready = false;
        BB.sound.thing.lid(true); BB.sound.thing.twinkles(6);
        lift.to = 2.6; lift.v = 9;
        BB.talk('boo', { must: true, mood: 'laugh', beats: 1, size: 0.34, hold: 1.4 });
        BB.bits.steam(new V3(0, 1.6, 0.4), 16, { wide: 1, s: 1.7, v: 1.5 });
        BB.bits.stars(new V3(0, 1.9, 0.5), 18, { v: 1.5 });
        b.leap({ x: 0, y: 0, z: 1.1 }, { h: 0.95, dur: 0.72, facing: true, done: () => BB.game.go('home', null, true) });
        BB.clock.after(0.3, () => P.hide(pot), 'start');
      }
    },
    update(dt) {
      lift.step(Math.min(dt, 0.03)); peek.step(Math.min(dt, 0.03));
      if (ready) BB.bao.pos.y = Math.max(0, peek.x);
      const l = pot.lid, k = lift.x, shake = lift.to ? 0 : Math.max(0, 1 - Math.abs(next - 0.22) / 0.22);
      const off = Math.max(0, k - 1.1);
      l.position.set(Math.sin(BB.clock.t * 60) * 0.02 * shake, pot.h + k + shake * 0.05, -off * 0.5);
      l.rotation.set(-off * 0.4, 0, (lift.to === 1.02 ? Math.sin(BB.clock.t * 2.2) * 0.05 : 0) + Math.sin(BB.clock.t * 50) * 0.035 * shake + off * 0.3);
      next -= dt;
      if (next < 0) { next = BB.rand(1.5, 2.4); if (!lift.to) { BB.bits.steam(new V3(BB.rand(-1, 1), 1.55, 1.1), 3, { wide: 0.2 }); BB.sound.thing.rattle(); } }
    }
  };
})();
