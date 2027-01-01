// The five tabs, the word and lesson sheets, the welcome screen and settings.
import { el, $, $$, icon, hanzi, pinyin, mixed, plural, sentence, wordSquares, contour, TONE, sheet, ask, open, toast, square, esc } from './ui.js';
import { units, words, lookup, sentencesWith, wordsWithChar, chars, readings } from './course.js';
import { state, save, saveFailed, reset, backup, restore, due, streak, dayKey, learned, isDone } from './store.js';
import { level, addDays, daysBetween } from './srs.js';
import { speak, mandarin, voiceState } from './speech.js';
import { loose, tones } from './pinyin.js';
import { nextLesson, unitDone, tricky, openSentences } from './plan.js';
import { startLesson, startReview, startRound, startSteps, startUnitTest, startPlacement, openReading, onChange } from './session.js';
import { openSounds, openSpeaking, earSteps } from './sounds.js';
import { animate, loadStrokes } from './writer.js';

const TABS = [['learn', 'Learn'], ['practise', 'Practise'], ['read', 'Read'], ['words', 'Words'], ['me', 'Me']];
let tab = TABS.some(([k]) => k === location.hash.slice(1)) ? location.hash.slice(1) : 'learn';
const main = $('#main'), nav = $('#nav');
const go = { read: (r) => openReading(r, { tap: openWord }) };

