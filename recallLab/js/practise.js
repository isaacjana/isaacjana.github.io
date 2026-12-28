// A practice session: one card at a time, missed cards come round again before the end.
import { state, save, course, topic, topicsOf, cardsOf, cardsByCourse, examDay } from './store.js';
import { MISSED, HARD, GOT, grade, dueDay, today, todaysCards, strength, level, checkAnswer, isPast } from './logic.js';
import { $, esc, plural, minutes, inDays } from './ui.js';

const DEFAULT_MS = 20000;
export function paceMs() {
  let n = 0, ms = 0;
  for (const l of Object.values(state.log)) { n += l.n; ms += l.ms; }
  return n >= 20 ? Math.min(90000, Math.max(5000, ms / n)) : DEFAULT_MS;
}

const mixUp = list => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// Two gaps from one sentence give each other away, so keep them apart where possible.
function spread(list) {
  const out = [], wait = [...list], key = c => c.src || c.id;
  while (wait.length) {
    const recent = new Set(out.slice(-3).map(key));
    const i = wait.findIndex(c => !recent.has(key(c)));
    out.push(...wait.splice(i < 0 ? 0 : i, 1));
  }
  return out;
}

// What each practice link contains.
export function deck(kind, id) {
  const day = today(), groups = cardsByCourse();
  const daily = courses => {
    const lists = courses.map(c => ({ exam: examDay(c), ...todaysCards(groups.get(c.id) || [], examDay(c), day) })).sort((a, b) => (a.exam ?? 1e9) - (b.exam ?? 1e9));
    const reviews = lists.flatMap(l => mixUp(l.reviews)), fresh = lists.flatMap(l => l.fresh);
    const out = [], every = fresh.length ? Math.max(1, Math.floor(reviews.length / fresh.length)) : 0;
    while (reviews.length || fresh.length) { out.push(...reviews.splice(0, every || reviews.length)); if (fresh.length) out.push(fresh.shift()); }
    return spread(out);
  };
  const open = state.courses.filter(c => !isPast(examDay(c), day));
  const weakest = cards => [...cards].sort((a, b) => strength(a.srs, day) - strength(b.srs, day));
  if (kind === 'today') return { title: 'Today', back: '#/', cards: daily(open) };
  if (kind === 'quick') return { title: 'Ten minutes', back: '#/', cards: daily(open).slice(0, Math.max(5, Math.round(600000 / paceMs()))) };
  if (kind === 'ahead') {
    const fresh = [...open].sort((a, b) => (examDay(a) ?? 1e9) - (examDay(b) ?? 1e9)).flatMap(c => (groups.get(c.id) || []).filter(x => !x.srs));
    return { title: 'New cards', back: '#/', cards: spread(fresh.slice(0, 10)) };
  }
  if (kind === 'course' && course(id)) return { title: course(id).name, back: `#/course/${id}`, cards: daily([course(id)]) };
  if (kind === 'weak' && course(id)) return { title: 'Weakest cards', back: `#/course/${id}`, cards: spread(weakest((groups.get(id) || []).filter(c => c.srs && level(c.srs, day) !== 'solid')).slice(0, 20)) };
  if (kind === 'topic' && topic(id)) return { title: topic(id).name, back: `#/topic/${id}`, cards: spread(weakest(cardsOf(id))) };
  return null;
}

const inner = (text, hits, open) => {
  let out = '', at = 0;
  for (const h of hits) { out += esc(text.slice(at, h.s)) + (open ? `<mark class="hid reveal">${esc(text.slice(h.s, h.e))}</mark>` : '<span class="gap"><span class="sr">blank</span></span>'); at = h.e; }
  return out + esc(text.slice(at));
};
// The gap, plus any other place the same words appear in the sentence, which would give the answer away.
export function gaps(card) {
  const word = card.text.slice(card.s, card.e), hits = [{ s: card.s, e: card.e }], low = card.text.toLowerCase(), w = word.toLowerCase();
  if (low.length === card.text.length) for (let i = low.indexOf(w); i >= 0; i = low.indexOf(w, i + w.length)) {
    const whole = !/[\p{L}\p{N}]/u.test(low[i - 1] || ' ') && !/[\p{L}\p{N}]/u.test(low[i + w.length] || ' ');
    if (whole && (i + w.length <= card.s || i >= card.e)) hits.push({ s: i, e: i + w.length });
  }
  return hits.sort((a, b) => a.s - b.s);
}
const answerOf = c => (c.type === 'blank' ? c.text.slice(c.s, c.e) : c.back);

