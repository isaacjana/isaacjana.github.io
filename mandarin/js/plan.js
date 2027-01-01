// Decides what a lesson, a review or a practice round is made of.
import { words, units, sentences, sentencesWith, chars, lessons } from './course.js';
import { state, due, isDone } from './store.js';
import { recall } from './srs.js';
import { canListen } from './speech.js';
import { tones, strip } from './pinyin.js';
import { strokeCount } from './writer.js';
import { shuffle } from './ui.js';

const all = [...words.values()];
const pick = (a) => a[Math.floor(Math.random() * a.length)];

// The separate meanings inside a translation, so two right answers never appear side by side
const senses = (en) => en.toLowerCase().replace(/\(.*?\)/g, '').split(/[,;:?…]/).map((x) => x.replace(/^\s*(to|the|a|an)\s+/, '').trim()).filter(Boolean);
export const clash = (a, b) => { const s = senses(a.en); return a.zh === b.zh || senses(b.en).some((x) => s.includes(x)); };
const flat = (w) => strip(w.py).replace(/ /g, '');

// Three believable wrong answers. look: which side is being chosen, so they are alike in the way that matters.
export function others(w, look, n = 3) {
  const score = (o) => {
    let p = Math.random() * 2;
    if (o.lesson === w.lesson) p += 2.5; else if (o.lesson.unit === w.lesson.unit) p += 1.5;
    if (state.cards[o.zh]) p += 1.5;
    if (o.n > w.n + 24) p -= 3;
    if (look !== 'en' && o.zh.length === w.zh.length) p += 2;
    if (look === 'zh' && [...o.zh].some((c) => w.zh.includes(c))) p += 1.5;
    if (look === 'sound') { if (flat(o) === flat(w)) p += 5; else if (flat(o)[0] === flat(w)[0]) p += 1.5; }
    return p;
  };
  const out = [];
  for (const [o] of all.map((o) => [o, score(o)]).sort((a, b) => b[1] - a[1])) {
    if (clash(w, o) || out.some((x) => clash(x, o)) || (look === 'sound' && (o.py === w.py || out.some((x) => x.py === o.py)))) continue;
    out.push(o);
    if (out.length === n) break;
  }
  return out;
}

// Two dips in a row are said differently from how they are written, so they make unfair listening questions.
const fairTones = (w) => { const t = tones(w.py); return !t.some((x, i) => x === 3 && t[i + 1] === 3) && !/儿|不|一/.test(w.zh); };
const writable = (w) => { const c = chars(w.zh); return c.length <= 2 && c.reduce((n, x) => n + (strokeCount(x) || 8), 0) <= 18; };
const ear = () => canListen();

const ask = (kind, w) => ({ kind, w });
const gapIn = (s, w) => ({ kind: 'gap', s, w });

// The best question for a word, harder as the word settles
function testFor(w) {
  const s = state.cards[w.zh]?.s || 0, known = sentencesWith(w.zh).filter((x) => isDone(x.lesson));
  const choices = s < 4 ? ['mean', 'hear', 'pick'] : s < 15 ? ['pick', 'hear', 'tone', 'gap', 'write'] : ['write', 'tone', 'gap', 'pick', 'dictate'];
  for (const k of shuffle(choices)) {
    if (k === 'hear' && !ear()) continue;
    if (k === 'tone' && !fairTones(w)) continue;
    if (k === 'write' && (!state.prefs.write || !writable(w))) continue;
    if (k === 'gap') { if (known.length) return gapIn(pick(known), w); continue; }
    if (k === 'dictate') { if (known.length && ear()) return { kind: 'dictate', s: pick(known), w }; continue; }
    return k === 'write' ? { kind: 'write', w, mode: 'recall' } : ask(k, w);
  }
  return ask('mean', w);
}

export function lessonSteps(l) {
  const out = [], ws = l.words;
  for (let i = 0; i < ws.length; i += 2) {
    const pair = ws.slice(i, i + 2);
    pair.forEach((w) => out.push(ask('intro', w)));
    shuffle(pair).forEach((w, k) => out.push(ask(k === 0 || !ear() ? 'mean' : 'hear', w)));
  }
  out.push({ kind: 'match', words: shuffle(ws).slice(0, 5) });
  l.notes.forEach((n) => out.push({ kind: 'note', note: n }));
  const key = ws.find((w) => w.zh === l.key) || ws.find((w) => w.zh.includes(l.key));
  if (state.prefs.write) out.push({ kind: 'write', w: key, chars: [l.key], mode: 'trace' });
  shuffle(ws.filter(fairTones)).slice(0, 2).forEach((w) => out.push(ask('tone', w)));
  const rest = shuffle(ws);
  rest.slice(0, 2).forEach((w) => out.push(ask('pick', w)));
  l.sentences.forEach((s, i) => {
    const target = s.tokens.map((t) => t.w).find((w) => ws.includes(w));
    out.push(s.tokens.length < 3 && target && s.tokens.length > 1 ? gapIn(s, target) : i % 3 === 1 && target && s.tokens.length > 2 ? gapIn(s, target) : { kind: i % 3 === 2 && ear() ? 'dictate' : 'build', s });
  });
  if (state.prefs.write && writable(rest[2])) out.push({ kind: 'write', w: rest[2], mode: 'trace' });
  return out.filter((x) => x.kind !== 'build' || x.s.tokens.length > 1);
}