function draw(keep) {
  const y = scrollY;
  $$('button', nav).forEach((b) => (b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  const n = due().length, dot = $('[data-tab=practise] .count', nav);
  dot.textContent = n > 99 ? '99+' : n || ''; dot.hidden = !n;
  main.replaceChildren(views[tab]());
  scrollTo(0, keep ? y : 0);
}
const head = (title, extra = '') => `<header class="top"><h1>${title}</h1>${extra}</header>`;

// ---------- Learn ----------
function ring(sec) {
  const goal = state.goal * 60, p = Math.min(1, sec / goal), c = 2 * Math.PI * 20, m = Math.floor(sec / 60);
  return `<div class="goal"><svg viewBox="0 0 48 48" role="img" aria-label="${m} of ${state.goal} minutes today"><circle cx="24" cy="24" r="20"/><circle class="fill" cx="24" cy="24" r="20" stroke-dasharray="${p * c} ${c}" ${p ? '' : 'style="display:none"'}/>${p >= 1 ? '<path d="m16 24.5 5.5 5.5L33 18.5"/>' : ''}</svg><p><b>${m} of ${state.goal} min</b><span>${p >= 1 ? 'Goal reached' : 'today'}</span></p></div>`;
}

function learn() {
  const n = nextLesson(), d = due().length, run = streak(), sec = state.days[dayKey()]?.sec || 0;
  const reviewCard = d ? `<button class="due" data-review><span><b>${plural(d, 'word')} to review</b><small>Answer them before they fade</small></span><span class="pill">Review</span></button>` : '';
  const nextCard = n ? `<section class="hero"><div class="hero-char">${square(hanzi(n.key), 'pale')}</div><div><p class="kicker">Unit ${n.unit.n}, lesson ${n.unit.lessons.indexOf(n) + 1}</p><h2>${n.title}</h2><p class="soft">${n.words.map((w) => hanzi(w.zh)).join('<span class="gap"></span>')}</p></div><button class="btn" data-start="${n.id}">Start lesson</button></section>` : '<section class="hero done"><h2>You have finished the course</h2><p class="soft">Reviews will keep every word fresh. The readings and practice are all still here.</p></section>';
  const node = el(`<div class="view">${head('MandarinFlow', run ? `<p class="run"><b>${run}</b> day streak</p>` : '')}
    ${state.carried ? `<div class="notice"><p><b>Welcome to the new MandarinFlow.</b> Your ${state.xp.toLocaleString()} XP${learned().length ? ` and ${plural(learned().length, 'word')}` : ''} came with you. The writing check is real now, so your words are due for a fresh look.</p><button class="tool" data-seen><span>OK</span></button></div>` : ''}
    <div class="today">${ring(sec)}</div>
    ${d >= 10 ? reviewCard + nextCard : nextCard + reviewCard}
    ${units.map(unitBlock).join('')}</div>`);
  node.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const d2 = b.dataset;
    if (d2.seen != null) { delete state.carried; save(); draw(true); }
    if (d2.review != null) startReview();
    if (d2.start) startLesson(find(d2.start), go);
    if (d2.lesson) openLesson(find(d2.lesson));
    if (d2.read) go.read(readings[d2.read - 1]);
    if (d2.test) openTest(units[d2.test - 1]);
  };
  return node;
}
const find = (id) => units.flatMap((u) => u.lessons).find((l) => l.id === id);

// A unit is a page of a copybook: pale red characters to trace, black once they are done.
function unitBlock(u) {
  const n = nextLesson(), done = unitDone(u), read = state.readings[u.reading.id], cells = u.lessons.length + 1;
  const cell = (key, title, cls, attr, py) => `<button class="lesson ${cls}" ${attr}><span class="strip">${py}</span>${square(hanzi(key))}<span class="lesson-name">${title}</span></button>`;
  return `<section class="unit" id="unit-${u.n}"><header><div><p class="kicker">Unit ${u.n}</p><h2>${u.title} ${hanzi(u.zh)}</h2><p class="soft">${u.goal}</p></div>${done ? `<div class="seal" aria-label="Unit finished">${hanzi(u.zh)}</div>` : ''}</header>
    <div class="page">${u.lessons.map((l) => {
    const w = l.words.find((x) => x.zh === l.key) || l.words.find((x) => x.zh.includes(l.key)), s = w.py.split(' '), i = [...w.zh].indexOf(l.key);
    return cell(l.key, l.title, isDone(l) ? 'done' : l === n ? 'next' : '', `data-lesson="${l.id}"`, pinyin(s.length === [...w.zh].length ? s[i] : w.py));
  }).join('')}${cell('读', u.reading.title, `reads ${read ? 'done' : ''}`, `data-read="${u.n}"`, pinyin('dú'))}${'<span class="lesson blank" aria-hidden="true"><span class="strip"></span><span class="square"></span></span>'.repeat((3 - cells % 3) % 3)}</div>
    ${done ? '' : `<button class="link" data-test="${u.n}">Know this already? Take the test</button>`}</section>`;
}

const wordRow = (w) => `<button class="word" data-zh="${w.zh}">${hanzi(w.zh)}<span class="word-mid"><b class="py">${pinyin(w.py)}</b><span>${mixed(w.en)}</span></span><i class="dot ${level(state.cards[w.zh])}" title="${NAMES[level(state.cards[w.zh])]}"></i></button>`;
const NAMES = { new: 'Not started', learning: 'Learning', known: 'Known', strong: 'Strong' };

function openLesson(l) {
  const r = state.lessons[l.id];
  const s = sheet(`<p class="kicker">Unit ${l.unit.n}, ${l.unit.title}</p><h2>${l.title}</h2><p class="soft">${r ? (r.skipped ? 'Skipped with a test.' : `Done. Best first-try score: ${Math.round(r.best * 100)}%.`) : 'About five minutes.'}</p><div class="list">${l.words.map(wordRow).join('')}</div><div class="stick"><button class="btn" data-go>${r ? 'Do it again' : 'Start lesson'}</button></div>`, { label: l.title });
  s.body.onclick = (e) => { const w = e.target.closest('.word'); if (w) openWord(w.dataset.zh); if (e.target.closest('[data-go]')) s.close(() => startLesson(l, go)); };
}
function openTest(u) {
  const s = sheet(`<p class="kicker">Unit ${u.n}, ${u.title}</p><h2>Skip this unit</h2><p class="soft">Sixteen questions on its words and sentences. Get 80% right and the unit is marked as done.</p><div class="stick"><button class="btn" data-go>Start the test</button></div>`, { label: 'Skip this unit' });
  $('[data-go]', s.node).onclick = () => s.close(() => startUnitTest(u));
}

// ---------- a word ----------
function comesBack(c) {
  const n = daysBetween(Date.now(), c.due);
  return n <= 0 ? 'Ready to review now' : n === 1 ? 'Comes back tomorrow' : n < 60 ? `Comes back in ${n} days` : `Comes back in ${Math.round(n / 30)} months`;
}
export function openWord(zh) {
  const w = lookup(zh);
  if (!w) return;
  const c = state.cards[zh], voice = voiceState() !== 'no', eg = sentencesWith(zh), single = tones(w.py).length === 1 && tones(w.py)[0] < 5;
  const sorted = [...eg.filter((s) => isDone(s.lesson)), ...eg.filter((s) => !isDone(s.lesson))].slice(0, 4);
  const family = [...new Set(chars(zh).flatMap(wordsWithChar))].filter((x) => x.zh !== zh && x.zh.length > 1).slice(0, 8);
  const s = sheet(`<div class="word-page">${wordSquares(w)}<h2>${mixed(w.en)}</h2>${w.hint ? `<p class="hint">${mixed(w.hint)}</p>` : ''}
    <div class="row">${voice ? `<button class="tool" data-say>${icon('play')}<span>Hear</span></button><button class="tool" data-slow><span>Slower</span></button>` : ''}${w.helper ? '' : `<button class="tool" data-write>${icon('practise')}<span>Write</span></button>`}${single && !w.helper ? `<button class="tool" data-speak>${icon('mic')}<span>Say it</span></button>` : ''}</div>
    ${w.helper ? '' : `<p class="memory"><i class="dot ${level(c)}"></i><b>${NAMES[level(c)]}</b><span class="soft">${c ? comesBack(c) : `Taught in unit ${w.lesson.unit.n}, ${w.lesson.title}`}</span></p>`}
    ${sorted.length ? `<h3>In a sentence</h3><ul class="egs">${sorted.map((x, i) => `<li><div>${sentence(x, { tap: false })}<p class="soft">${mixed(x.en)}</p></div>${voice ? `<button class="round" data-eg="${i}" aria-label="Play">${icon('play')}</button>` : ''}</li>`).join('')}</ul>` : ''}
    ${family.length ? `<h3>Shares a character with</h3><div class="list">${family.map(wordRow).join('')}</div>` : ''}</div>`, { label: zh });
  s.body.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.say != null) speak(zh);
    if (b.dataset.slow != null) speak(zh, { slow: true });
    if (b.dataset.eg) speak(sorted[b.dataset.eg].zh);
    if (b.dataset.char) animate(b);
    if (b.dataset.zh) s.close(() => openWord(b.dataset.zh));
    if (b.dataset.write != null) s.close(() => startSteps(() => [{ kind: 'write', w, mode: 'trace' }, { kind: 'write', w, mode: 'recall' }], `Writing ${zh}`));
    if (b.dataset.speak != null) s.close(() => openSpeaking(w, () => draw(true)));
  };
}

