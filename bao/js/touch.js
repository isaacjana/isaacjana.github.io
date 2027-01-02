/* =========================================================
   Bao Bao - touch.js
   What happens when you poke, pull, tickle, stroke or hug
   Bao. Every room shares this.
   ========================================================= */
(function () {
  'use strict';
  const BB = window.BB, V3 = window.THREE.Vector3;
  const S = BB.sound, W = BB.words;
  const touch = BB.touch = {};
  let voiceEnd = 0, laughs = 0;

  // Bao makes a sound and his mouth moves with it
  BB.talk = function (name, o) {
    o = o || {};
    const t = BB.clock.t, b = o.bao || BB.bao;
    if (t < voiceEnd && !o.must) return 0;
    const d = S.voice[name](o.n) || (o.len || 0.4);
    voiceEnd = t + d + 0.05;
    if (o.mood) b.feel(o.mood, Math.max(o.hold || 0, d + 0.3));
    b.lips(d, o.beats || Math.max(1, Math.round(d / 0.16)), o.size || 0.2);
    return d;
  };

  const ZONE = {
    belly(b) { b.belly.v -= 1.6; BB.talk('giggle', { mood: 'laugh' }); return 'belly'; },
    head(b) {
      S.thing.toot(); b.feel('puff', 0.5);
      BB.bits.steam(b.crown, 7, { s: 0.9 * b.size.x, v: 1.5, wide: 0.1 });
      b.squash(-1.5);
      return 'head';
    },
    eye(b, h) { b.wink[h.side < 0 ? 0 : 1] = 0.5; BB.talk('ooh', { mood: 'smile' }); return 'eye'; },
    cheek(b) { b.cheek.v += 2.2; BB.talk('hm', { mood: 'bliss' }); return 'cheek'; },
    mouth(b) { b.feel('ahh', 0.35); BB.clock.after(0.25, () => BB.talk('nom', { mood: 'chew', beats: 1, must: true })); return 'mouth'; },
    hand(b, h) { const s = h.side < 0 ? b.aL : b.aR; s.v += 15; BB.talk('hey', { mood: 'happy' }); return 'hand'; },
    foot(b, h) { const s = h.side < 0 ? b.fL : b.fR; s.v += 17; BB.talk('giggle', { mood: 'happy', n: 3 }); return 'foot'; }
  };

  touch.down = function (p, hit, bao) {
    bao = bao || BB.bao;
    p.bao = bao; p.hit = hit; p.pull = 0; p.turns = 0; p.dir = 0; p.hug = 0; p.tick = 0;
    bao.lookAt(hit.world.clone().add(new V3(0, 0, 1.5)), 0.8);
    if (hit.rest) { p.grip = bao.grab(p.id, hit.rest, hit.normal); S.thing.poke(hit.rest.y * 0.5 + 0.5); } else S.thing.poke(0.9);
    const word = ZONE[hit.zone](bao, hit);
    if (word && bao === BB.bao) W.say(word, { delay: 0.45 });
    laughs = Math.max(0, laughs - 1);
  };

  touch.move = function (p) {
    if (!p.grip || !p.grip.held || p.grip.id !== p.id) return;
    const far = Math.hypot(p.x - p.x0, p.y - p.y0);
    if (!p.pull && far < 12) return;
    const len = p.bao.pull(p.grip, BB.stage.atFacing(p.x, p.y, p.hit.world, new V3()));
    if (Math.abs(len - p.pull) > 0.09) { S.thing.stretch(len); p.pull = len; }
    p.pull = Math.max(p.pull, 0.01);
    if (len > 0.45) p.bao.feel(len > 0.8 ? 'ahh' : 'wow', 0.25);
    // shaking back and forth = tickling
    const d = Math.abs(p.dx) > Math.abs(p.dy) ? Math.sign(p.dx) : Math.sign(p.dy) * 2;
    if (Math.abs(p.dx) + Math.abs(p.dy) > 3 && d !== p.dir) {
      const t = BB.clock.t;
      if (t - p.tick < 0.35) p.turns++; else p.turns = 0;
      p.tick = t; p.dir = d;
      if (p.turns >= 3) { p.turns = 1; laughs += 2; p.bao.squash(BB.rand(-1.4, 1.4)); BB.talk('laugh', { mood: 'laugh', size: 0.28 }); if (laughs > 6) { laughs = 0; BB.bits.hearts(p.bao.crown, 5); } }
    }
  };

  touch.up = function (p) {
    const b = p.bao;
    if (p.grip && p.grip.id === p.id) {
      const len = p.grip.d.length();
      b.release(p.grip);
      if (p.pull && len > 0.3) {
        S.thing.boing(len); b.squash(-2.4 * len);
        BB.clock.after(0.16, () => BB.talk(len > 0.7 ? 'laugh' : 'giggle', { mood: 'laugh' }));
      }
    }
    p.grip = null;
  };

  // A still finger is a cuddle
  touch.hold = function (p, dt) {
    if (!p.grip || p.pull || !p.grip.held) return;
    p.hug += dt;
    if (p.hug < 0.65) return;
    p.bao.feel('bliss', 0.5);
    p.beat = (p.beat || 0) - dt;
    if (p.beat <= 0) { p.beat = 1.05; BB.talk('purr', { beats: 1, size: 0.02 }); BB.bits.hearts(p.bao.crown, 2); p.bao.squash(0.5); }
  };
})();
