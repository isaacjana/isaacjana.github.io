import { state, load, save, onSaved, snapshot, restore, clean, onOtherTab, course, topic, topicsOf, cardsOf, cardsByCourse, examDay, removeCourse, removeTopic, removeCards, draft, uid, COLOURS } from './store.js';
import { today, isoDay, isPast, todaysCards, forecast, summary, level, parseDay } from './logic.js';
import { parseNotes, wordsOf, tapWord, syncCards } from './notes.js';
import { sample } from './sample.js';
import * as practise from './practise.js';
import { $, esc, plural, dayName, inDays, minutes, STATUS, LEVELS, mix, mixKey, toast, hideToast, openDialog } from './ui.js';

const view = $('#view');
const examText = (c, day) => { const e = examDay(c); return e == null ? 'No exam date' : e < day ? `Exam was ${dayName(e)}` : `Exam ${inDays(e - day)}, ${dayName(e)}`; };
// Makes a change that can be taken back from the toast.
function undoable(text, change) { const before = snapshot(); change(); save(); toast(text, 'Undo', () => { restore(before); render(); }); }

/* ---------- Today ---------- */
function todayView() {
  const day = today();
  if (!state.courses.length) return `<div class="today"><section class="hero">
      <h1>Turn your lecture notes into recall practice</h1>
      <p class="lead">Paste your notes, tap the words you need to know, and set your exam date. RecallLab hides those words and brings each one back on the right days until you sit the exam.</p>
      <div class="btns"><button type="button" class="btn main" data-act="course-new">Add your first course</button><button type="button" class="btn" data-act="sample">Try a sample course</button></div>
      <p class="soft small">No account needed. Your notes stay in this browser.</p></section>
      <section class="panel example" data-hl="yellow"><div><h2>You tap a word in your notes</h2><p>The significance level is chosen <span class="hid">before</span> the data are collected.</p></div><div><h2>You recall it in practice</h2><p>The significance level is chosen <span class="gap"><span class="sr">blank</span></span> the data are collected.</p></div></section></div>`;
  const groups = cardsByCourse(), rows = [];
  let due = 0, any = 0, fresh = 0, courseCount = 0;
  for (const c of state.courses) {
    const cards = groups.get(c.id), t = todaysCards(cards, examDay(c), day), n = t.reviews.length + t.fresh.length;
    due += n; any += cards.length; if (n) courseCount++;
    if (!isPast(examDay(c), day)) fresh += cards.filter(x => !x.srs).length;
    rows.push({ c, n, s: summary(cards, day), exam: examDay(c) });
  }
  rows.sort((a, b) => isPast(a.exam, day) - isPast(b.exam, day) || (a.exam ?? 1e9) - (b.exam ?? 1e9));
  const did = state.log[day]?.n || 0, quick = Math.max(5, Math.round(600000 / practise.paceMs()));
  let hero;
  if (!any) hero = `<h1>Add some notes to get started</h1><p class="lead">Open a course, add a topic and paste in what you need to learn.</p><div class="btns"><a class="btn main" href="#/course/${rows[0].c.id}">Open ${esc(rows[0].c.name)}</a></div>`;
  else if (due) hero = `<h1>${plural(due, 'card')} ${did ? 'left ' : ''}today</h1><p class="lead">About ${minutes(due * practise.paceMs())}${courseCount > 1 ? ` across ${courseCount} courses` : ''}.</p><div class="btns"><a class="btn main" href="#/practise/today">${did ? 'Carry on' : 'Start practice'}</a>${due > quick * 1.3 ? '<a class="btn" href="#/practise/quick">Just ten minutes</a>' : ''}</div>`;
  else hero = `<h1>${did ? 'Done for today' : 'Nothing due today'}</h1><p class="lead">${did ? `You practised ${plural(did, 'card')}. ` : ''}Leaving a gap before the next review is part of how this works.</p>${fresh ? '<div class="btns"><a class="btn" href="#/practise/ahead">Learn some new cards early</a></div>' : ''}`;
  return `<div class="today has"><section class="hero">${hero}</section>
    ${any ? runway(day, groups) : ''}
    <section><div class="head"><h2>Courses</h2><button type="button" class="quiet" data-act="course-new">Add course</button></div>
      <div class="courses">${rows.map(({ c, n, s }) => `<a class="course panel" data-hl="${c.colour}" href="#/course/${c.id}"><div>
        <div class="line"><strong>${esc(c.name)}</strong><span class="due">${n ? `${n} today` : ''}</span></div>
        <p class="soft">${examText(c, day)}</p>${mix(s)}<p class="soft small">${s.status === 'fresh' ? `${plural(s.total, 'card')}, not started` : s.total ? `${STATUS[s.status]}: ${s.solid} of ${plural(s.total, 'card')} solid` : 'No cards yet'}</p></div></a>`).join('')}</div></section></div>`;
}

