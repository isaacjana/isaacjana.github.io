// The sounds of Mandarin: how to make each one, and the phone saying it in all four tones.
import syllables from './syllables.js';
import { mark, tones } from './pinyin.js';
import { el, $, $$, icon, open, hanzi, contour, TONE, shuffle } from './ui.js';
import { speak, hum, voiceState, audio, SHAPES } from './speech.js';
import { listen, release, judge, advice } from './pitch.js';
import { words } from './course.js';
import { state, save, addTime } from './store.js';

const TIPS = {
  b: 'Like the p in “spin”: no puff of air.', p: 'Like p in “pin”, with a strong puff of air.', m: 'As in English.', f: 'As in English.',
  d: 'Like the t in “stop”: no puff of air.', t: 'Like t in “top”, with a strong puff of air.', n: 'As in English.', l: 'As in English.',
  g: 'Like the k in “sky”: no puff of air.', k: 'Like k in “key”, with a strong puff of air.', h: 'Rougher than English h, nearly the ch in Scottish “loch”.',
  j: 'Like “jeep”, with the tongue tip resting behind your lower teeth.', q: 'Like “cheap”, tongue tip behind your lower teeth, with a puff of air.', x: 'Between “she” and “see”, tongue tip behind your lower teeth. Smile.',
  zh: 'Like j in “jar”, with the tongue curled back.', ch: 'Like ch in “chart”, with the tongue curled back and a puff of air.', sh: 'Like sh in “shark”, with the tongue curled back.', r: 'Between English r and the s in “measure”, tongue curled back.',
  z: 'Like ds in “beds”.', c: 'Like ts in “cats”, with a puff of air.', s: 'As in English.', y: 'As in English. Before u it is silent: yu is ü, as in French “tu”.', w: 'As in English.', '': 'These syllables start straight with the vowel.',
};
const ENDS = [[/^[jqxy]u/, 'After j, q, x and y, u is really ü: say “ee” with rounded lips.'], [/ü/, 'ü: say “ee” with rounded lips.'], [/^(zh|ch|sh|r|z|c|s)i$/, 'This i isn’t “ee”. Just hold the buzz of the first sound.'], [/ian$/, '-ian rhymes with “yen”.'], [/ui$/, '-ui sounds like “way”.'], [/iu$/, '-iu sounds like “yo”.'], [/(^|[^aeiouü])un$/, '-un sounds like “wun”.'], [/ong$/, '-ong has the “oo” of “book”.'], [/(^|[^iuüaeo])e$/, '-e is “uh”, said far back in the throat.'], [/eng$/, '-eng rhymes with “sung”.']];

export function openSounds() {
  let now = 'b';
  const voice = voiceState() !== 'no';
  const node = el(`<section class="session sounds" role="dialog" aria-modal="true" aria-label="Sounds of Mandarin"><header class="bar"><button class="round" data-x aria-label="Close">${icon('close')}</button><h1>Sounds</h1></header>
    <div class="initials" role="tablist">${Object.keys(syllables).map((k) => `<button role="tab" data-k="${k}">${k || 'a e o'}</button>`).join('')}</div><main class="stage"><div class="sound-list"></div></main></section>`);
  const layer = open(node), list = $('.sound-list', node);
  const draw = () => {
    $$('[role=tab]', node).forEach((b) => b.setAttribute('aria-selected', b.dataset.k === now));
    const seen = new Set();
    list.innerHTML = `<p class="tip">${TIPS[now]}</p>${voice ? '' : '<p class="soft">This phone has no Chinese voice, so you will hear the tone hummed.</p>'}` + Object.entries(syllables[now]).map(([s, zh]) => {
      const e = ENDS.find(([r]) => r.test(s)), tip = e && !seen.has(e[1]) ? e[1] : ''; if (tip) seen.add(tip);
      return `<div class="sound"><div class="four">${[...zh].map((c, i) => `<button class="tone-btn t${i + 1}" data-c="${c}" data-t="${i + 1}" ${c === '-' ? 'disabled' : ''}>${mark(s, i + 1)}</button>`).join('')}</div>${tip ? `<p class="soft small">${tip}</p>` : ''}</div>`;
    }).join('');
    $('.stage', node).scrollTop = 0;
  };
  node.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.matches('[data-x]')) layer.close();
    if (b.dataset.k != null) { now = b.dataset.k; draw(); b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); }
    if (b.dataset.c) { if (voice) speak(b.dataset.c); else hum(+b.dataset.t); }
  });
  draw();
}

