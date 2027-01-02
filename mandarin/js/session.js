// Runs a list of steps from start to finish: progress bar, answers, second chances and the results page.
import { el, $, $$, icon, open, ask, hanzi, mixed, plural, sentence, shuffle, esc } from './ui.js';
import { kinds } from './steps.js';
import { state, save, addTime, addXp, today, streak } from './store.js';
import { review, AGAIN, HARD, GOOD, daysBetween } from './srs.js';
import { sound, buzz, hush, audio, speak } from './speech.js';
import { lessonSteps, reviewSteps, unitSteps, rounds, nextLesson, unitDone } from './plan.js';
import { units, words } from './course.js';
import { animate } from './writer.js';

let changed = () => {};
export const onChange = (fn) => { changed = fn; };

function play({ steps, label, kind, finish, more, leaveText }) {
  const queue = [...steps], tries = new Map(), missed = new Map(), t0 = Date.now();
  let asked = 0, first = 0, done = 0, over = false, noEar = false, xp = 0, seen = 0, stepAt = Date.now();
  const node = el(`<section class="session" role="dialog" aria-modal="true" aria-label="${esc(label)}"><header class="bar"><button class="round" data-x aria-label="Leave">${icon('close')}</button><div class="progress" role="progressbar" aria-label="Progress" aria-valuemin="0" aria-valuemax="100"><i></i></div></header><main class="stage"></main><footer class="foot"></footer></section>`);
  const stage = $('.stage', node), foot = $('.foot', node), bar = $('.progress', node);
  let asking = false;
  const layer = open(node, {
    onClose: () => { over = true; hush(); save(); changed(); },
    guard: () => {
      if (over || done === 0) return false;
      if (!asking) { asking = true; ask({ title: 'Leave now?', body: leaveText || 'Answers so far are saved.', yes: 'Leave', no: 'Keep going' }).then((yes) => { asking = false; if (yes) { over = true; setTimeout(() => layer.close(), 30); } }); }
      return true;
    },
  });
  $('[data-x]', node).onclick = () => history.back();

  const progress = () => { const p = Math.round(done / (done + queue.length || 1) * 100); $('i', bar).style.transform = `scaleX(${p / 100})`; bar.setAttribute('aria-valuenow', p); };
  const clock = () => { const now = Date.now(); addTime((now - stepAt) / 1000); stepAt = now; };
  const miss = (w) => missed.set(w.zh, (missed.get(w.zh) || 0) + 1);

  function next() {
    if (over) return;
    clock(); done++; queue.shift();
    if (!queue.length && more) { const add = more(results()); if (add) queue.push(...add); }
    save();
    if (queue.length) show(); else end();
  }
  const results = () => ({ asked, first, missed, xp, seen, sec: Math.round((Date.now() - t0) / 1000) });

  function show() {
    const step = queue[0], n = tries.get(step) || 0;
    progress(); hush();
    const at = {
      next,
      miss,
      foot: (text, fn) => { foot.className = 'foot'; foot.innerHTML = `<button class="btn" data-main ${fn ? '' : 'disabled'}>${text}</button>`; $('[data-main]', foot).onclick = fn; },
      skip: (text) => { foot.className = 'foot'; foot.innerHTML = `<button class="btn quiet" data-skip>${text}</button>`; $('[data-skip]', foot).onclick = next; },
      quiet: () => { if (!$('[data-main]', foot)) foot.innerHTML = ''; stage.dataset.ear = '1'; quietKey(); },
      answer: (ok, { html = '', title, soft = false, stats = true } = {}) => {
        if (over) return;
        const firstTry = n === 0;
        if (stats && firstTry) { asked++; if (ok && !soft) first++; }
        if (ok) { const gain = firstTry && !soft ? 10 : 5; xp += gain; addXp(gain); } else if (step.w) miss(step.w);
        if (step.counts && firstTry && step.w) {
          state.cards[step.w.zh] = review(state.cards[step.w.zh], !ok ? AGAIN : soft ? HARD : GOOD);
          seen++; const t = today(); t.seen = (t.seen || 0) + 1;
        }
        // A wrong answer comes round again before the end.
        if (!ok && n < 2 && kind !== 'test') { const again = { ...step }; tries.set(again, n + 1); queue.splice(Math.min(queue.length, 4), 0, again); }
        sound(ok ? 'right' : 'wrong'); buzz(ok ? 15 : [30, 40, 30]);
        foot.className = `foot verdict ${ok ? 'right' : 'wrong'}`;
        foot.innerHTML = `<div class="verdict-in" role="status"><h3>${title || (ok ? ['Right', 'Yes', 'Correct', 'Good'][done % 4] : 'Not quite')}</h3>${html}</div><button class="btn ${ok ? '' : 'danger'}" data-main>Continue</button>`;
        $('[data-main]', foot).onclick = next;
        $$('[data-say]', foot).forEach((b) => { b.onclick = () => speak((step.s || step.w).zh); });
        save();
      },
    };
    foot.className = 'foot'; foot.innerHTML = ''; delete stage.dataset.ear;
    const view = kinds[step.kind](at, step);
    stage.replaceChildren(view); stage.scrollTop = 0;
    view.start?.();
  }
  // For buses and libraries: turns the rest of this round into reading questions.
  function quietKey() {
    const b = el('<button class="tool mute"><span>Can’t listen now</span></button>');
    b.onclick = () => {
      noEar = true;
      queue.forEach((s, i) => { if (s.kind === 'hear') queue[i] = { ...s, kind: 'mean' }; if (s.kind === 'dictate') queue[i] = { ...s, kind: 'build' }; });
      show();
    };
    queueMicrotask(() => { if (!noEar) $('.ear', stage)?.append(b); });
  }

  function end() {
    over = true; hush();
    $('i', bar).style.transform = 'scaleX(1)';
    const r = results(), page = finish(r);
    save();
    stage.replaceChildren(page.node); stage.scrollTop = 0; stage.classList.add('ended');
    foot.className = 'foot'; foot.innerHTML = '';
    page.actions.forEach(([text, fn, quiet]) => { const b = el(`<button class="btn ${quiet ? 'quiet' : ''}">${text}</button>`); b.onclick = () => layer.close(fn); foot.append(b); });
    node.focus({ preventScroll: true });
    sound('done'); buzz([20, 60, 20]);
    $$('[data-char]', page.node).forEach((b) => animate(b));
  }

  node.addEventListener('keydown', (e) => {
    if (e.target.closest('input')) return;
    if (e.key === 'Enter' && !e.target.closest('button')) { $('[data-main]:not(:disabled)', foot)?.click(); e.preventDefault(); }
    if (/^[1-5]$/.test(e.key)) $$('.choices .choice, .tone-key', stage)[e.key - 1]?.click();
  });
  audio(); progress(); show();
  return layer;
}