// ---------- Practise ----------
function practise() {
  const d = due().length, hard = tricky().length, open2 = openSentences().length, voice = voiceState() !== 'no';
  const row = (k, ic, title, text, off) => `<button class="item" data-do="${k}" ${off ? 'disabled' : ''}><span class="item-ic">${ic}</span><span><b>${title}</b><small>${off || text}</small></span>${off ? '' : icon('next')}</button>`;
  const node = el(`<div class="view">${head('Practise')}
    <section class="review ${d ? '' : 'rest'}"><div><h2>${d ? `${plural(d, 'word')} ready` : 'All caught up'}</h2><p class="soft">${d ? 'Each one is due just before you would forget it.' : learned().length ? nextDue() : 'Words you learn will come back here at the right moment.'}</p></div>${d ? '<button class="btn" data-do="review">Review</button>' : ''}</section>
    <h2 class="sub">Tones</h2><div class="items">${row('ear', contour(2), 'Hear the tones', 'Tell the four tones apart')}${row('speak', contour(4), 'Say the tones', 'See the shape of your voice')}${row('pairs', contour(3), 'Tones in words', 'Two tones, one word', voice ? '' : 'Needs a Chinese voice on this phone')}${row('sounds', '<b>zh</b>', 'Sounds', 'Every syllable, with how to make it')}</div>
    <h2 class="sub">Skills</h2><div class="items">${row('write', hanzi('写'), 'Writing', 'Stroke by stroke, in the right order')}${row('listen', hanzi('听'), 'Listening', 'Words and sentences by ear', voice ? '' : 'Needs a Chinese voice on this phone')}${row('sentences', hanzi('说'), 'Sentences', 'Put words in order', open2 ? '' : 'Finish a lesson first')}${row('tricky', hanzi('难'), 'Tricky words', hard ? `${plural(hard, 'word')} you have slipped on` : '', hard ? '' : 'Nothing here yet')}</div></div>`);
  const names = { write: 'Writing', listen: 'Listening', sentences: 'Sentences', tricky: 'Tricky words', pairs: 'Tones in words' };
  node.onclick = (e) => {
    const k = e.target.closest('[data-do]')?.dataset.do;
    if (!k) return;
    if (k === 'review') startReview(); else if (k === 'ear') startSteps(earSteps, 'Hear the tones'); else if (k === 'speak') openSpeaking(null, () => draw(true)); else if (k === 'sounds') openSounds(); else startRound(k, names[k]);
  };
  return node;
}
const nextDue = () => { const t = Math.min(...learned().map((k) => state.cards[k].due)), n = daysBetween(Date.now(), t); return `Next reviews ${n <= 1 ? 'tomorrow' : `in ${n} days`}.`; };