let session = null;
export const active = () => session;
export function stop() { session = null; document.body.classList.remove('practising'); }

export function start(view, kind, id, editCard) {
  const d = deck(kind, id);
  if (!d) return false;
  session = { ...d, view, kind, editCard, queue: d.cards.map(c => c.id), first: new Map(), undo: [], shown: false, typed: '', began: Date.now(), spent: 0 };
  document.body.classList.add('practising');
  draw();
  return true;
}

const cardOf = id => state.cards.find(c => c.id === id);
function current() { while (session.queue.length && !cardOf(session.queue[0])) session.queue.shift(); return cardOf(session.queue[0]); }

function whenNext(card, g, day) {
  if (session.first.has(card.id)) return g === MISSED ? 'Again soon' : 'Done for today';
  if (g === MISSED) return 'Again soon';
  const c = course(topic(card.topic).course), exam = examDay(c);
  if (isPast(exam, day)) return 'Practice only';
  const next = dueDay({ ...card, srs: grade(card.srs, g, day) }, exam);
  const text = next == null ? 'Ready for exam' : inDays(Math.max(1, next - day));
  return text[0].toUpperCase() + text.slice(1);
}

export function draw() {
  const s = session, card = current();
  if (!card) return finish();
  const t = topic(card.topic), c = course(t.course), done = s.first.size - [...s.first.keys()].filter(id => s.queue.includes(id)).length;
  const total = done + s.queue.length, open = s.shown, long = answerOf(card).length > 40;
  const question = card.type === 'blank' ? inner(card.text, gaps(card), open) : esc(card.front);
  const verdict = open && state.typing && s.typed.trim() ? checkAnswer(answerOf(card), s.typed) : '';
  // only a typed answer earns a suggestion; otherwise the choice is left open, so nobody is nudged towards "Got it"
  const suggest = verdict === 'exact' ? GOT : verdict === 'different' && !long ? MISSED : null;
  s.view.innerHTML = `<div class="practice" data-hl="${c.colour}">
    <div class="bar"><a class="quiet" href="${s.back}">Stop</a><span class="soft">${plural(s.queue.length, 'card')} left</span></div>
    <div class="progress" role="progressbar" aria-label="Session progress" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${done}"><i style="width:${(done / total) * 100}%"></i></div>
    <section class="sheet panel" aria-live="polite">
      <p class="from">${esc(c.name)}, ${esc(t.name)}${card.ctx && card.ctx !== t.name ? `<br>${esc(card.ctx)}` : ''}</p>
      <h1 class="ask">${question}</h1>
      ${open && verdict ? `<div class="yours"><b>${{ exact: 'You wrote it exactly', close: 'Very close. Check the spelling: is it the same word?', different: 'You wrote' }[verdict]}</b>${esc(s.typed)}</div>` : ''}
      ${open && card.type === 'qa' ? `<div class="answer">${esc(card.back)}</div>` : ''}
      ${!open && state.typing ? `<label class="field"><span class="sr">Your answer</span>${long ? '<textarea id="typed" rows="3" placeholder="Write your answer, then compare" autocomplete="off"></textarea>' : '<input id="typed" type="text" placeholder="Type your answer" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done">'}</label>` : ''}
    </section>
    <div class="foot">
      ${open
        ? `<div class="grades" role="group" tabindex="-1" aria-label="How well did you know it?">${[[MISSED, 'Missed it'], [HARD, 'Hard'], [GOT, 'Got it']].map(([g, name]) => `<button type="button" class="btn${g === suggest ? ' main' : ''}" data-grade="${g}">${name}<small>${whenNext(card, g, today())}</small></button>`).join('')}</div>`
        : '<button type="button" class="btn main wide" data-show>Show answer</button>'}
      <div class="extra"><button type="button" class="quiet" data-undo ${s.undo.length ? '' : 'hidden'}>Undo last</button><button type="button" class="quiet" data-typing aria-pressed="${state.typing}">${state.typing ? 'Stop typing answers' : 'Type my answers'}</button><button type="button" class="quiet" data-edit>Edit card</button></div>
      <p class="keys soft small">Keyboard: ${open ? '1, 2 or 3 to answer, U to undo' : state.typing ? 'Enter to check' : 'Space to show the answer'}</p>
    </div></div>`;
  if (!open) s.shownAt = Date.now();
  const focus = open ? $('.grades .main', s.view) || $('.grades', s.view) : $('#typed', s.view) || $('[data-show]', s.view);
  focus.focus({ preventScroll: true });
}

