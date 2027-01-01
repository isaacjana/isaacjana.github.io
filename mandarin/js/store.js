// Everything lives on this device, in one localStorage record.
import { addDays, review, GOOD } from './srs.js';

const KEY = 'mandarin.v2', OLD = 'mandarin_flow_progress';

export const blank = () => ({
  v: 2,
  ready: false,      // finished the welcome screen
  goal: 10,          // minutes a day
  xp: 0,
  lessons: {},       // lesson id → { at, best }
  readings: {},      // reading id → { at, right }
  cards: {},         // 汉字 → { s, d, last, due, reps, lapses, wrote }
  tones: {},         // 1 to 4 → [right, asked]
  days: {},          // 'YYYY-MM-DD' → { sec, xp, fresh, seen }
  pitch: null,       // middle of the learner's speaking voice, in Hz
  prefs: { pinyin: 'on', rate: 0.85, voice: '', sound: true, auto: true, listen: true, write: true, theme: 'auto' },
});

const two = (n) => String(n).padStart(2, '0');
export const dayKey = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };

const fill = (raw) => ({ ...blank(), ...raw, prefs: { ...blank().prefs, ...raw.prefs } });

// The first version of the app numbered its words. Anything it taught that is still a word here is kept.
const OLD_WORDS = '你 好 您 老师 同学 一 二 三 四 五 六 七 八 九 十 我 他 她 我们 谁 爸爸 妈妈 哥哥 姐姐 家 是 有 去 来 在 吃 喝 水 茶 米饭 说 看 听 写 叫 天 . 日 月 山 红 蓝 绿 大 小 年 现在 点 今天 明天 上 下 左边 右边 . 爱 喜欢 高兴 怕 心 面条 酒 菜 肉 水果 车 马 飞机 门 . 火 下雨 风 . . . 力量 . 王 玉'.split(' ');

export function fromOld(old, now = Date.now()) {
  const s = blank();
  s.ready = true; s.carried = true;
  s.xp = Math.max(0, Math.round(+old.xp) || 0);
  for (const [k, v] of Object.entries(old.xpHistory || {})) { const t = Date.parse(k); if (t && v > 0) s.days[dayKey(t)] = { xp: v }; }
  const last = Date.parse(old.lastActive);
  if (last) for (let i = 0; i < Math.min(+old.streak || 0, 2000); i++) s.days[dayKey(addDays(last, -i))] ??= { xp: 1 };
  // The old writing check passed any scribble, so these words come back soon to be tested properly.
  let n = 0;
  for (const id of Object.keys(old.mastery || {})) {
    const zh = OLD_WORDS[+String(id).replace('char_', '') - 1];
    if (!zh || zh === '.') continue;
    s.cards[zh] = { ...review(null, GOOD, addDays(now, -2)), due: addDays(now, Math.floor(n++ / 15)) };
  }
  return s;
}

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY));
    if (raw && raw.v === 2) return fill(raw);
  } catch (e) { /* damaged or blocked storage: carry on with a clean start */ }
  try {
    const old = JSON.parse(localStorage.getItem(OLD));
    if (old && (old.xp > 0 || Object.keys(old.mastery || {}).length)) return fromOld(old);
  } catch (e) { /* nothing to bring over */ }
  return blank();
}

export let state = load();
export let saveFailed = false;
export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); saveFailed = false; } catch (e) { saveFailed = true; }
}
export function reset() { const prefs = state.prefs; state = { ...blank(), prefs }; save(); }
export const backup = () => JSON.stringify(state);
export function restore(text) {
  const raw = JSON.parse(text);
  if (!raw || raw.v !== 2 || typeof raw.cards !== 'object' || typeof raw.lessons !== 'object') throw new Error('not a backup');
  state = fill(raw); save();
}

export const today = () => (state.days[dayKey()] ??= {});
// Long pauses don't count as study, so each stretch is capped.
export function addTime(sec, most = 40) { const t = today(); t.sec = (t.sec || 0) + Math.max(0, Math.min(most, sec)); }
export function addXp(n) { state.xp += n; const t = today(); t.xp = (t.xp || 0) + n; }

const active = (k) => { const d = state.days[k]; return !!d && (d.xp > 0 || d.sec >= 30); };
export function streak(now = Date.now()) {
  let n = 0, i = active(dayKey(now)) ? 0 : 1;
  while (active(dayKey(addDays(now, -i)))) { n++; i++; }
  return n;
}
export const learned = () => Object.keys(state.cards);
export const due = (now = Date.now()) => Object.keys(state.cards).filter((k) => state.cards[k].due <= now);
export const isDone = (lesson) => !!state.lessons[lesson.id];
