import { state, save, saveFailed, isDemo, enterDemo, leaveDemo, reset, importBackup, day, editDay, dayKey, addDays, daysBetween, fmt, fromKey, monday, latestWeight } from './store.js';
import { MOVES, LANES, byGroup } from './moves.js';
import { Figure, still } from './figure.js';
import { startLevels, current, rungs, planned, build, checkIn, estimate, slot, titleOf, perBlock, perWeek, dates, weekStats, weekStreak, WEEKS, neighbour, amount, tiers, tier, fullName, version, repSecs, isTop, ceiling, bests, bestKey } from './plan.js';
import { MEALS, targets, sum } from './food.js';
import { Player, CheckIn, howTo } from './player.js';
import { $, esc, icon, toast, sheet, closeSheets, choices, stepper, low } from './ui.js';
import { sample } from './demo.js';
import * as cloud from './sync.js';

const root = $('#root');
const PREVIEW = document.documentElement.dataset.preview === '1'; // downloads are blocked inside a preview frame
const TABS = [['today', 'Today'], ['plan', 'Plan'], ['moves', 'Moves'], ['food', 'Food'], ['progress', 'Progress']];
let tab = 'today', minutes = null, draft = null, mealFilter = 'all', allBests = false;

const mins = (secs) => Math.max(1, Math.round(secs / 60));
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const half = (n) => (n % 1 ? `${Math.floor(n) || ''}½` : String(n));
const lb = () => state.prefs.unit === 'lb';
const showKg = (kg) => (lb() ? Math.round(kg * 2.20462 * 10) / 10 : Math.round(kg * 10) / 10);
const unit = () => (lb() ? 'lb' : 'kg');
const theme = () => {
  const t = state.prefs.theme, r = document.documentElement;
  if (t === 'auto') delete r.dataset.theme; else r.dataset.theme = t;
};
const thumb = (m, cls = '') => `<span class="thumb ${cls}">${still(m.anim)}</span>`;
const nameOf = (m, x) => fullName(m, x, state.profile);
const score = (m, n) => `${n} ${m.type === 'hold' ? 's' : n === 1 ? 'rep' : 'reps'}`;

// ---------- sessions ----------
function session() {
  const key = [state.next, minutes, JSON.stringify(state.profile), JSON.stringify(state.levels), state.prefs.rest, state.prefs.speed, JSON.stringify(state.prefs.pace), dayKey()].join('|');
  if (draft?.key !== key) draft = { key, s: planned(state, state.next, minutes) };
  return draft.s;
}
function start(s, resume = null) {
  closeSheets();
  const opts = { resume, onDone: finished, onLeave: render };
  if (s.type === 'check') new CheckIn(s, opts); else new Player(s, opts);
}
const mainMoves = (s) => (s.type === 'check' ? s.tests.map((t) => MOVES[t.id]) : s.blocks.filter((b) => !b.soft || s.type === 'loose').flatMap((b) => b.items).map((i) => MOVES[i.id]));

// ---------- views ----------
const head = (title, right = '') => `<header class="top"><h1>${title}</h1>${right || `<button class="round" data-act="settings" aria-label="Settings">${icon('gear')}</button>`}</header>`;

function today() {
  const s = session(), k = dayKey(), w = weekStats(state);
  const doneToday = state.log.filter((l) => l.day === k), planDone = doneToday.some((l) => l.i != null);
  const isDay = state.profile.days.includes(new Date().getDay());
  const nextDay = dates(state, 1)[0];
  const sl = slot(state, state.next), wk = WEEKS[sl.week];
  const when = nextDay === k ? 'today' : nextDay === addDays(k, 1) ? 'tomorrow' : fmt(nextDay, { weekday: 'long' });
  const meta = s.type === 'check' ? 'About 8 minutes' : `${mins(s.secs)} min, ${mainMoves(s).length} moves`;
  const live = state.live;

  let body;
  if (live && live.list?.length) {
    body = `<h1>${esc(live.session.title)}</h1><p>You stopped part-way ${live.day === k ? 'today' : 'on ' + fmt(live.day, { weekday: 'long' })}.</p>
      <button class="btn lemon" data-act="resume">${icon('play')}Pick up where you left off</button>
      <button class="btn ghost" data-act="drop-live">Start fresh</button>`;
  } else if (planDone) {
    const l = doneToday[doneToday.length - 1];
    body = `<h1>Done for today</h1><p>${esc(l.title)}, ${mins(l.secs)} min. Next up ${when}: ${esc(titleOf(sl.type, state).toLowerCase())}.</p>
      <button class="btn ghost" data-act="session">Look at the next session</button>`;
  } else {
    const rest = !isDay;
    body = `<h1>${rest ? 'Rest day' : esc(s.title)}</h1>
      <p>${rest ? `Next up ${when}: ${esc(s.title.toLowerCase())}, ${mins(s.secs)} min.` : `${meta}. Week ${sl.week + 1}, ${wk.name.toLowerCase()}.`}</p>
      ${s.easy ? '<p class="hint">You’ve been away a while, so this one is lighter.</p>' : ''}
      ${s.type === 'check' ? '' : `<div class="time" role="group" aria-label="How long have you got?">${[10, 20, 30, 40].map((n) => `<button data-act="time" data-v="${n}" aria-pressed="${(minutes || state.profile.minutes) === n}">${n}<small> min</small></button>`).join('')}</div>`}
      <button class="btn lemon" data-act="start">${icon('play')}${rest ? 'Train today anyway' : 'Start'}</button>
      <button class="btn ghost" data-act="session">See and change the moves</button>`;
  }
  const d = day(), streak = weekStreak(state);
  const nudge = !PREVIEW && !isDemo() && !cloud.status().on && state.log.length >= 3 && !state.prefs.noNudge;
  const strip = Array.from({ length: 7 }, (_, i) => {
    const dk = addDays(w.from, i), did = state.log.some((l) => l.day === dk), due = !did && dk >= k && dates(state, 7).includes(dk);
    return `<li class="${did ? 'did' : due ? 'due' : ''} ${dk === k ? 'now' : ''}"><span>${fmt(dk, { weekday: 'narrow' })}</span><b>${did ? icon('check') : fromKey(dk).getDate()}</b><em class="sr">${did ? 'trained' : due ? 'planned' : ''}</em></li>`;
  }).join('');
  return `<section class="hero"><header class="top"><p>${fmt(k, { weekday: 'long', day: 'numeric', month: 'long' })}</p><button class="round" data-act="settings" aria-label="Settings">${icon('gear')}</button></header>
      <div class="stage" id="stage"></div><div class="hero-text">${body}</div></section>
    <section><div class="row-head"><h2>${w.count >= w.goal ? 'Week complete' : `${w.count} of ${w.goal} this week`}</h2>${streak ? `<span>${plural(streak, 'week')} in a row</span>` : ''}</div>
      <ol class="strip">${strip}</ol></section>
    ${nudge ? `<section class="nudge"><p><b>Your ${plural(state.log.length, 'workout')} are only on this phone.</b> Turn on backup so you can’t lose them.</p><div><button class="btn" data-act="sync">Turn on backup</button><button class="btn plain" data-act="no-nudge">No thanks</button></div></section>` : ''}
    <section><h2>Log today</h2><div class="quick">
      <div><button class="q-main" data-act="water" data-d="1">${icon('water')}<b>${d.water}</b><span>${d.water === 1 ? 'glass' : 'glasses'} of water</span></button><button class="q-undo" data-act="water" data-d="-1" aria-label="One glass less" ${d.water ? '' : 'disabled'}>${icon('minus')}</button></div>
      <div><button class="q-main" data-act="walk" data-d="10">${icon('walk')}<b>${d.walk}</b><span>min walking</span></button><button class="q-undo" data-act="walk" data-d="-10" aria-label="Ten minutes less" ${d.walk ? '' : 'disabled'}>${icon('minus')}</button></div>
      <div><button class="q-main" data-act="weight">${icon('scale')}<b>${d.kg ? showKg(d.kg) : 'Add'}</b><span>${d.kg ? unit() : 'weight'}</span></button></div></div></section>
    <section><h2>Something shorter</h2><div class="list">${EXTRAS.map((x) => `<button class="item" data-act="extra" data-v="${x.id}">${thumb(MOVES[x.pic])}<span><b>${x.name}</b><small>${x.note}</small></span>${icon('right')}</button>`).join('')}</div></section>`;
}
const EXTRAS = [
  { id: 'ten', name: 'Ten-minute full body', note: 'One push, one squat, one pull', pic: 'push-up', make: () => build(state, 'A', { minutes: 10, seed: state.log.length }) },
  { id: 'quiet', name: 'Quiet cardio', note: '12 min, no jumping, neighbour-friendly', pic: 'shadow-box', make: () => build(state, 'cardio', { minutes: 12, seed: state.log.length, quiet: true }) },
  { id: 'core', name: 'Core only', note: '10 min on the floor', pic: 'dead-bug', make: () => build(state, 'core', { minutes: 10, seed: state.log.length }) },
  { id: 'loose', name: 'Loosen up', note: '8 min of easy stretching', pic: 'cobra', make: () => build(state, 'loose', { minutes: 8 }) },
];
let extra = null;