// ---------- Read ----------
function read() {
  const now = nextLesson()?.unit.n ?? 99;
  const node = el(`<div class="view">${head('Read')}<p class="lead soft">A short story for every unit, using only words you have met by then.</p><div class="stories">${readings.map((r) => {
    const s = state.readings[r.id], known = r.lines.flatMap((l) => l.tokens).filter((t) => !t.w.helper), pct = Math.round(known.filter((t) => state.cards[t.zh]).length / known.length * 100);
    return `<button class="storycard ${s ? 'done' : ''}" data-n="${r.unit.n}"><span class="cover">${hanzi(r.unit.zh)}</span><span class="story-text"><small>Unit ${r.unit.n}</small><b>${r.title}</b><small class="soft">${s ? 'Read' : r.unit.n > now ? `You know ${pct}% of the words` : pct >= 95 ? 'Ready for you' : `You know ${pct}% of the words`}</small></span>${s ? `<span class="tick">${icon('check')}</span>` : icon('next')}</button>`;
  }).join('')}</div></div>`);
  node.onclick = (e) => { const b = e.target.closest('[data-n]'); if (b) go.read(readings[b.dataset.n - 1]); };
  return node;
}

// ---------- Words ----------
let query = '', filter = 'all';
function wordsView() {
  const node = el(`<div class="view">${head('Words')}<div class="finder"><label class="search">${icon('words')}<input type="search" placeholder="Chinese, pinyin or English" aria-label="Search words" autocomplete="off" autocapitalize="off" spellcheck="false"></label><div class="filters" role="group" aria-label="Show">${[['all', 'All'], ['learning', 'Learning'], ['known', 'Known'], ['strong', 'Strong'], ['new', 'Not started']].map(([k, t]) => `<button class="chip" data-f="${k}" aria-pressed="${k === filter}">${t}</button>`).join('')}</div></div><div class="results"></div></div>`);
  const input = $('input', node), box = $('.results', node);
  input.value = query;
  const fill = () => {
    const q = query.trim(), lq = loose(q), en = q.toLowerCase();
    const hit = (w) => !q || w.zh.includes(q) || (/[a-zāáǎàēéěèīíǐìōóǒòūúǔùüǖǘǚǜ]/i.test(q) && (loose(w.py).startsWith(lq) || new RegExp(`(^|[^a-z])${en.replace(/[^a-z ]/g, '')}`).test(w.en.toLowerCase())));
    const list = [...words.values()].filter((w) => hit(w) && (filter === 'all' || level(state.cards[w.zh]) === filter));
    box.innerHTML = list.length ? units.map((u) => { const l = list.filter((w) => w.lesson.unit === u); return l.length ? `<h2 class="sub">${u.title} ${hanzi(u.zh)}</h2><div class="list">${l.map(wordRow).join('')}</div>` : ''; }).join('') : `<p class="empty soft">${q ? `No word matches “${esc(q)}”.` : filter === 'all' ? '' : `No words here yet. ${filter === 'new' ? 'You have started all of them.' : 'They move up as you review them.'}`}</p>`;
  };
  input.oninput = () => { query = input.value; fill(); };
  node.onclick = (e) => {
    const f = e.target.closest('[data-f]'), w = e.target.closest('.word');
    if (f) { filter = f.dataset.f; $$('[data-f]', node).forEach((b) => b.setAttribute('aria-pressed', b === f)); fill(); }
    if (w) openWord(w.dataset.zh);
  };
  fill();
  return node;
}