let plan = null;
function runway(day, groups) {
  const exams = state.courses.map(c => ({ c, at: examDay(c) - day, has: examDay(c) != null })).filter(x => x.has && x.at >= 0);
  const span = Math.min(28, Math.max(14, ...exams.map(x => x.at + 1)));
  const load = Array(span).fill(0);
  for (const c of state.courses) forecast(groups.get(c.id), examDay(c), day, span).forEach((n, i) => { load[i] += n; });
  const top = Math.max(1, ...load);
  plan = load.map((n, i) => ({ n, day: day + i, exams: exams.filter(x => x.at === i).map(x => x.c.name) }));
  const examAt = i => exams.find(x => x.at === i);
  const marks = new Set([0]);
  for (const x of exams) if (x.at < span) marks.add(x.at);
  for (let i = 7; i < span; i += 7) if (![...marks].some(m => Math.abs(m - i) < 4)) marks.add(i);
  const short = i => (i ? dayName(day + i).split(' ').slice(1).join(' ') : 'Today');
  const labelled = [];
  for (const i of [...marks].sort((a, b) => a - b)) if (!labelled.length || i - labelled.at(-1) >= 4) labelled.push(i);
  return `<section><div class="head"><h2>Your next ${span} days</h2></div><div class="runway panel">
    <div class="plot" id="plot" role="slider" tabindex="0" aria-label="Cards expected each day" aria-valuemin="0" aria-valuemax="${span - 1}">${load.map((n, i) => { const x = examAt(i); return `<div class="day${x ? ' exam' : ''}"${x ? ` data-hl="${x.c.colour}"` : ''}><i style="height:${n ? Math.max(3, (n / top) * 84) : 0}%"></i></div>`; }).join('')}</div>
    <div class="ticks" aria-hidden="true">${load.map((_, i) => `<span>${labelled.includes(i) ? short(i) : ''}</span>`).join('')}</div>
    <p class="read small" id="read"></p></div></section>`;
}
function readPlan(i) {
  const plot = $('#plot');
  if (!plot || !plan) return;
  i = Math.max(0, Math.min(plan.length - 1, i));
  const p = plan[i], text = `${i ? dayName(p.day) : 'Today'}: ${p.n ? `${i ? 'about ' : ''}${plural(p.n, 'card')}` : 'no cards'}${p.exams.length ? `. ${p.exams.join(' and ')} exam` : ''}`;
  [...plot.children].forEach((d, n) => d.classList.toggle('on', n === i));
  plot.setAttribute('aria-valuenow', i);
  plot.setAttribute('aria-valuetext', text);
  $('#read').innerHTML = `<strong>${esc(text)}</strong><br><span class="soft">An estimate, if you do each day’s cards. Circles mark exams.</span>`;
}

