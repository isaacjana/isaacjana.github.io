// Combines two copies of Rung's data. Every function takes the last copy both sides shared (base),
// this device's copy (mine) and the account's copy (theirs), so an edit or a deletion on either side survives.
// base is null the first time a device joins an account: then nothing counts as deleted.

const sorted = (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v);
export const stable = (v) => JSON.stringify(v, sorted) ?? 'null';
export const same = (a, b) => a === b || stable(a) === stable(b);

const pick = (b, m, t, clash) => (same(m, t) || same(t, b) ? m : same(m, b) ? t : clash());
const keys = (...o) => [...new Set(o.flatMap((x) => Object.keys(x || {})))];

// Things with an identity: kept unless one side deleted them.
function union(had, mine, theirs, id) {
  const m = new Map(mine.map((x) => [id(x), x])), t = new Set(theirs.map(id)), b = new Set(had);
  return [...theirs.filter((x) => m.has(id(x)) || !b.has(id(x))), ...mine.filter((x) => !t.has(id(x)) && !b.has(id(x)))];
}
// Things without one, such as two identical snacks: count them.
function tally(base, mine, theirs, first) {
  const n = (list, k) => list.filter((x) => stable(x) === k).length, out = [];
  for (const k of new Set([...theirs, ...mine].map(stable))) {
    const m = n(mine, k), t = n(theirs, k), want = first ? Math.max(m, t) : t + m - n(base, k);
    for (let i = 0; i < want; i++) out.push(JSON.parse(k));
  }
  return out;
}
function oneDay(base, mine, theirs) {
  const b = base || {}, add = (k) => (base ? Math.max(0, (theirs[k] || 0) + (mine[k] || 0) - (b[k] || 0)) : Math.max(theirs[k] || 0, mine[k] || 0));
  return { ...theirs, ...mine, water: add('water'), walk: add('walk'), kg: pick(b.kg ?? null, mine.kg ?? null, theirs.kg ?? null, () => mine.kg ?? theirs.kg), meals: tally(b.meals || [], mine.meals || [], theirs.meals || [], !base) };
}

// ---------- the two kinds of saved record ----------
// Workouts and daily notes are stored by month, so a workout only uploads its own month. Everything else is "main".
const PLAN = ['profile', 'start', 'next', 'goals'];
export const mainOf = (s) => ({ profile: s.profile, start: s.start, next: s.next, goals: s.goals, levels: s.levels, checks: s.checks, skips: s.skips, prefs: s.prefs, planAt: s.planAt || 0 });
export function monthsOf(s) {
  const out = {}, at = (day) => (out[day.slice(0, 7)] ||= { log: [], days: {} });
  s.log.forEach((l) => at(l.day).log.push(l));
  Object.entries(s.days).forEach(([k, d]) => { at(k).days[k] = d; });
  return out;
}
export const fromParts = (main, months) => ({ ...main, log: Object.values(months).flatMap((m) => m.log).sort((a, b) => a.at - b.at), days: Object.assign({}, ...Object.values(months).map((m) => m.days)) });
// What a device has to remember about the last shared copy. Workouts never change once saved, so their ids are enough.
export const brief = (m) => ({ ids: m.log.map((l) => l.at), days: m.days });
export const baseOf = (s) => ({ main: mainOf(s), months: Object.fromEntries(Object.entries(monthsOf(s)).map(([k, m]) => [k, brief(m)])) });

export function mergeMain(base, mine, theirs) {
  if (!theirs.profile) return mine;
  if (!mine.profile) return theirs;
  const b = base || {}, newer = (mine.planAt || 0) >= (theirs.planAt || 0) ? mine : theirs, group = (s) => PLAN.map((k) => s[k]);
  // The schedule moves as one piece, so a place in a three-day plan never lands in a five-day one.
  const plan = pick(base && group(b), group(mine), group(theirs), () => {
    const g = group(newer);
    if (same(mine.profile, theirs.profile) && mine.start === theirs.start) g[2] = Math.max(mine.next, theirs.next);
    return g;
  });
  const out = Object.fromEntries(PLAN.map((k, i) => [k, plan[i]]));
  const each = (k, clash) => Object.fromEntries(keys(mine[k], theirs[k]).map((x) => [x, pick(b[k]?.[x], mine[k]?.[x], theirs[k]?.[x], () => clash[k]?.[x])]).filter(([, v]) => v !== undefined));
  const list = (k) => union((b[k] || []).map(stable), mine[k] || [], theirs[k] || [], stable);
  return { ...out, levels: each('levels', newer), prefs: each('prefs', base ? mine : newer), checks: list('checks').sort((x, y) => x.day.localeCompare(y.day)), skips: list('skips').sort((x, y) => x.at - y.at), planAt: Math.max(mine.planAt || 0, theirs.planAt || 0) };
}
export function mergeMonth(base, mine, theirs, first = false) {
  const b = base || (first ? null : { ids: [], days: {} });
  const days = {};
  for (const k of keys(mine.days, theirs.days)) {
    // The same change on both sides is two changes here: a glass of water on each phone makes two glasses.
    const had = b?.days[k], x = mine.days[k], y = theirs.days[k];
    const d = same(y, had) ? x : same(x, had) ? y : oneDay(b ? had || {} : null, x || {}, y || {});
    if (d) days[k] = d;
  }
  return { log: union(b?.ids || [], mine.log, theirs.log, (l) => l.at).sort((x, y) => x.at - y.at), days };
}
export function mergeAll(base, mine, theirs) {
  const m = monthsOf(mine), t = monthsOf(theirs), none = { log: [], days: {} };
  const months = Object.fromEntries(keys(m, t).map((k) => [k, mergeMonth(base?.months[k], m[k] || none, t[k] || none, !base)]));
  return fromParts(mergeMain(base?.main, mainOf(mine), mainOf(theirs)), months);
}