// ---------- Me ----------
const DRAGON = [[0, 'Egg', '🥚'], [500, 'Hatchling', '🐣'], [2000, 'Drakeling', '🐉'], [10000, 'Dragon', '🐲']];
function calendar() {
  const end = new Date(), start = addDays(Date.now(), -(83 + (end.getDay() + 6) % 7 - 6)), cells = [];
  let shown = 0;
  for (let t = start; t <= Date.now(); t = addDays(t, 1)) {
    const d = state.days[dayKey(t)], m = Math.round((d?.sec || 0) / 60), on = d && (d.xp > 0 || d.sec >= 30);
    if (on) shown++;
    const step = !on ? 0 : m >= state.goal ? 3 : m >= state.goal / 2 ? 2 : 1, name = new Date(t).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
    cells.push(`<button class="day s${step}" data-tip="${name}: ${on ? (m ? plural(m, 'minute') : d.sec ? 'under a minute' : 'studied') : 'no study'}" aria-label="${name}: ${on ? plural(m, 'minute') : 'no study'}" tabindex="-1"></button>`);
  }
  return { html: `<div class="calendar" role="group" aria-label="Study days in the last twelve weeks">${cells.join('')}</div>`, shown };
}
function me() {
  const count = { learning: 0, known: 0, strong: 0 };
  learned().forEach((z) => { if (words.has(z)) count[level(state.cards[z])]++; });
  const total = count.learning + count.known + count.strong, cal = calendar(), run = streak(), sealed = units.filter(unitDone).length;
  const at = DRAGON.reduce((a, x, i) => (state.xp >= x[0] ? i : a), 0), up = DRAGON[at + 1];
  const ears = [1, 2, 3, 4].map((t) => [t, ...(state.tones[t] || [0, 0])]), heard = ears.reduce((a, x) => a + x[2], 0);
  const node = el(`<div class="view">${head('Me', '<button class="tool" data-settings><span>Settings</span></button>')}
    <section class="panel"><div class="panel-head"><h2>${run ? `${plural(run, 'day')} in a row` : 'Start a new streak today'}</h2><p class="soft">${plural(cal.shown, 'study day')} in twelve weeks</p></div>${cal.html}<p class="tipline soft" aria-live="polite">Tap a day to see its minutes. The stronger the colour, the closer to your goal.</p></section>
    <section class="panel"><div class="panel-head"><h2>${plural(total, 'word')} so far</h2><p class="soft">of ${words.size} in the course</p></div>${total ? `<div class="strength">${['learning', 'known', 'strong'].filter((k) => count[k]).map((k) => `<i class="${k}" style="flex-grow:${count[k]}"></i>`).join('')}</div>` : ''}<ul class="legend">${[['learning', 'Learning', 'under a week'], ['known', 'Known', 'a week or more'], ['strong', 'Strong', 'a month or more']].map(([k, t, x]) => `<li><i class="dot ${k}"></i><b>${count[k]}</b> ${t}<small class="soft">${x}</small></li>`).join('')}</ul></section>
    <section class="panel"><div class="panel-head"><h2>Seals</h2><p class="soft">${sealed} of ${units.length}</p></div><div class="seals">${units.map((u) => `<div class="seal ${unitDone(u) ? '' : 'todo'}" title="${u.title}">${hanzi(u.zh)}</div>`).join('')}</div></section>
    ${heard >= 10 ? `<section class="panel"><div class="panel-head"><h2>Your ear for tones</h2></div><ul class="ears">${ears.map(([t, r, n]) => `<li>${contour(t)}<span>${TONE[t]}</span><b>${n ? `${Math.round(r / n * 100)}%` : 'Not heard yet'}</b></li>`).join('')}</ul></section>` : ''}
    <section class="panel dragon"><span aria-hidden="true">${DRAGON[at][2]}</span><div><h2>${DRAGON[at][1]}</h2><p class="soft">${state.xp.toLocaleString()} XP. ${up ? `${(up[0] - state.xp).toLocaleString()} more to become a ${up[1]}.` : 'Fully grown.'}</p></div></section></div>`);
  node.onclick = (e) => {
    if (e.target.closest('[data-settings]')) openSettings();
    const d = e.target.closest('.day'); if (d) { $$('.day.on', node).forEach((x) => x.classList.remove('on')); d.classList.add('on'); $('.tipline', node).textContent = d.dataset.tip; }
  };
  return node;
}