/* ---------- Course ---------- */
function courseView(c) {
  const day = today(), cards = cardsByCourse().get(c.id), s = summary(cards, day), t = todaysCards(cards, examDay(c), day), due = t.reviews.length + t.fresh.length;
  const order = { weak: 0, shaky: 1, fresh: 2, empty: 3, solid: 4 };
  const topics = topicsOf(c.id).map(x => ({ x, s: summary(cardsOf(x.id), day) })).sort((a, b) => order[a.s.status] - order[b.s.status] || a.s.score - b.s.score);
  const weak = cards.filter(x => x.srs && level(x.srs, day) !== 'solid').length;
  return `<div data-hl="${c.colour}"><p class="crumb"><a href="#/">Today</a></p>
    <div class="title"><h1><span class="swatch" aria-hidden="true"></span>${esc(c.name)}</h1><p class="lead">${examText(c, day)}</p>${s.total ? mix(s) + mixKey(s) : ''}
      <div class="btns">${due ? `<a class="btn main" href="#/practise/course/${c.id}">Practise ${plural(due, 'card')} for today</a>` : ''}${weak ? `<a class="btn" href="#/practise/weak/${c.id}">Practise weakest</a>` : ''}<button type="button" class="quiet" data-act="course-edit" data-id="${c.id}">Edit course</button></div></div>
    ${topics.length ? `<section><div class="head"><h2>Topics, weakest first</h2><a class="quiet" href="#/course/${c.id}/new">Add topic</a></div>
      <div class="panel list">${topics.map(({ x, s }) => `<a class="row" href="#/topic/${x.id}"><div class="line"><strong>${esc(x.name)}</strong><span class="tag ${s.status}">${STATUS[s.status]}</span></div>${s.total ? `${mix(s)}<p class="soft small">${s.status === 'fresh' ? plural(s.total, 'card') : `${s.solid} of ${plural(s.total, 'card')} solid`}</p>` : '<p class="soft small">Open it to choose what to remember</p>'}</a>`).join('')}</div></section>`
      : `<div class="panel empty"><h2>Add your first topic</h2><p class="soft">One lecture or one chapter works well. Paste the notes and choose what to remember.</p><div class="btns"><a class="btn main" href="#/course/${c.id}/new">Add topic</a></div></div>`}</div>`;
}

function courseDialog(c) {
  const used = new Set(state.courses.map(x => x.colour)), pick = c?.colour || COLOURS.find(x => !used.has(x)) || COLOURS[state.courses.length % COLOURS.length];
  openDialog(`<form method="dialog"><h2>${c ? 'Edit course' : 'Add a course'}</h2>
    <label class="field"><span>Course name</span><input type="text" name="name" maxlength="80" value="${esc(c?.name || '')}" placeholder="Cell Biology" autocomplete="off" required></label>
    <label class="field"><span>Exam date</span><input type="date" name="exam" value="${c?.exam || ''}"><small>Leave empty if you don’t know it yet. You can change it any time.</small></label>
    <fieldset><legend>Highlighter colour</legend><div class="dots">${COLOURS.map(x => `<label data-hl="${x}"><input type="radio" name="colour" value="${x}" aria-label="${x}"${x === pick ? ' checked' : ''}><i></i></label>`).join('')}</div></fieldset>
    <div class="btns">${c ? '<button type="submit" class="quiet danger away" value="delete" formnovalidate>Delete course</button>' : ''}<button type="button" class="btn" data-close="">Cancel</button><button type="submit" class="btn main" value="ok">${c ? 'Save' : 'Add course'}</button></div></form>`, f => {
    const name = f.get('name').trim(), exam = f.get('exam') || null;
    if (!name) return 'Give the course a name.';
    if (exam && exam !== c?.exam && parseDay(exam) < today()) return 'That exam date has already passed.';
    if (c) Object.assign(course(c.id), { name, exam, colour: f.get('colour') });
    else { c = { id: uid(), name, exam, colour: f.get('colour'), isNew: true }; const { isNew, ...plain } = c; state.courses.push(plain); }
    save();
    navigator.storage?.persist?.().catch(() => {});
  }).then(result => {
    if (result === 'delete') { undoable(`Deleted ${c.name}`, () => removeCourse(c.id)); location.hash = '#/'; }
    else if (result === 'ok') c.isNew ? (location.hash = `#/course/${c.id}`) : render();
  });
}

