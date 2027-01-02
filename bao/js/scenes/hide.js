/* Hide and seek: Bao jumps into a steamer. Wrong baskets have someone else inside. */
(function () {
  'use strict';
  const BB = window.BB, V3 = window.THREE.Vector3, P = BB.props, S = BB.sound;
  const FR = ['duck', 'cat', 'frog', 'hornbill'], SZ = 0.6;
  let pots, where, phase, hint, rounds, friend, spots;
  const tmp = new V3();

  const layout = () => (BB.stage.view.portrait
    ? [[-1.18, -0.95], [1.18, -0.95], [0, 1.05]] : [[-2.35, 0], [0, 0.35], [2.35, 0]]);

  function hideIn(i) {
    const b = BB.bao, p = pots[i];
    where = i; phase = 'hop';
    p.lift.to = 1; S.thing.lid(true);
    b.size.to = SZ;
    BB.clock.after(0.25, () => b.leap({ x: p.g.position.x, y: 0.12, z: p.g.position.z }, { h: 1.9, dur: 0.62, done() {
      BB.clock.after(0.15, () => {
        p.lift.to = 0; b.feel('bliss', 0.5); S.thing.lid(false);
        BB.clock.after(0.3, () => {
          p.g.userData.bump = 1; rounds++;
          if (rounds > 3 && rounds % 2 === 0) swap(); else { phase = 'seek'; hint = 1.4; }
        }, 'hide');
      }, 'hide');
    } }), 'hide');
  }
  // Once they know the game, two baskets slowly trade places
  function swap() {
    phase = 'swap';
    const other = BB.pick([0, 1, 2].filter(i => i !== where)), a = pots[where], c = pots[other];
    const pa = a.g.position.clone(), pc = c.g.position.clone();
    S.thing.whoosh();
    BB.clock.tween(1.5, (k, r) => {
      const arc = Math.sin(r * Math.PI) * 1.1;
      a.g.position.lerpVectors(pa, pc, k); a.g.position.z = BB.lerp(pa.z, pc.z, k) + arc;
      c.g.position.lerpVectors(pc, pa, k); c.g.position.z = BB.lerp(pc.z, pa.z, k) - arc;
      BB.bao.pos.set(a.g.position.x, 0.12, a.g.position.z);
    }, { ease: BB.ease.inOut, owner: 'hide', done: () => { phase = 'seek'; hint = 0.9; } });
  }

  function open(i) {
    const p = pots[i], b = BB.bao;
    if (i === where) {
      p.peek = false; const y0 = b.pos.y;
      phase = 'found';
      p.lift.to = 1.25; p.lift.v = 8;
      S.thing.lid(true); S.thing.twinkles(6);
      BB.talk('boo', { must: true, mood: 'laugh', beats: 1, size: 0.34, hold: 1.5 });
      BB.words.say('boo', { must: true, delay: 0.75 });
      BB.clock.tween(0.5, k => { b.pos.y = BB.lerp(y0, 0.74, k); }, { ease: BB.ease.back, owner: 'hide' });
      b.squash(4); b.armsUp = 1; b.lookAt(new V3(0, 1.4, 9), 2);
      tmp.copy(p.g.position); tmp.y = 1.7; tmp.z += 0.4;
      BB.bits.stars(tmp, 20, { v: 1.3 }); BB.bits.steam(tmp, 6, { wide: 0.5 });
      BB.clock.after(1.1, () => { BB.talk('giggle', { mood: 'laugh' }); b.armsUp = 0; b.wave(); }, 'hide');
      BB.clock.after(2.6, () => { p.lift.to = 0; S.thing.lid(false); hideIn(BB.pick([0, 1, 2].filter(x => x !== where))); BB.clock.after(0.05, () => { p.lift.to = 1; BB.clock.after(0.7, () => { p.lift.to = 0; }, 'hide'); }, 'hide'); }, 'hide');
      return;
    }
    if (p.busy) { const q = p.pal; if (q) { S.animal[q.kind](); q.hop = 1; } return; }
    p.busy = true;
    const shown = pots.map(q => q.pal && q.pal.kind);
    let kind = friend(); while (shown.includes(kind)) kind = friend();
    const g = P.keep('friend-' + kind, () => { const f = P.friend[kind](); f.userData.size = f.scale.x * 0.95; return f; });
    BB.clock.stopOwner(g);
    p.pal = { kind, g, hop: 0 };
    BB.stage.scene.add(g);
    p.lift.to = 1; p.lift.v = 6; S.thing.lid(true);
    const s0 = g.userData.size;
    const up = k => { g.position.set(p.g.position.x, 0.15 + k * 0.72, p.g.position.z + 0.1); g.scale.setScalar(s0 * (0.6 + 0.4 * k)); };
    up(0);
    BB.clock.tween(0.45, up, { ease: BB.ease.back, owner: 'hide' });
    BB.clock.after(0.25, () => { S.animal[kind](); p.pal.hop = 1; }, 'hide');
    BB.words.say(kind, { must: true, delay: 0.95 });
    BB.clock.after(2.3, () => { BB.clock.tween(0.3, k => up(1 - k), { owner: 'hide', done: () => { BB.stage.scene.remove(g); p.pal = null; p.busy = false; } }); BB.clock.after(0.12, () => { p.lift.to = 0; S.thing.lid(false); }, 'hide'); }, 'hide');
  }

  BB.scenes.hide = {
    bg: '#ef5b45',
    frame: v => (v.portrait ? { w: 4.65, h: 5.3, y: 0.95 } : { w: 7.3, h: 3.7, y: 1.05 }),
    enter() {
      rounds = BB.store.get('hides', 0); friend = BB.bag(FR);
      spots = layout();
      pots = spots.map((s, i) => { const g = P.keep('pot' + i, () => P.steamer(0.98, 0.86)); g.position.set(s[0], 0, s[1]); P.show(g, { delay: i * 0.09 }); return { g, lift: new BB.Spring(0, 170, 13), busy: false, pal: null }; });
      phase = 'hop'; where = -1;
      const b = BB.bao; b.rest('calm');
      if (BB.stage.view.portrait) b.leap({ x: 0, y: 0, z: -0.4 }, { h: 0.5 });
      BB.clock.after(0.75, () => hideIn(1), 'hide');
    },
    exit() {
      BB.clock.stopOwner('hide'); BB.store.set('hides', Math.min(20, rounds));
      const b = BB.bao; b.size.to = 1; b.armsUp = 0; b.pos.y = Math.max(0, b.pos.y);
      pots.forEach(p => { P.hide(p.g); if (p.pal) P.hide(p.pal.g); });
    },
    resize() { if (phase !== 'swap') { const s = layout(); pots.forEach((p, i) => { p.g.position.set(s[i][0], 0, s[i][1]); }); if (where >= 0 && phase !== 'hop') { BB.bao.pos.x = s[where][0]; BB.bao.pos.z = s[where][1]; } } },
    down(p) {
      let best = -1, bd = 9;
      pots.forEach((q, i) => {
        BB.stage.at(p.x, p.y, q.g.position.z + 0.5, tmp);
        const dx = Math.abs(tmp.x - q.g.position.x), dy = tmp.y - 0.65;
        if (dx < 1.15 && dy > -0.95 && dy < 1.0) { const d = dx + Math.abs(dy) * 0.5 - q.g.position.z * 0.3; if (d < bd) { bd = d; best = i; } }
      });
      if (best < 0) return false;
      if (phase === 'seek') open(best);
      else if (phase === 'found' && best === where) return false;
      else if (phase === 'found') open(best);
      else { pots[best].g.userData.bump = 1; S.thing.rattle(); }
      return true;
    },
    // Only reachable when he's out of the basket
    baoReady: () => phase === 'found',
    empty(p) { BB.stage.at(p.x, p.y, 0.5, tmp); BB.bits.stars(tmp, 4, { v: 0.5 }); S.thing.spark(); if (phase === 'seek') hint = Math.min(hint, 0.2); },
    update(dt) {
      const t = BB.clock.t;
      hint -= dt;
      if (phase === 'seek' && hint < 0) {      // a giggle and a wobble give him away
        hint = BB.rand(2.2, 3.4);
        const p = pots[where]; p.g.userData.bump = 1.4; S.thing.rattle();
        if (rounds < 3 || Math.random() < 0.6) {      // two eyes under the lid
          const b = BB.bao; b.lookAt(new V3(b.pos.x, 1, 9), 1.5);
          p.peek = true; BB.clock.tween(0.25, k => { if (phase === 'seek') b.pos.y = 0.12 + k * 0.46; }, { owner: 'hide' });
          BB.clock.after(1.1, () => { p.peek = false; if (phase === 'seek') BB.clock.tween(0.18, k => { if (phase === 'seek') b.pos.y = 0.58 - k * 0.46; }, { owner: 'hide' }); }, 'hide');
        }
        BB.clock.after(0.25, () => { if (phase === 'seek') BB.talk('giggle', { mood: 'happy', n: 3 }); }, 'hide');
      }
      pots.forEach((p, i) => {
        p.lift.step(Math.min(dt, 0.03));
        const k = Math.max(0, p.lift.x), l = p.g.lid, u = p.g.userData;
        // while peeking the lid sits on his head
        const hat = i === where && phase === 'seek' ? Math.max(0, BB.bao.pos.y - 0.12) * 1.25 : 0;
        l.position.set(-0.5 * k * k, p.g.h + k * 1.25 + hat, -0.55 * k * k); l.rotation.set(-0.35 * k, 0, 0.42 * k);
        u.bump = Math.max(0, (u.bump || 0) - dt * 2);
        p.g.rotation.z = Math.sin(t * 38) * 0.05 * u.bump;
        if (p.pal) { const q = p.pal; q.hop = Math.max(0, q.hop - dt * 1.6); q.g.rotation.z = Math.sin(t * 22) * 0.13 * q.hop; }
      });
    }
  };
})();
