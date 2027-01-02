// Follows the pitch of a voice and works out which tone it made. Everything stays on the phone: nothing is recorded or sent.
import { SHAPES } from './speech.js';

// Pitch of one short slice of sound (the YIN method), or null when there is no clear voice in it.
export function pitchOf(buf, rate) {
  const step = Math.max(1, Math.floor(rate / 12000)), n = Math.floor(buf.length / step), sr = rate / step, x = new Float32Array(n);
  let power = 0;
  for (let i = 0; i < n; i++) { let a = 0; for (let k = 0; k < step; k++) a += buf[i * step + k]; x[i] = a / step; power += x[i] * x[i]; }
  const loud = Math.sqrt(power / n);
  if (loud < 0.006) return { hz: null, loud };
  const lo = Math.floor(sr / 520), hi = Math.min(Math.floor(sr / 65), n >> 1), w = n - hi, d = new Float32Array(hi + 1);
  let sum = 0;
  d[0] = 1;
  for (let t = 1; t <= hi; t++) {
    let a = 0;
    for (let i = 0; i < w; i++) { const e = x[i] - x[i + t]; a += e * e; }
    sum += a; d[t] = sum ? a * t / sum : 1;
  }
  let best = -1;
  for (let t = lo; t < hi; t++) if (d[t] < 0.18) { while (t + 1 < hi && d[t + 1] < d[t]) t++; best = t; break; }
  if (best < 1) return { hz: null, loud };
  const a = d[best - 1], b = d[best], c = d[best + 1] ?? b, bend = a - 2 * b + c;
  return { hz: sr / (best + (bend ? (a - c) / (2 * bend) : 0)), loud };
}

const semis = (hz) => 12 * Math.log2(hz);
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };

// Height of a tone shape at time p (0 to 1), in semitones around the middle of the voice
const at = (pts, p) => { for (let i = 1; i < pts.length; i++) if (p <= pts[i][0]) { const [a, b] = [pts[i - 1], pts[i]]; return a[1] + (b[1] - a[1]) * (p - a[0]) / (b[0] - a[0]); } return pts[pts.length - 1][1]; };
const N = 24, grid = [...Array(N)].map((_, i) => i / (N - 1));
const MODELS = [[1, SHAPES[1]], [2, SHAPES[2]], [2, [[0, 3], [0.45, 2.7], [1, 4.8]]], [3, SHAPES[3]], [3, [[0, 2.2], [0.5, 1], [1, 1]]], [3, [[0, 2.4], [0.5, 1], [1, 2.4]]], [4, SHAPES[4]], [4, [[0, 4.6], [0.35, 4.6], [1, 1.4]]]]
  .map(([tone, pts]) => ({ tone, y: grid.map((p) => (at(pts, p) - 3) * 2.4) }));

// frames: [{ t, hz }] in time order. middle: the learner's usual pitch in Hz, if known.
export function judge(frames, middle) {
  let v = frames.filter((f) => f.hz).map((f) => ({ t: f.t, st: semis(f.hz) }));
  if (v.length < 7) return null;
  const mid = median(v.map((f) => f.st));
  v = v.filter((f) => Math.abs(f.st - mid) < 11); // octave slips
  // Keep the longest stretch without a gap: that is the syllable.
  let run = [], best = [];
  for (const f of v) { if (run.length && f.t - run[run.length - 1].t > 0.09) run = []; run.push(f); if (run.length > best.length) best = run; }
  if (best.length < 7 || best[best.length - 1].t - best[0].t < 0.1) return null;
  const cut = Math.max(1, Math.round(best.length * 0.07)), core = best.slice(cut, best.length - cut);
  const sm = core.map((f, i) => ({ t: f.t, st: median(core.slice(Math.max(0, i - 2), i + 3).map((q) => q.st)) }));
  const t0 = sm[0].t, t1 = sm[sm.length - 1].t;
  const pts = sm.map((f) => [(f.t - t0) / (t1 - t0 || 1), f.st]), y = grid.map((p) => at(pts, p)), m = mean(y);
  const base = middle ? semis(middle) : null;
  const scores = {};
  for (const model of MODELS) {
    const mm = mean(model.y);
    for (let k = 0.55; k <= 1.7; k += 0.05) {
      const shape = Math.sqrt(mean(y.map((q, i) => (q - m - k * (model.y[i] - mm)) ** 2)));
      const height = base == null ? 0 : Math.min(6, Math.abs(m - base - mm)) * 0.22;
      const s = shape + height;
      if (!(scores[model.tone] <= s)) scores[model.tone] = s;
    }
  }
  const order = [1, 2, 3, 4].sort((a, b) => scores[a] - scores[b]);
  const ref = base ?? m;
  return { tone: order[0], scores, line: y.map((q, i) => [grid[i], 3 + (q - ref) / 2.4]), move: y[N - 1] - y[0], span: Math.max(...y) - Math.min(...y), hz: 2 ** (mean(v.map((f) => f.st)) / 12) };
}

// What to change, in plain words
export function advice(want, r) {
  if (r.tone === want) return ['Spot on.', 'That’s the shape.', 'Clear and steady.', 'Just right.'][Math.floor(Math.random() * 4)];
  const did = { 1: 'stayed level', 2: 'climbed', 3: 'dipped', 4: 'fell' }[r.tone];
  return `Your voice ${did}. ` + { 1: 'Hold this one high and flat, like singing one note.', 2: 'Let this one climb, like asking “What?”', 3: 'Go low and stay there, like a doubtful “well…”', 4: 'Start high and drop hard, like a firm “No!”' }[want];
}

// Listens until the speaker stops. onFrame gets every slice so the line can be drawn live.
let stream = null;
export async function listen(ctx, { onFrame, onReady, max = 4 } = {}) {
  stream ??= await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true } });
  const src = ctx.createMediaStreamSource(stream), an = ctx.createAnalyser(), buf = new Float32Array(2048), frames = [];
  an.fftSize = 2048; src.connect(an);
  onReady?.();
  return new Promise((done) => {
    const start = ctx.currentTime;
    let voiced = 0, last = 0, over = false;
    const end = () => { if (over) return; over = true; clearInterval(timer); src.disconnect(); done(frames); };
    const timer = setInterval(() => {
      an.getFloatTimeDomainData(buf);
      const t = ctx.currentTime - start, p = pitchOf(buf, ctx.sampleRate);
      if (p.hz) { voiced++; last = t; }
      const f = { t, hz: p.hz, loud: p.loud }; frames.push(f); onFrame?.(f, frames);
      if (t > max || (voiced >= 7 && t - last > 0.35)) end();
    }, 14);
    listen.stop = end;
  });
}
export function release() { listen.stop?.(); stream?.getTracks().forEach((t) => t.stop()); stream = null; }