/* ---------- Topic: notes and cards ---------- */
let blocks = [], parts = []; // what is on screen, so one sentence can be redrawn at a time
function topicView(t) {
  const c = course(t.course), day = today(), cards = cardsOf(t.id), s = summary(cards, day);
  blocks = parseNotes(t.notes);
  parts = blocks.flatMap(b => b.parts);
  let n = 0;
  const body = blocks.map((b, i) => {
    if (b.kind === 'h') return `<h3>${esc(b.text)}</h3>`;
    const text = b.parts.map(p => `<span data-part="${n++}">${sentence(p, cards)}</span>`).join(' ');
    const pair = b.pair ? ` <button type="button" class="pair" data-pair="${i}" aria-pressed="${cards.some(x => x.type === 'qa' && x.src === b.pair.src)}">Card</button>` : '';
    return b.kind === 'li' ? `<p class="li"><span>${esc(b.marker)}</span><span>${text}${pair}</span></p>` : `<p>${text}${pair}</p>`;
  }).join('');
  return `<div data-hl="${c.colour}"><p class="crumb"><a href="#/course/${c.id}">${esc(c.name)}</a></p>
    <div class="title"><h1>${esc(t.name)}</h1><div id="tally">${tally(s)}</div>
      <div class="btns"><a class="btn main" id="go" href="#/practise/topic/${t.id}"${s.total ? '' : ' hidden'}>Practise this topic</a><a class="quiet" href="#/topic/${t.id}/edit">Edit notes</a><button type="button" class="quiet danger" data-act="topic-delete" data-id="${t.id}">Delete topic</button></div></div>
    <div class="split"><section><div class="head"><h2>Notes</h2></div>
      ${parts.length ? `<p class="soft" style="margin-bottom:12px">Tap a word to hide it in practice. Tap the word next to it to hide a phrase. ${blocks.some(b => b.pair) ? 'Lines like “Term: meaning” are cards already; press Card to turn one off.' : ''}</p><div class="notes panel" id="notes">${body}</div>`
      : `<div class="panel empty"><p class="soft">No notes here yet. Paste some in, or write cards by hand.</p><a class="btn" href="#/topic/${t.id}/edit">Add notes</a></div>`}</section>
      <section class="cards"><div class="head"><h2>Cards</h2><button type="button" class="quiet" data-act="card-new" data-id="${t.id}">Add card</button></div><div id="cards">${cardList(cards, day)}</div></section></div></div>`;
}
const tally = s => (s.total ? mix(s) + mixKey(s) : '<p class="lead">No cards yet. Tap a word below to make one.</p>');
const cardList = (cards, day) => (cards.length ? `<ul class="panel list">${cards.map(c => {
  const l = level(c.srs, day), blankText = () => `${esc(c.text.slice(0, c.s))}<span class="hid">${esc(c.text.slice(c.s, c.e))}</span>${esc(c.text.slice(c.e))}`;
  return `<li><button type="button" class="row" data-act="card-edit" data-id="${c.id}">${c.type === 'blank' ? `<p>${blankText()}</p>` : `<strong>${esc(c.front)}</strong><p class="soft">${esc(c.back)}</p>`}<span class="tag small ${l}">${LEVELS.find(([k]) => k === l)[1]}</span></button></li>`;
}).join('')}</ul>` : '<p class="soft">Cards you make will be listed here.</p>');