// ---------- results ----------
// Chinese teachers mark work in red: 优 excellent, 良 good, 中 fair.
const grade = (p) => (p >= 0.9 ? ['优', 'yōu', 'Excellent'] : p >= 0.7 ? ['良', 'liáng', 'Good work'] : ['中', 'zhōng', 'Finished']);
const minutes = (sec) => (sec < 60 ? 'under a minute' : plural(Math.round(sec / 60), 'minute'));
function resultPage(r, { title, body = '', list = '' }) {
  const p = r.asked ? r.first / r.asked : 1, [c, py, en] = grade(p), run = streak();
  return el(`<div class="end"><div class="mark"><span class="mark-ring"></span><span class="mark-char" data-char="${c}">${hanzi(c)}</span></div><p class="mark-name"><b>${en}</b> <span class="soft">${hanzi(c)} ${py}</span></p>
    <h2>${title}</h2>${body ? `<p class="soft">${body}</p>` : ''}
    <dl class="facts"><div><dt>First try</dt><dd>${Math.round(p * 100)}%</dd></div><div><dt>Time</dt><dd>${minutes(r.sec)}</dd></div><div><dt>Streak</dt><dd>${plural(run, 'day')}</dd></div></dl>${list}</div>`);
}
const chips = (ws) => `<ul class="chips">${ws.map((w) => `<li>${hanzi(w.zh)}<span>${mixed(w.en.split(/[,;]/)[0])}</span></li>`).join('')}</ul>`;

export function startLesson(l, go = {}) {
  play({
    steps: lessonSteps(l), label: l.title, kind: 'lesson', leaveText: 'This lesson will start again from the beginning next time.',
    finish: (r) => {
      const again = !!state.lessons[l.id], wasDone = unitDone(l.unit);
      l.words.forEach((w) => {
        const n = r.missed.get(w.zh) || 0, old = state.cards[w.zh];
        if (!old) { const t = today(); t.fresh = (t.fresh || 0) + 1; }
        if (!old || daysBetween(old.last, Date.now()) > 0) state.cards[w.zh] = review(old, n === 0 ? GOOD : n === 1 ? HARD : AGAIN);
      });
      addXp(20);
      const score = r.asked ? r.first / r.asked : 1;
      state.lessons[l.id] = { at: Date.now(), best: Math.max(score, state.lessons[l.id]?.best || 0) };
      const finished = unitDone(l.unit) && !wasDone, n = nextLesson(), actions = [];
      if (finished) actions.push([`Read “${l.unit.reading.title}”`, () => go.read?.(l.unit.reading)]);
      if (n && !again) actions.push([`Next: ${n.title}`, () => startLesson(n, go), finished]);
      actions.push(['Done', null, actions.length > 0]);
      return {
        node: resultPage(r, { title: finished ? `Unit ${l.unit.n} is finished` : `${l.title}: done`, body: finished ? `You have earned the ${hanzi(l.unit.zh)} seal. Its story is ready to read.` : again ? 'Good revision.' : `${plural(l.words.length, 'word')} added to your reviews. They will come back just before you would forget them.`, list: finished ? `<div class="seal large stamped">${hanzi(l.unit.zh)}</div>` : chips(l.words) }),
        actions: actions.slice(0, 3),
      };
    },
  });
}

