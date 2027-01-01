// Everything lives on this device, in one localStorage record.
const KEY = 'rung.v1';

export const blank = () => ({
  v: 1,
  profile: null,      // { name, goal, focus, kit, days, minutes, avoid, quiet, kg }
  levels: {},         // lane or 'x:move' → { id, t }
  start: null,        // first day of the plan
  next: 0,            // how many plan sessions are behind you
  log: [],            // finished sessions, oldest first
  days: {},           // 'YYYY-MM-DD' → { water, walk, kg, meals }
  checks: [],         // { day, push, squat, plank, pull }
  live: null,         // a workout left half-way
  skips: [],          // plan sessions skipped on purpose: { b, w, type, at }
  goals: [],          // sessions a week over time: { from, n }
  prefs: { voice: 'full', count: true, rest: 1, speed: 1, pace: {}, theme: 'auto', unit: 'kg' },
});

// Saves from before plan changes were tracked: note where each session sat in the plan.
export function upgrade(s, raw = s) {
  if (raw.goals?.length || !s.profile) return s;
  const d = s.profile.days.length, moved = s.log.some((l) => l.i === -1);
  s.log.forEach((l) => { if (l.i >= 0 && l.b == null) { l.b = Math.floor(l.i / (d * 4)); l.w = Math.floor(l.i / d) % 4; } });
  if (!moved) for (let i = 0; i < s.next; i++) if (!s.log.some((l) => l.i === i)) s.skips.push({ skip: true, b: Math.floor(i / (d * 4)), w: Math.floor(i / d) % 4, at: (s.log.find((l) => l.i > i)?.at || Date.now()) - 1 });
  s.goals = [{ from: s.start || dayKey(), n: d }];
  return s;
}

let demo = false;
export let state = load();

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY));
    if (raw && raw.v === 1) return upgrade({ ...blank(), ...raw, prefs: { ...blank().prefs, ...raw.prefs } }, raw);
  } catch (e) { /* private mode or damaged data: start clean */ }
  return blank();
}

export let saveFailed = false;
export function save() {
  if (demo) return;
  try { localStorage.setItem(KEY, JSON.stringify(state)); saveFailed = false; } catch (e) { saveFailed = true; }
}
export const isDemo = () => demo;
// Sample data is kept in memory only, so it can never touch a real plan.
export function enterDemo(data) { demo = true; state = upgrade(data); }
export function leaveDemo() { demo = false; state = load(); }
export function reset() { state = blank(); save(); }

export function importBackup(text) {
  const raw = JSON.parse(text);
  if (!raw || raw.v !== 1 || !raw.profile || !Array.isArray(raw.log) || !Array.isArray(raw.profile.days)) throw new Error('not a backup');
  state = upgrade({ ...blank(), ...raw, live: null, prefs: { ...blank().prefs, ...raw.prefs } }, raw);
  save();
}

// ---------- dates (always the local calendar day) ----------
const two = (n) => String(n).padStart(2, '0');
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
export const fromKey = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const addDays = (k, n) => { const d = fromKey(k); d.setDate(d.getDate() + n); return dayKey(d); };
export const daysBetween = (a, b) => Math.round((fromKey(b) - fromKey(a)) / 864e5);
export const monday = (k) => addDays(k, -((fromKey(k).getDay() + 6) % 7));
export const fmt = (k, o) => fromKey(k).toLocaleDateString(undefined, o);

export function day(k = dayKey()) {
  const d = state.days[k] || {};
  return { water: 0, walk: 0, kg: null, meals: [], ...d };
}
export function editDay(change, k = dayKey()) {
  const d = day(k);
  change(d);
  state.days[k] = d;
  save();
}
export function latestWeight() {
  const keys = Object.keys(state.days).filter((k) => state.days[k].kg).sort();
  return keys.length ? state.days[keys[keys.length - 1]].kg : state.profile?.kg || null;
}
