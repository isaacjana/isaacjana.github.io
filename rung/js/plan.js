// The coach's brain: where you start, what today looks like, and how the plan reacts to you.
import { MOVES, LANES, ladder, byGroup } from './moves.js';
import { dayKey, addDays, daysBetween, monday, fromKey } from './store.js';

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const near = (n, step) => Math.round(n / step) * step;
export const stepFor = (m) => (m.type === 'hold' ? 5 : m.hi >= 20 ? 2 : 1);

// ---------- harder versions, for when a ladder runs out ----------
// The order is slow lowering, then a pause, then a backpack in small steps.
const PACKS = [3, 5, 8, 10];
const packCue = (m, kg) => (m.lane === 'squat' || m.id === 'one-leg-rdl' ? `Hug a backpack of about ${kg} kg to your chest.`
  : m.kit === 'table' ? `Wear a snug backpack of about ${kg} kg on your front.` : `Wear a snug backpack of about ${kg} kg.`);
const canLoad = (m) => (m.lane === 'push' && m.id !== 'wall-push') || m.lane === 'squat' || ['door-row', 'table-row-bent', 'table-row', 'raised-row', 'chin-up', 'pull-up', 'l-pull-up', 'one-leg-rdl', 'calf-raise'].includes(m.id);
export function tiers(m, p) {
  if (m.type === 'hold') return [];
  const out = [];
  if (!['nordic', 'negative-pull'].includes(m.id)) out.push({ kind: 'slow', name: 'slow lower', cue: 'Take three seconds on the way down.' });
  out.push({ kind: 'pause', name: 'with a pause', cue: 'Stop for two seconds at the hardest point.' });
  if (canLoad(m) && !p.avoid.length) PACKS.forEach((kg) => out.push({ kind: 'load', name: `${kg} kg backpack`, cue: packCue(m, kg) }));
  return out;
}
export const tier = (m, x, p) => (x ? tiers(m, p)[x - 1] || null : null);
export const fullName = (m, x, p) => { const v = tier(m, x, p); return v ? `${m.name}, ${v.name}` : m.name; };

// Which half of the movement is the way down.
const lowersFirst = (m) => ['push', 'squat', 'press'].includes(m.lane) || ['one-leg-rdl', 'sliding-curl'].includes(m.id);
// The animation and base rep time of a move, with the slow lower or the pause built in.
export function version(m, x, p) {
  const v = tier(m, x, p);
  if (!v || v.kind === 'load') return { anim: m.anim, secs: m.tempo };
  const f = m.anim.frames;
  if (f.length !== 2) return { anim: m.anim, secs: m.tempo + 2 };
  const each = m.tempo / (f[0][1] + f[1][1]), a = f[0][1] * each, b = f[1][1] * each;
  if (v.kind === 'pause') return { anim: { ...m.anim, frames: [[f[0][0], a], [f[1][0], 2], [f[1][0], b]] }, secs: a + b + 2 };
  const down = lowersFirst(m), na = down ? Math.max(3, a) : a, nb = down ? b : Math.max(3, b);
  return { anim: { ...m.anim, frames: [[f[0][0], na], [f[1][0], nb]] }, secs: na + nb };
}
// Seconds per rep: the move's own rhythm, your overall speed, then your tweak for this move.
export const PACE = { step: 0.5, min: 1.5, max: 12 };
export function repSecs(m, x, state) {
  const { speed = 1, pace = {} } = state.prefs;
  const secs = version(m, x, state.profile).secs * speed + (pace[m.id] || 0);
  return Math.round(clamp(secs, Math.min(PACE.min, m.tempo), PACE.max) * 10) / 10;
}

// ---------- cardio intervals: [seconds on, seconds off] ----------
const INTERVALS = [[20, 20], [25, 20], [30, 20], [35, 20], [40, 20], [45, 20], [45, 15], [45, 10]];
const stage = (lv) => { const i = INTERVALS.findIndex(([t, r]) => t === (lv?.t ?? 30) && r === (lv?.r ?? 20)); return i < 0 ? 2 : i; };

// ---------- what this person can do ----------
const blocked = (p) => [...(p.avoid || []), ...(p.quiet ? ['jump'] : [])];
export const allowed = (m, p) => !m.avoid.some((a) => blocked(p).includes(a));