function plan() {
  const size = perBlock(state.profile), per = perWeek(state.profile), block = Math.floor(state.next / size), first = block * size;
  const ahead = dates(state, size);
  const weeks = WEEKS.map((w, wi) => {
    // What happened comes from the record, what's ahead from the plan, so changing the plan never rewrites the past.
    const here = (e) => e.b === block && e.w === wi, short = (k) => fmt(k, { weekday: 'short', day: 'numeric', month: 'short' });
    const past = [...state.log.filter(here), ...state.skips.filter(here)].sort((a, b) => a.at - b.at);
    const row = (n, cls, act, v, title, note, end) => `<li><button class="item ${cls}" data-act="${act}" data-v="${v}" ${act ? '' : 'disabled'}><i class="mark">${cls === 'past' ? icon('check') : n}</i><span><b>${esc(title)}</b><small>${note}</small></span>${end}</button></li>`;
    const rows = past.map((e, n) => (e.skip ? row(n + 1, '', '', '', e.type ? titleOf(e.type, state) : 'Workout', 'Skipped', '') : row(n + 1, 'past', 'log', state.log.indexOf(e), e.title, `${short(e.day)}, ${mins(e.secs)} min`, icon('right'))));
    for (let i = Math.max(state.next, first + wi * per); i < first + (wi + 1) * per; i++) {
      const sl = slot(state, i), next = i === state.next, when = ahead[i - state.next];
      rows.push(row(rows.length + 1, next ? 'next' : '', 'peek', i, titleOf(sl.type, state), `${short(when)}, ${sl.type === 'check' ? 'about 8' : mins(planned(state, i).secs)} min`, next ? '<em>Next</em>' : icon('right')));
    }
    return `<section class="week"><h2>Week ${wi + 1}: ${w.name}</h2><p>${w.note}</p>${rows.length ? `<ol class="list">${rows.join('')}</ol>` : '<p class="empty">Done before you changed your plan. Those workouts are in Progress.</p>'}</section>`;
  }).join('');
  const p = state.profile;
  return `${head('Plan')}<section class="lead"><p>Block ${block + 1}. ${plural(per, 'session')} a week, about ${p.minutes} minutes each. Miss a day and the plan waits for you.</p>
    <button class="btn soft" data-act="edit-plan">Change days, time or equipment</button></section>${weeks}
    <section><p class="note">After the check-in, a new four-week block starts from your new levels.</p></section>`;
}

function moves() {
  const lanes = Object.entries(LANES).map(([lane, L]) => {
    const list = rungs(lane, state.profile), now = current(state, lane);
    if (!list.length || !now) return '';
    const at = list.findIndex((m) => m.id === now.m.id);
    return `<section class="lane"><div class="row-head"><h2>${L.name}</h2><span>Rung ${at + 1} of ${list.length}</span></div><p>${L.body}. Top rung: ${low(list[list.length - 1].name)}.</p>
      <ol class="ladder" data-lane="${lane}">${list.map((m, i) => `<li class="${i < at ? 'done' : i === at ? 'now' : ''}"><button data-act="move" data-v="${m.id}" data-key="${lane}">${thumb(m)}<b>${esc(m.name)}</b><small>${i === at ? (now.x ? `${tier(m, now.x, state.profile).name}, ` : '') + amount(m, now.t) : i < at ? 'Climbed' : `Rung ${i + 1}`}</small></button></li>`).join('')}</ol></section>`;
  }).join('');
  const more = [['extra', 'Support moves'], ['cardio', 'Cardio'], ['warm', 'Warm-up'], ['cool', 'Stretches']].map(([g, name]) => `<section><h2>${name}</h2><div class="list two">${byGroup(g).map((m) => `<button class="item" data-act="move" data-v="${m.id}">${thumb(m)}<span><b>${esc(m.name)}</b></span></button>`).join('')}</div></section>`).join('');
  return `${head('Moves')}<section class="lead"><p>Six ladders. Hit the top of your target and you move up a rung. Struggle and you step back down, no fuss.</p></section>${lanes}${more}`;
}

const PORTIONS = [['p', 'Protein', 'palms', 'The size of your palm: fish, chicken, eggs, tofu'], ['v', 'Veg and fruit', 'fists', 'The size of your fist'], ['c', 'Carbs', 'cupped hands', 'What fits in a cupped hand: rice, noodles, bread']];
function food() {
  const d = day(), kg = latestWeight(), goal = targets(state.profile, kg), got = sum(d.meals);
  const pips = (n, of) => Array.from({ length: Math.max(of, Math.ceil(n)) }, (_, i) => `<i class="${n >= i + 1 ? 'full' : n > i ? 'half' : ''} ${i >= of ? 'over' : ''}"></i>`).join('');
  const counts = {};
  Object.values(state.days).forEach((x) => (x.meals || []).forEach((m) => { counts[m.name] = counts[m.name] || { m, n: 0 }; counts[m.name].n++; }));
  const often = Object.values(counts).sort((a, b) => b.n - a.n).slice(0, 8).map((x) => x.m);
  const filters = [['all', 'All'], ...(often.length ? [['often', 'Yours']] : []), ['breakfast', 'Breakfast'], ['main', 'Lunch and dinner'], ['snack', 'Snacks'], ['out', 'Eating out'], ['veg', 'Vegetarian'], ['quick', 'Quick']];
  const list = mealFilter === 'often' ? often : MEALS.filter((m) => mealFilter === 'all' || m.when === mealFilter || m.tags.includes(mealFilter));
  const desc = (m) => [[m.p, 'protein'], [m.v, 'veg'], [m.c, 'carbs']].filter(([n]) => n).map(([n, w]) => `${half(n)} ${w}`).join(', ');
  return `${head('Food')}<section class="lead"><p>No calorie counting. Use your own hand as the measure and fill most of each row.</p></section>
    <section class="plate">${PORTIONS.map(([key, name, u, tip]) => `<div><div class="row-head"><h2>${name}</h2><span>${half(got[key])} of ${goal[key]} ${u}</span></div><div class="pips" aria-hidden="true">${pips(got[key], goal[key])}</div><p>${tip}.</p></div>`).join('')}
      <p class="note">${kg ? `Based on ${showKg(kg)} ${unit()}.` : 'Based on an average weight.'} <button class="link" data-act="weight">${kg ? 'Update weight' : 'Add yours'}</button></p></section>
    ${d.meals.length ? `<section><h2>Eaten today</h2><div class="list">${d.meals.map((m, i) => `<div class="item flat"><span><b>${esc(m.name)}</b><small>${desc(m)}</small></span><button class="round" data-act="unmeal" data-v="${i}" aria-label="Remove ${esc(m.name)}">${icon('trash')}</button></div>`).join('')}</div></section>` : ''}
    <section><div class="row-head"><h2>Add a meal</h2><button class="link" data-act="own-meal">Make your own</button></div>
      <div class="chips" role="group" aria-label="Filter meals">${filters.map(([v, l]) => `<button data-act="meals" data-v="${v}" aria-pressed="${mealFilter === v}">${l}</button>`).join('')}</div>
      <div class="list">${list.map((m) => `<button class="item" data-act="meal" data-n="${esc(m.name)}"><span><b>${esc(m.name)}</b><small>${desc(m)}</small></span>${icon('plus')}</button>`).join('')}</div>
      <p class="note">Portions are rough guides for a normal serving.</p></section>`;
}

