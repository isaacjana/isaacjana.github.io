// Optional backup and sync. The app never waits for this: everything is saved on the device first.
//
// In the account: "state" (plan, levels, settings and a revision for each month), one "log-YYYY-MM" per month of
// workouts and daily notes, and up to seven "copy-N" documents, one per weekday, to go back to.
import { state, replace, reset, importBackup, onSave, isDemo, dayKey, fromKey } from './store.js';
import { mainOf, monthsOf, fromParts, brief, baseOf, mergeMain, mergeMonth, mergeAll, same } from './merge.js';

const KEY = 'rung.sync', FORMAT = 1, NONE = { log: [], days: {} };
const SDK = ['app', 'auth', 'firestore-lite'].map((m) => `https://www.gstatic.com/firebasejs/12.6.0/firebase-${m}.js`);

// { on, uid, email, born, rev, revs, base, pending, dirty, at }: what this device knows about the account's copy.
let meta = {};
try { meta = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { /* start without an account */ }
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(meta)); } catch (e) { /* storage full: the next sync compares everything again */ } };

let cloud = null, opening = null, timer = 0, running = null, again = false, round = 0;
let phase = 'idle', problem = '', tell = () => {};
const set = (p, text = '') => { phase = p; problem = text; tell({ changed: false }); };
export const listen = (fn) => { tell = fn; };
export const status = () => ({ on: !!meta.on, email: meta.email || '', at: meta.at || 0, dirty: !!meta.dirty, phase, problem });
const training = () => document.body.classList.contains('locked');

// Check the files can be reached before importing them: browsers may remember a failed import until the app restarts.
export function connect() {
  opening ||= Promise.all(SDK.map((u) => fetch(u).then((r) => { if (!r.ok) throw new Error('sdk'); }))).then(() => import('./cloud.js')).then((m) => (cloud = m)).catch((e) => { opening = null; throw e; });
  return opening;
}

