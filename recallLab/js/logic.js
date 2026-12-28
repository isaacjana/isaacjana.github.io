// Scheduling. Pure functions only: days are whole numbers (days since 1970), and nothing here touches the page or storage.

export const MISSED = 0, HARD = 1, GOT = 2;

const ROLLOVER = 4 * 3600e3; // a study "day" ends at 4 am, so a late night still counts as today
const FINAL_DAYS = 5;        // every card is seen once more in the last days before the exam, spread out so they do not pile up

const utcDay = (y, m, d) => Math.floor(Date.UTC(y, m, d) / 864e5);
export function today(now = new Date()) {
  const t = new Date(now.getTime() - ROLLOVER);
  return utcDay(t.getFullYear(), t.getMonth(), t.getDate());
}
export function parseDay(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  if (!m) return null;
  const day = utcDay(+m[1], +m[2] - 1, +m[3]);
  return isoDay(day) === iso ? day : null;
}
export const isoDay = day => new Date(day * 864e5).toISOString().slice(0, 10);

const hash = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };

// card.srs is null for a new card, or { first, last, ivl, g, reps, lapses }
export function grade(srs, g, day) {
  if (!srs) return { first: day, last: day, ivl: g === GOT ? 2 : 1, g, reps: 1, lapses: g === MISSED ? 1 : 0 };
  const elapsed = Math.max(0, day - srs.last);
  let ivl = srs.ivl;
  if (g === MISSED) ivl = 1;
  else if (g === GOT) ivl = Math.max(ivl, Math.round(Math.min(elapsed, ivl * 2) * 2.3)); // early practice never shortens the gap
  else if (elapsed >= ivl) ivl = Math.ceil(ivl * 1.2);
  return { first: srs.first, last: day, ivl: Math.min(ivl, 365), g, reps: srs.reps + 1, lapses: srs.lapses + (g === MISSED ? 1 : 0) };
}

// The day a card should next be seen, or null when it is new or needs nothing more before the exam.
export function dueDay(card, exam) {
  const s = card.srs;
  if (!s) return null;
  const natural = s.last + s.ivl;
  if (exam == null || natural < exam) return natural;
  if (s.last >= exam - FINAL_DAYS - 1) return null;
  return exam - 1 - (hash(card.id) % FINAL_DAYS);
}

export const isPast = (exam, day) => exam != null && exam < day;

// How many new cards to start today. New material is finished early enough to leave time for reviews.
export function newQuota(cards, exam, day) {
  let fresh = 0, started = 0;
  for (const c of cards) { if (!c.srs) fresh++; else if (c.srs.first === day) started++; }
  let quota = 10;
  if (exam != null) {
    const left = exam - day;
    const learnDays = Math.max(1, left - Math.min(7, Math.floor(left * 0.25)));
    quota = Math.max(8, Math.ceil((fresh + started) / learnDays));
  }
  return Math.min(fresh, Math.max(0, quota - started));
}

export function todaysCards(cards, exam, day) {
  if (isPast(exam, day)) return { reviews: [], fresh: [] };
  const reviews = cards.filter(c => { const d = dueDay(c, exam); return d != null && d <= day; });
  const fresh = cards.filter(c => !c.srs).slice(0, newQuota(cards, exam, day));
  return { reviews, fresh };
}

// Expected cards per day, assuming each day's list is done and mostly remembered.
export function forecast(cards, exam, day, days) {
  let sim = cards.map(c => ({ id: c.id, srs: c.srs }));
  const out = [];
  for (let i = 0; i < days; i++) {
    const { reviews, fresh } = todaysCards(sim, exam, day + i);
    out.push(reviews.length + fresh.length);
    for (const c of [...reviews, ...fresh]) c.srs = grade(c.srs, GOT, day + i);
  }
  return out;
}

// 0 to 1: how well a card has been shown to stick, fading as time passes.
export function strength(srs, day) {
  if (!srs) return 0;
  const sure = srs.g === MISSED ? 0.25 : srs.g === HARD ? 0.6 : srs.ivl >= 5 ? 1 : 0.75;
  return sure * Math.pow(0.9, Math.max(0, day - srs.last) / srs.ivl);
}
export const level = (srs, day) => { if (!srs) return 'fresh'; const s = strength(srs, day); return s >= 0.8 ? 'solid' : s >= 0.5 ? 'shaky' : 'weak'; };

export function summary(cards, day) {
  const n = { solid: 0, shaky: 0, weak: 0, fresh: 0 };
  let sum = 0;
  for (const c of cards) { n[level(c.srs, day)]++; sum += strength(c.srs, day); }
  const total = cards.length, score = total ? sum / total : 0;
  const status = !total ? 'empty' : n.fresh === total ? 'fresh' : score >= 0.8 ? 'solid' : score >= 0.5 ? 'shaky' : 'weak';
  return { ...n, total, score, status };
}

/* ---------- checking a typed answer ---------- */
const tidy = s => String(s).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[‐-―−]/g, '-').replace(/["'“”‘’()[\]{}!?;:]/g, '').replace(/[.,](?!\d)/g, '').replace(/\s+/g, ' ').trim().replace(/^(a|an|the) (?=\S)/, '');
function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
// 'close' is only ever a prompt to look again: one or two letters can be a typo or a different word (hypo-, hyper-).
export function checkAnswer(answer, typed) {
  const a = tidy(answer), t = tidy(typed);
  if (!t) return 'none';
  if (a === t) return 'exact';
  const digits = s => (s.match(/\d+/g) || []).join(' ');
  const allowed = a.length >= 9 ? 2 : a.length >= 5 ? 1 : 0;
  return digits(a) === digits(t) && Math.abs(a.length - t.length) <= allowed && distance(a, t) <= allowed ? 'close' : 'different';
}