export function startReview() {
  const steps = reviewSteps();
  if (!steps.length) return;
  play({
    steps, label: 'Review', kind: 'review',
    finish: (r) => {
      const left = reviewSteps().length, slips = [...r.missed.keys()].map((z) => words.get(z)).filter(Boolean);
      return {
        node: resultPage(r, { title: `${plural(r.seen, 'word')} reviewed`, body: slips.length ? 'These will come back tomorrow:' : 'Nothing slipped. They will all rest for a while.', list: slips.length ? chips(slips) : '' }),
        actions: left ? [[`Review ${left} more`, startReview], ['Done', null, true]] : [['Done', null]],
      };
    },
  });
}

export function startRound(name, label) {
  const steps = rounds[name]();
  if (!steps.length) return;
  play({ steps, label, kind: 'round', finish: (r) => ({ node: resultPage(r, { title: `${label}: done` }), actions: [['Another round', () => startRound(name, label)], ['Done', null, true]] }) });
}
export const startSteps = (make, label) => play({ steps: make(), label, kind: 'round', finish: (r) => ({ node: resultPage(r, { title: `${label}: done` }), actions: [['Another round', () => startSteps(make, label)], ['Done', null, true]] }) });

// Marks a unit as known. Its words are spread over the coming days so reviews can confirm them.
function credit(u) {
  let i = 0;
  const now = Date.now();
  u.lessons.forEach((l) => {
    state.lessons[l.id] ??= { at: now, best: 0, skipped: true };
    l.words.forEach((w) => { if (!state.cards[w.zh]) { const c = review(null, GOOD); state.cards[w.zh] = { ...c, s: 6, due: new Date(new Date().setHours(0, 0, 0, 0) + 864e5 * (1 + (u.n * 3 + Math.floor(i++ / 5)) % 14)).getTime() }; } });
  });
}
export function startUnitTest(u) {
  play({
    steps: unitSteps(u, 12), label: `Unit ${u.n} test`, kind: 'test', leaveText: 'The test will start again next time.',
    finish: (r) => {
      const pass = r.first / r.asked >= 0.8;
      if (pass) credit(u);
      const n = nextLesson();
      return {
        node: resultPage(r, { title: pass ? `Unit ${u.n} passed` : 'Not this time', body: pass ? `You have earned the ${hanzi(u.zh)} seal. Its words will turn up in reviews to keep them fresh.` : 'You need 80% to skip a unit. The lessons will fill the gaps.', list: pass ? `<div class="seal large stamped">${hanzi(u.zh)}</div>` : '' }),
        actions: pass && n ? [[`Next: ${n.title}`, () => startLesson(n)], ['Done', null, true]] : [['Done', null]],
      };
    },
  });
}

// Works up through the units, four questions each, and stops where things get hard.
export function startPlacement(then) {
  let u = 0, before = { first: 0, asked: 0 };
  play({
    steps: unitSteps(units[0], 4), label: 'Find my level', kind: 'test', leaveText: 'You can find your level again from the first unit.',
    more: (r) => {
      const ok = r.first - before.first >= 3;
      before = { first: r.first, asked: r.asked };
      if (!ok) return null;
      u++;
      return u < units.length ? unitSteps(units[u], 4) : null;
    },
    finish: (r) => {
      units.slice(0, u).forEach(credit);
      const n = nextLesson(), at = units[Math.min(u, units.length - 1)];
      return {
        node: resultPage(r, { title: u === 0 ? 'Start at the beginning' : u >= units.length ? 'You know this course' : `Start at unit ${at.n}`, body: u === 0 ? 'The first unit will give you a solid base.' : u >= units.length ? 'Every unit is marked as done. Reviews will keep it fresh.' : `${at.title}: ${at.goal} Earlier units are marked as done, and you can still open them.` }),
        actions: n ? [[`Start: ${n.title}`, () => { then?.(); startLesson(n); }], ['Look around first', then, true]] : [['Done', then]],
      };
    },
  });
}