// Rungs available to this person, in order of difficulty.
export function rungs(lane, p) {
  let list = ladder(lane, p.kit).filter((m) => allowed(m, p));
  if (!list.length) list = ladder(lane, p.kit.filter((k) => k !== 'bar')).filter((m) => allowed(m, p));
  return list;
}

// A few numbers in, a starting rung and target for every ladder out.
export function startLevels(check, p) {
  const push = check.push ?? 3, squat = check.squat ?? 18, plank = check.plank ?? 20, pull = check.pull ?? 0;
  const part = (n, k = 0.65) => Math.round(n * k);
  const want = {
    push: push < 1 ? ['incline-push', 6] : push < 6 ? ['knee-push', 8] : push < 15 ? ['push-up', part(push)] : push < 26 ? ['close-push', part(push, 0.5)] : ['decline-push', 8],
    squat: squat < 15 ? ['chair-squat', 8] : squat < 30 ? ['squat', 12] : squat < 45 ? ['split-squat', 8] : ['bulgarian', 8],
    hinge: squat < 15 ? ['bridge', 10] : squat < 30 ? ['bridge', 14] : squat < 45 ? ['one-leg-bridge', 8] : ['one-leg-rdl', 8],
    core: plank < 20 ? ['dead-bug', 6] : plank < 45 ? ['plank', near(plank * 0.7, 5)] : plank < 90 ? ['hollow', 20] : ['leg-raise', 10],
    press: push < 6 ? ['wall-slide', 8] : push < 15 ? ['pike-hold', 20] : push < 26 ? ['pike-push', 5] : ['raised-pike', 5],
    pull: p.kit.includes('bar')
      ? (pull < 1 ? ['dead-hang', 20] : pull < 5 ? ['negative-pull', 4] : pull < 10 ? ['chin-up', part(pull)] : ['pull-up', part(pull, 0.5)])
      : p.kit.includes('table') ? (push < 1 ? ['door-row', 8] : push < 15 ? ['table-row-bent', 6] : ['table-row', 6]) : (push < 6 ? ['prone-pull', 8] : ['door-row', 10]),
  };
  const out = {};
  for (const lane of Object.keys(LANES)) {
    const [id, t] = want[lane], m = MOVES[id];
    out[lane] = { id, t: clamp(t, m.lo, m.hi) };
  }
  return out;
}

// A single move with nothing above it may use harder versions, or longer holds.
export const ceiling = (m, top) => (m.type === 'hold' && top ? m.hi * 2 : m.hi);
const fit = (m, lv, top, p) => ({ t: clamp(lv?.t ?? m.lo, m.lo, ceiling(m, top)), x: top ? Math.min(lv?.x || 0, tiers(m, p).length) : 0 });
export const isTop = (state, key, id) => key.startsWith('x:') || rungs(key, state.profile).at(-1)?.id === id;

// The rung to train now. If today's settings rule it out, step down to the nearest one that fits.
export function current(state, key) {
  const p = state.profile;
  if (key.startsWith('x:')) {
    const m = MOVES[key.slice(2)];
    return allowed(m, p) ? { key, m, ...fit(m, state.levels[key], true, p) } : null;
  }
  const list = rungs(key, p);
  if (!list.length) return null;
  const lv = state.levels[key];
  const hit = list.find((m) => m.id === lv?.id);
  if (hit) return { key, m: hit, ...fit(hit, lv, hit === list.at(-1), p) };
  const full = ladder(key, p.kit).map((m) => m.id);
  const at = full.indexOf(lv?.id);
  const lower = at < 0 ? null : list.filter((m) => full.indexOf(m.id) < at).pop();
  if (lower) return { key, m: lower, t: lower.hi, x: 0 };
  if (at < 0) {
    const s = startLevels(state.checks[state.checks.length - 1] || {}, p)[key];
    const m = list.find((x) => x.id === s.id);
    if (m) return { key, m, t: s.t, x: 0 };
  }
  return { key, m: list[0], t: list[0].lo, x: 0 };
}