function progressView() {
  const log = state.log, total = log.reduce((n, l) => n + l.secs, 0), from = monday(dayKey());
  const weeks = Array.from({ length: 8 }, (_, i) => { const w = weekStats(state, addDays(from, -7 * (7 - i))); return { ...w, mins: Math.round(w.secs / 60) }; });
  const max = Math.max(30, ...weeks.map((w) => w.mins)), top = weeks.reduce((a, w, i) => (w.mins > weeks[a].mins ? i : a), 0);
  const climbed = log.reduce((n, l) => n + (l.changes || []).filter((c) => c.up).length, 0);
  const fields = [['push', 'Push-ups', ''], ['squat', 'Squats in a minute', ''], ['plank', 'Plank', ' s'], ['pull', 'Pull-ups', '']].filter(([f]) => state.checks.some((c) => c[f] != null));
  const checks = fields.map(([f, name, u]) => {
    const all = state.checks.filter((c) => c[f] != null), a = all[0][f], b = all[all.length - 1][f], diff = b - a;
    return `<div><b>${b}${u}</b><span>${name}</span><small>${all.length > 1 ? (diff > 0 ? `Up from ${a}${u}` : diff < 0 ? `Was ${a}${u}` : 'Same as your first') : 'Starting point'}</small></div>`;
  }).join('');
  const best = [...bests(log).values()].sort((a, b) => b.day.localeCompare(a.day) || MOVES[a.id].name.localeCompare(MOVES[b.id].name));
  const bestRows = best.slice(0, allBests ? best.length : 5).map((b) => { const m = MOVES[b.id]; return `<button class="item" data-act="move" data-v="${m.id}" data-key="${m.lane || ''}">${thumb(m)}<span><b>${esc(nameOf(m, b.x))}</b><small>${fmt(b.day, { day: 'numeric', month: 'short', year: 'numeric' })}</small></span><strong>${score(m, b.n)}${m.side ? '<small>each side</small>' : ''}</strong></button>`; }).join('');
  return `${head('Progress')}
    <section class="stats"><div><b>${log.length}</b><span>${log.length === 1 ? 'session' : 'sessions'}</span></div><div><b>${Math.round(total / 60)}</b><span>minutes</span></div><div><b>${climbed}</b><span>${climbed === 1 ? 'rung' : 'rungs'} climbed</span></div><div><b>${weekStreak(state)}</b><span>${weekStreak(state) === 1 ? 'week' : 'weeks'} in a row</span></div></section>
    <section><h2>Minutes a week</h2>${log.length ? `<div class="bars" role="img" aria-label="Minutes trained in each of the last 8 weeks: ${weeks.map((w) => w.mins).join(', ')}">${weeks.map((w, i) => `<button data-act="bar" data-t="${fmt(w.from, { day: 'numeric', month: 'short' })}: ${w.mins} min, ${w.count} of ${w.goal} sessions"><em>${i === 7 || i === top ? w.mins : ''}</em><i style="height:${w.mins ? Math.max(3, 100 * w.mins / max) : 0}%" class="${i === 7 ? 'now' : ''}"></i><span>${i === 7 ? 'Now' : i % 2 ? fmt(w.from, { day: 'numeric', month: 'short' }) : ''}</span></button>`).join('')}</div><p class="note" id="bar-note">Tap a bar for the details.</p>` : '<p class="empty">Your first workout will show up here.</p>'}</section>
    ${checks ? `<section><div class="row-head"><h2>Check-ins</h2><button class="link" data-act="check-now">Test again</button></div><div class="checks">${checks}</div></section>` : `<section><h2>Check-ins</h2><p class="empty">Three short tests that set your starting rungs.</p><button class="btn soft" data-act="check-now">Take the check-in</button></section>`}
    <section><div class="row-head"><h2>Personal bests</h2>${best.length > 5 ? `<button class="link" data-act="all-bests">${allBests ? 'Show fewer' : `Show all ${best.length}`}</button>` : ''}</div>${best.length ? `<div class="list">${bestRows}</div>` : '<p class="empty">Your best set of each move will show up here.</p>'}</section>
    <section><div class="row-head"><h2>Weight</h2><button class="link" data-act="weight">Add today’s</button></div><div id="weight"></div></section>
    <section><h2>History</h2>${log.length ? `<div class="list">${log.slice(-30).reverse().map((l) => `<button class="item" data-act="log" data-v="${log.indexOf(l)}"><span><b>${esc(l.title)}</b><small>${fmt(l.day, { weekday: 'short', day: 'numeric', month: 'short' })}, ${mins(l.secs)} min${(l.changes || []).some((c) => c.up) ? ', moved up' : ''}${l.bests?.length ? `, ${plural(l.bests.length, 'new best')}` : ''}</small></span>${icon('right')}</button>`).join('')}</div>` : '<p class="empty">Nothing yet.</p>'}</section>`;
}
function drawWeight() {
  const el = $('#weight');
  if (!el) return;
  const pts = Object.keys(state.days).filter((k) => state.days[k].kg).sort().slice(-40).map((k) => ({ k, v: showKg(state.days[k].kg) }));
  if (pts.length < 2) { el.innerHTML = `<p class="empty">${pts.length ? `${pts[0].v} ${unit()} on ${fmt(pts[0].k, { day: 'numeric', month: 'short' })}. Add another day to see the line.` : 'Optional. Log it from time to time to see the trend.'}</p>`; return; }
  const W = el.clientWidth || 340, H = 150, L = 4, R = 58, T = 18, B = 26;
  const lo = Math.min(...pts.map((p) => p.v)) - 0.6, hi = Math.max(...pts.map((p) => p.v)) + 0.6, span = Math.max(1, daysBetween(pts[0].k, pts[pts.length - 1].k));
  const x = (p) => L + 6 + (W - L - R - 6) * daysBetween(pts[0].k, p.k) / span, y = (p) => T + (H - T - B) * (1 - (p.v - lo) / (hi - lo));
  const last = pts[pts.length - 1], day1 = (k) => fmt(k, { day: 'numeric', month: 'short' });
  el.innerHTML = `<svg class="line" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Weight from ${pts[0].v} to ${last.v} ${unit()}"><path class="base" d="M${L} ${H - B}H${W - R}"/><path class="ln" d="${pts.map((p, i) => `${i ? 'L' : 'M'}${x(p).toFixed(1)} ${y(p).toFixed(1)}`).join('')}"/>
    <path class="cross" id="w-x" d=""/><circle id="w-dot" cx="${x(last)}" cy="${y(last)}" r="5"/><text x="${x(last) + 10}" y="${y(last) + 5}" class="val" id="w-val">${last.v}</text><text x="${L}" y="${H - 7}">${day1(pts[0].k)}</text><text x="${W - R}" y="${H - 7}" text-anchor="end" id="w-day">${day1(last.k)}</text></svg>`;
  const svg = $('svg', el), pick = (e) => {
    const px = e.clientX - svg.getBoundingClientRect().left, p = pts.reduce((a, b) => (Math.abs(x(b) - px) < Math.abs(x(a) - px) ? b : a));
    $('#w-dot').setAttribute('cx', x(p)); $('#w-dot').setAttribute('cy', y(p)); $('#w-x').setAttribute('d', `M${x(p)} ${T}V${H - B}`);
    $('#w-val').textContent = p.v; $('#w-day').textContent = day1(p.k);
  };
  svg.addEventListener('pointermove', pick); svg.addEventListener('pointerdown', pick);
}

// ---------- sheets ----------
function sessionSheet(s, { future = null, redo } = {}) {
  if (s.type === 'check') {
    const d = sheet(s.title, `<p>Three short tests, about 8 minutes with rests. Your ladders move up to match.</p><div class="list">${s.tests.map((t) => `<div class="item flat">${thumb(MOVES[t.id])}<span><b>${MOVES[t.id].name}</b><small>${t.ask}</small></span></div>`).join('')}</div>${future == null ? '<button class="btn" data-go>Start the check-in</button>' : '<button class="btn soft" data-jump>Skip ahead to this one</button>'}`);
    d.addEventListener('click', (e) => { if (e.target.closest('[data-go]')) start(s); if (e.target.closest('[data-jump]')) jump(future, d); });
    return;
  }
  const html = () => `<p>${mins(s.secs)} min. Tap a move to see how it’s done.</p>${s.blocks.map((b, bi) => `<h3>${b.name}${b.rounds > 1 ? `, ${b.rounds} rounds` : ''}</h3><div class="list">${b.items.map((it, ii) => { const m = MOVES[it.id]; return `<div class="item flat"><button class="item-in" data-m="${m.id}">${thumb(m)}<span><b>${esc(nameOf(m, it.x))}</b><small>${amount(m, it.t)}</small></span></button>${future == null ? `<button class="round" data-sw="${bi},${ii}" aria-label="Change ${esc(m.name)}">${icon('swap')}</button>` : ''}</div>`; }).join('')}</div>`).join('')}
    ${future == null ? `<div class="stick"><button class="btn" data-go>${icon('play')}Start</button></div>` : future > state.next ? '<button class="btn soft" data-jump>Skip ahead to this one</button>' : ''}`;
  const d = sheet(s.title, html());
  d.addEventListener('click', (e) => {
    const m = e.target.closest('[data-m]'), sw = e.target.closest('[data-sw]');
    if (m) moveSheet(m.dataset.m);
    if (e.target.closest('[data-go]')) start(s);
    if (e.target.closest('[data-jump]')) jump(future, d);
    if (sw) {
      const [bi, ii] = sw.dataset.sw.split(',').map(Number), it = s.blocks[bi].items[ii], cur = MOVES[it.id];
      changeSheet(s, bi, ii, cur, () => { s.secs = estimate(s, state); $('.sheet-body', d).innerHTML = html(); redo?.(); });
    }
  });
}
function jump(i, d) {
  for (let k = state.next; k < i; k++) { const sl = slot(state, k); state.skips.push({ skip: true, b: sl.block, w: sl.week, type: sl.type, at: Date.now() }); }
  state.next = i; save(); d.close(); toast('Moved ahead. This one is next.'); render(); }

