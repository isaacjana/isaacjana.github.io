// Turns the text in course-text.js into units, lessons, words, sentences and readings.
import text from './course-text.js';
import { spoken } from './pinyin.js';

const OPEN = /^[“（]+/, CLOSE = /[。？！，、：…”）.]+$/;
const cut = (s) => s.split('|').map((x) => x.trim());

export const units = [];
export const words = new Map();      // 汉字 → word, for everything that is taught
export const helpers = new Map();    // glossed but never tested
export const sentences = [];
export const problems = [];
const pending = [];

const split = (line) => { const m = line.match(/^(\S+)\s+(.+)$/); return [m[1], m[2]]; };

// "你 叫 什么 名字？" → tokens that know their own punctuation
function tokens(raw) {
  return raw.trim().split(/\s+/).map((t) => {
    const pre = (t.match(OPEN) || [''])[0], post = (t.slice(pre.length).match(CLOSE) || [''])[0];
    return { zh: t.slice(pre.length, t.length - post.length), pre, post };
  });
}

let unit, lesson;
for (const raw of text.split('\n')) {
  const line = raw.trim();
  if (!line) continue;
  const head = line[0], rest = line.slice(1).trim();
  if (head === '=') {
    const [zh, title, goal] = cut(rest);
    unit = { n: units.length + 1, id: 'u' + (units.length + 1), zh, title, goal, lessons: [], reading: null };
    units.push(unit); lesson = null;
  } else if (head === '-') {
    const [title, key] = cut(rest);
    lesson = { id: `${unit.id}l${unit.lessons.length + 1}`, unit, title, key, words: [], sentences: [], notes: [] };
    unit.lessons.push(lesson);
  } else if (head === '@') {
    unit.reading = { id: unit.id + 'r', unit, title: rest, lines: [], questions: [] };
  } else if (head === '?') {
    const [title, body] = cut(rest);
    lesson.notes.push({ title, body });
  } else if (head === '>') {
    const [zh, en] = cut(rest);
    const s = { id: `${lesson.id}s${lesson.sentences.length + 1}`, lesson, tokens: tokens(zh), en };
    lesson.sentences.push(s); sentences.push(s); pending.push([s, line]);
  } else if (head === '%') {
    const [q, right, ...wrong] = cut(rest);
    unit.reading.questions.push({ q, right, wrong });
  } else if (head === '+') {
    const [main, en] = cut(rest), [zh, py] = split(main);
    if (!words.has(zh)) helpers.set(zh, { zh, py, en, helper: true });
  } else if (unit.reading) {
    const at = line.indexOf(':'), [zh, en] = cut(line.slice(at + 1));
    const l = { id: `${unit.reading.id}${unit.reading.lines.length + 1}`, who: line.slice(0, at).trim(), tokens: tokens(zh), en };
    unit.reading.lines.push(l); pending.push([l, line]);
  } else {
    const [main, en, hint = ''] = cut(line), [zh, py] = split(main);
    if (words.has(zh)) problems.push(`taught twice: ${zh}`);
    const w = { zh, py, en, hint, lesson, n: words.size };
    words.set(zh, w); lesson.words.push(w);
  }
}

export const lookup = (zh) => words.get(zh) || helpers.get(zh);
export const lessons = units.flatMap((u) => u.lessons);
export const readings = units.map((u) => u.reading);

for (const [s, line] of pending) {
  for (const t of s.tokens) {
    t.w = lookup(t.zh);
    if (!t.w) { problems.push(`unknown word ${t.zh} in: ${line}`); t.w = { zh: t.zh, py: '', en: '' }; }
  }
  const py = spoken(s.tokens.map((t) => ({ zh: t.zh, py: t.w.py, stop: !!t.post })));
  s.tokens.forEach((t, i) => { t.py = py[i]; });
  s.zh = s.tokens.map((t) => t.pre + t.zh + t.post).join('');
  s.py = s.tokens.map((t) => t.py.replace(/ /g, '')).join(' ');
}

export const isHanzi = (c) => /[\u4e00-\u9fff]/.test(c);
export const chars = (zh) => [...zh].filter(isHanzi);
export const sentencesWith = (zh) => sentences.filter((s) => s.tokens.some((t) => t.zh === zh));
// Every character taught, with the words it appears in
export const wordsWithChar = (c) => [...words.values()].filter((w) => w.zh.includes(c));
