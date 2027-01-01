// Beeps and the spoken coach. Both need one tap before phones allow sound, so unlock() runs on Start.
import { state } from './store.js';

let ctx = null;
export function unlock() {
  try {
    // Mix with the music already playing instead of stopping it, where the browser supports it.
    if (navigator.audioSession) navigator.audioSession.type = 'transient';
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    ctx.resume?.();
  } catch (e) { ctx = null; }
  if (state.prefs.voice === 'full' && 'speechSynthesis' in window) {
    const u = new SpeechSynthesisUtterance(' ');
    u.volume = 0;
    speechSynthesis.speak(u);
  }
}

export function beep(freq = 660, secs = 0.12, gain = 0.22) {
  if (state.prefs.voice === 'off' || !ctx) return;
  try {
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + secs);
    o.connect(g).connect(ctx.destination);
    o.start(t); o.stop(t + secs + 0.02);
  } catch (e) { /* sound is a bonus */ }
}
export const buzz = (p) => { try { navigator.vibrate?.(p); } catch (e) { /* not on iPhone */ } };

const voice = () => {
  const all = speechSynthesis.getVoices().filter((v) => v.lang.startsWith('en'));
  return all.find((v) => /samantha|daniel|karen|google uk english female/i.test(v.name)) || all.find((v) => v.default) || all[0] || null;
};
export function say(text, { cut = true } = {}) {
  if (state.prefs.voice !== 'full' || !('speechSynthesis' in window)) return;
  try {
    if (cut) speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const v = voice();
    if (v) u.voice = v;
    u.lang = v?.lang || 'en-GB';
    u.rate = 1.05;
    speechSynthesis.speak(u);
  } catch (e) { /* no voice available */ }
}
export function hush() { try { speechSynthesis.cancel(); } catch (e) { /* nothing to stop */ } }

let lock = null;
export async function keepAwake(on) {
  try {
    if (on && !lock) { lock = await navigator.wakeLock?.request('screen'); lock?.addEventListener('release', () => { lock = null; }); }
    if (!on && lock) { await lock.release(); lock = null; }
  } catch (e) { lock = null; }
}