function sentence(text, cards) {
  const mine = cards.filter(c => c.type === 'blank' && c.src === text).sort((a, b) => a.s - b.s), words = wordsOf(text);
  let out = '', at = 0, i = 0;
  const first = n => (n === 0 ? ' tabindex="0"' : ' tabindex="-1"');
  while (i < words.length) {
    const w = words[i], hit = mine.find(c => w.s < c.e && w.e > c.s), from = hit ? Math.min(hit.s, w.s) : w.s, to = hit ? hit.e : w.e;
    out += esc(text.slice(at, from)) + `<span class="w${hit ? ' hid' : ''}" role="button" aria-pressed="${!!hit}" data-w="${i}"${first(i)}>${esc(text.slice(from, to))}</span>`;
    at = to; i++;
    while (hit && i < words.length && words[i].s < to) i++;
  }
  return out + esc(text.slice(at));
}
function refreshTopic(t, n) {
  const cards = cardsOf(t.id), s = summary(cards, today());
  // the same sentence can appear twice in the notes
  parts.forEach((p, i) => { if (p === parts[n]) $(`[data-part="${i}"]`, view).innerHTML = sentence(p, cards); });
  $('#tally').innerHTML = tally(s);
  $('#cards').innerHTML = cardList(cards, today());
  $('#go').hidden = !s.total;
}
function tap(el, t) {
  const n = +el.closest('[data-part]').dataset.part, text = parts[n], word = wordsOf(text)[+el.dataset.w];
  const mine = cardsOf(t.id).filter(c => c.type === 'blank' && c.src === text), r = tapWord(text, mine, word);
  const ctx = blocks.find(b => b.parts.includes(text))?.ctx || '';
  const practised = r.remove && mine.find(c => c.id === r.remove)?.srs;
  const change = () => {
    if (r.remove) removeCards([r.remove]);
    if (r.stretch) Object.assign(state.cards.find(c => c.id === r.stretch), { s: r.s, e: r.e });
    if (r.add) state.cards.push({ id: uid(), topic: t.id, type: 'blank', text, src: text, ctx, ...r.add, srs: null });
  };
  if (practised) undoable('Removed a card you had practised', change); else { hideToast(); change(); save(); }
  refreshTopic(t, n);
  const again = [...view.querySelectorAll(`[data-part="${n}"] .w`)].filter(x => +x.dataset.w <= +el.dataset.w).pop();
  if (again) moveTo(again);
}
function moveTo(w) { w.closest('[data-part]').querySelectorAll('.w').forEach(x => { x.tabIndex = -1; }); w.tabIndex = 0; w.focus({ preventScroll: true }); }
function togglePair(el, t) {
  const p = blocks[+el.dataset.pair], src = p.pair.src, on = cardsOf(t.id).filter(c => c.type === 'qa' && c.src === src);
  const change = () => {
    if (on.length) { removeCards(on.map(c => c.id)); t.skip.push(src); }
    else { t.skip = t.skip.filter(x => x !== src); state.cards.push({ id: uid(), topic: t.id, type: 'qa', front: p.pair.front, back: p.pair.back, src, ctx: p.ctx, srs: null }); }
  };
  if (on.some(c => c.srs)) undoable('Removed a card you had practised', change); else { hideToast(); change(); save(); }
  el.setAttribute('aria-pressed', !on.length);
  refreshTopic(t, -1);
}