function show() { const box = $('#typed', session.view); session.typed = box ? box.value : ''; session.shown = true; session.thought = Date.now() - session.shownAt; draw(); }
function answer(g) {
  const s = session, card = current(), day = today(), ms = Math.min(90000, Date.now() - s.shownAt);
  s.undo.push({ queue: [...s.queue], id: card.id, srs: card.srs, first: s.first.get(card.id), day, log: state.log[day], spent: s.spent });
  const exam = examDay(course(topic(card.topic).course));
  if (!s.first.has(card.id)) { s.first.set(card.id, g); if (!isPast(exam, day)) card.srs = grade(card.srs, g, day); }
  const log = state.log[day] || { n: 0, ms: 0 };
  state.log[day] = { n: log.n + 1, ms: log.ms + ms };
  s.spent += ms;
  s.queue.shift();
  if (g === MISSED) s.queue.splice(Math.min(4, s.queue.length), 0, card.id);
  s.shown = false; s.typed = '';
  save();
  draw();
}
function undo() {
  const s = session, u = s.undo.pop(), card = u && cardOf(u.id);
  if (!card) return draw();
  card.srs = u.srs;
  u.first === undefined ? s.first.delete(u.id) : s.first.set(u.id, u.first);
  u.log ? (state.log[u.day] = u.log) : delete state.log[u.day];
  Object.assign(s, { queue: u.queue, spent: u.spent, shown: false, typed: '' });
  save();
  draw();
}

function finish() {
  const s = session, n = s.first.size, missed = [...s.first].filter(([, g]) => g === MISSED).map(([id]) => cardOf(id)).filter(Boolean);
  const left = deck('today').cards.length;
  document.body.classList.remove('practising');
  s.over = true;
  if (!n) {
    s.view.innerHTML = `<div class="done"><h1>Nothing to practise here</h1><p class="lead">${s.kind === 'weak' ? 'No shaky or weak cards right now.' : 'There are no cards waiting in this list.'}</p><div class="btns"><a class="btn main" href="${s.back}">Go back</a></div></div>`;
    return s.view.focus();
  }
  s.view.innerHTML = `<div class="done"><div><h1>${plural(n, 'card')} done</h1><p class="lead">${missed.length ? `You knew ${n - missed.length} first time. ${missed.length === 1 ? 'The one' : `The ${missed.length}`} you missed ${missed.length === 1 ? 'is' : 'are'} below.` : 'You knew every one of them.'} That took ${minutes(s.spent)}.</p></div>
    ${missed.length ? `<section><div class="head"><h2>Worth another look</h2></div><ul class="panel list">${missed.map(c => `<li class="row"><strong>${esc(c.type === 'blank' ? answerOf(c) : c.front)}</strong><p class="soft">${esc(c.type === 'blank' ? c.text : c.back)}</p></li>`).join('')}</ul></section>` : ''}
    <div class="btns">${left && s.kind !== 'today' ? `<a class="btn main" href="#/practise/today">Carry on with today’s ${left}</a>` : ''}<a class="btn${left && s.kind !== 'today' ? '' : ' main'}" href="${s.back}">Finish</a></div>
    <p><button type="button" class="quiet" data-undo>Undo last</button></p></div>`;
  s.view.focus();
}

export async function click(e) {
  if (!session) return false;
  const b = e.target.closest('button');
  if (!b) return false;
  if ('show' in b.dataset) show();
  else if (b.dataset.grade) answer(+b.dataset.grade);
  else if ('undo' in b.dataset) { session.over = false; document.body.classList.add('practising'); undo(); }
  else if ('typing' in b.dataset) { state.typing = !state.typing; save(); draw(); }
  else if ('edit' in b.dataset) { await session.editCard(current().id); if (session) draw(); }
  else return false;
  return true;
}
export function key(e) {
  if (!session || session.over || $('#dialog').open || e.metaKey || e.ctrlKey || e.altKey) return;
  const field = e.target.matches('input, textarea');
  if (field) { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); show(); } return; }
  if (session.shown && ['1', '2', '3'].includes(e.key)) { e.preventDefault(); if (!e.repeat) answer(+e.key - 1); }
  else if (!session.shown && (e.key === ' ' || e.key === 'Enter') && !e.target.closest('a, button:not([data-show])')) { e.preventDefault(); if (!e.repeat) show(); }
  else if (e.key === 'u' && session.undo.length) undo();
}
