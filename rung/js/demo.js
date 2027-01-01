// Sample data: five weeks of believable training, produced by the real plan logic.
import { blank, dayKey, addDays, monday } from './store.js';
import { startLevels, planned, steps, progress, applyCheck, slot } from './plan.js';
import { MEALS } from './food.js';

export function sample() {
  const s = blank(), today = dayKey();
  const first = { push: 9, squat: 24, plank: 35 };
  s.profile = { goal: 'strong', focus: null, kit: ['table'], days: [1, 3, 5], minutes: 20, avoid: [], quiet: false, kg: 78 };
  s.levels = startLevels(first, s.profile);
  s.start = addDays(monday(today), -35);
  s.checks = [{ day: s.start, ...first }];
  const days = [];
  for (let k = s.start; k < today; k = addDays(k, 1)) if ([1, 3, 5].includes((new Date(k + 'T12:00')).getDay())) days.push(k);
  s.next = -1;
  let i = 0;
  days.forEach((day, n) => {
    if (n === 7) return; // one missed day: the plan simply moved on
    const x = planned(s, i), entry = { at: new Date(day + 'T18:30').getTime(), day, i, type: slot(s, i).type, title: x.title, secs: x.secs + (n * 37) % 120 - 40, sets: [], changes: [] };
    if (x.type === 'check') {
      const res = { push: 16, squat: 33, plank: 55 };
      entry.changes = applyCheck(s, res); entry.result = res; entry.before = first;
      s.checks.push({ day, ...res });
    } else {
      entry.sets = steps(x).filter((y) => y.k === 'work' && y.key).map((y, k) => ({ key: y.key, id: y.id, t: y.t, x: y.x, n: (n + k) % 11 === 5 ? Math.max(1, y.t - 1) : y.t + (y.max ? 2 : 0), max: y.max }));
      entry.changes = progress(s, x, entry.sets);
    }
    s.log.push(entry);
    i++;
  });
  s.next = i;
  for (let d = 35; d >= 0; d -= 1) {
    const k = addDays(today, -d), o = { water: d ? 4 + (d * 7) % 5 : 3, walk: d ? [0, 20, 30, 10, 40][d % 5] : 20, kg: d % 5 === 0 ? Math.round((78 - (35 - d) * 0.045 + ((d * 13) % 7) / 20) * 10) / 10 : null, meals: [] };
    if (d < 2) o.meals = ['oats', d ? 'campur' : 'chicken-rice', ...(d ? ['stir-tempeh', 'fruit'] : [])].map((id) => { const m = MEALS.find((y) => y.id === id); return { id, name: m.name, p: m.p, v: m.v, c: m.c }; });
    s.days[k] = o;
  }
  return s;
}