// ---------- building a session ----------
const TEMPLATES = {
  A: ['Push and squat', ['push', 'squat', 'pull', 'core', 'hinge', 'press']],
  B: ['Pull and hinge', ['pull', 'hinge', 'push', 'x:side-plank', 'squat', 'press']],
  C: ['Whole body', ['squat', 'push', 'pull', 'hinge', 'core', 'press']],
  U1: ['Upper body', ['push', 'pull', 'press', 'core', 'x:superman', 'x:side-plank']],
  U2: ['Upper body, pull first', ['pull', 'push', 'core', 'press', 'x:side-plank', 'x:superman']],
  L1: ['Lower body', ['squat', 'hinge', 'core', 'x:calf-raise', 'x:bird-dog', 'x:side-plank']],
  L2: ['Lower body, hinge first', ['hinge', 'squat', 'x:side-plank', 'x:calf-raise', 'core', 'x:bird-dog']],
  core: ['Core', ['core', 'x:side-plank', 'x:bird-dog', 'x:superman', 'hinge']],
};
function pattern(p) {
  const d = p.days.length;
  if (d <= 2) return ['A', 'B'].slice(0, Math.max(1, d));
  if (d === 3) return p.goal === 'fit' ? ['A', 'cardio', 'B'] : ['A', 'B', 'C'];
  if (d === 4) return p.goal === 'fit' ? ['U1', 'L1', 'cardio', 'C'] : ['U1', 'L1', 'U2', 'L2'];
  if (d === 5) return ['U1', 'L1', 'cardio', 'U2', 'L2'];
  return ['U1', 'L1', 'cardio', 'U2', 'L2', 'loose', 'loose'].slice(0, d);
}

export const WEEKS = [
  { name: 'Settle in', note: 'Learn the moves. Stop with two good reps left.' },
  { name: 'Build', note: 'Targets follow what you did last week.' },
  { name: 'Push', note: 'In the last round, do as many good reps as you can.' },
  { name: 'Ease off', note: 'Lighter on purpose, then a check-in to reset your levels.' },
];

const workSecs = (m, it, state) => (m.type === 'hold' ? it.t : it.t * repSecs(m, it.x, state)) * (m.side === 'each' ? 2 : 1);
const READY = 6;

// Open-ended last rounds only make sense for reps that work both sides at once.
export const openEnded = (m) => m.type === 'reps' && m.side !== 'each' && !m.group?.startsWith('cardio');

// Flatten a session into the steps the player walks through.
export function steps(s) {
  const out = [];
  s.blocks.forEach((b, bi) => {
    for (let r = 0; r < b.rounds; r++) {
      b.items.forEach((it, i) => {
        const first = !out.length;
        const afterSet = b.soft && i === 0 && !!out[out.length - 1]?.key; // time to log the last set
        const rest = first ? 10 : afterSet ? 20 : b.soft ? READY : i === 0 ? (r === 0 ? Math.max(b.rest, 30) : b.roundRest) : b.rest;
        out.push({ k: 'rest', secs: rest, ready: first || (!!b.soft && !afterSet), block: bi });
        out.push({ k: 'work', id: it.id, key: it.key || null, t: it.t, x: it.x || 0, block: bi, round: r, rounds: b.rounds, max: !!b.max && r === b.rounds - 1 && !!it.key && openEnded(MOVES[it.id]) });
      });
    }
  });
  return out;
}
export function estimate(s, state) {
  return steps(s).reduce((n, x) => n + (x.k === 'rest' ? x.secs : workSecs(MOVES[x.id], x, state)), 0);
}

const pickSome = (list, n, seed) => list.length ? Array.from({ length: Math.min(n, list.length) }, (_, i) => list[(seed * 2 + i) % list.length]) : [];

