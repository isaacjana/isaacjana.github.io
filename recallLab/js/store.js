// Everything lives in this browser's localStorage under one key.
import { parseDay } from './logic.js';

const KEY = 'recallLab.v1';
export const COLOURS = ['yellow', 'green', 'pink', 'blue', 'orange'];
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const blankState = () => ({ v: 1, courses: [], topics: [], cards: [], log: {}, typing: false });

const str = (v, max = 5000) => (typeof v === 'string' ? v.slice(0, max) : '');
const int = v => (Number.isFinite(v) ? Math.max(0, Math.round(v)) : 0);
// Accepts anything (an old save, a backup file) and returns a state the app can rely on, or null if it is not ours.
export function clean(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.courses) || !Array.isArray(raw.topics) || !Array.isArray(raw.cards)) return null;
  const seen = new Set();
  const own = o => o && typeof o === 'object' && typeof o.id === 'string' && /^[\w-]{1,60}$/.test(o.id) && !seen.has(o.id) && seen.add(o.id);
  const s = blankState();
  s.courses = raw.courses.filter(own).map((c, i) => ({ id: c.id, name: str(c.name, 80) || 'Untitled course', exam: parseDay(c.exam) == null ? null : c.exam, colour: COLOURS.includes(c.colour) ? c.colour : COLOURS[i % COLOURS.length] }));
  const courseIds = new Set(s.courses.map(c => c.id));
  s.topics = raw.topics.filter(t => own(t) && courseIds.has(t.course)).map(t => ({ id: t.id, course: t.course, name: str(t.name, 120) || 'Untitled topic', notes: str(t.notes, 400000), skip: (Array.isArray(t.skip) ? t.skip : []).filter(x => typeof x === 'string') }));
  const topicIds = new Set(s.topics.map(t => t.id));
  s.cards = raw.cards.filter(c => own(c) && topicIds.has(c.topic)).map(c => {
    const card = { id: c.id, topic: c.topic, type: c.type === 'blank' ? 'blank' : 'qa', src: typeof c.src === 'string' ? c.src : null, ctx: str(c.ctx, 200), srs: null };
    if (card.type === 'blank') Object.assign(card, { text: str(c.text, 20000), s: int(c.s), e: int(c.e) });
    else Object.assign(card, { front: str(c.front), back: str(c.back, 20000) });
    const r = c.srs;
    if (r && [r.first, r.last, r.ivl, r.g].every(Number.isFinite)) card.srs = { first: int(r.first), last: int(r.last), ivl: Math.max(1, int(r.ivl)), g: Math.min(2, int(r.g)), reps: int(r.reps), lapses: int(r.lapses) };
    return card;
  }).filter(c => (c.type === 'blank' ? c.e > c.s && c.e <= c.text.length : c.front && c.back));
  if (raw.log && typeof raw.log === 'object') for (const [d, l] of Object.entries(raw.log)) if (/^\d{1,6}$/.test(d) && l) s.log[d] = { n: int(l.n), ms: int(l.ms) };
  s.typing = raw.typing === true;
  return s;
}

export let state = blankState();
let onError = () => {}, afterSave = () => {};
export const onSaved = fn => { afterSave = fn; };

export function load(errorHandler) {
  onError = errorHandler || onError;
  let raw = null;
  try { raw = localStorage.getItem(KEY); } catch { onError('This browser is blocking storage, so nothing you add will be kept.'); }
  if (!raw) { state = blankState(); return; }
  let good = null;
  try { good = clean(JSON.parse(raw)); } catch { /* handled below */ }
  if (good) { state = good; return; }
  try { localStorage.setItem(KEY + '.damaged', raw); } catch { /* nothing more we can do */ }
  state = blankState();
  onError('Your saved cards could not be read. A copy has been kept in this browser.');
}
export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); afterSave(); return true; }
  catch { onError('Not saved: this browser’s storage is full. Download a backup from Settings, then remove a course.'); return false; }
}
export const snapshot = () => JSON.stringify(state);
export function restore(json) { state = clean(typeof json === 'string' ? JSON.parse(json) : json) || state; save(); }
export function onOtherTab(fn) { addEventListener('storage', e => { if (e.key === KEY) { load(); fn(); } }); }

/* ---------- lookups ---------- */
export const course = id => state.courses.find(c => c.id === id);
export const topic = id => state.topics.find(t => t.id === id);
export const topicsOf = courseId => state.topics.filter(t => t.course === courseId);
export const cardsOf = topicId => state.cards.filter(c => c.topic === topicId);
export function cardsByCourse() {
  const where = new Map(state.topics.map(t => [t.id, t.course])), out = new Map(state.courses.map(c => [c.id, []]));
  for (const c of state.cards) out.get(where.get(c.topic))?.push(c);
  return out;
}
export const examDay = c => parseDay(c.exam);

export function removeCourse(id) {
  const gone = new Set(topicsOf(id).map(t => t.id));
  state.cards = state.cards.filter(c => !gone.has(c.topic));
  state.topics = state.topics.filter(t => t.course !== id);
  state.courses = state.courses.filter(c => c.id !== id);
}
export function removeTopic(id) {
  state.cards = state.cards.filter(c => c.topic !== id);
  state.topics = state.topics.filter(t => t.id !== id);
}
export const removeCards = ids => { const gone = new Set(ids); state.cards = state.cards.filter(c => !gone.has(c.id)); };

// Notes unsaved when the page closed
const draftKey = id => `${KEY}.draft.${id}`;
export const draft = {
  get(id) { try { return JSON.parse(localStorage.getItem(draftKey(id))); } catch { return null; } },
  set(id, v) { try { localStorage.setItem(draftKey(id), JSON.stringify(v)); } catch { /* the draft is only a safety net */ } },
  clear(id) { try { localStorage.removeItem(draftKey(id)); } catch { /* as above */ } },
};