function changeSheet(s, bi, ii, cur, after) {
  const it = s.blocks[bi].items[ii], used = new Set(s.blocks.flatMap((b) => b.items.map((x) => x.id)));
  const steps = { easy: neighbour(state, cur.id, -1, it.x), hard: neighbour(state, cur.id, 1, it.x) };
  const like = cur.group ? byGroup(cur.group).filter((m) => !used.has(m.id) && !m.avoid.some((a) => state.profile.avoid.includes(a) || (state.profile.quiet && a === 'jump'))).slice(0, 4) : [];
  const opt = (m, label) => `<button class="item" data-to="${m.id}">${thumb(m)}<span><b>${esc(m.name)}</b><small>${label}</small></span></button>`;
  const canDrop = s.blocks.flatMap((b) => b.items).length > 2;
  const d = sheet(`Change ${low(nameOf(cur, it.x))}`, `<div class="list">${[['easy', 'One step easier'], ['hard', 'One step harder']].map(([k, l]) => (steps[k] ? `<button class="item" data-go-to="${k}">${thumb(steps[k].m)}<span><b>${esc(nameOf(steps[k].m, steps[k].x))}</b><small>${l}, ${amount(steps[k].m, steps[k].t)}</small></span></button>` : '')).join('')}${like.map((m) => opt(m, 'Swap for this')).join('')}</div>${canDrop ? '<button class="btn soft" data-drop>Leave it out today</button>' : ''}`);
  d.addEventListener('click', (e) => {
    const to = e.target.closest('[data-to]'), st = steps[e.target.closest('[data-go-to]')?.dataset.goTo];
    if (st) { it.id = st.m.id; it.x = st.x; it.t = st.t; d.close(); after(); }
    if (to) { const m = MOVES[to.dataset.to]; if (it.key?.startsWith('x:')) { it.key = `x:${m.id}`; const c = current(state, it.key); it.t = c?.t ?? m.lo; it.x = c?.x || 0; } it.id = m.id; d.close(); after(); }
    if (e.target.closest('[data-drop]')) { s.blocks[bi].items.splice(ii, 1); if (!s.blocks[bi].items.length) s.blocks.splice(bi, 1); d.close(); after(); }
  });
}

function moveSheet(id, key = null) {
  const m = MOVES[id], now = key && current(state, key), here = now?.m.id === id, p = state.profile;
  // Harder versions open up on the last rung of a ladder.
  const top = !!key && isTop(state, key, id), more = top ? tiers(m, p) : [], best = [...bests(state.log).values()].filter((b) => b.id === id);
  let t = here ? now.t : m.lo, x = here ? now.x : 0;
  const d = sheet(m.name, `<div class="stage in"></div><p class="cue" id="m-cue"></p>${best.length ? `<p class="best-line">Your best: ${best.sort((a, b) => a.x - b.x).map((b) => `<b>${score(m, b.n)}</b>${b.x ? ` ${esc(tier(m, b.x, p)?.name || 'harder version')}` : ''}`).join(', ')}</p>` : ''}${howTo(m)}
    ${more.length ? `<h3>Version</h3><p class="note first">This is the top of your ladder, so from here the same move gets harder.</p>${choices('x', [['0', 'Normal'], ...more.map((v, i) => [String(i + 1), v.name[0].toUpperCase() + v.name.slice(1)])], String(x), { cls: 'small' })}` : ''}
    ${key ? `<div class="set-level"><span>${here ? 'Your target' : 'Start at'}</span>${stepper('t', t, m.type === 'hold' ? 's' : '')}</div><button class="btn" data-set>${here ? 'Save target' : 'Make this my level'}</button>` : ''}`);
  let fig;
  const show = () => { fig?.stop(); fig = new Figure($('.stage', d), version(m, x, p).anim, { tempo: m.type === 'reps' ? repSecs(m, x, state) : m.pace || 4, label: m.name }); $('#m-cue', d).textContent = tier(m, x, p)?.cue || m.cue; };
  show();
  d.addEventListener('click', (e) => {
    const st = e.target.closest('[data-step]'), v = e.target.closest('[data-pick=x]');
    if (v) { x = Number(v.dataset.v); v.parentElement.querySelectorAll('.choice').forEach((b) => b.setAttribute('aria-pressed', String(b === v))); show(); }
    if (st) { t = Math.max(m.type === 'hold' ? 5 : 1, Math.min(ceiling(m, top), t + Number(st.dataset.d) * (m.type === 'hold' ? 5 : 1))); $('#st-t', d).innerHTML = `${t}${m.type === 'hold' ? '<small>s</small>' : ''}`; }
    if (e.target.closest('[data-set]')) { state.levels[key] = { id, t: Math.max(m.lo, t), x }; save(); d.close(); toast(`${LANES[key].name}: ${low(nameOf(m, x))}, ${amount(m, state.levels[key].t)}`); render(); }
  });
}

function logSheet(l) {
  const groups = [...new Set(l.sets.map((s) => bestKey(s.id, s.x)))].map((k) => { const sets = l.sets.filter((s) => bestKey(s.id, s.x) === k); return { m: MOVES[sets[0].id], x: sets[0].x, sets }; }).filter((g) => g.m);
  const d = sheet(l.title, `<p>${fmt(l.day, { weekday: 'long', day: 'numeric', month: 'long' })}, ${mins(l.secs)} min${l.early ? ', finished early' : ''}.</p>
    ${l.result ? `<div class="checks">${Object.entries(l.result).map(([f, n]) => `<div><b>${esc(n)}${f === 'plank' ? ' s' : ''}</b><span>${{ push: 'Push-ups', squat: 'Squats', plank: 'Plank', pull: 'Pull-ups' }[f] || ''}</span></div>`).join('')}</div>` : ''}
    <div class="list">${groups.map((g) => `<div class="item flat">${thumb(g.m)}<span><b>${esc(nameOf(g.m, g.x))}</b><small>${g.sets.map((s) => esc(s.n)).join(', ')}${g.m.type === 'hold' ? ' s' : ' reps'}</small></span></div>`).join('')}</div>
    ${bestList(l.bests)}${changeList(l.changes)}<button class="btn plain" data-del>Delete this entry</button>`);
  d.addEventListener('click', (e) => { if (e.target.closest('[data-del]')) { state.log = state.log.filter((x) => x.at !== l.at); save(); d.close(); toast('Entry deleted'); render(); } });
}
const changeList = (list = []) => (list.length ? `<h3>What changes next time</h3><ul class="changes">${list.filter((c) => c.hold || (MOVES[c.to.id] && MOVES[c.from.id])).map((c) => {
  if (c.hold) return `<li><b>${c.label}</b><span>${c.to.t} s of work${c.to.r ? `, ${c.to.r} s of rest` : ''}, was ${c.from.t} s${c.from.r ? ` and ${c.from.r} s` : ''}</span></li>`;
  const a = MOVES[c.from.id], b = MOVES[c.to.id];
  if (a === b && (c.from.x || 0) !== (c.to.x || 0)) return `<li class="${c.tier > 0 ? 'up' : ''}"><b>${esc(nameOf(b, c.to.x))}</b><span>${c.tier > 0 ? 'A harder version' : 'An easier version'}, ${amount(b, c.to.t)}</span></li>`;
  return a === b ? `<li><b>${esc(nameOf(b, c.to.x))}</b><span>${c.from.t} to ${amount(b, c.to.t)}</span></li>`
    : `<li class="${c.up ? 'up' : ''}"><b>${esc(b.name)}</b><span>${c.up ? 'Up a rung' : 'A step back'} from ${esc(low(a.name))}, ${amount(b, c.to.t)}</span></li>`;
}).join('')}</ul>` : '');

const bestList = (list = []) => (list.length ? `<h3>${list.length === 1 ? 'New personal best' : 'New personal bests'}</h3><ul class="changes">${list.filter((b) => MOVES[b.id]).map((b) => { const m = MOVES[b.id]; return `<li><b>${esc(nameOf(m, b.x))}</b><span>${score(m, b.n)}${m.side ? ' each side' : ''}, was ${esc(b.was)}</span></li>`; }).join('')}</ul>` : '');