function around(p, mins, seed, lower) {
  const ok = (ids) => ids.map((id) => MOVES[id]).filter((m) => allowed(m, p));
  const warmIds = lower ? ['march', 'squat-reach', 'leg-swing', 'cat-cow', 'arm-circle'] : ['march', 'arm-circle', 'cat-cow', 'squat-reach', 'leg-swing'];
  const nWarm = mins <= 10 ? 2 : mins <= 20 ? 3 : 4, nCool = mins <= 10 ? 1 : mins <= 20 ? 2 : 3;
  const cool = ok(['child-pose', 'hip-stretch', 'cobra', 'forward-fold', 'figure-four', 'breathing']);
  return {
    warm: { name: 'Warm-up', rounds: 1, soft: true, rest: 0, items: ok(warmIds).slice(0, nWarm).map((m) => ({ id: m.id, t: m.side === 'each' ? 15 : 30 })) },
    cool: { name: 'Cool-down', rounds: 1, soft: true, rest: 0, items: pickSome(cool, nCool, seed).map((m) => ({ id: m.id, t: m.side === 'each' ? 20 : 30 })) },
  };
}

function cardioMoves(p, n, seed, quiet) {
  const q = quiet ? { ...p, quiet: true } : p;
  const list = byGroup('cardio').filter((m) => allowed(m, q) && (!quiet || m.quiet));
  return pickSome(list, n, seed);
}

export function build(state, type, { minutes, week = 0, seed = 0, easy = false, quiet = false } = {}) {
  const p = state.profile, mins = minutes || p.minutes;
  const light = easy || week === 3;
  const scale = (m, t) => (light ? Math.max(m.type === 'hold' ? 10 : 2, m.type === 'hold' ? near(t * 0.8, 5) : Math.round(t * 0.8)) : t);
  const restBase = (p.goal === 'lean' ? 30 : p.goal === 'strong' || p.goal === 'skill' ? 50 : 40) * (state.prefs.rest || 1);

  if (type === 'loose') {
    const list = ['cat-cow', 'squat-reach', 'hip-stretch', 'child-pose', 'cobra', 'forward-fold', 'leg-swing', 'figure-four', 'breathing'].map((id) => MOVES[id]).filter((m) => allowed(m, p));
    const s = { type, title: 'Loosen up', blocks: [{ name: 'Flow', rounds: 1, soft: true, rest: 0, items: list.map((m) => ({ id: m.id, t: m.side === 'each' ? 25 : 40 })) }] };
    while (estimate(s, state) < mins * 60 - 90 && s.blocks[0].items[0].t < 70) s.blocks[0].items.forEach((i) => { i.t += 5; });
    while (estimate(s, state) > mins * 60 + 30 && s.blocks[0].items.length > 4) s.blocks[0].items.splice(-2, 1);
    while (estimate(s, state) * (1 + 1 / s.blocks[0].rounds) < mins * 60 + 60 && s.blocks[0].rounds < 3) s.blocks[0].rounds++;
    return done(s, state);
  }

  const { warm, cool } = around(p, mins, seed, type.startsWith?.('L'));
  const [interval, gap] = INTERVALS[stage(state.levels.cardio)];

  if (type === 'cardio') {
    const moves = cardioMoves(p, mins <= 10 ? 3 : 4, seed, quiet);
    const s = { type, title: quiet ? 'Quiet cardio' : 'Heart and lungs', blocks: [warm, { name: 'Intervals', rounds: 2, rest: gap, roundRest: 45, items: moves.map((m) => ({ id: m.id, key: 'cardio', t: light ? 20 : interval })) }, cool] };
    while (estimate(s, state) < mins * 60 - 60 && s.blocks[1].rounds < 7) s.blocks[1].rounds++;
    return done(s, state);
  }

  // Strength. The chosen skill always goes first, while you are fresh.
  const [title, base] = TEMPLATES[type];
  let keys = base;
  if (p.goal === 'skill' && p.focus && type !== 'core') keys = [p.focus, ...base.filter((k) => k !== p.focus)];
  // If sore spots thin a session out, borrow from the other ladders.
  const spare = ['core', 'hinge', 'squat', 'push', 'pull', 'x:bird-dog', 'x:side-plank', 'x:calf-raise'];
  const wantN = mins <= 10 ? 3 : mins <= 20 ? 4 : mins <= 30 ? 5 : 6;
  const good = keys.map((k) => current(state, k)).filter(Boolean);
  const pool = good.length >= wantN ? good : [...new Set([...keys, ...spare])].map((k) => current(state, k)).filter(Boolean).slice(0, 6);
  const finish = p.goal === 'lean' ? (mins >= 20 ? 1 : 0) : p.goal !== 'strong' && mins >= 30 && type !== 'core' ? 1 : 0;
  const finisher = finish && !light
    ? { name: 'Finisher', rounds: mins >= 30 ? 2 : 1, rest: Math.min(15, gap), roundRest: 20, items: cardioMoves(p, 3, seed, quiet).map((m) => ({ id: m.id, key: 'cardio', t: interval })) } : null;

  let best = null;
  for (let n = Math.min(3, pool.length); n <= Math.min(6, pool.length); n++) {
    for (let rounds = 2; rounds <= 4; rounds++) {
      const items = pool.slice(0, n).map(({ key, m, t, x }) => ({ id: m.id, key, t: scale(m, t), x }));
      const cut = n <= 3 ? n : Math.ceil(n / 2);
      const mk = (name, part) => ({ name, rounds, rest: restBase * (n <= 3 ? 0.7 : 0.8), roundRest: restBase, items: part, max: week === 2 && !easy });
      const s = { type, title, blocks: [warm, mk(n > 3 ? 'Main set' : 'Circuit', items.slice(0, cut)), ...(n > cut ? [mk('Second set', items.slice(cut))] : []), ...(finisher ? [finisher] : []), cool] };
      s.blocks.forEach((b) => { b.rest = near(b.rest, 5); if (b.roundRest) b.roundRest = near(b.roundRest, 5); });
      const over = estimate(s, state) / 60 - mins * (light ? 0.8 : 1);
      const cost = (over > 1.5 ? over * 3 : Math.abs(over)) + Math.abs(n - wantN) * 1.4 + Math.abs(rounds - (light ? 2 : mins <= 10 ? 2 : 3)) * 1.1;
      if (!best || cost < best.cost) best = { s, cost };
    }
  }
  return done(best.s, state);
}
const done = (s, state) => { s.blocks = s.blocks.filter((b) => b.items.length); s.secs = estimate(s, state); return s; };