/* ---------- Notes editor ---------- */
function editView(c, t) {
  const key = t ? t.id : `new-${c.id}`, kept = draft.get(key);
  const name = kept?.name ?? t?.name ?? '', notes = kept?.notes ?? t?.notes ?? '', back = t ? `#/topic/${t.id}` : `#/course/${c.id}`;
  return `<form class="editor" id="editor" data-key="${key}" data-course="${c.id}" data-topic="${t?.id || ''}" novalidate><div><p class="crumb"><a href="${back}">${esc(t ? t.name : c.name)}</a></p><h1>${t ? 'Edit notes' : 'Add a topic'}</h1></div>
    <label class="field"><span>Topic name</span><input type="text" name="name" maxlength="120" value="${esc(name)}" placeholder="Lecture 4: Membranes" autocomplete="off"></label>
    <label class="field"><span>Notes</span><small>Paste from slides, a document or your own notes. Lines like “Term: meaning” become cards on their own.${t ? ' Reworded lines keep their cards and progress.' : ''}</small><textarea name="notes" maxlength="400000" spellcheck="false">${esc(notes)}</textarea></label>
    <div class="btns"><button type="submit" class="btn main">Save notes</button><button type="button" class="btn" data-act="discard" data-back="${back}">Cancel</button></div></form>`;
}
async function saveNotes(form) {
  let t = topic(form.dataset.topic);
  const isNew = !t, notes = form.elements.notes.value.replace(/\r\n?/g, '\n').trim();
  const name = form.elements.name.value.trim() || (parseNotes(notes)[0]?.text || 'Untitled topic').slice(0, 60);
  const r = syncCards(t?.notes || '', notes, t ? cardsOf(t.id) : [], t?.skip || []);
  let drop = false;
  if (r.lost.length) {
    const many = r.lost.length > 1, answer = await openDialog(`<form method="dialog"><h2>${plural(r.lost.length, 'card')} no longer in your notes</h2><p>${many ? 'These cards come' : 'This card comes'} from lines you removed or rewrote. Keep practising ${many ? 'them' : 'it'}?</p>
      <ul class="soft">${r.lost.slice(0, 5).map(c => `<li>${esc((c.type === 'blank' ? c.text.slice(c.s, c.e) : c.front).slice(0, 80))}</li>`).join('')}${r.lost.length > 5 ? `<li>and ${r.lost.length - 5} more</li>` : ''}</ul>
      <div class="btns"><button class="btn danger" value="drop">Delete ${many ? 'them' : 'it'}</button><button class="btn main" value="keep">Keep ${many ? 'them' : 'it'}</button></div></form>`);
    if (!answer) return; // closed without choosing: stay in the editor
    drop = answer === 'drop';
  }
  if (isNew) { t = { id: uid(), course: form.dataset.course, name, notes, skip: [] }; state.topics.push(t); }
  else { t = topic(t.id); Object.assign(t, { name, notes }); }
  const changed = new Map(r.update.map(c => [c.id, c]));
  state.cards = state.cards.map(c => changed.get(c.id) || c);
  if (drop) removeCards(r.lost.map(c => c.id));
  for (const p of r.add) state.cards.push({ id: uid(), topic: t.id, type: 'qa', front: p.front, back: p.back, src: p.src, ctx: p.ctx, srs: null });
  if (!save()) return; // storage is full: the message is showing and the text is still in the editor
  draft.clear(form.dataset.key);
  if (r.add.length) toast(`${plural(r.add.length, 'definition')} became ${r.add.length === 1 ? 'a card' : 'cards'}`);
  location.replace(`#/topic/${t.id}`);
}