// ---------- packing ----------
const pack = async (text) => {
  if (!globalThis.CompressionStream) return { text };
  const bytes = new Uint8Array(await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
  let s = '';
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return { zip: btoa(s) };
};
const unpack = async (d) => (d.text ? d.text : new Response(new Blob([Uint8Array.from(atob(d.zip), (c) => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('gzip'))).text());
const plain = (s) => { const { live, ...rest } = s; return structuredClone(rest); };
const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const copyOf = async (s, label = '') => ({ at: Date.now(), day: dayKey(), workouts: s.log.length, label, ...(await pack(JSON.stringify({ v: 1, ...s }))) });

class Stop extends Error { constructor(why) { super(why); this.why = why; } }

// ---------- one round of sync ----------
async function exchange() {
  const mine = plain(state), { uid } = meta, today = dayKey(), turn = ++round;
  const result = await cloud.transact(uid, async (io) => {
    // A round we gave up on must not try again later with its old snapshot.
    if (turn !== round) throw new Stop('late');
    const head = await io.get('state');
    if (head?.format > FORMAT) throw new Stop('new');
    // Erased, or erased and started again, on another device.
    if (head && meta.base && (head.erased || head.born !== meta.born)) throw new Stop('erased');
    const gone = !head || head.erased, known = meta.pending?.[head?.rev] || meta;
    const base = gone ? null : known.base || null, revs = (base && known.revs) || {};
    const theirs = gone ? null : JSON.parse(head.data), there = gone ? {} : head.parts;
    if (!mine.profile && !theirs) return { all: mine, rev: null, revs: {}, born: null };

    const got = {};
    await Promise.all(Object.keys(there).filter((k) => there[k] !== revs[k]).map(async (k) => { const d = await io.get(`log-${k}`); if (d) got[k] = JSON.parse(d.data); }));

    const here = monthsOf(mine), months = {}, parts = { ...there }, put = {};
    for (const k of new Set([...Object.keys(there), ...Object.keys(here)])) {
      const m = here[k] || NONE;
      months[k] = got[k] ? mergeMonth(base?.months[k], m, got[k], !base) : m;
      if (got[k] ? same(months[k], got[k]) : there[k] && there[k] === revs[k] && same(brief(m), base.months[k] || brief(NONE))) continue;
      parts[k] = id();
      put[`log-${k}`] = { data: JSON.stringify(months[k]) };
    }
    const main = theirs ? mergeMain(base?.main, mainOf(mine), theirs) : mainOf(mine), all = fromParts(main, months);
    const changed = !theirs || Object.keys(put).length > 0 || !same(main, theirs);
    const rev = changed ? id() : head.rev, born = gone ? meta.born || id() : head.born;
    // Once a day, if anything changed since the last one, set a whole copy aside.
    const copy = head?.copyDay !== today && head?.copyRev !== rev;
    if (changed || copy) {
      if (copy) put[`copy-${fromKey(today).getDay()}`] = await copyOf(all);
      // Remember what we are about to send. If the answer gets lost, the next round still knows what was shared.
      const sent = { base: baseOf(all), revs: parts, rev };
      meta.pending = Object.fromEntries([...Object.entries(meta.pending || {}), [rev, sent]].slice(-3));
      keep();
      Object.entries(put).forEach(([k, v]) => io.set(k, v));
      io.set('state', { format: FORMAT, rev, born, parts, data: JSON.stringify(main), at: Date.now(), copyDay: copy ? today : head?.copyDay || null, copyRev: copy ? rev : head?.copyRev || null });
    }
    return { all, rev, revs: parts, born };
  });
  if (meta.uid !== uid || !meta.on || turn !== round) return;

  // Anything changed on this device while we were waiting is newer than what we sent.
  const now = plain(state), moved = !same(now, mine), next = moved ? mergeAll(baseOf(mine), now, result.all) : result.all;
  Object.assign(meta, { base: result.rev ? baseOf(result.all) : null, revs: result.revs, rev: result.rev, born: result.born, pending: null, dirty: moved, at: Date.now() });
  keep();
  const changed = !same({ ...now, ...next }, now);
  if (changed) replace(next);
  if (moved) later(2000);
  return changed;
}

const WHY = {
  new: 'This account was saved by a newer version of Rung. Close the app and open it again to update.',
  'permission-denied': 'The account refused the save. Your data is safe on this device.',
  'resource-exhausted': 'The backup service is over its daily limit. Rung will try again tomorrow.',
};
// A single cheap read first: it fails fast without a connection, and usually there is nothing to do.
async function look() {
  const head = await cloud.read(meta.uid, 'state');
  const quiet = head && meta.base && !meta.dirty && head.rev === meta.rev && (head.copyRev === head.rev || head.copyDay === dayKey());
  if (quiet) { meta.at = Date.now(); keep(); }
  return !quiet;
}
export function sync() {
  if (!meta.on || isDemo()) return Promise.resolve();
  if (running) { again = true; return running; }
  if (training()) { later(15000); return Promise.resolve(); }
  clearTimeout(timer);
  running = (async () => {
    set('busy');
    let changed = false;
    try {
      await connect(); // navigator.onLine can be wrong in both directions, so just try
      const u = await cloud.user();
      if (!u || u.uid !== meta.uid) throw new Stop('signin');
      let t;
      changed = await Promise.race([look().then((due) => (due ? exchange() : false)), new Promise((_, no) => { t = setTimeout(() => no(new Stop('wait')), 40000); })]).finally(() => clearTimeout(t));
      set('idle');
    } catch (e) {
      const why = e.why || e.code;
      if (why === 'erased') { meta = {}; keep(); set('erased', 'Your account’s copy was erased on another device, so backup is now off here. This device still has its own copy.'); } else if (why === 'signin' || why === 'unauthenticated') set('signin', 'Sign in again to keep your backup up to date.');
      else if (WHY[why]) set('error', WHY[why]);
      else { set('wait', 'Your account can’t be reached right now. Rung will keep trying.'); later(60000); }
    }
    running = null;
    if (changed) tell({ changed: true });
    if (again) { again = false; later(500); }
  })();
  return running;
}
function later(ms) { clearTimeout(timer); timer = setTimeout(sync, ms); }

// ---------- account ----------
// Call straight from a tap, after connect() has finished, or the browser blocks the pop-up.
export async function signIn() {
  const u = await cloud.signIn();
  // This device already holds someone's plan from a different account: the person decides what happens to it.
  if (meta.uid && meta.uid !== u.uid && state.profile) return { other: meta.email, unsaved: !!meta.dirty, email: u.email, go: (how) => join(u, how) };
  return join(u);
}
async function join(u, how) {
  if (how === 'cancel') { await cloud.leave(); return { cancelled: true }; }
  if (how === 'replace') { meta = {}; reset(); }
  const before = new Set(state.log.map((l) => l.at));
  meta = meta.uid === u.uid ? { ...meta, on: true, email: u.email } : { on: true, uid: u.uid, email: u.email, dirty: true };
  keep();
  await running;
  await sync();
  return { ok: phase === 'idle', plan: !!state.profile, added: state.log.filter((l) => !before.has(l.at)).length, had: before.size };
}
export async function signOut(remove) {
  if (remove) { await sync(); await running; if (phase !== 'idle' || meta.dirty) return false; }
  clearTimeout(timer);
  await connect().then((c) => c.leave()).catch(() => {});
  if (remove) { meta = {}; reset(); } else meta.on = false;
  keep();
  set('idle');
  return true;
}
export async function eraseAccount() {
  clearTimeout(timer); await running; round++;
  await connect(); await cloud.user();
  await cloud.transact(meta.uid, async (io) => {
    const head = await io.get('state');
    Object.keys(head?.parts || {}).forEach((k) => io.del(`log-${k}`));
    for (let i = 0; i < 7; i++) io.del(`copy-${i}`);
    io.del('copy-before');
    io.set('state', { format: FORMAT, erased: Date.now() });
  });
  await signOut(false);
  meta = {}; keep();
}

// ---------- earlier copies ----------
export async function copies() {
  await connect(); await cloud.user();
  const all = await Promise.all(['before', 0, 1, 2, 3, 4, 5, 6].map((n) => cloud.read(meta.uid, `copy-${n}`)));
  return all.filter(Boolean).sort((a, b) => b.at - a.at);
}
// Restoring is an ordinary edit on this device, so it reaches the others too. The current state is set aside first.
export async function restore(copy) {
  const text = await unpack(copy);
  await cloud.write(meta.uid, 'copy-before', await copyOf(plain(state), 'before'));
  importBackup(text);
}

onSave(() => {
  if (!meta.on) { if (meta.uid && !meta.dirty) { meta.dirty = true; keep(); } return; }
  if (!meta.dirty) { meta.dirty = true; keep(); tell({ changed: false }); }
  later(4000);
});
export function begin() {
  document.addEventListener('visibilitychange', () => {
    if (!meta.on) return;
    if (document.hidden ? meta.dirty : meta.dirty || Date.now() - (meta.at || 0) > 30000) sync();
  });
  addEventListener('online', () => sync());
  sync();
}