// ---------- the calendar ----------
export const perWeek = (p) => p.days.length;
export const perBlock = (p) => perWeek(p) * 4;

// Where session number i sits: block, week, and what it is.
export function slot(state, i) {
  const p = state.profile, d = perWeek(p);
  const block = Math.floor(i / (d * 4)), week = Math.floor(i / d) % 4, n = i % d;
  return { i, block, week, n, type: week === 3 && n === d - 1 ? 'check' : pattern(p)[n] };
}
export const titleOf = (type, state) => (type === 'check' ? 'Check-in' : type === 'cardio' ? 'Heart and lungs' : type === 'loose' ? 'Loosen up' : TEMPLATES[type][0]);

const lastDay = (state) => state.log[state.log.length - 1]?.day || null;
export const awayFor = (state) => (lastDay(state) ? daysBetween(lastDay(state), dayKey()) : 0);

export function planned(state, i, minutes) {
  const s = slot(state, i);
  if (s.type === 'check') return { ...checkIn(state), i, week: s.week, block: s.block };
  const easy = i === state.next && awayFor(state) >= 10;
  return { ...build(state, s.type, { minutes, week: s.week, seed: i, easy }), i, week: s.week, block: s.block, easy };
}
export function checkIn(state) {
  const tests = [
    { id: 'push-up', field: 'push', mode: 'count', ask: 'As many push-ups as you can with good form. Zero is a fine answer.' },
    { id: 'squat', field: 'squat', mode: 'timed', secs: 60, ask: 'As many squats as you can in one minute.' },
    { id: 'plank', field: 'plank', mode: 'watch', ask: 'Hold a forearm plank until your hips start to drop.' },
  ].filter((t) => t.id !== 'squat' || !state.profile.avoid.includes('knee'));
  if (state.profile.kit.includes('bar') && !state.profile.avoid.includes('shoulder')) tests.push({ id: 'pull-up', field: 'pull', mode: 'count', ask: 'As many pull-ups as you can from a full hang.' });
  return { type: 'check', title: 'Check-in', tests, blocks: [], secs: 480 };
}

