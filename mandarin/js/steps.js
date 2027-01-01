// The screens inside a lesson or review. Each one returns its element and reports back through `at`:
//   at.answer(right, { html, wrong })  shows the result, at.next() moves on, at.foot(html) fills the bottom bar.
import { el, $, $$, icon, pinyin, hanzi, mixed, sentence, token, punctuated, wordSquares, contour, TONE, shuffle, showPinyin } from './ui.js';
import { speak, hum, sound, buzz, voiceState } from './speech.js';
import { syllables, toneOf, strip, mark } from './pinyin.js';
import { chars } from './course.js';
import { others, orders } from './plan.js';
import { animate, pad } from './writer.js';
import { state } from './store.js';

const say = (text, slow) => speak(text, { slow });
const canSay = () => voiceState() !== 'no';
const speaker = (label = 'Play') => `<button class="round" data-say aria-label="${label}">${icon('play')}</button>`;
const earBlock = () => `<div class="ear"><button class="speaker" data-say aria-label="Play again">${icon('play')}</button><button class="tool" data-slow><span>Slower</span></button></div>`;
const wireEar = (node, text) => {
  $$('[data-say]', node).forEach((b) => { b.onclick = () => say(text); });
  $$('[data-slow]', node).forEach((b) => { b.onclick = () => say(text, true); });
};
export const wordCard = (w) => `<div class="result-word">${hanzi(w.zh)}<div><b class="py">${pinyin(w.py)}</b><span>${mixed(w.en)}</span></div>${canSay() ? speaker() : ''}</div>`;
export const sentenceCard = (s) => `<div class="result-line"><div>${sentence(s, { tap: false, py: true })}<p>${mixed(s.en)}</p></div>${canSay() ? speaker() : ''}</div>`;

// Four answers. The chosen one is marked, and the right one is always shown.
function choices(at, node, list, right, { html, cls = '', after }) {
  const box = el(`<div class="choices ${cls}">${list.map((o, i) => `<button class="choice" data-i="${i}">${o.html}</button>`).join('')}</div>`);
  box.onclick = (e) => {
    const b = e.target.closest('.choice');
    if (!b || box.dataset.done) return;
    box.dataset.done = '1';
    const ok = list[b.dataset.i].o === right;
    $$('.choice', box).forEach((c) => { const good = list[c.dataset.i].o === right; c.classList.add(good ? 'good' : c === b ? 'bad' : 'dim'); c.tabIndex = -1; });
    after?.(ok);
    at.answer(ok, { html });
  };
  node.append(box);
}