export function reviewSteps(limit = 20) {
  const now = Date.now();
  const list = due(now).filter((z) => words.has(z)).sort((a, b) => recall(state.cards[a], now) - recall(state.cards[b], now)).slice(0, limit);
  return shuffle(list).map((z) => ({ ...testFor(words.get(z)), counts: true }));
}

export const known = () => all.filter((w) => state.cards[w.zh]);
const pool = (min) => { const k = known(); return k.length >= min ? k : lessons.slice(0, 3).flatMap((l) => l.words); };
export const openSentences = () => sentences.filter((s) => isDone(s.lesson) && s.tokens.length > 2);

export const tricky = () => known().filter((w) => { const c = state.cards[w.zh]; return c.lapses > 0 && c.s < 21; }).sort((a, b) => state.cards[b.zh].lapses - state.cards[a.zh].lapses || state.cards[a.zh].s - state.cards[b.zh].s);

export const rounds = {
  write: () => shuffle(pool(5).filter(writable)).sort((a, b) => (state.cards[a.zh]?.wrote || 0) - (state.cards[b.zh]?.wrote || 0)).slice(0, 6).map((w) => ({ kind: 'write', w, mode: (state.cards[w.zh]?.wrote || 0) > 0 ? 'recall' : 'trace' })),
  listen: () => { const s = shuffle(openSentences()).slice(0, 4).map((x) => ({ kind: 'dictate', s: x })); return shuffle([...shuffle(pool(8)).slice(0, 10 - s.length).map((w) => ask('hear', w)), ...s]); },
  sentences: () => shuffle(openSentences()).slice(0, 8).map((s) => ({ kind: 'build', s })),
  tricky: () => shuffle(tricky().slice(0, 12)).map(testFor),
  pairs: () => shuffle(all.filter((w) => tones(w.py).length === 2 && !tones(w.py).includes(5) && fairTones(w))).slice(0, 10).map((w) => ({ kind: 'tone', w, heard: true })),
};

// Questions across a whole unit, for skipping ahead or finding a starting point
export function unitSteps(u, n) {
  const ws = shuffle(u.lessons.flatMap((l) => l.words)), out = [];
  const kinds = ear() ? ['mean', 'pick', 'hear'] : ['mean', 'pick'];
  ws.slice(0, n).forEach((w, i) => out.push(ask(kinds[i % kinds.length], w)));
  const s = shuffle(u.lessons.flatMap((l) => l.sentences)).filter((x) => x.tokens.length > 3);
  if (n > 6) s.slice(0, 4).forEach((x) => out.push({ kind: 'build', s: x })); else if (s[0]) out[out.length - 1] = { kind: 'build', s: s[0] };
  return out;
}

export const nextLesson = () => lessons.find((l) => !isDone(l));
export const unitDone = (u) => u.lessons.every(isDone);
export const nextUnitReading = () => units.find((u) => unitDone(u) && !state.readings[u.reading.id]);

// Chinese lets a time word or a pair change places without changing the meaning, so accept those orders too.
const TIME = new Set(['今天', '明天', '昨天', '现在', '早上', '上午', '中午', '下午', '晚上', '去年']);
const WHO = new Set(['我', '你', '您', '他', '她', '我们', '他们', '你们', '爸爸', '妈妈', '哥哥', '姐姐', '弟弟', '妹妹', '孩子']);
export function orders(s) {
  const z = s.tokens.map((t) => t.zh), out = [z];
  const time = z.findIndex((x) => TIME.has(x)), who = z.findIndex((x) => WHO.has(x));
  if (Math.abs(time - who) === 1 && Math.min(time, who) === 0 && !s.tokens[0].post && !['是', '的'].includes(z[2])) { const b = [...z]; [b[0], b[1]] = [b[1], b[0]]; out.push(b); }
  for (const o of [...out]) { const i = o.indexOf('和'); if (i > 0 && i < o.length - 1) { const b = [...o]; [b[i - 1], b[i + 1]] = [b[i + 1], b[i - 1]]; if (WHO.has(b[i - 1]) || i === o.length - 2) out.push(b); } }
  return out.map((o) => o.join(' '));
}
