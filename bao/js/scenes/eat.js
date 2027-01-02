/* Kitchen: feed Bao. He turns the colour of what he eats, until bath time. */
(function () {
  'use strict';
  const BB = window.BB, V3 = window.THREE.Vector3, P = BB.props, S = BB.sound;
  const KINDS = BB.FOODS = {
    strawberry: { color: 'red', hex: '#ff746f', bits: ['#ff4450', '#ffb0aa'] },
    orange: { color: 'orangec', hex: '#ffa03c', bits: ['#ff9a2e', '#ffd28a'] },
    lemon: { color: 'yellow', hex: '#ffdc3d', bits: ['#ffe14a', '#fff6bd'] },
    peas: { color: 'green', hex: '#93d95a', bits: ['#7ccf45', '#b9f08c'] },
    blueberry: { color: 'blue', hex: '#6aa6f8', bits: ['#4a6fd8', '#9fbcff'] },
    grapes: { color: 'purple', hex: '#b279f2', bits: ['#8f4fd0', '#d5aaff'] }
  };
  const names = Object.keys(KINDS);
  let plates, spare, queue, eating, xs, seat;
  const tmp = new V3();

  const deal = () => {
    const shown = plates.map(p => p.food && p.food.kind);
    const pool = spare.filter(k => !shown.includes(k));
    const k = pool.length ? pool[0] : BB.pick(names.filter(x => !shown.includes(x)));
    spare = spare.filter(x => x !== k).concat(k);
    return k;
  };
  function serve(pl, delay) {
    const kind = deal(), g = P.keep(kind, P.food[kind]);
    pl.food = { kind, g, pl, pos: pl.home.clone(), vel: new V3(), state: 'idle', seed: BB.rand(0, 9) };
    pl.food.pos.y += 0.9; g.position.copy(pl.food.pos);
    P.show(g, { delay, scale: 0.92 });
  }

  // After-taste: each food makes him do something different
  const TASTE = {
    strawberry(b) { BB.talk('yum', { must: true, mood: 'bliss', hold: 1.4 }); BB.bits.hearts(b.crown, 6); b.hop(0.3); },
    orange(b) { BB.talk('yay', { must: true, mood: 'happy', hold: 1.2 }); BB.bits.crumbs(b.mouth, ['#ffb03b', '#ffd28a'], 14, { up: 1.3 }); b.hop(0.5); },
    lemon(b) {
      BB.talk('yuck', { must: true, mood: 'sour', hold: 1.3, size: 0.06 });
      b.cheek.v -= 2.5; for (let i = 0; i < 9; i++) BB.clock.after(i * 0.09, () => { b.lz.v += i % 2 ? 3.2 : -3.2; b.sq.v -= 0.5; }, 'eat');
      BB.clock.after(1.35, () => BB.talk('giggle', { must: true, mood: 'laugh' }), 'eat');
    },
    peas(b) { for (let i = 0; i < 3; i++) BB.clock.after(i * 0.5, () => { BB.talk('hic', { must: true, mood: 'wow', hold: 0.25, beats: 1 }); b.hop(0.26); BB.bits.crumbs(b.mouth, '#8fdb52', 1, { s: 2, up: 1.4 }); }, 'eat'); BB.clock.after(1.6, () => BB.talk('giggle', { must: true, mood: 'happy' }), 'eat'); },
    blueberry(b) {   // swells up round and floats, then lets it all out
      S.thing.inflate(); b.feel('puff', 1.7); b.cheek.to = 0.35;
      b.puffy.to = 0.17;
      BB.clock.tween(1.1, k => { b.lift = k * 0.42; }, { owner: 'eat', ease: BB.ease.inOut });
      BB.clock.after(1.6, () => {
        b.puffy.to = 0; b.cheek.to = 0; b.feel('puff', 0.9); S.thing.deflate();
        BB.clock.tween(0.9, (k, r) => { b.lift = 0.42 * (1 - r); b.bob = Math.sin(r * 22) * 0.22 * (1 - r); }, { owner: 'eat', ease: BB.ease.line, done: () => { b.lift = 0; b.bob = 0; b.squash(-3); S.thing.pat(1); BB.talk('laugh', { must: true, mood: 'laugh' }); } });
        BB.bits.steam(b.mouth, 6, { s: 0.6 });
      }, 'eat');
    },
    grapes(b) { BB.talk('laugh', { must: true, mood: 'laugh' }); b.clap(); BB.clock.tween(1.2, (k, r) => { b.bob = Math.sin(r * 25) * 0.2 * (1 - r); }, { owner: 'eat', ease: BB.ease.line, done: () => { b.bob = 0; } }); BB.bits.stars(b.crown, 7); }
  };
  const LONG = { blueberry: 3.1, lemon: 2.2, peas: 2.2 };

  function eat(f) {
    eating = f; f.state = 'fly';
    const b = BB.bao, from = f.pos.clone(), info = KINDS[f.kind];
    b.lookAt(f.pos, 1);
    b.feel('ahh', 0.9);
    BB.clock.tween(0.42, (k, r) => {
      f.pos.lerpVectors(from, b.mouth, k); f.pos.y += Math.sin(r * Math.PI) * 0.5; f.pos.z += 0.12 * r;
    }, {
      ease: BB.ease.inOut, owner: 'eat',
      done() {
        f.state = 'mouth';
        for (let i = 0; i < 3; i++) BB.clock.after(i * 0.27, () => {
          b.feel('chew', 0.6); b.lips(0.24, 1, 0.16); S.voice.nom(i); b.cheek.v += 2.4; b.squash(-0.8);
          BB.bits.crumbs(b.mouth, info.bits, 6);
          f.g.scale.setScalar(Math.max(0.001, 0.92 * [0.66, 0.34, 0][i]));
        }, 'eat');
        BB.clock.after(0.95, () => {
          BB.clock.stopOwner(f.g); BB.stage.scene.remove(f.g);
          S.voice.gulp(); b.belly.v += 2.6; b.squash(1.4); b.feel('bliss', 0.5);
          b.tint(info.hex); BB.game.saveColor({ hex: info.hex });
          BB.words.say(info.color, { must: true, delay: 0.45 });
          const ate = BB.store.get('ate', []);
          if (!ate.includes(f.kind)) ate.push(f.kind);
          const all = ate.length >= names.length;
          BB.store.set('ate', all ? [] : ate);
          BB.clock.after(0.5, () => TASTE[f.kind](b), 'eat');
          const wait = LONG[f.kind] || 1.5;
          if (all) BB.clock.after(wait + 0.4, rainbow, 'eat');
          BB.clock.after(all ? wait + 3 : Math.min(wait, 2.4), () => { eating = null; const nx = queue.shift(); if (nx) eat(nx); }, 'eat');
          f.pl.food = null; serve(f.pl, 0.5);
        }, 'eat');
      }
    });
  }
  // All six foods tried: a rainbow bun
  function rainbow() {
    const b = BB.bao;
    b.tint('#ffffff', { rainbow: true, dur: 1.8 }); BB.game.saveColor({ hex: '#ffffff', rainbow: true });
    S.thing.twinkles(10); BB.talk('wow', { must: true, mood: 'laugh', hold: 2 });
    BB.words.say('rainbow', { must: true, delay: 0.8 });
    b.hop(0.9); BB.bits.stars(b.crown, 20, { v: 1.5 });
    BB.clock.after(0.9, () => { b.clap(); BB.bits.stars(b.crown, 16, { v: 1.3 }); }, 'eat');
  }

  const order = f => { if (!eating) eat(f); else if (!queue.includes(f) && f !== eating) { queue.push(f); f.state = 'idle'; } };

  BB.scenes.eat = {
    bg: '#f2a516',
    idle: true,
    frame: v => (v.portrait ? { w: 4.1, h: 5, y: 1 } : { w: 5, h: 4.3, y: 1.0 }),
    enter() {
      queue = []; eating = null; spare = BB.shuffle(names);
      BB.bao.rest('calm'); BB.bao.leap({ x: 0, y: 0.4, z: -0.5 }, { h: 0.7 });
      seat = P.show(P.keep('seat', () => { const g = P.steamer(1.12, 0.44); g.remove(g.lid); return g; })); seat.position.set(0, 0, -0.5);
      xs = BB.stage.view.portrait ? 1.28 : 1.55;
      plates = [-1, 0, 1].map(i => ({ home: new V3(i * xs, 0.47, 1.45 + (i ? -0.08 : 0.25)), g: P.keep('plate' + i, P.plate), food: null }));
      plates.forEach((pl, i) => { pl.g.position.set(pl.home.x, 0, pl.home.z); P.show(pl.g, { delay: 0.1 + i * 0.08 }); serve(pl, 0.3 + i * 0.12); });
      BB.bao.lookAt(plates[1].home, 2);
    },
    exit() {
      const b = BB.bao;
      BB.clock.stopOwner('eat'); b.lift = 0; b.bob = 0; b.puffy.to = 0; b.cheek.to = 0;
      P.hide(seat);
      plates.forEach(p => { P.hide(p.g); if (p.food) P.hide(p.food.g); });
      if (eating) P.hide(eating.g);
      eating = null;
    },
    pick(x, y) {
      let best = null, bd = 0.62;
      plates.forEach(p => {
        const f = p.food; if (!f || f.state === 'fly' || f.state === 'mouth') return;
        BB.stage.at(x, y, f.pos.z, tmp);
        const d = Math.hypot(tmp.x - f.pos.x, tmp.y - f.pos.y); if (d < bd) { bd = d; best = f; }
      });
      return best;
    },
    down(p) {
      const f = this.pick(p.x, p.y);
      if (!f) return false;
      p.food = f; f.state = 'drag'; f.goal = null; f.spin = 1;
      S.thing.poke(1.2); BB.words.say(f.kind, { must: !eating });
      BB.bao.lookAt(f.pos, 2);
      return true;
    },
    move(p) {
      const f = p.food; if (!f || f.state !== 'drag') return;
      if (Math.hypot(p.x - p.x0, p.y - p.y0) > 10) f.goal = BB.stage.at(p.x, p.y, 1.55, f.goal || new V3()).clone();
      BB.bao.lookAt(f.pos, 1);
    },
    up(p) {
      const f = p.food; if (!f || f.state !== 'drag') return;
      const m = BB.bao.mouth, far = Math.hypot(f.pos.x - m.x, f.pos.y - m.y);
      f.state = 'idle';
      if (!f.goal || far < 1.15) order(f); else S.thing.whoosh();
      f.goal = null;
    },
    empty(p) { if (!eating) { BB.talk('aah', { mood: 'ahh', hold: 0.6, beats: 1, size: 0.34 }); } },
    update(dt) {
      const b = BB.bao, t = BB.clock.t;
      plates.forEach(p => {
        const f = p.food; if (!f) return;
        if (f.state === 'drag') {
          if (f.goal) { f.pos.lerp(f.goal, BB.damp(20, dt)); const m = b.mouth, d = Math.hypot(f.pos.x - m.x, f.pos.y - m.y); if (!eating && d < 1.7) b.feel('ahh', 0.15); } else f.pos.y += (p.home.y + 0.14 - f.pos.y) * BB.damp(12, dt);
        } else if (f.state === 'idle') {
          const qd = queue.includes(f);
          tmp.copy(p.home); tmp.y += Math.abs(Math.sin(t * (qd ? 9 : 1.8) + f.seed)) * (qd ? 0.14 : 0.035);
          f.vel.addScaledVector(tmp.sub(f.pos), 130 * dt).multiplyScalar(Math.max(0, 1 - 12 * dt)); f.pos.addScaledVector(f.vel, dt);
        }
      });
      const all = plates.map(p => p.food).filter(Boolean); if (eating && !all.includes(eating)) all.push(eating);
      all.forEach(f => { f.g.position.copy(f.pos); f.g.rotation.y = Math.sin(t * 0.8 + f.seed) * 0.35; f.g.rotation.z = Math.sin(t * 1.3 + f.seed) * 0.06; });
    }
  };
})();