function finished(entry) {
  render();
  const el = document.createElement('div');
  el.className = 'player end';
  const ups = entry.changes.filter((c) => c.up), next = dates(state, 1)[0], reps = entry.sets.filter((s) => MOVES[s.id].type === 'reps').reduce((n, s) => n + s.n, 0), w = weekStats(state);
  const check = entry.type === 'check';
  el.innerHTML = `<div class="stage" id="end-stage"></div><div class="end-body">
    <h1>${check ? 'Check-in done' : ups.length ? `You climbed ${ups.length === 1 ? 'a rung' : `${ups.length} rungs`}` : entry.bests.length ? (entry.bests.length === 1 ? 'A new best' : `${entry.bests.length} new bests`) : entry.early ? 'That still counts' : 'Workout done'}</h1>
    <div class="stats">${check ? Object.entries(entry.result).map(([f, n]) => `<div><b>${n}</b><span>${{ push: 'push-ups', squat: 'squats', plank: 'second plank', pull: 'pull-ups' }[f]}</span></div>`).join('')
    : `<div><b>${mins(entry.secs)}</b><span>${mins(entry.secs) === 1 ? 'minute' : 'minutes'}</span></div><div><b>${entry.sets.length}</b><span>${entry.sets.length === 1 ? 'set' : 'sets'}</span></div><div><b>${reps}</b><span>${reps === 1 ? 'rep' : 'reps'}</span></div>`}<div><b>${w.count}/${w.goal}</b><span>this week</span></div></div>
    ${bestList(entry.bests)}${changeList(entry.changes)}<p class="note">${entry.i != null ? `Next: ${titleOf(slot(state, state.next).type, state).toLowerCase()}, ${fmt(next, { weekday: 'long' })}.` : 'Extra sessions count towards your week too.'}</p>
    <button class="btn lemon" data-ok>Done</button></div>`;
  document.body.append(el);
  new Figure($('#end-stage', el), MOVES['squat-jump'].anim, { tempo: 2 });
  $('[data-ok]', el).addEventListener('click', () => { el.remove(); go('today'); });
  $('[data-ok]', el).focus({ preventScroll: true });
}

function weightSheet() {
  const d = sheet('Your weight', `<form class="stack"><label for="kg">Today, in ${unit()}</label><input id="kg" type="number" inputmode="decimal" step="0.1" min="${lb() ? 60 : 30}" max="${lb() ? 660 : 300}" value="${day().kg ? showKg(day().kg) : latestWeight() ? showKg(latestWeight()) : ''}" required>
    <button class="btn">Save</button>${choices('unit', [['kg', 'Kilograms'], ['lb', 'Pounds']], state.prefs.unit)}<p class="note">Used for your protein target and the trend line. Nothing else.</p></form>`);
  d.addEventListener('submit', (e) => {
    e.preventDefault();
    const v = parseFloat($('#kg', d).value), kg = lb() ? v / 2.20462 : v;
    if (!(kg > 20 && kg < 350)) return;
    editDay((x) => { x.kg = Math.round(kg * 100) / 100; });
    d.close(); render(); toast('Weight saved');
  });
  d.addEventListener('click', (e) => { const c = e.target.closest('[data-pick=unit]'); if (c && c.dataset.v !== state.prefs.unit) { state.prefs.unit = c.dataset.v; save(); d.close(); render(); weightSheet(); } });
}

function ownMeal() {
  const v = { p: 1, v: 1, c: 1 };
  const d = sheet('Your own meal', `<form class="stack"><label for="meal-name">What is it?</label><input id="meal-name" maxlength="60" autocomplete="off" placeholder="Mum’s chicken curry" required>${PORTIONS.map(([k, n, u]) => `<div class="set-level"><span>${n}<small>${u}</small></span>${stepper(k, v[k])}</div>`).join('')}<button class="btn">Add to today</button></form>`);
  d.addEventListener('click', (e) => { const s = e.target.closest('[data-step]'); if (!s) return; const k = s.dataset.step; v[k] = Math.max(0, Math.min(10, v[k] + Number(s.dataset.d) * 0.5)); $(`#st-${k}`, d).textContent = half(v[k]) || 0; });
  d.addEventListener('submit', (e) => { e.preventDefault(); const name = $('#meal-name', d).value.trim(); if (!name) return; editDay((x) => x.meals.push({ id: 'own', name, ...v })); d.close(); toast('Added'); render(); });
}

// ---------- settings ----------
const DAYS = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [0, 'Sun']];
const GOALS = [['strong', 'Get stronger', 'Harder moves, longer rests'], ['lean', 'Lose fat, keep muscle', 'Short rests and a finisher'], ['fit', 'Feel fitter and looser', 'Strength, cardio and stretching'], ['skill', 'Learn a skill', 'Pick one and train it first']];
const SKILLS = [['push', 'Push-ups'], ['pull', 'Pull-ups'], ['squat', 'Pistol squat'], ['press', 'Handstand'], ['core', 'L-sit']];
const KIT = [['bar', 'Pull-up bar', 'At home or in a park'], ['table', 'Heavy table', 'One that cannot tip']];
const SORE = [['wrist', 'Wrists'], ['shoulder', 'Shoulders'], ['knee', 'Knees'], ['back', 'Lower back']];
const planForm = (p) => `<h3>Goal</h3>${choices('goal', GOALS, p.goal)}<div data-skill ${p.goal === 'skill' ? '' : 'hidden'}><h3>Which skill?</h3>${choices('focus', SKILLS, p.focus || 'push', { cls: 'small' })}</div>
  <h3>Training days</h3>${choices('days', DAYS, p.days, { multi: true, cls: 'days' }).replace(/data-v="(\d)" aria-pressed="\w+"/g, (_, n) => `data-v="${n}" aria-pressed="${p.days.includes(Number(n))}"`)}
  <h3>Time for each session</h3>${choices('minutes', [[10, '10 min'], [20, '20 min'], [30, '30 min'], [40, '40 min']], p.minutes, { cls: 'four' })}
  <h3>What can you use?</h3>${choices('kit', KIT, p.kit, { multi: true })}
  <h3>Go easy on</h3>${choices('avoid', SORE, p.avoid, { multi: true, cls: 'small' })}
  <h3>Noise</h3>${choices('quiet', [['yes', 'Keep it quiet', 'No jumping'], ['no', 'Jumping is fine', '']], p.quiet ? 'yes' : 'no')}`;