const kinds = {
  intro(at, { w }) {
    const node = el(`<div class="step intro"><p class="kicker">New word</p>${wordSquares(w, 'huge')}<h2>${mixed(w.en)}</h2>${w.hint ? `<p class="hint">${mixed(w.hint)}</p>` : ''}${canSay() ? `<div class="row">${speaker()}<button class="tool" data-slow><span>Slower</span></button></div>` : ''}</div>`);
    wireEar(node, w.zh);
    node.addEventListener('click', (e) => { const b = e.target.closest('.square[data-char]'); if (b) animate(b); });
    at.foot('Got it', at.next);
    node.start = async () => {
      if (state.prefs.auto && canSay()) say(w.zh);
      for (const b of $$('.square[data-char]', node)) { if (!node.isConnected) return; await animate(b); }
    };
    return node;
  },

  mean(at, { w }) {
    const node = el(`<div class="step"><p class="kicker">What does this mean?</p><div class="prompt">${hanzi(w.zh, 'xl n' + w.zh.length)}</div></div>`);
    choices(at, node, shuffle([w, ...others(w, 'en')]).map((o) => ({ o, html: mixed(o.en) })), w, { html: wordCard(w), after: () => state.prefs.auto && canSay() && say(w.zh) });
    return node;
  },

  pick(at, { w }) {
    const node = el(`<div class="step"><p class="kicker">Which one is this?</p><div class="prompt"><h2 class="big-en">${mixed(w.en)}</h2></div></div>`);
    choices(at, node, shuffle([w, ...others(w, 'zh')]).map((o) => ({ o, html: hanzi(o.zh) })), w, { html: wordCard(w), cls: 'grid', after: () => state.prefs.auto && canSay() && say(w.zh) });
    return node;
  },

  hear(at, { w }) {
    const node = el(`<div class="step"><p class="kicker">What do you hear?</p>${earBlock()}</div>`);
    wireEar(node, w.zh);
    choices(at, node, shuffle([w, ...others(w, 'sound')]).map((o) => ({ o, html: `${hanzi(o.zh)}<small>${mixed(o.en)}</small>` })), w, { html: wordCard(w), cls: 'grid' });
    at.quiet();
    node.start = () => say(w.zh);
    return node;
  },

  tone(at, { w, heard }) {
    const syl = syllables(w.py), want = syl.map(toneOf), got = syl.map(() => 0);
    let now = 0;
    const audible = canSay() && (heard || state.prefs.auto);
    const node = el(`<div class="step"><p class="kicker">${audible ? 'Listen, then choose the tones' : 'Which tones does it have?'}</p>
      <div class="prompt">${hanzi(w.zh, 'xl n' + w.zh.length)}<div class="syls">${syl.map((s, i) => `<button class="syl" data-i="${i}">${strip(s)}</button>`).join('')}</div>${audible ? `<div class="row">${speaker('Play again')}<button class="tool" data-slow><span>Slower</span></button></div>` : ''}</div>
      <div class="tone-keys">${[1, 2, 3, 4, 5].map((t) => `<button class="tone-key" data-t="${t}" aria-label="Tone: ${TONE[t]}">${contour(t)}<small>${TONE[t]}</small></button>`).join('')}</div></div>`);
    wireEar(node, w.zh);
    const draw = () => $$('.syl', node).forEach((b, i) => { b.classList.toggle('now', i === now); b.innerHTML = got[i] ? `<i class="t${got[i]}">${mark(strip(syl[i]), got[i])}</i>` : strip(syl[i]); });
    node.addEventListener('click', (e) => {
      if (node.dataset.done) return;
      const s = e.target.closest('.syl'), k = e.target.closest('.tone-key');
      if (s) { now = +s.dataset.i; draw(); }
      if (k) {
        got[now] = +k.dataset.t;
        const gap = got.indexOf(0);
        if (gap < 0) {
          now = -1; node.dataset.done = '1'; draw();
          const ok = want.every((t, i) => t === got[i]);
          $$('.syl', node).forEach((b, i) => b.classList.add(want[i] === got[i] ? 'good' : 'bad'));
          at.answer(ok, { html: wordCard(w) });
        } else { now = gap; draw(); }
      }
    });
    draw();
    if (audible) node.start = () => say(w.zh);
    return node;
  },

  write(at, { w, chars: only, mode }) {
    const cs = only || chars(w.zh);
    const node = el(`<div class="step write"><p class="kicker">${mode === 'trace' ? 'Write it' : 'Write it from memory'}</p><div class="write-head"><b class="py">${pinyin(w.py)}</b><span>${mixed(w.en)}</span></div></div>`);
    const p = pad(w, cs, mode, ({ mistakes, strokes, hints }) => {
      const ok = mistakes <= Math.max(1, Math.round(strokes / 4)) && hints === 0;
      const c = state.cards[w.zh];
      if (c && ok) c.wrote = (c.wrote || 0) + 1;
      if (state.prefs.auto && canSay()) say(w.zh);
      // Tracing is practice, not a test, so it never counts against a word.
      at.answer(mode === 'trace' || ok, { html: wordCard(w), title: ok ? (mistakes ? 'Good writing' : 'Every stroke right') : 'Written. Needs more practice', soft: !ok, stats: mode !== 'trace' });
    });
    node.append(p);
    at.skip('Skip writing');
    node.start = p.start;
    return node;
  },

  match(at, { words }) {
    const left = shuffle(words), right = shuffle(words);
    const node = el(`<div class="step"><p class="kicker">Match the pairs</p><div class="match"><div>${left.map((w) => `<button class="choice" data-z="${w.zh}">${hanzi(w.zh)}</button>`).join('')}</div><div>${right.map((w) => `<button class="choice en" data-e="${w.zh}">${mixed(w.en)}</button>`).join('')}</div></div></div>`);
    let a = null, b = null, left2go = words.length;
    node.addEventListener('click', (e) => {
      const c = e.target.closest('.choice');
      if (!c || c.classList.contains('good')) return;
      const zh = c.dataset.z != null, prev = zh ? a : b;
      prev?.classList.remove('on');
      if (prev === c) { if (zh) a = null; else b = null; return; }
      c.classList.add('on'); if (zh) { a = c; if (state.prefs.auto && canSay()) say(c.dataset.z); } else b = c;
      if (!a || !b) return;
      const x = a, y = b; a = b = null; x.classList.remove('on'); y.classList.remove('on');
      if (x.dataset.z === y.dataset.e) {
        [x, y].forEach((q) => { q.classList.add('good'); q.tabIndex = -1; }); sound('stroke');
        if (!--left2go) { sound('right'); at.foot('Continue', at.next); }
      } else {
        at.miss(words.find((w) => w.zh === x.dataset.z)); buzz(30);
        [x, y].forEach((q) => { q.classList.add('no'); setTimeout(() => q.classList.remove('no'), 380); });
      }
    });
    return node;
  },

  note(at, { note }) {
    at.foot('Continue', at.next);
    return el(`<div class="step note"><p class="kicker">Good to know</p><h2>${mixed(note.title)}</h2><p>${mixed(note.body)}</p></div>`);
  },

  gap(at, { s, w }) {
    const i = s.tokens.findIndex((t) => t.zh === w.zh);
    const line = s.tokens.map((t, k) => (k === i ? punctuated(t, `<span class="tok blank"><span class="py">&nbsp;</span><span class="zh">${'　'.repeat(Math.min(3, w.zh.length))}</span></span>`) : token(t, { tap: false }))).join('');
    const node = el(`<div class="step"><p class="kicker">Fill the gap</p><div class="prompt"><div class="line">${line}</div><p class="soft">${mixed(s.en)}</p></div></div>`);
    choices(at, node, shuffle([w, ...others(w, 'zh')]).map((o) => ({ o, html: `${showPinyin(o.zh) ? `<small class="py">${pinyin(o.py)}</small>` : ''}${hanzi(o.zh)}` })), w, { html: sentenceCard(s), cls: 'grid', after: () => state.prefs.auto && canSay() && say(s.zh) });
    return node;
  },

  build: (at, step) => tiles(at, step, false),
  dictate: (at, step) => tiles(at, step, true),
};