// Missed days never pile up: the next session simply moves to the next training day.
export function dates(state, count) {
  const p = state.profile, out = [];
  let k = dayKey();
  if (state.log.some((l) => l.day === k && l.i != null)) k = addDays(k, 1);
  for (let guard = 0; out.length < count && guard < 400; guard++, k = addDays(k, 1)) if (p.days.includes(fromKey(k).getDay())) out.push(k);
  return out;
}

export function weekStats(state, k = dayKey()) {
  const from = monday(k), to = addDays(from, 6);
  // Judge each week by the goal you had then. In a week where you changed it, the smaller one counts.
  const before = state.goals.filter((g) => g.from <= from).at(-1), during = state.goals.filter((g) => g.from > from && g.from <= to);
  const list = state.log.filter((l) => l.day >= from && l.day <= to);
  let goal = Math.min(...[before, ...during].filter(Boolean).map((g) => g.n), before || during.length ? Infinity : perWeek(state.profile));
  if (state.start && state.start > from && state.start <= to) goal = Math.max(1, Math.min(goal, state.profile.days.filter((d) => addDays(from, (d + 6) % 7) >= state.start).length));
  return { from, count: new Set(list.map((l) => l.day)).size, goal, secs: list.reduce((n, l) => n + l.secs, 0) };
}
// Weeks in a row where you met your own goal. The current week only ever adds.
export function weekStreak(state) {
  if (!state.start) return 0;
  const now = weekStats(state);
  let n = now.count >= now.goal ? 1 : 0;
  for (let k = addDays(now.from, -7); addDays(k, 6) >= state.start; k = addDays(k, -7)) {
    const w = weekStats(state, k);
    if (w.count < w.goal) break;
    n++;
  }
  return n;
}

// ---------- learning from a finished session ----------
// sets: [{ key, id, t, n, max }], feel: { key: 'easy' | 'right' | 'hard' }
export function progress(state, session, sets, feel = {}) {
  const p = state.profile, changes = [];
  const light = session.week === 3 || session.easy;
  for (const key of [...new Set(sets.map((s) => s.key).filter(Boolean))]) {
    const mine = sets.filter((s) => s.key === key);
    const last = mine[mine.length - 1], f = feel[key];
    if (key === 'cardio') {
      // "Too easy" moves up at once. Otherwise two full sessions in a row earn the next step.
      // Ending an interval a few seconds early still counts as full.
      const at = stage(state.levels.cardio), full = mine.every((s) => s.n >= s.t * 0.8);
      let run = light ? state.levels.cardio?.run || 0 : full && f !== 'hard' ? (state.levels.cardio?.run || 0) + 1 : 0, to = at;
      if (f === 'hard') to = at - 1;
      else if (full && (f === 'easy' || run >= 2)) to = at + 1;
      to = clamp(to, 0, INTERVALS.length - 1);
      if (to !== at) { run = 0; changes.push({ key, label: 'Cardio intervals', from: { t: INTERVALS[at][0], r: INTERVALS[at][1] }, to: { t: INTERVALS[to][0], r: INTERVALS[to][1] }, hold: true }); }
      state.levels.cardio = { t: INTERVALS[to][0], r: INTERVALS[to][1], run };
      continue;
    }
    const now = current(state, key);
    if (!now) continue;
    // If a move was swapped mid-session, the swap becomes the level.
    const m = MOVES[last.id], lx = last.x || 0, same = mine.filter((s) => s.id === last.id && (s.x || 0) === lx);
    const swapped = m.id !== now.m.id || lx !== now.x;
    const baseT = swapped ? clamp(last.t, m.lo, m.hi) : now.t;
    const step = stepFor(m);
    const met = same.every((s) => s.n >= s.t), poor = same.some((s) => s.n < s.t * 0.75);
    const extra = Math.max(0, ...same.filter((s) => s.max).map((s) => s.n - s.t));
    let move = 0;
    if (f === 'easy' && met) move = 2;
    else if (f === 'hard') move = met ? 0 : -1;
    else if (poor) move = -1;
    else if (met) move = extra >= step * 3 ? 2 : 1;
    if (light && f !== 'easy') move = Math.min(0, move);
    let id = m.id, t = baseT + move * step, x = lx;
    const list = key.startsWith('x:') ? [m] : rungs(key, p), at = list.findIndex((x) => x.id === id);
    const mid = (y) => near((y.lo + y.hi) / 2, y.type === 'hold' ? 5 : 1), up = list[at + 1];
    if (t > ceiling(m, !up)) {
      if (up) { id = up.id; t = up.lo; x = 0; } else if (x < tiers(m, p).length) { x++; t = m.lo; } else t = ceiling(m, true);
    } else if (t < m.lo && x > 0) {
      x--; t = mid(m);
    } else if (t < m.lo) {
      const down = at > 0 ? list[at - 1] : null;
      if (down) { id = down.id; t = mid(down); } else t = m.lo;
    }
    const to = { id, t, x };
    if (id !== now.m.id || t !== now.t || x !== now.x) {
      const order = list.map((x) => x.id);
      changes.push({ key, from: { id: now.m.id, t: now.t, x: now.x }, to, tier: id === now.m.id ? Math.sign(x - now.x) : 0, up: order.indexOf(id) > order.indexOf(now.m.id), down: order.indexOf(id) < order.indexOf(now.m.id) });
    }
    state.levels[key] = to;
  }
  return changes;
}