// Apply one tap to a profile. Returns false if the change would leave no training days.
function pick(p, name, raw, el) {
  const multi = ['days', 'kit', 'avoid'].includes(name), v = ['days', 'minutes'].includes(name) ? Number(raw) : name === 'quiet' ? raw === 'yes' : raw;
  if (multi) {
    const has = p[name].includes(v);
    if (name === 'days' && has && p.days.length === 1) { toast('Keep at least one day'); return false; }
    p[name] = has ? p[name].filter((x) => x !== v) : [...p[name], v];
    el.setAttribute('aria-pressed', String(!has));
  } else {
    p[name] = v;
    el.parentElement.querySelectorAll('.choice').forEach((b) => b.setAttribute('aria-pressed', String(b === el)));
    if (name === 'goal') { if (v === 'skill' && !p.focus) p.focus = 'push'; const s = el.closest('dialog,.ob')?.querySelector('[data-skill]'); if (s) s.hidden = v !== 'skill'; }
  }
  return true;
}
function planSheet() {
  const p = structuredClone(state.profile), per = perWeek(p);
  const d = sheet('Change your plan', `${planForm(p)}<div class="stick"><button class="btn" data-save>Save changes</button></div>`);
  d.addEventListener('click', (e) => {
    const c = e.target.closest('[data-pick]');
    if (c) pick(p, c.dataset.pick, c.dataset.v, c);
    if (e.target.closest('[data-save]')) {
      if (perWeek(p) !== per) { // keep your place in the block when the number of sessions changes
        const was = state.next, sl = slot(state, was), n = perWeek(p), full = sl.n >= n && sl.week < 3; // this week is already done: start the next
        state.next = (sl.block * 4 + sl.week + (full ? 1 : 0)) * n + (full ? 0 : Math.min(sl.n, n - 1));
        // A half-done workout still belongs to the week it was started in.
        if (state.live?.session.i === was) state.live.session.i = full ? state.next - 1 : state.next;
        state.goals = [...state.goals.filter((g) => g.from !== dayKey()), { from: dayKey(), n }];
      }
      state.profile = p; minutes = null; save(); d.close(); toast('Plan updated'); render();
    }
  });
}
function settings() {
  const f = state.prefs;
  const d = sheet('Settings', `<button class="btn soft" data-x="plan">Change my plan</button>
    <h3>Coach</h3>${choices('voice', [['full', 'Voice and beeps'], ['beeps', 'Beeps only'], ['off', 'Silent']], f.voice)}
    <h3>Counting reps</h3>${choices('count', [['yes', 'Count for me', 'Hands-free: moves on by itself'], ['no', 'I’ll count', 'Tap Done after each set']], f.count ? 'yes' : 'no')}
    <h3>Counting speed</h3>${choices('speed', [['1.25', 'Slower'], ['1', 'Normal'], ['0.8', 'Faster']], String(f.speed), { cls: 'three' })}${Object.keys(f.pace).length ? '<p class="note">Changing this also resets the speeds you set for single moves.</p>' : '<p class="note">You can also change it for one move while you train.</p>'}
    <h3>Rest between sets</h3>${choices('rest', [['0.7', 'Shorter'], ['1', 'Normal'], ['1.4', 'Longer']], String(f.rest), { cls: 'three' })}
    <h3>Look</h3>${choices('theme', [['auto', 'Match phone'], ['light', 'Light'], ['dark', 'Dark']], f.theme, { cls: 'three' })}
    ${PREVIEW ? '' : `<h3>Reminders</h3><p>Adds your training days to your phone’s calendar, with an alert 15 minutes before.</p><form class="inline"><label class="sr" for="cal-t">Time</label><input id="cal-t" type="time" value="18:30"><button class="btn soft">Add to calendar</button></form>`}
    <h3>Your data</h3>${PREVIEW || isDemo() ? '<p>Everything is stored on this device only.</p>' : syncRow()}
    <div class="stack">${PREVIEW ? '' : '<button class="btn soft" data-x="backup">Save a backup file</button><label class="btn soft" for="restore">Restore a backup file</label><input id="restore" class="sr" type="file" accept="application/json,.json">'}<button class="btn plain" data-x="reset">Erase everything</button></div>
    <p class="note">Rung is general fitness guidance, not medical advice. Stop if you feel chest pain, dizziness or sharp pain. If you are pregnant, injured or have a heart condition, ask a doctor first.</p>`);
  d.addEventListener('click', (e) => {
    const c = e.target.closest('[data-pick]'), x = e.target.closest('[data-x]')?.dataset.x;
    if (c) {
      const { pick: k, v } = c.dataset;
      state.prefs[k] = k === 'count' ? v === 'yes' : k === 'rest' || k === 'speed' ? Number(v) : v;
      if (k === 'speed') state.prefs.pace = {};
      c.parentElement.querySelectorAll('.choice').forEach((b) => b.setAttribute('aria-pressed', String(b === c)));
      save(); theme(); render();
    }
    if (x === 'plan') { d.close(); planSheet(); }
    if (x === 'sync') { d.close(); syncSheet(); }
    if (x === 'backup') download(`rung-backup-${dayKey()}.json`, 'application/json', JSON.stringify(state));
    if (x === 'reset') {
      const { on, email } = isDemo() ? {} : cloud.status();
      const q = sheet('Erase everything?', on ? `<p>Your plan, levels and history are on this device and in the account ${esc(email)}.</p><div class="stack"><button class="btn" data-close>Keep my data</button><button class="btn soft" data-yes="here">Erase from this device only</button><button class="btn soft" data-yes="all">Erase from the account too</button></div><p class="note">Erasing from the account also removes its earlier copies. It can’t be undone.</p>`
        : '<p>Your plan, levels and history on this device will be deleted. This cannot be undone.</p><div class="stack"><button class="btn" data-close>Keep my data</button><button class="btn soft" data-yes="here">Erase</button></div>');
      const wiped = () => { closeSheets(); minutes = null; ob = null; theme(); tab = 'today'; render(); };
      q.addEventListener('click', async (ev) => {
        const b = ev.target.closest('[data-yes]');
        if (!b) return;
        if (isDemo()) { leaveDemo(); return wiped(); }
        if (!on) { reset(); return wiped(); }
        b.disabled = true;
        try {
          if (b.dataset.yes === 'all') { await cloud.eraseAccount(); reset(); } else if (!(await cloud.signOut(true))) throw new Error('unsaved');
          wiped(); toast(b.dataset.yes === 'all' ? 'Everything is erased' : 'Erased here. Your account still has it.');
        } catch (err) { b.disabled = false; toast('That needs a connection. Nothing was erased.'); }
      });
    }
  });
  d.addEventListener('submit', (e) => { e.preventDefault(); calendar($('#cal-t', d).value || '18:30'); });
  $('#restore', d)?.addEventListener('change', async (e) => {
    try { importBackup(await e.target.files[0].text()); d.close(); theme(); render(); toast('Backup restored'); } catch (err) { toast('That file isn’t a Rung backup'); }
  });
}

// ---------- backup and sync ----------
function ago(at) {
  const m = Math.floor((Date.now() - at) / 60000), t = new Date(at), time = t.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : dayKey(t) === dayKey() ? `today at ${time}` : `${t.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })} at ${time}`;
}
// One plain answer to "is my data safe?", used in Settings and on the sync sheet.
function syncState() {
  const s = cloud.status(), last = s.at ? `Last saved ${ago(s.at)}` : 'Nothing saved yet';
  if (!s.on) return { title: 'Only on this device', text: s.problem || 'If you lose this phone, your progress goes with it.' };
  if (s.phase === 'busy') return { title: 'Saving…', text: s.email };
  if (s.problem) return { title: s.phase === 'wait' ? 'Waiting to save' : 'Backup needs attention', text: `${s.problem} ${last}.`, bad: s.phase !== 'wait' };
  return { title: s.dirty ? 'Saving soon' : 'Backed up', text: `${last} to ${s.email}`, good: !s.dirty };
}
const syncRow = () => { const { on } = cloud.status(), s = syncState(); return `<div class="list sync-row"><button class="item" data-x="sync"><span><b data-sync="title">${esc(s.title)}</b><small data-sync="text">${esc(s.text)}</small></span>${icon('right')}</button></div>${on ? '' : '<button class="btn" data-x="sync">Turn on backup and sync</button>'}`; };