/* ---------- Card editor ---------- */
async function cardDialog(card, topicId) {
  const blank = card?.type === 'blank';
  const result = await openDialog(`<form method="dialog"><h2>${card ? 'Edit card' : 'Add a card'}</h2>
    ${blank ? `<label class="field"><span>Sentence</span><textarea name="text" rows="4" required>${esc(card.text)}</textarea></label><label class="field"><span>Hidden words</span><input type="text" name="word" value="${esc(card.text.slice(card.s, card.e))}" autocomplete="off" required><small>Must appear in the sentence exactly as written.</small></label>`
      : `<label class="field"><span>Question or term</span><textarea name="front" rows="2" required>${esc(card?.front || '')}</textarea></label><label class="field"><span>Answer</span><textarea name="back" rows="4" required>${esc(card?.back || '')}</textarea></label>`}
    <div class="btns">${card ? '<button type="submit" class="quiet danger away" value="delete" formnovalidate>Delete card</button>' : ''}<button type="button" class="btn" data-close="">Cancel</button><button type="submit" class="btn main" value="ok">${card ? 'Save' : 'Add card'}</button></div></form>`, f => {
    if (!blank) {
      const front = f.get('front').trim(), back = f.get('back').trim();
      if (!front || !back) return 'Fill in both sides.';
      if (card) Object.assign(state.cards.find(c => c.id === card.id), { front, back });
      else state.cards.push({ id: uid(), topic: topicId, type: 'qa', front, back, src: null, ctx: '', srs: null });
      save();
      return;
    }
    const text = f.get('text').replace(/\s+/g, ' ').trim(), word = f.get('word').trim(), near = text.indexOf(word, Math.max(0, card.s - 3)), s = near >= 0 ? near : text.indexOf(word);
    if (!word || s < 0) return 'Those words are not in the sentence.';
    const t = topic(card.topic), live = state.cards.find(c => c.id === card.id), old = card.text;
    if (text !== old && t.notes.split(old).length === 2) {
      // fix the notes too, so the other cards from this line follow
      const notes = t.notes.replace(old, () => text), r = syncCards(t.notes, notes, cardsOf(t.id).filter(c => c.id !== card.id), t.skip), changed = new Map(r.update.map(c => [c.id, c]));
      t.notes = notes;
      state.cards = state.cards.map(c => changed.get(c.id) || c);
      Object.assign(live, { src: parseNotes(notes).some(b => b.parts.includes(text)) ? text : null });
    } else if (text !== old) live.src = null;
    Object.assign(live, { text, s, e: s + word.length });
    save();
  });
  if (result === 'delete') undoable('Card deleted', () => { const c = card, t = topic(c.topic); if (c.type === 'qa' && c.src) t.skip.push(c.src); removeCards([c.id]); });
  return result;
}