// A check-in can only move you up. Everyday sessions handle easing back.
export function applyCheck(state, check) {
  const fresh = startLevels(check, state.profile), changes = [];
  const tested = { push: 'push', press: 'push', squat: 'squat', hinge: 'squat', core: 'plank', pull: state.profile.kit.includes('bar') ? 'pull' : 'push' };
  for (const lane of Object.keys(LANES)) {
    if (check[tested[lane]] == null) continue;
    const now = current(state, lane);
    if (!now) continue;
    const order = rungs(lane, state.profile).map((m) => m.id);
    const a = order.indexOf(now.m.id), b = order.indexOf(fresh[lane].id);
    if (b > a || (b === a && !now.x && fresh[lane].t > now.t)) {
      changes.push({ key: lane, from: { id: now.m.id, t: now.t }, to: fresh[lane], up: b > a });
      state.levels[lane] = fresh[lane];
    }
  }
  return changes;
}

// One step easier or harder from here: a version of the same move first, then the next rung.
export function neighbour(state, id, dir, x = 0) {
  const m = MOVES[id], mid = (y) => near((y.lo + y.hi) / 2, stepFor(y));
  if (!m.lane) return null;
  const list = rungs(m.lane, state.profile), at = list.findIndex((y) => y.id === id);
  if (at < 0) return null;
  if (dir < 0 && x > 0) return { m, x: x - 1, t: mid(m) };
  const to = list[at + dir];
  if (to) return { m: to, x: 0, t: dir > 0 ? to.lo : mid(to) };
  return dir > 0 && x < tiers(m, state.profile).length ? { m, x: x + 1, t: m.lo } : null;
}

// ---------- personal bests ----------
// The best set of every move and version, from workouts and check-ins. Cardio is timed for you, so it has none.
const TESTS = { push: 'push-up', squat: 'squat', plank: 'plank', pull: 'pull-up' };
export const bestKey = (id, x) => `${id}|${x || 0}`;
export function bests(log) {
  const out = new Map();
  const put = (id, x, n, day) => { const k = bestKey(id, x), was = out.get(k); if (MOVES[id] && n > 0 && (!was || n > was.n)) out.set(k, { id, x: x || 0, n, day }); };
  for (const l of log) {
    l.sets.forEach((s) => { if (s.key !== 'cardio') put(s.id, s.x, s.n, l.day); });
    Object.entries(l.result || {}).forEach(([f, n]) => put(TESTS[f], 0, n, l.day));
  }
  return out;
}
// Sets that beat an earlier best. A first try at a move sets the mark quietly.
export function newBests(log, entry) {
  const old = bests(log), now = bests([entry]);
  return [...now].filter(([k, b]) => old.has(k) && b.n > old.get(k).n).map(([k, b]) => ({ id: b.id, x: b.x, n: b.n, was: old.get(k).n }));
}

export const amount = (m, t) => (m.type === 'hold' ? `${t} s` : `${t}`) + (m.side ? ' each side' : m.type === 'hold' ? '' : ' reps');
