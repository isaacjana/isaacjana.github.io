/* =========================================================
   Bao Bao - core.js
   Storage, small maths, springs and the game clock.
   Loads first; everything hangs off window.BB.
   ========================================================= */
(function () {
  'use strict';
  const BB = window.BB = { scenes: {} };

  // ---------- Storage (this device only) ----------
  const PREFIX = 'baobao.';
  BB.store = {
    get(key, fallback) {
      try {
        const v = localStorage.getItem(PREFIX + key);
        return v == null ? fallback : JSON.parse(v);
      } catch (e) { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch (e) { /* full or blocked */ }
    },
    remove(key) {
      try { localStorage.removeItem(PREFIX + key); } catch (e) { /* ignore */ }
    }
  };

  BB.reduced = (() => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } })();

  // ---------- Maths ----------
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  BB.clamp = clamp;
  BB.lerp = (a, b, k) => a + (b - a) * k;
  BB.rand = (a, b) => a + Math.random() * (b - a);
  BB.pick = arr => arr[Math.floor(Math.random() * arr.length)];
  BB.smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  // Frame-rate independent easing factor
  BB.damp = (rate, dt) => 1 - Math.exp(-rate * dt);
  BB.shuffle = arr => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  };
  // A bag that deals every item once before repeating any
  BB.bag = arr => {
    let left = [];
    return () => { if (!left.length) left = BB.shuffle(arr); return left.pop(); };
  };

  BB.ease = {
    out: t => 1 - Math.pow(1 - t, 3),
    in: t => t * t * t,
    inOut: t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    back: t => { const c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
    line: t => t
  };

  BB.Spring = class {
    constructor(x, k, d) { this.x = this.to = x; this.v = 0; this.k = k; this.d = d; }
    step(dt) {
      this.v += ((this.to - this.x) * this.k - this.v * this.d) * dt;
      this.x += this.v * dt;
      return this.x;
    }
    snap(x) { this.x = this.to = x; this.v = 0; }
  };

  // ---------- Clock: delays and tweens that stop with their scene ----------
  BB.clock = {
    t: 0,
    jobs: [],
    turn: [],       // the jobs being worked through right now
    after(sec, fn, owner) { const j = { at: this.t + sec, fn, owner }; this.jobs.push(j); return j; },
    // fn(k, raw) runs every frame with eased 0..1
    tween(dur, fn, o) {
      o = o || {};
      const j = { at: this.t + (o.delay || 0), dur: Math.max(0.0001, dur), step: fn, ease: o.ease || BB.ease.out, done: o.done, owner: o.owner };
      this.jobs.push(j);
      return j;
    },
    stop(job) { if (job) job.dead = true; },
    stopOwner(owner) { this.jobs.concat(this.turn).forEach(j => { if (j.owner === owner) j.dead = true; }); },
    step(dt) {
      this.t += dt;
      const now = this.t, list = this.turn = this.jobs;
      this.jobs = [];
      for (const j of list) {
        if (j.dead) continue;
        if (now < j.at) { this.jobs.push(j); continue; }
        // One broken job must never freeze the app in a child's hands
        try { this.run(j, now); } catch (e) { console.error(e); }
      }
      this.turn = [];
    },
    run(j, now) {
      if (!j.step) { j.fn(); return; }
      const raw = clamp((now - j.at) / j.dur, 0, 1);
      j.step(j.ease(raw), raw);
      if (raw < 1) this.jobs.push(j);
      else if (j.done) j.done();
    }
  };
})();
