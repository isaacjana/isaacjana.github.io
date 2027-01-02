/* Cuddle room: poke, pull and tickle Bao; throw the ball and he sends it back. */
(function () {
  'use strict';
  const BB = window.BB, T = window.THREE, V3 = T.Vector3, P = BB.props, S = BB.sound;
  const BR = 0.42;
  let ball, vel, held, fly, flyT, state, away;
  const tmp = new V3(), n = new V3();

  const hour = () => (BB.hour == null ? new Date().getHours() : BB.hour);
  BB.isNight = () => hour() >= 19 || hour() < 6;

  BB.scenes.home = {
    get bg() { return BB.isNight() ? '#1b6475' : '#2b9a80'; },
    get night() { return BB.isNight() ? 0.3 : 0; },
    idle: true,
    frame: () => ({ w: 4, h: 3.5, y: 1.1 }),
    enter() {
      const v = BB.stage.view;
      BB.bao.rest('calm');
      BB.bao.leap({ x: 0, y: 0, z: 0 }, { h: 0.5 });
      ball = P.show(P.keep('ball', P.ball)); vel = new V3(); held = null;
      ball.position.set(Math.min(1.45, v.halfW - 0.45), 2.6, 0.9);
      fly = P.show(P.keep('fly', P.butterfly), { scale: 0.85 }); flyT = 0; state = 'fly'; away = 0;
      fly.position.set(-v.halfW - 1, 2.4, 0.6);
    },
    exit() { P.hide(ball); P.hide(fly); },

    down(p) {
      BB.stage.at(p.x, p.y, ball.position.z, tmp);
      if (Math.hypot(tmp.x - ball.position.x, tmp.y - ball.position.y) < BR + 0.16) {
        held = p; p.ball = true; p.trail = []; vel.set(0, 0, 0);
        S.thing.bounce(0.5); BB.words.say('ball', { delay: 0.3 });
        BB.bao.lookAt(ball.position, 3);
        return true;
      }
      BB.stage.at(p.x, p.y, fly.position.z, tmp);
      if (tmp.distanceTo(fly.position) < 0.42) { this.shoo(); S.thing.spark(3); return true; }
      return false;
    },
    move(p) {
      if (!p.ball) return;
      BB.stage.at(p.x, p.y, 1.1, tmp);
      p.trail.push({ t: BB.clock.t, x: tmp.x, y: tmp.y });
      if (p.trail.length > 5) p.trail.shift();
      p.goal = { x: tmp.x, y: Math.max(BR, tmp.y) };
    },
    up(p) {
      if (!p.ball) return;
      held = null;
      const a = p.trail[0], b = p.trail[p.trail.length - 1];
      const far = Math.hypot(p.x - p.x0, p.y - p.y0);
      if (far < 14 || !a || a === b) {          // a tap: kick it at Bao
        vel.set((BB.bao.pos.x - ball.position.x) * 1.6, 5.2, -1.6);
      } else {
        const dt = Math.max(0.03, BB.clock.t - a.t);
        vel.set(BB.clamp((b.x - a.x) / dt, -9, 9), BB.clamp((b.y - a.y) / dt, -6, 9), -2.4);
      }
      S.thing.whoosh();
    },
    shoo() { state = 'flee'; flyT = 0; },

    update(dt) {
      const b = BB.bao, v = BB.stage.view, bp = ball.position;
      if (held) {
        if (held.goal) { const k = BB.damp(22, dt); bp.x += (held.goal.x - bp.x) * k; bp.y += (held.goal.y - bp.y) * k; bp.z += (1.1 - bp.z) * k; }
      } else {
        vel.y -= 11 * dt; bp.addScaledVector(vel, dt);
        if (bp.y < BR) { bp.y = BR; if (vel.y < -1) S.thing.bounce(-vel.y / 7); vel.y = vel.y < -0.7 ? -vel.y * 0.66 : 0; }
        const hx = Math.max(0.6, v.halfW - BR);
        if (Math.abs(bp.x) > hx) { bp.x = Math.sign(bp.x) * hx; if (Math.abs(vel.x) > 1) S.thing.bounce(0.3); vel.x *= -0.75; }
        if (bp.z < -1.6) { bp.z = -1.6; vel.z = Math.abs(vel.z) * 0.7; }
        if (bp.z > 1.5) { bp.z = 1.5; vel.z = -Math.abs(vel.z) * 0.5; }
        if (bp.y <= BR + 0.01) { vel.x *= 1 - dt * 0.9; vel.z *= 1 - dt * 1.1; }
      }
      ball.skin.rotation.z -= (held ? 0 : vel.x / BR) * dt; ball.skin.rotation.x += (held ? 0 : vel.z / BR) * dt;
      // ball meets bun
      n.set((bp.x - b.pos.x) / 1.16, (bp.y - b.pos.y - 0.82) / 1.0, (bp.z - b.pos.z) / 1.16);
      const d = n.length();
      if (d < 1 + BR * 0.86) {
        n.normalize();
        const speed = vel.length();
        bp.set(b.pos.x + n.x * 1.16 * (1 + BR * 0.87), Math.max(BR, b.pos.y + 0.82 + n.y * (1 + BR * 0.87)), b.pos.z + n.z * 1.16 * (1 + BR * 0.87));
        if (!held && (speed > 1.6)) {
          tmp.copy(n).multiplyScalar(0.98); b.poke(tmp.clone(), 1.3); b.squash(-1.4);
          S.thing.boing(0.35);
          vel.reflect(n).multiplyScalar(0.72);
          vel.y = Math.max(vel.y, 2.6); vel.z += 1.5; vel.x += n.x * 1.6 + BB.rand(-0.5, 0.5);
          if (speed > 2.6) BB.talk(Math.random() < 0.5 ? 'giggle' : 'yay', { mood: 'laugh' });
        } else if (!held) vel.addScaledVector(n, 0.8 * dt * 60 * 0.1);
      }
      if (held || vel.lengthSq() > 3) b.lookAt(bp, 0.8);

      // butterfly
      flyT += dt;
      const t = BB.clock.t;
      let flap = 22;
      if (state === 'fly') {
        tmp.set(Math.sin(t * 0.42) * Math.min(1.9, v.halfW - 0.75), 2.25 + Math.sin(t * 0.9) * 0.35 + Math.sin(t * 3.1) * 0.08, 0.7 + Math.cos(t * 0.5) * 0.5);
        fly.position.lerp(tmp, BB.damp(1.6, dt));
        if (flyT > 15 && !BB.game.touching && !b.leaping) { state = 'land'; flyT = 0; }
      } else if (state === 'land') {
        tmp.copy(b.crown); tmp.z += 0.35; tmp.y += 0.1;
        fly.position.lerp(tmp, BB.damp(flyT > 1.2 ? 9 : 2.2, dt));
        flap = flyT > 1.3 ? 3.5 : 20;
        b.lookAt(tmp.clone().add(new V3(0, 0.6, 0.6)), 0.3);
        if (flyT > 1.4 && flyT < 2.6) b.feel('wow', 0.2);
        if (flyT > 2.9) { state = 'wait'; flyT = 0; BB.talk('achoo', { must: true, mood: 'sneeze', beats: 2, size: 0.3 }); BB.clock.after(0.62, () => { b.squash(-4); b.lx.v += 3; BB.bits.steam(b.mouth, 5, { s: 0.6, v: 0.5 }); this.shoo(); BB.stage.shake = 1; }, 'home'); BB.clock.after(1.2, () => BB.talk('giggle', { mood: 'happy', must: true }), 'home'); }
      } else if (state === 'flee') {
        fly.position.x += (fly.position.x < 0 ? -1 : 1) * 2.6 * dt; fly.position.y += 2.1 * dt; flap = 34;
        if (flyT > 1.6) { state = 'fly'; flyT = 0; }
      }
      if (state === 'wait') { tmp.copy(b.crown); tmp.z += 0.35; tmp.y += 0.1; fly.position.copy(tmp); flap = 2; }
      const w = 0.35 + 0.85 * (0.5 + 0.5 * Math.sin(t * flap));
      fly.wings[0].rotation.y = -w; fly.wings[1].rotation.y = w;
      fly.rotation.set(state === 'land' && flyT > 1 || state === 'wait' ? -0.9 : -0.35, Math.sin(t * 0.7) * 0.5, Math.sin(t * 2) * 0.16);
    }
  };
})();
