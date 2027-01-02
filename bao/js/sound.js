/* =========================================================
   Bao Bao - sound.js
   Every sound is made here with Web Audio: no audio files.
   The main trick is a small formant voice, so Bao can giggle,
   hum, yawn and sing real vowels.
   ========================================================= */
(function () {
  'use strict';
  const BB = window.BB;
  const AC = window.AudioContext || window.webkitAudioContext;

  let ctx = null, master = null, fx = null, vox = null, mus = null, noise = null;
  let muted = false, volume = 0.8, live = 0;
  const MAX = 36;

  // First three vocal-tract resonances of a very small singer
  const VOWEL = {
    a: [980, 1560, 3100, 1, 0.55, 0.18],
    e: [620, 2350, 3200, 1, 0.45, 0.2],
    i: [400, 2900, 3600, 1, 0.35, 0.2],
    o: [600, 1020, 2900, 1, 0.5, 0.08],
    u: [420, 880, 2700, 1, 0.35, 0.05],
    m: [300, 1150, 2500, 0.7, 0.08, 0.02]
  };
  const midi = n => 440 * Math.pow(2, (n - 69) / 12);

  function setup(c) {
    ctx = c;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 20; comp.ratio.value = 5;
    comp.attack.value = 0.004; comp.release.value = 0.18;
    master = ctx.createGain();
    master.gain.value = muted ? 0 : volume;
    fx = ctx.createGain(); fx.gain.value = 1.25;
    vox = ctx.createGain(); vox.gain.value = 1.45;
    mus = ctx.createGain(); mus.gain.value = 1.1;
    fx.connect(comp); vox.connect(comp); mus.connect(comp);
    comp.connect(master); master.connect(ctx.destination);
    const len = ctx.sampleRate * 2;
    noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  // Call from any touch: browsers only start sound after one
  function unlock() {
    if (!ctx) { if (!AC) return; try { setup(new AC()); } catch (e) { return; } }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  }
  const ok = () => ctx && live < MAX && (ctx.state === 'running' || S.offline);
  const begin = at => ctx.currentTime + 0.004 + (at || 0);

  function track(node, end) {
    live++;
    node.onended = () => { live--; };
    node.stop(end);
  }
  function env(g, t, a, d, r, peak) {
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.setValueAtTime(peak, t + Math.max(a, d - r));
    g.gain.exponentialRampToValueAtTime(0.0006, t + d);
    g.gain.linearRampToValueAtTime(0, t + d + 0.01);
  }
  function glide(param, t, d, pts) {
    pts = Array.isArray(pts) ? pts : [pts];
    param.setValueAtTime(pts[0], t);
    for (let i = 1; i < pts.length; i++) param.linearRampToValueAtTime(pts[i], t + d * i / (pts.length - 1));
  }

  // A plain soft tone
  function tone(f, d, o) {
    if (!ok()) return;
    o = o || {};
    const t = begin(o.at), osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = o.type || 'sine';
    glide(osc.frequency, t, o.glide || d, f);
    if (o.decay) {
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(o.vol || 0.2, t + (o.a || 0.005));
      g.gain.exponentialRampToValueAtTime(0.0005, t + d);
    } else env(g, t, o.a || 0.01, d, o.r || d * 0.6, o.vol || 0.2);
    osc.connect(g); g.connect(o.bus || fx);
    osc.start(t); track(osc, t + d + 0.03);
  }

  // Filtered noise: breath, water, crumbs, steam
  function hiss(d, o) {
    if (!ok()) return;
    o = o || {};
    const t = begin(o.at), s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; s.loop = true;
    f.type = o.type || 'bandpass';
    f.Q.value = o.q == null ? 1 : o.q;
    glide(f.frequency, t, d, o.f || 1200);
    env(g, t, o.a || 0.008, d, o.r || d * 0.7, o.vol || 0.15);
    s.connect(f); f.connect(g); g.connect(o.bus || fx);
    s.start(t, Math.random() * 1.5); track(s, t + d + 0.03);
  }

  // The vocal tract: returns { input, set(vowel, when, glide) }
  function tract(out) {
    const input = ctx.createGain(), fs = [], gs = [];
    for (let i = 0; i < 3; i++) {
      const f = ctx.createBiquadFilter(), g = ctx.createGain();
      f.type = 'bandpass'; f.Q.value = [5, 8, 10][i];
      input.connect(f); f.connect(g); g.connect(out);
      fs.push(f); gs.push(g);
    }
    const body = ctx.createBiquadFilter(), bg = ctx.createGain();
    body.type = 'lowpass'; body.frequency.value = 620; bg.gain.value = 0.22;
    input.connect(body); body.connect(bg); bg.connect(out);
    return {
      input,
      set(v, t, gl) {
        const V = VOWEL[v] || VOWEL.a;
        for (let i = 0; i < 3; i++) {
          if (gl) {
            fs[i].frequency.linearRampToValueAtTime(V[i], t + gl);
            gs[i].gain.linearRampToValueAtTime(V[i + 3] * 1.6, t + gl);
          } else {
            fs[i].frequency.setValueAtTime(V[i], t);
            gs[i].gain.setValueAtTime(V[i + 3] * 1.6, t);
          }
        }
      }
    };
  }

  // One sung or spoken syllable. f: pitch (or list of pitches), v: vowels to pass through
  function say(f, d, v, o) {
    if (!ok()) return 0;
    o = o || {};
    const t = begin(o.at), osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = 'sawtooth';
    glide(osc.frequency, t, d, f);
    if (o.vib) {
      const l = ctx.createOscillator(), lg = ctx.createGain();
      l.frequency.value = 5.4; lg.gain.value = o.vib;
      l.connect(lg); lg.connect(osc.frequency); l.start(t); l.stop(t + d + 0.03);
    }
    const tr = tract(g), vs = v.split('');
    tr.set(vs[0], t);
    for (let i = 1; i < vs.length; i++) tr.set(vs[i], t + d * (i - 1) / (vs.length - 1), d / (vs.length - 1));
    osc.connect(tr.input);
    if (o.breath) {
      const s = ctx.createBufferSource(), ng = ctx.createGain();
      s.buffer = noise; s.loop = true; ng.gain.value = o.breath;
      s.connect(ng); ng.connect(tr.input); s.start(t, Math.random()); s.stop(t + d + 0.03);
    }
    env(g, t, o.a || 0.02, d, o.r || Math.min(0.12, d * 0.5), (o.vol || 0.3));
    g.connect(o.bus || vox);
    osc.start(t); track(osc, t + d + 0.03);
    return (o.at || 0) + d;
  }

  const bell = (n, d, o) => {
    o = o || {};
    const v = o.vol || 0.14, bus = o.bus || fx;
    tone(midi(n), d, { vol: v, decay: 1, at: o.at, bus });
    tone(midi(n) * 2.01, d * 0.6, { vol: v * 0.3, decay: 1, at: o.at, bus });
    tone(midi(n) * 4.1, d * 0.25, { vol: v * 0.14, decay: 1, at: o.at, bus });
  };
  const PENTA = [60, 62, 64, 67, 69, 72, 74, 76, 79, 81];
  const R = BB.rand;

  // ---------- Bao's voice. Each returns how long it lasts ----------
  const voice = {
    giggle(n) {
      n = n || 4 + Math.floor(Math.random() * 3);
      const base = R(500, 580);
      let t = 0;
      for (let i = 0; i < n; i++) {
        const f = base * (1 - i * 0.035) * R(0.97, 1.05);
        say([f * 1.12, f * 0.86], 0.1, i % 2 ? 'a' : 'e', { at: t, vol: 0.42, breath: 0.25, r: 0.06 });
        t += 0.135;
      }
      return t;
    },
    laugh() {
      let t = 0;
      for (let i = 0; i < 8; i++) {
        const f = 600 * (1 + 0.08 * Math.sin(i * 1.3)) * R(0.97, 1.04);
        say([f * 1.2, f * 0.82], 0.11, 'a', { at: t, vol: 0.55, breath: 0.3, r: 0.07 });
        t += 0.128;
      }
      return t;
    },
    ooh() { return say([380, 520, 470], 0.42, 'u', { vol: 0.34, breath: 0.08 }); },
    wow() { return say([360, 620, 420], 0.55, 'uau', { vol: 0.62 }); },
    hm() { return say([430, 400, 560], 0.34, 'mm', { vol: 0.5 }); },
    hey() { return say([430, 610, 540], 0.36, 'ei', { vol: 0.34, breath: 0.1 }); },
    boo() { tone([150, 90], 0.07, { vol: 0.25 }); return say([520, 640, 380], 0.55, 'muu', { vol: 0.42, breath: 0.06 }); },
    aah(at) { return say([420, 470, 400], 0.5, 'aa', { vol: 0.42, breath: 0.12, at }); },
    nom(i) {
      hiss(0.07, { f: 2600, q: 0.7, vol: 0.13 });
      return say([360 + (i || 0) * 30, 430, 330], 0.2, 'mam', { vol: 0.5 });
    },
    yum() { return say([420, 590, 480, 410], 0.55, 'iamm', { vol: 0.36 }); },
    yuck() { return say([520, 700, 430, 560, 380], 0.6, 'eieu', { vol: 0.3, vib: 30 }); },
    gulp() { tone([260, 560, 180], 0.16, { vol: 0.3 }); return 0.2; },
    burp() { return say([150, 118, 132, 88], 0.34, 'oao', { vol: 0.42, breath: 0.35 }); },
    hic() { return say([520, 980], 0.09, 'i', { vol: 0.9, breath: 0.2 }); },
    yawn() { return say([330, 480, 440, 260], 1.25, 'aaom', { vol: 0.4, breath: 0.28, a: 0.25, r: 0.5 }); },
    achoo() {
      say([360, 480, 620], 0.55, 'aa', { vol: 0.26, breath: 0.4 });
      hiss(0.28, { at: 0.62, f: [3800, 1400], q: 0.6, vol: 0.34 });
      return say([640, 360], 0.24, 'iu', { at: 0.62, vol: 0.4, breath: 0.6 });
    },
    purr() { return say([300, 330, 300], 0.9, 'mm', { vol: 0.42, vib: 12, a: 0.15, r: 0.35 }); },
    sigh() { return say([440, 300], 0.7, 'am', { vol: 0.22, breath: 0.4, a: 0.08, r: 0.4 }); },
    brr() { return say([380, 440, 380, 430, 360], 0.55, 'eueue', { vol: 0.28, vib: 60 }); },
    yay() { return say([440, 700, 640], 0.5, 'iei', { vol: 0.36 }); }
  };

  // ---------- Things ----------
  const thing = {
    pop() { tone([520, 1300], 0.07, { vol: 0.34, r: 0.05 }); hiss(0.03, { f: 3000, vol: 0.14 }); },
    poke(k) { tone([190 + 90 * (k || 0), 120], 0.11, { vol: 0.34 }); },
    boing(len) {
      const f = 210 - BB.clamp(len || 0.4, 0, 1) * 90;
      tone([f, f * 2.1, f * 1.3, f * 1.8, f * 1.4, f * 1.6, f * 1.5], 0.55, { vol: 0.42, type: 'triangle', decay: 1 });
    },
    stretch(k) { tone([170 + k * 260, 180 + k * 270], 0.07, { vol: 0.07, type: 'triangle' }); },
    pat(v) { tone([150, 70], 0.1, { vol: 0.3 * (v || 1) }); hiss(0.05, { f: 700, vol: 0.07 * (v || 1) }); },
    toot() { hiss(0.5, { type: 'highpass', f: [2400, 5200], q: 0.5, vol: 0.09 }); tone([880, 1180, 1150], 0.42, { vol: 0.07 }); tone([1108, 1480, 1440], 0.42, { vol: 0.05 }); },
    splash(v) { v = v || 1; hiss(0.4, { f: [900, 2600], q: 0.5, vol: 0.2 * v }); tone([300, 700], 0.1, { vol: 0.12 * v, at: 0.03 }); tone([500, 980], 0.08, { vol: 0.09 * v, at: 0.11 }); },
    drip() { tone([700, 1500], 0.06, { vol: 0.22 }); },
    scrub() { hiss(0.1, { f: R(1800, 3000), q: 1.1, vol: 0.34 }); },
    pour() { hiss(1.15, { f: [1400, 2200, 1000], q: 0.5, vol: 0.2, a: 0.1, r: 0.5 }); for (let i = 0; i < 7; i++) tone([R(400, 800), R(900, 1500)], 0.07, { vol: 0.06, at: 0.1 + i * 0.13 }); },
    squeak() { tone([900, 1500, 1100], 0.13, { vol: 0.13, type: 'triangle' }); tone([1000, 1700, 1000], 0.13, { vol: 0.12, type: 'triangle', at: 0.17 }); },
    lid(open) { for (let i = 0; i < 2; i++) { hiss(0.04, { f: 1500 + i * 500, q: 3, vol: 0.3, at: i * 0.06 }); tone([open ? 420 : 300, 210], 0.06, { vol: 0.22, type: 'triangle', at: i * 0.06 }); } },
    rattle() { for (let i = 0; i < 4; i++) { hiss(0.03, { f: 1700, q: 4, vol: 0.16, at: i * 0.075 }); tone(R(260, 340), 0.04, { vol: 0.1, type: 'triangle', at: i * 0.075 }); } },
    bounce(v) { tone([240, 120], 0.13, { vol: 0.28 * BB.clamp(v, 0.15, 1), type: 'triangle' }); },
    spark(i) { bell(PENTA[(i == null ? Math.floor(Math.random() * 5) : i) % 5] + 24, 0.6, { vol: 0.16 }); },
    twinkles(n) { for (let i = 0; i < (n || 5); i++) bell(PENTA[i % 10] + 24, 0.7, { at: i * 0.075, vol: 0.08 }); },
    whoosh() { hiss(0.34, { f: [500, 1900, 700], q: 0.8, vol: 0.24, a: 0.1 }); },
    inflate() { tone([160, 520], 0.9, { vol: 0.16, type: 'triangle', r: 0.1 }); hiss(0.9, { f: [500, 1800], q: 1, vol: 0.06 }); },
    deflate() { say([700, 520, 600, 420, 480, 240], 0.9, 'uouou', { vol: 0.24, breath: 0.5, vib: 50 }); },
    drum(i) {
      if (i === 0) tone([150, 52], 0.26, { vol: 0.5 });
      else if (i === 1) { hiss(0.13, { type: 'highpass', f: 1800, vol: 0.14 }); tone([240, 180], 0.08, { vol: 0.16 }); } else hiss(0.05, { type: 'highpass', f: 6500, vol: 0.09 });
    },
    bell
  };

  // ---------- Friends from Hide and Seek ----------
  const animal = {
    duck() { [0, 0.2].forEach(at => say([420, 330], 0.15, 'ae', { at, vol: 0.34, breath: 0.5, vib: 40 })); },
    cat() { say([520, 760, 640, 420], 0.6, 'miau', { vol: 0.34, vib: 10 }); },
    frog() { [0, 0.24].forEach(at => { for (let i = 0; i < 5; i++) tone([170 + i * 8, 120], 0.03, { type: 'square', vol: 0.16, at: at + i * 0.028 }); }); },
    hornbill() { [0, 0.2, 0.46].forEach((at, i) => say([330 + i * 60, 260 + i * 50], 0.15, 'ao', { at, vol: 0.4, breath: 0.35 })); }
  };

  // ---------- A held singing voice (the choir) ----------
  function singer(f, vowel, vol) {
    if (!ok()) return null;
    const t = begin(), osc = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), l = ctx.createOscillator(), lg = ctx.createGain(), g2 = ctx.createGain();
    osc.type = 'sawtooth'; o2.type = 'triangle';
    osc.frequency.setValueAtTime(f * 0.94, t); osc.frequency.exponentialRampToValueAtTime(f, t + 0.07);
    o2.frequency.setValueAtTime(f * 0.94, t); o2.frequency.exponentialRampToValueAtTime(f, t + 0.07);
    l.frequency.value = R(4.9, 5.7); lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * 0.011, t + 0.5);
    l.connect(lg); lg.connect(osc.frequency); lg.connect(o2.frequency);
    const tr = tract(g);
    tr.set(vowel, t);
    osc.connect(tr.input); g2.gain.value = 0.3; o2.connect(g2); g2.connect(g);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol || 0.24, t + 0.05);
    g.connect(vox);
    [osc, o2, l].forEach(n => n.start(t));
    live++;
    let gone = false;
    return {
      pitch(nf) {
        const n = ctx.currentTime;
        [osc, o2].forEach(x => x.frequency.setTargetAtTime(nf, n, 0.035));
      },
      vowel(v) {
        const n = ctx.currentTime;
        tr.set(v, n + 0.05);
      },
      stop() {
        if (gone) return;
        gone = true; live--;
        const n = ctx.currentTime;
        g.gain.cancelScheduledValues(n); g.gain.setTargetAtTime(0, n, 0.06);
        [osc, o2, l].forEach(x => x.stop(n + 0.5));
      }
    };
  }

  // ---------- Bedtime sounds ----------
  // Brahms' Lullaby as a music box: [midi note, beats]
  const LULLABY = [
    [64, 0.5], [64, 0.5], [67, 1.5], [64, 0.5], [64, 1], [67, 2], [64, 0.5], [67, 0.5], [72, 1], [71, 1.5], [69, 0.5], [69, 1], [67, 1], [62, 0.5], [64, 0.5],
    [65, 1], [62, 1], [62, 0.5], [64, 0.5], [65, 2], [62, 0.5], [65, 0.5], [71, 0.5], [69, 0.5], [67, 1], [71, 1], [72, 2], [60, 0.5], [60, 0.5],
    [72, 2], [69, 0.5], [65, 0.5], [67, 2], [64, 0.5], [60, 0.5], [65, 1], [67, 1], [69, 1], [67, 2], [60, 0.5], [60, 0.5],
    [72, 2], [69, 0.5], [65, 0.5], [67, 2], [64, 0.5], [60, 0.5], [65, 1], [64, 1], [62, 1], [60, 2], [0, 4]
  ];
  const BASS = [48, 48, 48, 43, 43, 43, 43, 48, 41, 48, 43, 48, 41, 48, 43, 48];

  const bedtime = {
    kind: null, timer: 0, nodes: null,
    start(kind) {
      this.stop();
      if (!ctx || kind === 'none') return;
      this.kind = kind;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, ctx.currentTime);
      g.gain.linearRampToValueAtTime(1, ctx.currentTime + 2);
      g.connect(mus);
      this.nodes = { g, src: [] };
      if (kind === 'lullaby') this.tune(g); else this.wash(g, kind);
    },
    tune(g) {
      const beat = 0.68;
      let at = ctx.currentTime + 0.4, i = 0, bar = 0, barAt = at + beat;
      const fill = () => {
        while (at < ctx.currentTime + 1.4) {
          const [n, b] = LULLABY[i];
          if (n) bell(n + 12, 2.2, { at: at - ctx.currentTime, vol: 0.13, bus: g });
          at += b * beat;
          if (++i >= LULLABY.length) { i = 0; bar = 0; barAt = at + beat; }
        }
        while (bar < BASS.length && barAt < ctx.currentTime + 1.4) {
          const d = barAt - ctx.currentTime, n = BASS[bar];
          if (d > 0) {
            tone(midi(n + 12), 2.4, { at: d, vol: 0.1, decay: 1, bus: g });
            tone(midi(n + 19), 1.6, { at: d + beat, vol: 0.05, decay: 1, bus: g });
            tone(midi(n + 24), 1.6, { at: d + beat * 2, vol: 0.05, decay: 1, bus: g });
          }
          barAt += beat * 3; bar++;
        }
      };
      fill();
      this.timer = setInterval(fill, 400);
    },
    wash(g, kind) {
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), ng = ctx.createGain();
      // brown-ish noise is much gentler than white
      const len = ctx.sampleRate * 6, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) { last = (last + 0.03 * (Math.random() * 2 - 1)) / 1.03; d[i] = last * 4; }
      const fade = Math.floor(ctx.sampleRate * 0.5);
      for (let i = 0; i < fade; i++) { const k = i / fade; d[i] = d[i] * k + d[len - fade + i] * (1 - k); }
      s.buffer = buf; s.loop = true; s.loopEnd = 5.5;
      f.type = 'lowpass'; f.frequency.value = kind === 'rain' ? 2600 : 900;
      ng.gain.value = kind === 'rain' ? 0.5 : 0.7;
      s.connect(f); f.connect(ng); ng.connect(g); s.start();
      this.nodes.src.push(s);
      if (kind === 'hush') { // slow "shhh... shhh..." swell, like a grown-up rocking
        const l = ctx.createOscillator(), lg = ctx.createGain();
        l.frequency.value = 0.42; lg.gain.value = 0.3; l.connect(lg); lg.connect(ng.gain); l.start();
        this.nodes.src.push(l);
      } else {
        this.timer = setInterval(() => { if (ctx) for (let i = 0; i < 3; i++) tone([R(900, 1800), R(1800, 3200)], 0.04, { vol: R(0.008, 0.025), at: R(0, 0.4), bus: g }); }, 420);
      }
    },
    stop(slow) {
      clearInterval(this.timer);
      const n = this.nodes;
      this.nodes = null; this.kind = null;
      if (!n || !ctx) return;
      const t = ctx.currentTime, len = slow || 0.6;
      n.g.gain.cancelScheduledValues(t);
      n.g.gain.setValueAtTime(n.g.gain.value, t);
      n.g.gain.linearRampToValueAtTime(0, t + len);
      n.src.forEach(s => s.stop(t + len + 0.1));
      setTimeout(() => n.g.disconnect(), (len + 0.5) * 1000);
    }
  };

  const S = BB.sound = {
    voice, thing, animal, singer, bedtime, midi, unlock, setup,
    get ctx() { return ctx; }, get vox() { return vox; },
    running: () => !!ctx && ctx.state === 'running',
    setMuted(m) { muted = !!m; this.level(); },
    setVolume(v) { volume = BB.clamp(v, 0, 1); this.level(); },
    get muted() { return muted; }, get volume() { return volume; },
    level() { if (ctx) master.gain.setTargetAtTime(muted ? 0 : volume, ctx.currentTime, 0.03); },
    sleep() { if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {}); },
    wake() { if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {}); }
  };
})();