function syncSheet() {
  const d = sheet('Backup and sync', '<div id="sync-body"></div>');
  const body = $('#sync-body', d);
  let ready = false, busy = false, note = '', was;
  const draw = () => {
    const st = cloud.status(), s = syncState(), again = st.on && st.phase === 'signin';
    const google = (label) => `<button class="btn" data-x="in" ${ready && !busy ? '' : 'disabled'}>${busy ? 'Signing in…' : ready || note ? label : 'Connecting…'}</button>`;
    const alert = note ? `<p class="hint-box" role="alert">${esc(note)}</p>` : '';
    was = st.on;
    body.innerHTML = st.on ? `<p class="sync-state ${s.good ? 'good' : ''}"><b data-sync="title">${esc(s.title)}</b><span data-sync="text">${esc(s.text)}</span></p>
      <div class="stack">${again ? google('Sign in again') : '<button class="btn" data-x="now">Save now</button>'}<button class="btn soft" data-x="copies">Go back to an earlier copy</button><button class="btn plain" data-x="out">Sign out</button></div>${alert}
      <p class="note">Rung saves by itself after every change. Open it on another device with the same Google account to carry on there.</p>`
      : `${st.problem ? `<p class="hint-box">${esc(st.problem)}</p>` : ''}<p>Sign in with Google to keep your plan, workouts, food notes and weight safe if you lose or change your phone, and to use Rung on more than one device.</p>
      <div class="stack">${google('Continue with Google')}</div>${alert}
      <p class="note">It’s optional, and Rung still works offline. Other people using Rung can’t see your data. You can sign out or erase it at any time.</p>`;
  };
  const link = () => cloud.connect().then(() => { ready = true; note = ''; draw(); }).catch(() => { note = 'You need a connection to sign in.'; draw(); });
  draw();
  if (!cloud.status().on || cloud.status().phase === 'signin') link();
  addEventListener('online', link);
  d.refresh = () => { if (cloud.status().on !== was || cloud.status().phase === 'signin') { if (!busy) draw(); if (!ready) link(); } };
  d.addEventListener('close', () => removeEventListener('online', link));
  d.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-x]'), x = b?.dataset.x;
    if (!x || b.disabled) return;
    if (x === 'now') { await cloud.sync(); if (cloud.status().phase === 'idle') toast('Saved to your account'); }
    if (x === 'out') signOutSheet();
    if (x === 'copies') copiesSheet();
    if (x === 'in') {
      const going = cloud.signIn(); // first, while the tap still allows a pop-up
      busy = true; note = ''; draw();
      try {
        let r = await going;
        if (r.other) r = await r.go(await otherAccount(r));
        busy = false;
        if (r.cancelled) return draw();
        joined(r);
      } catch (err) {
        busy = false;
        const c = err.code || '';
        note = /closed-by-user|cancelled/.test(c) ? '' : /popup-blocked|operation-not-supported/.test(c) ? 'The Google window was blocked. Allow pop-ups for this site, then try again.' : /network/.test(c) ? 'You need a connection to sign in.' : `Google sign-in didn’t work${c ? ` (${c.replace('auth/', '')})` : ''}. Your data is still safe on this device.`;
        draw();
      }
    }
  });
}
function joined(r) {
  closeSheets(); minutes = null;
  if (r.plan) { ob = null; theme(); }
  render();
  toast(!r.ok ? 'Signed in. Rung will save when it can.' : !r.plan ? 'Signed in. Build a plan and it’s saved for you.' : r.added && r.had ? `Combined with ${plural(r.added, 'workout')} from your account` : r.added || !r.had ? 'Your plan is here' : 'Backed up to your account');
}
// A different person, or the same person's other account: never mix the two without asking.
function otherAccount(r) {
  return new Promise((done) => {
    let how = 'cancel';
    const q = sheet('This is a different account', `<p>The plan on this device belongs to ${esc(r.other)}. You signed in as ${esc(r.email)}.</p>
      <div class="stack"><button class="btn" data-how="replace">Switch to ${esc(r.email)}</button><button class="btn soft" data-how="combine">Move this plan into ${esc(r.email)}</button><button class="btn plain" data-close>Cancel</button></div>
      <p class="note">Switching removes the plan from this device. ${r.unsaved ? `Some changes were never saved to ${esc(r.other)} and would be lost.` : `It stays in ${esc(r.other)}.`}</p>`, { onClose: () => done(how) });
    q.addEventListener('click', (e) => { const b = e.target.closest('[data-how]'); if (b) { how = b.dataset.how; q.close(); } });
  });
}
function signOutSheet() {
  const q = sheet('Sign out?', `<p>Your account keeps everything saved so far. What about this device?</p><div class="stack"><button class="btn" data-out="keep">Sign out and keep my plan here</button><button class="btn soft" data-out="remove">Sign out and remove it from here</button></div>`);
  q.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-out]');
    if (!b) return;
    const remove = b.dataset.out === 'remove';
    b.disabled = true;
    if (!(await cloud.signOut(remove))) { b.disabled = false; return toast('Not everything is saved yet. Try again when you’re online.'); }
    closeSheets(); if (remove) { minutes = null; ob = null; tab = 'today'; theme(); }
    render(); toast('Signed out');
  });
}
async function copiesSheet() {
  const q = sheet('Earlier copies', '<div id="copies"><p class="empty">Loading…</p></div>');
  let list;
  const box = $('#copies', q);
  try { list = await cloud.copies(); } catch (e) { box.innerHTML = '<p class="empty">You need a connection to see these.</p>'; return; }
  box.innerHTML = `<p>Rung keeps one copy for each day of the week, taken when something changed.</p>${list.length ? `<div class="list">${list.map((c, i) => `<button class="item" data-i="${i}"><span><b>${c.label === 'before' ? 'Before you last went back' : fmt(c.day, { weekday: 'long', day: 'numeric', month: 'short' })}</b><small>${plural(c.workouts, 'workout')}, saved ${ago(c.at)}</small></span>${icon('right')}</button>`).join('')}</div>` : '<p class="empty">None yet.</p>'}`;
  q.addEventListener('click', (e) => {
    const c = list[e.target.closest('[data-i]')?.dataset.i];
    if (!c) return;
    const y = sheet('Go back to this copy?', `<p>Your plan, workouts and food notes return to how they were ${ago(c.at)}, with ${plural(c.workouts, 'workout')}. You have ${plural(state.log.length, 'workout')} now. This changes your other devices too.</p><div class="stack"><button class="btn" data-close>Keep things as they are</button><button class="btn soft" data-yes>Go back</button></div><p class="note">How things are now is set aside first, so you can undo this.</p>`);
    y.addEventListener('click', async (ev) => {
      const b = ev.target.closest('[data-yes]');
      if (!b) return;
      b.disabled = true;
      try { await cloud.restore(c); closeSheets(); minutes = null; theme(); render(); toast('Earlier copy restored'); } catch (err) { b.disabled = false; toast('That didn’t work. Nothing was changed.'); }
    });
  });
}
cloud.listen(({ changed }) => {
  const s = syncState();
  document.querySelectorAll('[data-sync]').forEach((el) => { el.textContent = s[el.dataset.sync]; el.parentElement.classList.toggle('good', !!s.good); });
  document.querySelectorAll('dialog.sheet').forEach((d) => d.refresh?.());
  // Another device's changes arrived. Never redraw under someone who is training.
  if (changed && !document.body.classList.contains('locked')) { if (state.profile) ob = null; theme(); render(); }
});
function download(name, type, text) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function calendar(time) {
  const [h, m] = time.split(':'), p = state.profile, names = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
  let k = dayKey();
  while (!p.days.includes(fromKey(k).getDay())) k = addDays(k, 1);
  const at = `${k.replace(/-/g, '')}T${h}${m}00`;
  download('rung-training.ics', 'text/calendar', ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Rung//EN', 'BEGIN:VEVENT', `UID:rung-${Date.now()}@rung`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`, `DTSTART:${at}`, `DURATION:PT${p.minutes}M`, `RRULE:FREQ=WEEKLY;BYDAY=${p.days.map((d) => names[d]).join(',')}`, 'SUMMARY:Rung workout', 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Rung workout', 'TRIGGER:-PT15M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n'));
}

// ---------- onboarding: five short questions, no account ----------
let ob = null;
const PUSH = [[0, 'None yet'], [3, '1 to 5'], [10, '6 to 14'], [20, '15 to 25'], [30, 'Over 25']];
const SQUAT = [[10, 'Under 15'], [22, '15 to 29'], [36, '30 to 44'], [50, '45 or more']];
const PLANK = [[10, 'Under 20 s'], [30, '20 to 45 s'], [60, '45 to 90 s'], [100, 'Over 90 s']];
const PULL = [[0, 'None yet'], [3, '1 to 4'], [7, '5 to 9'], [12, '10 or more']];
function onboarding() {
  if (!ob) ob = { step: 0, p: { goal: null, focus: null, kit: [], days: [1, 3, 5], minutes: 20, avoid: [], quiet: false }, c: {} };
  const { step, p, c } = ob;
  if (step === 0) {
    return `<div class="ob cover"><div class="stage" id="stage"></div><div class="hero-text"><h1>Rung</h1><p>Bodyweight training that starts where you are and moves up when you do.</p>
      <button class="btn lemon" data-act="ob-next">Build my plan</button><button class="btn ghost" data-act="demo">Look around with sample data</button>${PREVIEW ? '' : '<button class="link" data-act="sync">I already have a plan</button>'}<small>Free. No ads, nothing to cancel. Your data stays on this phone unless you turn on backup.</small></div></div>`;
  }
  const screens = {
    1: ['What do you want most?', `${choices('goal', GOALS, p.goal)}<div data-skill ${p.goal === 'skill' ? '' : 'hidden'}><h2>Which skill?</h2>${choices('focus', SKILLS, p.focus || 'push', { cls: 'small' })}</div>`, !!p.goal],
    2: ['When can you train?', `<h2>Days</h2>${choices('days', DAYS, [], { multi: true, cls: 'days' }).replace(/data-v="(\d)" aria-pressed="\w+"/g, (_, n) => `data-v="${n}" aria-pressed="${p.days.includes(Number(n))}"`)}<h2>Time for each session</h2>${choices('minutes', [[10, '10 min'], [20, '20 min'], [30, '30 min'], [40, '40 min']], p.minutes, { cls: 'four' })}<p class="note">You can pick a shorter or longer version on the day.</p>`, true],
    3: ['What can you use?', `<p class="note">${p.goal === 'skill' && p.focus === 'pull' ? 'Pull-ups need a bar in the end. Without one, Rung builds your back with rows first.' : 'Leave both off if you only have a floor, a wall and a chair.'}</p>${choices('kit', KIT, p.kit, { multi: true })}<h2>Noise</h2>${choices('quiet', [['yes', 'Keep it quiet', 'No jumping'], ['no', 'Jumping is fine', '']], p.quiet ? 'yes' : 'no')}`, true],
    4: ['Anything to go easy on?', `${choices('avoid', SORE, p.avoid, { multi: true })}<p class="note">Rung leaves out moves that load these. If you have chest pain, a heart condition, a recent injury or are pregnant, check with a doctor before you start.</p>`, true],
    5: ['Where are you now?', `<p class="note">Best guess is fine. Leave any blank and Rung starts gently.</p><h2>Push-ups in one go</h2>${choices('push', PUSH, c.push, { cls: 'small' })}<h2>Squats in a minute</h2>${choices('squat', SQUAT, c.squat, { cls: 'small' })}<h2>Plank hold</h2>${choices('plank', PLANK, c.plank, { cls: 'small' })}${p.kit.includes('bar') ? `<h2>Pull-ups in one go</h2>${choices('pull', PULL, c.pull, { cls: 'small' })}` : ''}`, true],
  };
  const [title, body, ready] = screens[step];
  return `<div class="ob"><header class="top"><button class="round" data-act="ob-back" aria-label="Back">${icon('left')}</button><div class="ob-bar" role="img" aria-label="Question ${step} of 5">${[1, 2, 3, 4, 5].map((n) => `<i class="${n <= step ? 'on' : ''}"></i>`).join('')}</div><span class="round ghost"></span></header>
    <h1>${title}</h1><div class="ob-body">${body}</div><div class="stick"><button class="btn" data-act="ob-next" ${ready ? '' : 'disabled'}>${step === 5 ? 'Show my plan' : 'Next'}</button></div></div>`;
}
function finishOnboarding() {
  const { p, c } = ob;
  state.profile = { ...p, goal: p.goal || 'strong' };
  state.levels = startLevels(c, state.profile);
  state.start = dayKey();
  state.next = 0;
  state.goals = [{ from: state.start, n: perWeek(state.profile) }];
  ob = null; tab = 'today'; save(); render();
  const lanes = Object.keys(LANES).map((l) => current(state, l)).filter(Boolean);
  const d = sheet('Your plan is ready', `<p>${plural(state.profile.days.length, 'session')} a week, about ${state.profile.minutes} minutes each. You start on these rungs, and every session adjusts them.</p>
    <div class="list">${lanes.map((x) => `<div class="item flat">${thumb(x.m)}<span><b>${esc(x.m.name)}</b><small>${LANES[x.key].name}, ${amount(x.m, x.t)}</small></span></div>`).join('')}</div><p class="note">Something look wrong? Change any level in Moves.</p><div class="stick"><button class="btn" data-close>Got it</button></div>`);
  $('.sheet-body', d).scrollTop = 0;
}

// ---------- render and events ----------
let heroFig = null, heroTimer = null;
function hero() {
  clearInterval(heroTimer); heroFig?.stop(); heroFig = null;
  const el = $('#stage');
  if (!el) return;
  let list;
  if (!state.profile) list = ['wall-push', 'incline-push', 'push-up', 'split-squat', 'pike-push', 'pistol', 'l-sit', 'pull-up'].map((id) => MOVES[id]);
  else if (state.log.some((l) => l.day === dayKey() && l.i != null)) list = [MOVES['child-pose'], MOVES.cobra, MOVES.breathing];
  else list = mainMoves(session());
  let i = 0;
  const show = () => { heroFig?.stop(); const m = list[i++ % list.length]; heroFig = new Figure(el, m.anim, { tempo: m.type === 'reps' ? m.tempo : m.pace || 4, label: m.name }); };
  show();
  if (list.length > 1) heroTimer = setInterval(() => { if (!document.hidden && !document.body.classList.contains('locked')) show(); }, 6000);
}
function render() {
  const view = state.profile ? { today, plan, moves, food, progress: progressView }[tab]() : onboarding();
  const y = scrollY, same = root.dataset.view === (state.profile ? tab : `ob${ob?.step}`);
  root.dataset.view = state.profile ? tab : `ob${ob?.step}`;
  const scrolls = same ? [...root.querySelectorAll('.chips')].map((c) => c.scrollLeft) : [];
  root.innerHTML = (isDemo() ? '<div class="demo"><span>Sample data</span><button data-act="leave-demo">Start my own plan</button></div>' : '') + `<main>${view}</main>` +
    (state.profile ? `<nav aria-label="Main">${TABS.map(([id, l]) => `<button data-act="tab" data-v="${id}" ${id === tab ? 'aria-current="page"' : ''}>${icon(id)}<span>${l}</span></button>`).join('')}</nav>` : '');
  root.querySelectorAll('.chips').forEach((c, i) => { c.scrollLeft = scrolls[i] || 0; });
  scrollTo(0, same ? y : 0);
  root.querySelectorAll('.ladder').forEach((l) => { const n = $('.now', l); if (n) l.scrollLeft = n.offsetLeft - l.offsetLeft - 16; });
  hero();
  if (tab === 'progress' && state.profile) drawWeight();
  const court = state.profile ? tab === 'today' : ob?.step === 0;
  const bg = getComputedStyle(document.body).backgroundColor;
  document.querySelectorAll('meta[name=theme-color]').forEach((m) => { m.content = court ? '#f4553a' : bg; });
  if (saveFailed) toast('This browser isn’t letting Rung save. Private mode?');
}
function go(to) { tab = to; try { history.replaceState(null, '', `#${to}`); } catch (e) { /* framed */ } render(); }

const ACT = {
  tab: (v) => go(v),
  settings, 'edit-plan': planSheet, weight: weightSheet, 'own-meal': ownMeal,
  time: (v) => { minutes = Number(v); render(); },
  start: () => start(session()),
  session: () => sessionSheet(session(), { future: state.log.some((l) => l.day === dayKey() && l.i != null) ? state.next : null, redo: () => render() }),
  resume: () => start(state.live.session, state.live),
  'drop-live': () => { state.live = null; save(); render(); },
  extra: (v) => { extra = EXTRAS.find((x) => x.id === v).make(); sessionSheet(extra); },
  peek: (v) => (Number(v) === state.next ? sessionSheet(session(), { redo: render }) : sessionSheet(planned(state, Number(v)), { future: Number(v) })),
  log: (v) => logSheet(state.log[Number(v)]),
  move: (v, el) => moveSheet(v, el.dataset.key || null),
  water: (v, el) => { editDay((d) => { d.water = Math.max(0, Math.min(30, d.water + Number(el.dataset.d))); }); render(); },
  walk: (v, el) => { editDay((d) => { d.walk = Math.max(0, Math.min(600, d.walk + Number(el.dataset.d))); }); render(); },
  meals: (v) => { mealFilter = v; render(); },
  meal: (v, el) => {
    const name = el.dataset.n, m = MEALS.find((x) => x.name === name) || Object.values(state.days).flatMap((d) => d.meals || []).find((x) => x.name === name);
    if (!m) return;
    editDay((d) => d.meals.push({ id: m.id, name: m.name, p: m.p, v: m.v, c: m.c })); render(); toast(`Added ${m.name}`);
  },
  unmeal: (v) => { editDay((d) => d.meals.splice(Number(v), 1)); render(); },
  'all-bests': () => { allBests = !allBests; render(); },
  bar: (v, el) => { $('#bar-note').textContent = el.dataset.t; },
  'check-now': () => sessionSheet(checkIn(state)),
  sync: () => syncSheet(),
  'no-nudge': () => { state.prefs.noNudge = true; save(); render(); },
  demo: () => { enterDemo(sample()); tab = 'today'; render(); },
  'leave-demo': () => { leaveDemo(); ob = null; tab = 'today'; minutes = null; theme(); render(); },
  'ob-next': () => { if (ob.step === 5) return finishOnboarding(); ob.step++; render(); },
  'ob-back': () => { ob.step--; render(); },
};
document.addEventListener('click', (e) => {
  const a = e.target.closest('#root [data-act]');
  if (a && !a.disabled) { ACT[a.dataset.act]?.(a.dataset.v, a); return; }
  const c = e.target.closest('.ob [data-pick]');
  if (c) {
    const { pick: k, v } = c.dataset;
    if (['push', 'squat', 'plank', 'pull'].includes(k)) {
      ob.c[k] = ob.c[k] === Number(v) ? undefined : Number(v);
      c.parentElement.querySelectorAll('.choice').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.v) === ob.c[k])));
    } else {
      pick(ob.p, k, v, c);
      if (k === 'goal') $('.ob .stick .btn').disabled = false;
    }
  }
});
addEventListener('hashchange', () => { const h = location.hash.slice(1); if (TABS.some(([t]) => t === h) && h !== tab) { tab = h; render(); } });
addEventListener('resize', () => { if (tab === 'progress' && state.profile) drawWeight(); });
// A phone left open overnight should wake up on the right day.
let seen = dayKey();
document.addEventListener('visibilitychange', () => { if (!document.hidden && seen !== dayKey() && !document.body.classList.contains('locked')) { seen = dayKey(); minutes = null; render(); } });

theme();
if (new URLSearchParams(location.search).has('demo')) enterDemo(sample());
const h0 = location.hash.slice(1);
if (TABS.some(([t]) => t === h0)) tab = h0;
render();
if (!PREVIEW) cloud.begin();