/* ---------- Settings ---------- */
function settings() {
  openDialog(`<div class="stack"><h2>Settings</h2>
    <section class="field"><span>Backup</span><p class="soft">Everything is stored in this browser only. Clearing site data removes it, so keep a backup, or use one to move to another device.</p>
      <div class="btns" style="justify-content:flex-start"><button type="button" class="btn" data-act="export">Download backup</button><button type="button" class="btn" data-act="import">Restore a backup</button></div></section><hr>
    <section class="field"><span>How the plan works</span><p class="soft">A card you get right waits longer each time before it returns. One you miss comes back the next day. New cards are spread out so they are finished with time to spare, and every card returns once more in the last five days before the exam.</p>
      <p class="soft">A card is solid once you have recalled it after a gap of days, and fades if you leave it too long.</p></section>
    <div class="btns"><button type="button" class="btn main" data-close="">Close</button></div></div>`);
}
function exportData() {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(state)], { type: 'application/json' }));
  a.download = `recalllab-${isoDay(today())}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
function importData() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json,application/json';
  input.onchange = async () => {
    let data = null;
    try { data = clean(JSON.parse(await input.files[0].text())); } catch { /* reported below */ }
    if (!data) { $('#dialog').close(); return toast('That file is not a RecallLab backup.'); }
    const found = `${plural(data.courses.length, 'course')} and ${plural(data.cards.length, 'card')}`;
    const ok = !state.courses.length || await openDialog(`<form method="dialog"><h2>Replace what’s here?</h2><p>The backup has ${found}. It will replace the ${plural(state.courses.length, 'course')} and ${plural(state.cards.length, 'card')} on this device.</p><div class="btns"><button type="button" class="btn" data-close="">Cancel</button><button class="btn main" value="ok">Replace</button></div></form>`) === 'ok';
    if ($('#dialog').open) $('#dialog').close();
    if (ok) { undoable(`Restored ${found}`, () => restore(data)); location.hash = '#/'; render(); }
  };
  input.click();
}

/* ---------- Moving around ---------- */
function screen(path) {
  const [a, id, b] = path;
  if (!a) return todayView();
  if (a === 'course' && course(id)) return b === 'new' ? editView(course(id)) : courseView(course(id));
  if (a === 'topic' && topic(id)) return b === 'edit' ? editView(course(topic(id).course), topic(id)) : topicView(topic(id));
  return null;
}
let shown = '';
function render() {
  const hash = location.hash, path = hash.replace(/^#\/?/, '').split('/');
  practise.stop();
  if (path[0] === 'practise' && practise.start(view, path[1], path[2], id => cardDialog(state.cards.find(c => c.id === id)))) { document.title = 'Practice | RecallLab'; shown = hash; hideToast(); scrollTo(0, 0); return; }
  const html = screen(path);
  if (html == null) return location.replace('#/');
  const same = shown === hash, y = scrollY;
  view.innerHTML = html;
  document.title = path[0] ? `${$('h1', view).textContent} | RecallLab` : 'RecallLab';
  if (!same) { scrollTo(0, 0); if (shown) view.focus({ preventScroll: true }); } else scrollTo(0, y);
  shown = hash;
  if ($('#plot')) readPlan(0);
}

document.addEventListener('click', async e => {
  if (e.target.closest('dialog')) {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'export') exportData(); else if (act === 'import') importData();
    return;
  }
  if (await practise.click(e)) return;
  const el = e.target.closest('[data-act], .w, [data-pair]');
  if (!el) return;
  const t = topic(location.hash.split('/')[2]);
  if (el.matches('.w')) return tap(el, t);
  if (el.dataset.pair) return togglePair(el, t);
  const { act, id } = el.dataset;
  if (act === 'settings') settings();
  if (act === 'course-new') courseDialog();
  if (act === 'course-edit') courseDialog(course(id));
  if (act === 'sample') { const s = sample(today()); state.courses.push(s.course); state.topics.push(...s.topics); state.cards.push(...s.cards); save(); render(); }
  if (act === 'topic-delete') { const gone = topic(id); undoable(`Deleted ${gone.name}`, () => removeTopic(id)); location.replace(`#/course/${gone.course}`); }
  if (act === 'card-new') { if (await cardDialog(null, id) === 'ok') render(); }
  if (act === 'card-edit') { if (await cardDialog(state.cards.find(c => c.id === id))) render(); }
  if (act === 'discard') { draft.clear($('#editor').dataset.key); location.replace(el.dataset.back); }
});
document.addEventListener('submit', e => { if (e.target.id === 'editor') { e.preventDefault(); saveNotes(e.target); } });
document.addEventListener('input', e => { const f = e.target.form; if (f?.id === 'editor') draft.set(f.dataset.key, { name: f.elements.name.value, notes: f.elements.notes.value }); });
document.addEventListener('pointermove', scrub);
document.addEventListener('pointerdown', scrub);
function scrub(e) { const plot = e.target.closest?.('#plot'); if (plot) { const r = plot.getBoundingClientRect(); readPlan(Math.floor(((e.clientX - r.left) / r.width) * plan.length)); } }
document.addEventListener('keydown', e => {
  practise.key(e);
  const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
  if (e.target.id === 'plot' && (step || e.key === 'Home' || e.key === 'End')) { e.preventDefault(); readPlan(e.key === 'Home' ? 0 : e.key === 'End' ? plan.length : +e.target.getAttribute('aria-valuenow') + step); }
  if (e.target.matches('.w')) {
    if (step) { const all = [...view.querySelectorAll('.w')], next = all[all.indexOf(e.target) + step]; if (next) { e.preventDefault(); moveTo(next); next.scrollIntoView({ block: 'nearest' }); } }
    if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); e.target.click(); }
  }
});
addEventListener('hashchange', render);
// a page left open overnight should show the new day
let openedOn = today();
document.addEventListener('visibilitychange', () => { if (!document.hidden && openedOn !== today()) { openedOn = today(); if (!practise.active() && !$('#editor') && !$('#dialog').open) render(); } });

// An Undo on offer goes away at the next change, because taking it later would undo that too.
onSaved(hideToast);
load(message => toast(message));
onOtherTab(() => { hideToast(); if (!$('#editor') && !$('#dialog').open) render(); });
render();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
