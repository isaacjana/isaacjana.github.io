/* Choir: five buns, five notes. Hold one to make it sing, drag up to stretch it higher. */
(function () {
  'use strict';
  const BB = window.BB, V3 = window.THREE.Vector3, P = BB.props, S = BB.sound;
  const NOTES = [60, 62, 64, 67, 69, 72, 74, 76, 79, 81];
  const VOW = ['o', 'a', 'e', 'a', 'i'], HEX = ['#ff746f', '#ffdc3d', '#93d95a', '#6aa6f8'];
  // [note, beats] - all playable by five pentatonic buns
  const TUNES = [
    { beat: 0.42, notes: [[64, 1], [62, 1], [60, 1], [62, 1], [64, 1], [64, 1], [64, 2], [62, 1], [62, 1], [62, 2], [64, 1], [67, 1], [67, 2], [64, 1], [62, 1], [60, 1], [62, 1], [64, 1], [64, 1], [64, 1], [64, 1], [62, 1], [62, 1], [64, 1], [62, 1], [60, 3]] },
    { beat: 0.62, notes: [[64, 1], [64, 0.5], [67, 0.5], [69, 0.5], [72, 0.5], [72, 0.5], [69, 0.5], [67, 1], [67, 0.5], [69, 0.5], [67, 2], [64, 1], [64, 0.5], [67, 0.5], [69, 0.5], [72, 0.5], [72, 0.5], [69, 0.5], [67, 1], [67, 0.5], [69, 0.5], [67, 2], [67, 1], [67, 1], [67, 1], [64, 0.5], [67, 0.5], [69, 1], [69, 1], [67, 2], [64, 1], [62, 0.5], [64, 0.5], [67, 1], [64, 0.5], [62, 0.5], [60, 1], [60, 0.5], [62, 0.5], [60, 2]] }
  ];
  let team, risers, tune, tuneNo = 0, quiet, beat;
  const minis = [];
  const tmp = new V3();

  const riser = i => P.keep('riser' + i, () => { const g = P.steamer(1.06, 0.72); g.remove(g.lid); return g; });
  function crew() {
    while (minis.length < 4) { const m = new BB.Bao({ lite: true }); m.tint(HEX[minis.length], { now: true }); m.rest('smile'); m.seed = minis.length * 2.3; minis.push(m); }
    return [BB.bao].concat(minis);
  }
  const spots = () => (BB.stage.view.portrait
    ? [[-1.12, 0.6, -0.75, 0.84], [1.12, 0.6, -0.75, 0.74], [-1.5, 0, 1.05, 0.6], [0, 0, 1.25, 0.54], [1.5, 0, 1.05, 0.48]]
    : [[-2.95, 0, 0, 0.8], [-1.16, 0, 0.3, 0.7], [0.42, 0, 0.42, 0.62], [1.84, 0, 0.3, 0.54], [3.08, 0, 0, 0.47]]);

  function voiceOn(m, step) {
    if (m.voice) return;
    m.step = step || 0;
    m.voice = S.singer(S.midi(NOTES[m.idx + m.step]), VOW[m.idx], 0.23);
    m.b.rest('sing'); m.on = true; m.b.squash(1.6); m.b.armsUp = 0.5;
    tmp.copy(m.b.crown); tmp.y += 0.1; BB.bits.stars(tmp, 3, { v: 0.5, c: [m.b === BB.bao ? '#ffffff' : HEX[m.idx - 1], '#ffffff'] });
  }
  function voiceStep(m, step) {
    step = BB.clamp(Math.round(step), 0, NOTES.length - 1 - m.idx);
    if (step === m.step) return;
    m.step = step; if (m.voice) m.voice.pitch(S.midi(NOTES[m.idx + step]));
    m.b.squash(0.8);
  }
  function voiceOff(m) { if (m.voice) m.voice.stop(); m.voice = null; m.on = false; m.b.reach = 0; m.b.level = null; m.b.rest('smile'); m.b.armsUp = 0; }

  function play() {
    stop();
    const T = TUNES[tuneNo++ % TUNES.length], me = tune = { jobs: [] };
    let at = 0.1;
    T.notes.forEach(([n, b]) => {
      // the nearest bun below takes the note, stretching if it must
      const k = NOTES.indexOf(n), i = Math.min(4, k), m = team[i], d = b * T.beat;
      BB.clock.after(at, () => { if (tune !== me) return; voiceOn(m, k - i); }, 'tune');
      BB.clock.after(at + d * 0.86, () => { if (tune === me) voiceOff(m); }, 'tune');
      at += d;
    });
    for (let t = 0.1, i = 0; t < at; t += T.beat, i++) BB.clock.after(t, () => { if (tune === me) { S.thing.drum(i % 4 === 0 ? 0 : 2); team.forEach(m => { if (!m.on) m.b.squash(-0.55); }); } }, 'tune');
    BB.clock.after(at + 0.4, () => { if (tune !== me) return; tune = null; quiet = 0; team.forEach(m => m.b.hop(0.3)); BB.talk('yay', { mood: 'happy' }); team.forEach(m => m.b.clap()); }, 'tune');
  }
  function stop() { BB.clock.stopOwner('tune'); if (tune) { tune = null; team.forEach(voiceOff); } }

  BB.scenes.sing = {
    bg: '#8250d6',
    frame: v => (v.portrait ? { w: 4.9, h: 5.2, y: 1.15 } : { w: 8.5, h: 3.5, y: 1.05 }),
    enter() {
      tune = null; quiet = 2; beat = 0;
      const sp = spots();
      team = crew().map((b, idx) => ({ b, idx, on: false, voice: null, step: 0 }));
      risers = BB.stage.view.portrait ? sp.slice(0, 2).map((s, i) => { const g = riser(i); g.position.set(s[0], 0, s[2]); P.show(g, { delay: 0.05 * i }); return g; }) : [];
      team.forEach((m, i) => {
        const [x, y, z, k] = sp[i];
        m.b.size.to = k;
        if (i) { m.b.pos.set(x + (x < 0 ? -5 : 5), 0, z); m.b.size.snap(k); BB.stage.scene.add(m.b.group); m.b.rest('smile'); }
        BB.clock.after(0.12 * i, () => m.b.leap({ x, y, z }, { h: i ? 1.1 : 0.7, dur: 0.55 }), 'sing');
      });
    },
    exit() {
      stop(); BB.clock.stopOwner('sing');
      team.forEach((m, i) => {
        voiceOff(m);
        if (!i) { m.b.size.to = 1; m.b.rest('calm'); return; }
        const b = m.b; b.leap({ x: b.pos.x + (b.pos.x < 0 ? -6 : 6), y: 0, z: b.pos.z }, { h: 1, dur: 0.5, quiet: true, done: () => { if (BB.game.id !== 'sing') BB.stage.scene.remove(b.group); } });
      });
      risers.forEach(r => P.hide(r));
    },
    resize() { const sp = spots(); if (!!risers.length !== BB.stage.view.portrait) { risers.forEach(r => P.hide(r)); risers = BB.stage.view.portrait ? sp.slice(0, 2).map((s, i) => { const g = riser(i); g.position.set(s[0], 0, s[2]); return P.show(g); }) : []; } team.forEach((m, i) => { m.b.size.to = sp[i][3]; m.b.leap({ x: sp[i][0], y: sp[i][1], z: sp[i][2] }, { h: 0.3, quiet: true }); }); },
    find(x, y) {
      let best = null, bd = 1.25;
      team.forEach(m => {
        const s = m.b.size.x; BB.stage.at(x, y, m.b.pos.z + 0.5 * s, tmp);
        const d = Math.hypot((tmp.x - m.b.pos.x) / (1.18 * s), (tmp.y - m.b.pos.y - 0.9 * s) / (1.15 * s)); if (d < bd) { bd = d; best = m; }
      });
      return best;
    },
    down(p) {
      const m = this.find(p.x, p.y);
      quiet = 0;
      if (!m) return false;
      stop();
      if (m.voice) return true;
      p.singer = m; voiceOn(m, 0);
      m.b.lookAt(new V3(m.b.pos.x, 1.4, 9), 2);
      return true;
    },
    move(p) {
      const m = p.singer; if (!m) return;
      const up = (p.y0 - p.y) / Math.max(90, Math.min(BB.stage.h, 700) * 0.42);
      voiceStep(m, BB.clamp(up, 0, 1) * 5);
      p.up = BB.clamp(up, -0.35, 1);
      // slide sideways onto a neighbour: the tune passes along
      const o = this.find(p.x, p.y0);
      if (o && o !== m && !o.voice && Math.abs(p.x - p.x0) > 30) { voiceOff(m); p.singer = o; p.x0 = p.x; p.y0 = p.y; p.up = 0; voiceOn(o, 0); }
    },
    up(p) { if (p.singer) { voiceOff(p.singer); p.singer.b.squash(-1.6); p.singer = null; } },
    empty(p) { S.thing.drum(0); team.forEach(m => m.b.squash(-1.6)); if (!tune) BB.clock.after(0.25, () => { if (!tune && BB.game.id === 'sing') play(); }, 'sing'); },
    update(dt) {
      const t = BB.clock.t;
      const pts = BB.game.pointers;
      if (!tune && !team.some(m => m.on)) { quiet += dt; if (quiet > 7) { quiet = -14; play(); } }
      team.forEach(m => {
        if (m.b !== BB.bao) m.b.update(dt);
        if (m.on) {
          let up = m.step / 5; pts.forEach(p => { if (p.singer === m && p.up != null) up = p.up; });
          m.b.reach = up * 0.5; m.b.level = 0.55 + 0.16 * Math.sin(t * 11 + m.idx) + up * 0.25;
          m.b.bob = Math.sin(t * 5 + m.idx) * 0.045;
        } else m.b.bob = Math.sin(t * (tune ? 5 : 1.5) + m.idx * 0.6) * (tune ? 0.06 : 0.02);
      });
    }
  };
})();