// ---------- settings ----------
function applyTheme() { const t = state.prefs.theme; if (t === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t; }
function openSettings() {
  const p = state.prefs, list = mandarin();
  const pick = (k, label, opts, v) => `<fieldset class="seg"><legend>${label}</legend>${opts.map(([x, t]) => `<label><input type="radio" name="${k}" value="${x}" ${String(v) === String(x) ? 'checked' : ''}><span>${t}</span></label>`).join('')}</fieldset>`;
  const flip = (k, label, text) => `<label class="flip"><span><b>${label}</b><small class="soft">${text}</small></span><input type="checkbox" role="switch" name="${k}" ${p[k] ? 'checked' : ''}></label>`;
  const s = sheet(`<h2>Settings</h2><form class="settings">
    ${pick('goal', 'Daily goal', [[5, '5 min'], [10, '10 min'], [15, '15 min'], [20, '20 min']], state.goal)}
    ${pick('pinyin', 'Pinyin above words', [['on', 'Always'], ['fade', 'Until I know it'], ['off', 'Never']], p.pinyin)}
    ${pick('rate', 'Speaking speed', [[0.65, 'Slow'], [0.85, 'Steady'], [1, 'Natural']], p.rate)}
    ${list.length > 1 ? `<label class="field"><b>Voice</b><select name="voice">${list.map((v, i) => `<option value="${esc(v.voiceURI)}" ${v.voiceURI === p.voice || (!p.voice && !i) ? 'selected' : ''}>${esc(v.name)} (${esc(v.lang)})</option>`).join('')}</select></label>` : ''}
    ${voiceState() === 'no' ? '<div class="notice"><p><b>This phone has no Chinese voice yet.</b> On iPhone: Settings, Accessibility, Spoken Content, Voices, Chinese. On Android: Settings, search for “text-to-speech”, then install Chinese (China). Reopen this app afterwards.</p></div>' : '<button type="button" class="tool" data-try><span>Try the voice</span></button>'}
    ${flip('auto', 'Say words aloud', 'Plays each word as you meet it')}${flip('listen', 'Listening questions', 'Turn off if you can’t use sound')}${flip('write', 'Writing questions', 'Draw characters in lessons and reviews')}${flip('sound', 'Sound effects', 'Small sounds and vibration')}
    ${pick('theme', 'Look', [['auto', 'Match phone'], ['light', 'Light'], ['dark', 'Dark']], p.theme)}</form>
    <h3>Your progress</h3><p class="soft">Everything is saved on this device only. Keep a copy if you change phone or clear your browser.</p><div class="row"><button class="tool" data-save><span>Save a copy</span></button><label class="tool"><span>Load a copy</span><input type="file" accept=".json,application/json" hidden></label><button class="tool danger" data-erase><span>Erase</span></button></div>
    <details><summary>About and credits</summary><p class="soft small">Stroke data from Make Me a Hanzi and Hanzi Writer, from fonts by Arphic Technology (<a href="data/ARPHICPL.TXT">licence</a>). Hanzi Writer by David Chanin (<a href="lib/hanzi-writer.LICENSE">licence</a>). Chinese font LXGW WenKai GB (<a href="fonts/WenKai-OFL.txt">licence</a>) and Lexend (<a href="fonts/Lexend-OFL.txt">licence</a>). Reviews are timed with FSRS. Your voice is analysed on this phone and never recorded or sent.</p></details>`, { label: 'Settings', onClose: () => draw(true) });
  $('form', s.node).onchange = (e) => {
    const { name, value, type, checked } = e.target;
    if (name === 'goal') state.goal = +value; else if (type === 'checkbox') p[name] = checked; else p[name] = name === 'rate' ? +value : value;
    save(); applyTheme();
    if (name === 'rate' || name === 'voice') speak('你好，认识你很高兴。');
  };
  const t = $('[data-try]', s.node); if (t) t.onclick = () => speak('你好，认识你很高兴。');
  $('[data-save]', s.node).onclick = async () => {
    const file = new File([backup()], `mandarinflow-${dayKey()}.json`, { type: 'application/json' });
    // Installed on an iPhone there is no download list, so hand the file to the share sheet instead.
    if (matchMedia('(display-mode: standalone)').matches && navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return; } catch (err) { if (err.name === 'AbortError') return; }
    }
    const a = document.createElement('a'); a.download = file.name; a.href = URL.createObjectURL(file);
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  $('input[type=file]', s.node).onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const text = await f.text(); JSON.parse(text);
      if (!(await ask({ title: 'Replace your progress?', body: 'The copy will take the place of what is on this device now.', yes: 'Replace it' }))) { e.target.value = ''; return; }
      restore(text); applyTheme(); s.close(() => toast('Your copy is loaded.'));
    } catch (err) { toast('That file isn’t a MandarinFlow copy.'); }
    e.target.value = '';
  };
  $('[data-erase]', s.node).onclick = async () => { if (await ask({ title: 'Erase everything?', body: 'Your words, lessons and streak on this device will be gone. This can’t be undone.', yes: 'Erase my progress', danger: true })) { reset(); s.close(() => { draw(); welcome(); }); } };
}

