// Chinese speech from the phone's own voices, plus the small sounds the app makes itself.
import { state } from './store.js';

const synth = window.speechSynthesis;
let voices = [];
const tag = (v) => v.lang.replace('_', '-').toLowerCase();
// Mandarin only: zh-HK and yue are Cantonese, which sounds completely different.
const rank = (v) => {
  const l = tag(v);
  if (/hk|yue/.test(l) || !/^(zh|cmn)/.test(l)) return 0;
  return (/cn|hans/.test(l) || l === 'zh' ? 100 : /sg/.test(l) ? 60 : 40) + (/premium|enhanced|natural|siri/i.test(v.name) ? 20 : 0) + (/google|xiaoxiao|tingting|婷婷/i.test(v.name) ? 10 : 0) + (v.localService ? 1 : 0);
};
function refresh() { voices = synth ? synth.getVoices() : []; }
if (synth) { refresh(); synth.addEventListener?.('voiceschanged', refresh); }

export const mandarin = () => voices.filter(rank).sort((a, b) => rank(b) - rank(a));
// 'yes', 'no', or 'unsure' on browsers that speak without ever listing their voices
export const voiceState = () => (!synth ? 'no' : mandarin().length ? 'yes' : voices.length ? 'no' : 'unsure');
export const canListen = () => state.prefs.listen && voiceState() !== 'no';

export function speak(text, { slow = false, onend, onstart } = {}) {
  if (!synth) { onend?.(); return; }
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text.replace(/[“”]/g, ''));
  const list = mandarin(), v = list.find((x) => x.voiceURI === state.prefs.voice) || list[0];
  if (v) u.voice = v;
  u.lang = v ? v.lang : 'zh-CN';
  u.rate = state.prefs.rate * (slow ? 0.6 : 1);
  let ended = false;
  const finish = () => { if (!ended) { ended = true; clearTimeout(guard); onend?.(); } };
  // Some phones never report the end of speech, so never wait for ever.
  const guard = setTimeout(finish, 2500 + text.length * 700);
  if (onstart) u.onstart = onstart;
  u.onend = finish; u.onerror = finish;
  speak.held = u; // stops Safari throwing the utterance away before it ends
  synth.speak(u);
}
export const hush = () => synth?.cancel();

let ctx;
export function audio() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx ??= new AC();
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}
// iPhones only allow sound after a tap, so the first tap unlocks both kinds.
addEventListener('pointerup', () => {
  audio();
  if (synth && !synth.speaking) { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; synth.speak(u); }
}, { once: true, capture: true });

function note(freq, at, len, vol, type = 'sine') {
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len + 0.02);
}
export function sound(kind) {
  if (!state.prefs.sound || !audio()) return;
  if (kind === 'right') { note(659, 0, 0.16, 0.09); note(988, 0.07, 0.26, 0.09); }
  if (kind === 'wrong') { note(196, 0, 0.2, 0.12, 'triangle'); note(165, 0.08, 0.26, 0.1, 'triangle'); }
  if (kind === 'stroke') note(520, 0, 0.07, 0.035);
  if (kind === 'done') [523, 587, 784, 880, 1047].forEach((f, i) => note(f, i * 0.09, 0.7, 0.07)); // a pentatonic run
}
export const buzz = (p) => { if (state.prefs.sound) navigator.vibrate?.(p); };

// The four tones on the usual five-step scale, as [time, height] points
export const SHAPES = { 1: [[0, 5], [1, 5]], 2: [[0, 2.8], [0.3, 3], [1, 5]], 3: [[0, 2.2], [0.4, 1], [0.65, 1.1], [1, 3.4]], 4: [[0, 5], [0.2, 4.6], [1, 1]] };
// Hums the shape of a tone, so it can be heard even on a phone with no Chinese voice
export function hum(tone, at = 0) {
  if (!audio()) return;
  const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter(), t = ctx.currentTime + at + 0.03, len = tone === 3 ? 0.62 : tone === 4 ? 0.36 : 0.5;
  const hz = (h) => 165 * 2 ** ((h - 3) * 2.6 / 12);
  o.type = 'sawtooth'; o2.type = 'triangle'; lp.type = 'lowpass'; lp.frequency.value = 900;
  for (const x of [o, o2]) {
    SHAPES[tone].forEach(([p, h], i) => (i ? x.frequency.exponentialRampToValueAtTime(hz(h), t + p * len) : x.frequency.setValueAtTime(hz(h), t)));
    x.connect(lp); x.start(t); x.stop(t + len + 0.1);
  }
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.16, t + 0.04); g.gain.setValueAtTime(0.16, t + len - 0.06); g.gain.linearRampToValueAtTime(0, t + len + 0.05);
  lp.connect(g).connect(ctx.destination);
}