function tiles(at, { s, w }, heard) {
  const seed = w || s.tokens.map((t) => t.w).find((x) => x.lesson) || s.lesson.words[0], used = new Set(s.tokens.map((t) => t.zh));
  const extra = s.tokens.length > 2 && s.tokens.length < 7 ? others(seed, 'zh', 4).filter((o) => !used.has(o.zh)).slice(0, 2) : [];
  const bank = shuffle([...s.tokens.map((t) => ({ zh: t.zh, py: t.w.py, w: t.w })), ...extra.map((o) => ({ zh: o.zh, py: o.py, w: o }))]);
  const node = el(`<div class="step"><p class="kicker">${heard ? 'Build what you hear' : 'Say this in Chinese'}</p>${heard ? earBlock() : `<div class="prompt"><h2 class="big-en">${mixed(s.en)}</h2></div>`}
    <div class="tray" aria-label="Your sentence"></div><div class="bank">${bank.map((t, i) => `<button class="tile" data-i="${i}">${showPinyin(t.zh) ? `<span class="py">${pinyin(t.py)}</span>` : ''}${hanzi(t.zh)}</button>`).join('')}</div></div>`);
  const tray = $('.tray', node), slots = $$('.bank .tile', node), put = [];
  wireEar(node, s.zh);
  const draw = () => {
    tray.replaceChildren(...put.map((i) => { const c = slots[i].cloneNode(true); c.classList.remove('used'); c.disabled = false; return c; }));
    slots.forEach((b, i) => { const u = put.includes(i); b.classList.toggle('used', u); b.disabled = u; });
    at.foot('Check', put.length ? check : null);
  };
  const check = () => {
    node.dataset.done = '1';
    const ok = orders(s).includes(put.map((i) => bank[i].zh).join(' '));
    tray.classList.add(ok ? 'good' : 'bad');
    if (state.prefs.auto && canSay()) say(s.zh);
    at.answer(ok, { html: sentenceCard(s) });
  };
  node.addEventListener('click', (e) => {
    const b = e.target.closest('.tile');
    if (!b || node.dataset.done) return;
    const i = +b.dataset.i;
    if (b.parentNode === tray) put.splice(put.indexOf(i), 1); else { put.push(i); if (!heard && state.prefs.auto && canSay()) say(bank[i].zh); }
    draw();
  });
  draw();
  if (heard) { at.quiet(); node.start = () => say(s.zh); }
  return node;
}

// Hearing the four tones on one syllable. Hummed when the phone has no Chinese voice.
kinds.ear = (at, { syl, zh, tone }) => {
  const voice = canSay();
  const node = el(`<div class="step"><p class="kicker">Which tone do you hear?</p><div class="ear"><button class="speaker" data-play aria-label="Play again">${icon('play')}</button>${voice ? `<button class="tool" data-hum><span>Hum it</span></button>` : '<p class="soft small">Hummed, because this phone has no Chinese voice</p>'}</div><p class="big-syl">${syl}</p>
    <div class="tone-keys four">${[1, 2, 3, 4].map((t) => `<button class="tone-key" data-t="${t}">${contour(t)}<b>${mark(syl, t)}</b><small>${TONE[t]}</small></button>`).join('')}</div></div>`);
  const play = (t) => (voice && zh[t - 1] !== '-' ? say(zh[t - 1]) : hum(t));
  $('[data-play]', node).onclick = () => play(tone);
  const h = $('[data-hum]', node); if (h) h.onclick = () => hum(tone);
  node.addEventListener('click', (e) => {
    const k = e.target.closest('.tone-key');
    if (!k) return;
    const t = +k.dataset.t;
    if (node.dataset.done) { play(t); return; }
    node.dataset.done = '1';
    const ok = t === tone;
    $$('.tone-key', node).forEach((b) => { if (+b.dataset.t === tone) b.classList.add('good'); else if (b === k) b.classList.add('bad'); });
    const c = (state.tones[tone] ??= [0, 0]); c[1]++; if (ok) c[0]++;
    at.answer(ok, { html: `<p>${ok ? '' : `That was tone ${tone}, ${TONE[tone]}. `}Tap any tone to compare them.</p>`, title: ok ? `Yes, ${mark(syl, tone)}` : `It was ${mark(syl, tone)}` });
  });
  node.start = () => play(tone);
  return node;
};

export { kinds };
