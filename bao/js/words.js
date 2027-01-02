/* =========================================================
   Bao Bao - words.js
   First words in English, Mandarin and Malay. A grown-up can
   record any word, and their voice is used instead of the
   device's. Also Bao's ears: he repeats the sounds a child makes.
   Recordings stay on this device; the microphone is never saved.
   ========================================================= */
(function () {
  'use strict';
  const BB = window.BB;

  // id: [English, Mandarin, Malay, group]
  const TABLE = {
    strawberry: ['strawberry', '草莓', 'strawberi', 'Food'],
    orange: ['orange', '橙子', 'oren', 'Food'],
    lemon: ['lemon', '柠檬', 'lemon', 'Food'],
    peas: ['peas', '豌豆', 'kacang pis', 'Food'],
    blueberry: ['blueberry', '蓝莓', 'beri biru', 'Food'],
    grapes: ['grapes', '葡萄', 'anggur', 'Food'],
    red: ['red', '红色', 'merah', 'Colours'],
    orangec: ['orange', '橙色', 'jingga', 'Colours'],
    yellow: ['yellow', '黄色', 'kuning', 'Colours'],
    green: ['green', '绿色', 'hijau', 'Colours'],
    blue: ['blue', '蓝色', 'biru', 'Colours'],
    purple: ['purple', '紫色', 'ungu', 'Colours'],
    rainbow: ['rainbow', '彩虹', 'pelangi', 'Colours'],
    eye: ['eye', '眼睛', 'mata', 'Body'],
    cheek: ['cheek', '脸蛋', 'pipi', 'Body'],
    mouth: ['mouth', '嘴巴', 'mulut', 'Body'],
    belly: ['tummy', '肚子', 'perut', 'Body'],
    head: ['head', '头', 'kepala', 'Body'],
    hand: ['hand', '手', 'tangan', 'Body'],
    foot: ['foot', '脚', 'kaki', 'Body'],
    duck: ['duck', '鸭子', 'itik', 'Friends'],
    cat: ['cat', '小猫', 'kucing', 'Friends'],
    frog: ['frog', '青蛙', 'katak', 'Friends'],
    hornbill: ['hornbill', '犀鸟', 'kenyalang', 'Friends'],
    ball: ['ball', '球', 'bola', 'Play'],
    boo: ['peekaboo!', '找到了！', 'cak!', 'Play'],
    clean: ['all clean!', '洗干净了！', 'dah bersih!', 'Play'],
    night: ['good night', '晚安', 'selamat malam', 'Play']
  };
  const LANG = { en: 0, zh: 1, ms: 2 };
  const CODE = { en: ['en-GB', 'en-AU', 'en-US', 'en'], zh: ['zh-CN', 'zh-SG', 'zh-TW', 'zh'], ms: ['ms-MY', 'ms'] };

  const W = BB.words = { TABLE, lang: 'en', clips: {}, busyUntil: 0 };

  // ---------- Device voice ----------
  const synth = window.speechSynthesis;
  let voices = [];
  const load = () => { try { voices = synth ? synth.getVoices() : []; } catch (e) { voices = []; } if (W.onvoices) W.onvoices(); };
  if (synth) { load(); try { synth.addEventListener('voiceschanged', load); } catch (e) { synth.onvoiceschanged = load; } }
  W.voiceFor = lang => {
    for (const c of CODE[lang] || []) {
      const v = voices.filter(x => x.lang && x.lang.replace('_', '-').toLowerCase().startsWith(c.toLowerCase()));
      if (v.length) return v.find(x => /natural|premium|enhanced|google|siri/i.test(x.name)) || v.find(x => x.default) || v[0];
    }
    return null;
  };
  W.text = (id, lang) => TABLE[id][LANG[lang || W.lang] || 0];

  let last = { id: '', t: -9 };
  // say('cat'): a grown-up's recording if there is one, otherwise the device voice
  W.say = function (id, o) {
    o = o || {};
    const t = BB.clock.t;
    if (!TABLE[id] || BB.sound.muted) return;
    if (!o.must && (t < W.busyUntil || (last.id === id && t - last.t < 2.2))) return;
    last = { id, t }; W.busyUntil = t + 0.9;
    BB.clock.after(o.delay || 0, () => {
      if (W.clips[id]) { W.playClip(W.clips[id]); return; }
      if (W.lang === 'off' || !synth) return;
      const v = W.voiceFor(W.lang);
      if (!v && W.lang !== 'en') return;        // better silent than mispronounced
      try {
        synth.cancel();
        const u = new SpeechSynthesisUtterance(W.text(id));
        if (v) { u.voice = v; u.lang = v.lang; } else u.lang = CODE[W.lang][0];
        u.rate = 0.82; u.pitch = 1.15; u.volume = Math.min(1, BB.sound.volume + 0.1);
        ears.hush(1.6);
        synth.speak(u);
      } catch (e) { /* no speech on this device */ }
    }, 'words');
  };
  W.quiet = () => { BB.clock.stopOwner('words'); try { if (synth) synth.cancel(); } catch (e) { /* ignore */ } };

  // ---------- Recordings by a grown-up (IndexedDB) ----------
  let db = null;
  const open = () => new Promise((ok, no) => {
    if (db) return ok(db);
    if (!window.indexedDB) return no(new Error('no storage'));
    const r = indexedDB.open('baobao', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('clips');
    r.onsuccess = () => ok(db = r.result);
    r.onerror = () => no(r.error);
  });
  const tx = (mode, fn) => open().then(d => new Promise((ok, no) => {
    const t = d.transaction('clips', mode), r = fn(t.objectStore('clips'));
    t.oncomplete = () => ok(r && r.result); t.onerror = () => no(t.error); t.onabort = () => no(t.error);
  }));
  // Clips are kept as plain samples, so they play the same in every browser
  W.loadClips = () => open().then(d => new Promise(ok => {
    const t = d.transaction('clips', 'readonly'), c = t.objectStore('clips').openCursor();
    c.onsuccess = () => { const q = c.result; if (q) { W.clips[q.key] = q.value; q.continue(); } };
    t.oncomplete = ok; t.onerror = ok;
  })).catch(() => {});
  W.saveClip = (id, clip) => { W.clips[id] = clip; return tx('readwrite', s => s.put(clip, id)); };
  W.dropClip = id => { delete W.clips[id]; return tx('readwrite', s => s.delete(id)); };
  W.dropAll = () => { W.clips = {}; return tx('readwrite', s => s.clear()).catch(() => {}); };
  W.playClip = clip => {
    const S = BB.sound; S.unlock();
    const c = S.ctx; if (!c) return 0;
    const b = c.createBuffer(1, clip.data.length, clip.rate);
    b.getChannelData(0).set(clip.data);
    const s = c.createBufferSource(); s.buffer = b; s.connect(S.vox); s.start();
    ears.hush(b.duration + 0.4);
    W.busyUntil = BB.clock.t + b.duration;
    return b.duration;
  };

  // ---------- Microphone ----------
  // Sends blocks of samples to whoever is listening.
  const mic = {
    stream: null, node: null, src: null, fns: new Set(),
    get able() { return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.AudioWorkletNode); },
    async start() {
      if (this.stream) return;
      BB.sound.unlock();
      const c = BB.sound.ctx;
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      try {
        if (!this.ready) { await c.audioWorklet.addModule('js/ear-worklet.js'); this.ready = true; }
      } catch (e) { stream.getTracks().forEach(t => t.stop()); throw e; }
      this.stream = stream;
      this.src = c.createMediaStreamSource(stream);
      this.node = new AudioWorkletNode(c, 'bao-ear', { numberOfInputs: 1, numberOfOutputs: 0 });
      this.node.port.onmessage = e => this.fns.forEach(f => f(e.data, c.sampleRate));
      this.src.connect(this.node);
    },
    stop() {
      if (this.fns.size || !this.stream) return;
      this.stream.getTracks().forEach(t => t.stop());
      this.src.disconnect(); this.node.port.onmessage = null;
      this.stream = this.src = this.node = null;
    }
  };
  W.mic = mic;

  const level = a => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * a[i]; return Math.sqrt(s / a.length); };
  const join = list => { const n = list.reduce((a, b) => a + b.length, 0), out = new Float32Array(n); let at = 0; list.forEach(x => { out.set(x, at); at += x.length; }); return out; };
  // Cut silence from both ends, even out the loudness, soften the edges
  function tidy(data, rate) {
    const w = Math.floor(rate * 0.02);
    let peak = 0; const lv = [];
    for (let i = 0; i + w <= data.length; i += w) { const l = level(data.subarray(i, i + w)); lv.push(l); peak = Math.max(peak, l); }
    if (peak < 0.006) return null;
    const on = l => l > peak * 0.12;
    let a = lv.findIndex(on), b = lv.length - 1; while (b > a && !on(lv[b])) b--;
    a = Math.max(0, a - 3); b = Math.min(lv.length, b + 7);
    const out = data.slice(a * w, b * w);
    let top = 0; for (let i = 0; i < out.length; i++) top = Math.max(top, Math.abs(out[i]));
    const g = Math.min(12, 0.8 / Math.max(0.01, top)), f = Math.min(w, out.length / 2 | 0);
    for (let i = 0; i < out.length; i++) out[i] *= g;
    for (let i = 0; i < f; i++) { out[i] *= i / f; out[out.length - 1 - i] *= i / f; }
    return out;
  }
  W.tidy = tidy;

  // Record one word: resolves with a clip, or null if nothing was heard
  W.record = function (maxSec, onLevel) {
    const parts = []; let n = 0, rate = 48000, finish;
    const done = new Promise(ok => { finish = ok; });
    const fn = (d, r) => { rate = r; parts.push(d); n += d.length; if (onLevel) onLevel(level(d)); if (n > r * maxSec) stop(); };
    let over = false;
    const stop = () => { if (over) return; over = true; mic.fns.delete(fn); mic.stop(); const d = parts.length ? tidy(join(parts), rate) : null; finish(d ? { data: d, rate } : null); };
    return mic.start().then(() => { mic.fns.add(fn); setTimeout(stop, (maxSec + 1) * 1000); return { stop, done }; });
  };

  // ---------- Bao's ears: hear a babble, say it back ----------
  const ears = BB.ears = {
    on: false, deafUntil: 0, state: 'idle', parts: [], pre: [], floor: 0.006, loud: 0, quiet: 0, len: 0,
    hush(sec) { this.deafUntil = Math.max(this.deafUntil, performance.now() + sec * 1000); },
    async enable() {
      if (this.on || !mic.able) return this.on;
      await mic.start();
      this.fn = (d, r) => this.hear(d, r);
      mic.fns.add(this.fn); this.on = true;
      return true;
    },
    disable() { this.on = false; this.reset(); if (this.fn) mic.fns.delete(this.fn); mic.stop(); },
    reset() { this.state = 'idle'; this.parts = []; this.pre = []; this.loud = this.quiet = this.len = 0; },
    hear(d, rate) {
      if (performance.now() < this.deafUntil || document.hidden || !this.allowed || !this.allowed()) { this.reset(); return; }
      const l = level(d), sec = d.length / rate, gate = Math.max(0.018, this.floor * 3.2);
      if (this.state === 'idle') {
        this.pre.push(d); if (this.pre.length > 4) this.pre.shift();
        if (l > gate) { this.state = 'hear'; this.parts = this.pre.slice(); this.pre = []; this.loud = sec; this.quiet = 0; this.len = 0; if (this.onstart) this.onstart(); } else this.floor += (l - this.floor) * 0.04;
        return;
      }
      this.parts.push(d); this.len += sec;
      if (l > gate * 0.7) { this.loud += sec; this.quiet = 0; } else this.quiet += sec;
      if (this.quiet > 0.42 || this.len > 3.2) {
        const long = this.loud, data = long > 0.16 ? tidy(join(this.parts), rate) : null;
        this.reset();
        if (data && this.onheard) this.onheard(data, rate); else if (this.onnothing) this.onnothing();
      }
    },
    // Say it back in a small voice. Returns a list of mouth levels to move to.
    echo(data, rate) {
      const c = BB.sound.ctx, k = 1.42;
      const b = c.createBuffer(1, data.length, rate); b.getChannelData(0).set(data);
      const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.playbackRate.value = k; g.gain.value = 0.9;
      s.connect(g); g.connect(BB.sound.vox); s.start();
      const dur = b.duration / k, step = Math.max(1, Math.floor(data.length / (dur * 30))), lv = [];
      for (let i = 0; i < data.length; i += step) lv.push(Math.min(1, level(data.subarray(i, i + step)) * 3.6));
      this.hush(dur + 0.45);
      return { dur, lv };
    }
  };
})();