// Ten single syllables to tell apart by ear
export function earSteps() {
  const all = Object.values(syllables).flatMap((g) => Object.entries(g)).filter(([, z]) => !z.includes('-'));
  // Ask more often about the tones that go wrong.
  const weight = (t) => { const [r, n] = state.tones[t] || [0, 0]; return 1 + 2 * (1 - (r + 1) / (n + 2)); };
  const draw = () => { let x = Math.random() * [1, 2, 3, 4].reduce((a, t) => a + weight(t), 0); for (const t of [1, 2, 3, 4]) { x -= weight(t); if (x <= 0) return t; } return 4; };
  return shuffle(all).slice(0, 10).map(([syl, zh]) => ({ kind: 'ear', syl, zh: [...zh], tone: draw() }));
}

// ---------- saying tones aloud ----------
const W = 300, H = 170, px = (x) => 20 + x * (W - 40), py = (h) => H - 20 - (Math.max(0.2, Math.min(5.8, h)) - 0.5) * (H - 40) / 5;
const path = (pts) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${px(x).toFixed(1)} ${py(y).toFixed(1)}`).join('');
const smooth = (t) => { const p = SHAPES[t], out = []; for (let i = 0; i <= 24; i++) { const x = i / 24; let k = 1; while (k < p.length - 1 && x > p[k][0]) k++; const [a, b] = [p[k - 1], p[k]], u = (x - a[0]) / (b[0] - a[0]), e = p.length > 2 ? u * u * (3 - 2 * u) : u; out.push([x, a[1] + (b[1] - a[1]) * e]); } return out; };

export function openSpeaking(only, done) {
  const singles = [...words.values()].filter((w) => w.zh.length === 1 && tones(w.py)[0] < 5), mine = singles.filter((w) => state.cards[w.zh]);
  const list = only ? [only] : [1, 2, 3, 4].flatMap((t) => shuffle((mine.filter((w) => tones(w.py)[0] === t).length > 1 ? mine : singles).filter((w) => tones(w.py)[0] === t)).slice(0, 2));
  const queue = only ? list : shuffle(list);
  let i = 0, busy = false, good = 0;
  const began = Date.now();
  const node = el(`<section class="session speaking" role="dialog" aria-modal="true" aria-label="Say the tones"><header class="bar"><button class="round" data-x aria-label="Close">${icon('close')}</button><h1>Say it</h1><span class="soft count"></span></header><main class="stage"></main><footer class="foot"></footer></section>`);
  const layer = open(node, { onClose: () => { release(); addTime((Date.now() - began) / 1000, 300); save(); done?.(); } });
  const stage = $('.stage', node), foot = $('.foot', node);
  $('[data-x]', node).onclick = () => layer.close();

  function show() {
    const w = queue[i], t = tones(w.py)[0];
    $('.count', node).textContent = only ? '' : `${i + 1} of ${queue.length}`;
    stage.innerHTML = `<div class="step say"><div class="say-head">${hanzi(w.zh, 'xl n1')}<div><b class="py t${t}">${w.py}</b><span class="soft">${w.en}</span><span class="tone-name">${contour(t)}${TONE[t]}</span></div><button class="round" data-hear aria-label="Hear it">${icon('play')}</button></div>
      <svg class="graph" viewBox="0 0 ${W} ${H}" role="img" aria-label="The shape of the tone, with your voice drawn over it">${[1, 2, 3, 4, 5].map((h) => `<line x1="12" x2="${W - 12}" y1="${py(h)}" y2="${py(h)}"/>`).join('')}<path class="target t${t}" d="${path(smooth(t))}"/><path class="you" d=""/></svg>
      <p class="say-note" aria-live="polite">${state.pitch ? 'The thick line is the shape to aim for.' : 'The thick line is the shape to aim for. Your first few tries teach the app how high your voice is.'}</p></div>`;
    $('[data-hear]', stage).onclick = () => hear(w, t);
    foot.className = 'foot'; foot.innerHTML = `<button class="btn rec" data-rec>${icon('mic')}<span>Tap and say it</span></button>${only ? '' : '<button class="btn quiet" data-go>Skip</button>'}`;
    wire(w, t);
  }
  const hear = (w, t) => { if (voiceState() !== 'no') speak(w.zh); else hum(t); };
  function wire(w, t) {
    $('[data-rec]', foot).onclick = () => record(w, t);
    const g = $('[data-go]', foot); if (g) g.onclick = () => { if (busy) return; i++; if (i < queue.length) show(); else end(); };
  }
  async function record(w, t) {
    if (busy) { listen.stop?.(); return; }
    const note = $('.say-note', stage), you = $('.you', stage), btn = $('[data-rec]', foot);
    speechSynthesis?.cancel?.();
    if (!navigator.mediaDevices?.getUserMedia) { note.textContent = 'This browser can’t use the microphone.'; return; }
    busy = true; you.setAttribute('d', ''); btn.classList.add('live'); $('span', btn).textContent = 'Listening…';
    let frames;
    try {
      const live = [];
      frames = await listen(audio(), { onFrame: (f) => {
        if (!f.hz) return;
        live.push([f.t, f.hz]);
        const mid = state.pitch || live.map((x) => x[1]).sort((a, b) => a - b)[live.length >> 1], t0 = live[0][0];
        you.setAttribute('d', path(live.filter((x) => x[0] - t0 < 1).map(([a, hz]) => [Math.min(1, (a - t0) / 0.6), 3 + 12 * Math.log2(hz / mid) / 2.4])));
      } });
    } catch (e) {
      busy = false; btn.classList.remove('live'); $('span', btn).textContent = 'Tap and say it';
      note.textContent = e.name === 'NotAllowedError' ? 'The microphone is blocked. Allow it for this site in your browser settings, then try again.' : 'The microphone did not start. Close other apps that use it, then try again.';
      return;
    }
    busy = false; btn.classList.remove('live'); $('span', btn).textContent = 'Say it again';
    if (!node.isConnected) return;
    const r = judge(frames, state.pitch);
    if (!r) { note.textContent = 'I didn’t catch that. Hold the phone a little closer and say it a bit longer.'; you.setAttribute('d', ''); return; }
    // The middle of the voice settles over several tries, so one odd try can’t throw it off.
    state.pitch = state.pitch ? state.pitch * 0.85 + r.hz * 0.15 : r.hz; save();
    you.setAttribute('d', path(r.line));
    const ok = r.tone === t; if (ok) good++;
    you.classList.toggle('ok', ok); note.textContent = advice(t, r); note.classList.toggle('ok', ok);
    if (!only) { const g = $('[data-go]', foot); g.textContent = i + 1 < queue.length ? 'Next' : 'Finish'; g.classList.toggle('quiet', !ok); btn.classList.toggle('quiet', ok); }
  }
  function end() {
    release();
    $('.count', node).textContent = '';
    stage.innerHTML = `<div class="end"><h2>${good ? `${good} clear ${good === 1 ? 'tone' : 'tones'}` : 'Good practice'}</h2><p class="soft">Tones come with repetition. A minute a day does more than an hour on Sunday.</p></div>`;
    foot.innerHTML = '<button class="btn" data-a>Another round</button><button class="btn quiet" data-b>Done</button>';
    $('[data-a]', foot).onclick = () => layer.close(() => openSpeaking(null, done)); $('[data-b]', foot).onclick = () => layer.close();
  }
  show();
}