// ---------- first visit ----------
function welcome() {
  const node = el(`<section class="session welcome" role="dialog" aria-modal="true" aria-label="Welcome"><main class="stage"><div class="hello">${['你', '好'].map((c) => `<span class="square" data-char="${c}">${hanzi(c)}</span>`).join('')}</div><h1>Learn to read, write and say Chinese</h1><p class="soft">Five minutes at a time, from your first hello to a letter home. No account needed.</p>
    <fieldset class="seg"><legend>How long each day?</legend>${[5, 10, 15, 20].map((m) => `<label><input type="radio" name="goal" value="${m}" ${m === state.goal ? 'checked' : ''}><span>${m} min</span></label>`).join('')}</fieldset></main><footer class="foot"><button class="btn" data-new>I’m new to Chinese</button><button class="btn quiet" data-some>I know some already</button></footer></section>`);
  const ready = () => { state.ready = true; state.goal = +$('input:checked', node).value; save(); draw(); };
  const layer = open(node, { onClose: () => { if (!state.ready) ready(); } });
  $('[data-new]', node).onclick = () => { ready(); layer.close(() => startLesson(units[0].lessons[0], go)); };
  $('[data-some]', node).onclick = () => { ready(); layer.close(() => startPlacement()); };
  $$('[data-char]', node).reduce((p, b) => p.then(() => animate(b)), Promise.resolve());
}

const views = { learn, practise, read, words: wordsView, me };
nav.innerHTML = TABS.map(([k, t]) => `<button data-tab="${k}">${icon(k)}${k === 'practise' ? '<span class="count" hidden></span>' : ''}<span>${t}</span></button>`).join('');
nav.onclick = (e) => { const b = e.target.closest('[data-tab]'); if (!b) return; const same = tab === b.dataset.tab; tab = b.dataset.tab; history.replaceState(history.state, '', '#' + tab); if (same) scrollTo({ top: 0, behavior: 'smooth' }); else draw(); };
onChange(() => { draw(true); if (saveFailed) toast('This browser isn’t letting the app save. Check private mode or free up space.'); });
// A new day may start while the app is open in the background.
let day = dayKey();
document.addEventListener('visibilitychange', () => { if (!document.hidden && day !== dayKey()) { day = dayKey(); if (!document.documentElement.classList.contains('covered')) draw(true); } });
applyTheme(); draw();
if (!state.ready) welcome();
save();
loadStrokes().catch(() => {});