// ---------- readings ----------
const shortName = (who) => { const m = { 李明: 'Li Ming', 安娜: 'Anna', 服务员: 'Waiter', 店员: 'Assistant', 路人: 'Passer-by', 医生: 'Doctor', 爸爸: 'Dad' }; return m[who] || ''; };
export function openReading(rd, { tap, onDone }) {
  const view = { py: state.prefs.pinyin !== 'off', en: false };
  const node = el(`<section class="session reading" role="dialog" aria-modal="true" aria-label="${esc(rd.title)}"><header class="bar"><button class="round" data-x aria-label="Close">${icon('close')}</button><div class="toggles"><button class="tool" data-py aria-pressed="${view.py}"><span>Pinyin</span></button><button class="tool" data-en aria-pressed="false"><span>English</span></button></div><button class="round" data-all aria-label="Play all">${icon('play')}</button></header>
    <main class="stage"><div class="story"><p class="kicker">Unit ${rd.unit.n}</p><h1>${mixed(rd.title)}</h1><p class="soft">Tap a word to see what it means. Tap a speaker’s name to hear the line.</p><ol></ol><div class="quiz"></div></div></main></section>`);
  let run = 0;
  const layer = open(node, { onClose: () => { run++; hush(); addTime((Date.now() - began) / 1000); save(); changed(); } });
  let began = Date.now();
  const clock = setInterval(() => { if (!node.isConnected) { clearInterval(clock); return; } if (!document.hidden) { addTime((Date.now() - began) / 1000); } began = Date.now(); }, 20000);
  const ol = $('ol', node);
  const draw = () => {
    node.classList.toggle('with-en', view.en);
    ol.innerHTML = rd.lines.map((l, i) => `<li data-i="${i}"><button class="who" aria-label="Play this line">${icon('play')}${l.who ? `<span>${shortName(l.who)}</span>` : ''}</button>${sentence(l, { py: view.py })}<p class="en">${mixed(l.en)}</p></li>`).join('');
  };
  draw();
  const mark = (i) => $$('li', ol).forEach((li) => li.classList.toggle('on', +li.dataset.i === i));
  const line = (i, then) => { mark(i); speak(rd.lines[i].zh, { onend: () => { mark(-1); then?.(); } }); };
  node.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.matches('[data-x]')) layer.close();
    if (b.matches('[data-py]')) { view.py = !view.py; b.setAttribute('aria-pressed', view.py); draw(); }
    if (b.matches('[data-en]')) { view.en = !view.en; b.setAttribute('aria-pressed', view.en); node.classList.toggle('with-en', view.en); }
    if (b.matches('.who')) { run++; line(+b.closest('li').dataset.i); }
    if (b.matches('.tok')) tap(b.dataset.zh);
    if (b.matches('[data-all]')) {
      const me = ++run;
      if (b.dataset.on) { delete b.dataset.on; b.innerHTML = icon('play'); hush(); mark(-1); return; }
      b.dataset.on = '1'; b.innerHTML = icon('stop');
      const go = (i) => { if (me !== run) { return; } if (i >= rd.lines.length) { delete b.dataset.on; b.innerHTML = icon('play'); return; } $(`li[data-i="${i}"]`, ol).scrollIntoView({ block: 'center', behavior: 'smooth' }); line(i, () => setTimeout(() => go(i + 1), 350)); };
      go(0);
    }
  });
  const quiz = $('.quiz', node);
  let left = rd.questions.length, right = 0;
  rd.questions.forEach((q) => {
    const opts = shuffle([q.right, ...q.wrong]);
    const box = el(`<fieldset><legend>${mixed(q.q)}</legend><div class="choices">${opts.map((o) => `<button class="choice">${mixed(o)}</button>`).join('')}</div></fieldset>`);
    $$('.choice', box).forEach((b, i) => {
      b.onclick = () => {
        if (box.dataset.done) return;
        box.dataset.done = '1';
        const ok = opts[i] === q.right; if (ok) right++;
        $$('.choice', box).forEach((c, k) => c.classList.add(opts[k] === q.right ? 'good' : c === b ? 'bad' : 'dim'));
        sound(ok ? 'right' : 'wrong');
        if (!--left) {
          const newly = !state.readings[rd.id];
          state.readings[rd.id] = { at: Date.now(), right: Math.max(right, state.readings[rd.id]?.right || 0) };
          if (newly) addXp(30);
          save();
          const end = el(`<div class="read-end"><p><b>${right === rd.questions.length ? 'You understood all of it.' : 'Read it once more and it will click.'}</b></p><button class="btn">Done</button></div>`);
          $('button', end).onclick = () => layer.close(onDone); quiz.append(end); end.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }
      };
    });
    quiz.append(box);
  });
}
