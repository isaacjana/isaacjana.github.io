// The workout itself. Colour tells you the state from across the room: coral means move, plum means rest.
import { MOVES } from './moves.js';
import { Figure } from './figure.js';
import { steps, neighbour, progress, applyCheck, amount, openEnded, tier, fullName, version, repSecs, PACE, bests, bestKey, newBests } from './plan.js';
import { state, save, dayKey } from './store.js';
import { $, esc, icon, sheet, toast, low } from './ui.js';
import { unlock, beep, buzz, say, hush, keepAwake } from './audio.js';

const clock = (s) => { const n = Math.max(0, Math.ceil(s)); return n < 100 ? String(n) : `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`; };
const spoken = (m, t) => (m.type === 'hold' ? `${t} seconds` : `${t} reps`) + (m.side === 'each' ? ' each side' : '');

export class Player {
  constructor(session, { resume = null, onDone, onLeave }) {
    this.s = session; this.onDone = onDone; this.onLeave = onLeave;
    this.list = steps(session);
    this.old = bests(state.log);
    this.i = resume?.i ?? 0;
    this.sets = resume?.sets ?? [];
    this.feel = resume?.feel ?? {};
    this.active = resume?.active ?? 0;
    if (resume?.list) this.list = resume.list;
    this.paused = false;
    this.el = document.createElement('div');
    this.el.className = 'player';
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-label', session.title);
    document.body.append(this.el);
    document.body.classList.add('locked');
    this.el.addEventListener('click', (e) => this.click(e));
    this.keys = (e) => { if (e.key === ' ' && !e.target.closest('button')) { e.preventDefault(); this.toggle(); } if (e.key === 'Escape' && !$('dialog[open]')) this.leave(); };
    this.hidden = () => { if (document.hidden) { if (this.step?.k === 'work') this.pause(true); } else keepAwake(true); };
    addEventListener('keydown', this.keys);
    document.addEventListener('visibilitychange', this.hidden);
    unlock();
    keepAwake(true);
    this.frame();
    this.go(this.i);
    this.last = performance.now();
    this.timer = setInterval(() => this.tick(), 80);
  }

  frame() {
    const blocks = this.s.blocks.map((b, bi) => `<i style="flex:${this.list.filter((x) => x.block === bi && x.k === 'work').length}"><b></b></i>`).join('');
    this.el.innerHTML = `
      <div class="p-top"><button class="round" data-p="leave" aria-label="Leave workout">${icon('close')}</button>
        <div class="p-bar" aria-hidden="true">${blocks}</div>
        <button class="round" data-p="voice" aria-label="Sound"></button></div>
      <p class="p-where" id="p-where"></p>
      <div class="p-stage" id="p-stage"></div>
      <div class="p-info" id="p-info" aria-live="off"></div>
      <div class="p-ctrl" id="p-ctrl"></div>`;
    this.voiceIcon();
  }
  voiceIcon() {
    const v = state.prefs.voice, b = $('[data-p=voice]', this.el);
    b.innerHTML = icon(v === 'full' ? 'sound' : v === 'beeps' ? 'bell' : 'mute');
    b.setAttribute('aria-label', `Sound: ${v === 'full' ? 'voice and beeps' : v}`);
  }

  get step() { return this.list[this.i]; }
  get move() { return MOVES[this.step.id]; }
  name(x) { return fullName(MOVES[x.id], x.x, state.profile); }
  tip(x) { return tier(MOVES[x.id], x.x, state.profile)?.cue || MOVES[x.id].cue; }

  go(i) {
    if (i >= this.list.length) return this.finish();
    this.i = Math.max(0, i);
    this.t = 0; this.rep = 0; this.reps = 0; this.cue = -1; this.halfway = false;
    const x = this.step;
    this.el.dataset.mode = x.k;
    this.persist();
    x.k === 'rest' ? this.showRest() : this.showWork();
    this.controls();
    this.bar();
  }
  persist() {
    state.live = { session: this.s, list: this.list, i: this.i, sets: this.sets, feel: this.feel, active: this.active, day: dayKey() };
    save();
  }

  // ---------- drawing ----------
  stage(x, phase, tempo) {
    const m = MOVES[x.id];
    this.fig?.stop();
    this.fig = new Figure($('#p-stage', this.el), version(m, x.x, state.profile).anim, { tempo, phase, label: m.name });
  }
  where(x) {
    const b = this.s.blocks[x.block];
    $('#p-where', this.el).textContent = b.rounds > 1 ? `${b.name}, round ${x.round + 1} of ${b.rounds}` : b.name;
  }
  showWork() {
    const x = this.step, m = this.move, count = m.type === 'reps';
    this.secs = count ? repSecs(m, x.x, state) : m.pace || 4;
    this.total = x.t * (m.side === 'each' ? 2 : 1); // seconds for holds, reps otherwise
    this.where(x);
    this.stage(x, () => (count ? this.reps : this.t / this.secs), this.secs);
    const easier = x.key && neighbour(state, m.id, -1, x.x), harder = x.key && neighbour(state, m.id, 1, x.x), best = this.old.get(bestKey(x.id, x.x));
    $('#p-info', this.el).innerHTML = `
      <h1>${esc(this.name(x))}</h1>
      <div class="p-num"><output id="p-num"></output><span id="p-of"></span></div>
      <p class="p-cue" id="p-cue">${esc(x.max ? `Last round: keep going while your form is good.${best ? ` Your best is ${best.n}.` : ''}` : this.tip(x))}</p>
      <div class="p-alt">${easier ? `<button data-p="easier">Easier</button>` : ''}<button data-p="how">How to</button>${harder ? `<button data-p="harder">Harder</button>` : ''}</div>
      ${count && state.prefs.count ? '<div class="p-alt p-pace" role="group" aria-label="Counting speed"><button data-p="slower">Slower</button><output id="p-pace"></output><button data-p="faster">Faster</button></div>' : ''}`;
    this.pace();
    this.paint();
    beep(880, 0.25); buzz(80);
    say('Go.');
  }
  showRest() {
    const x = this.step, nx = this.list[this.i + 1], m = MOVES[nx.id];
    const prev = this.sets[this.sets.length - 1], done = prev && this.list[this.i - 1]?.key ? prev : null;
    this.total = x.secs;
    this.where(nx);
    this.stage(nx, null, m.type === 'reps' ? repSecs(m, nx.x, state) : m.pace || 4);
    const pm = done && MOVES[done.id];
    // Ask how it felt once per exercise, after its last set.
    const last = done && !this.list.slice(this.i).some((y) => y.k === 'work' && y.key === done.key);
    $('#p-info', this.el).innerHTML = `
      <div class="p-num"><output id="p-num"></output><span>${x.ready ? 'Get ready' : 'Rest'}</span></div>
      <p class="p-next">Next: <b>${esc(this.name(nx))}</b>, ${esc(nx.max ? 'as many as you can' : amount(m, nx.t))}</p>
      ${done && done.key !== 'cardio' ? `<div class="p-log"><span>${esc(this.name(done))}: you did</span>
        <div class="stepper"><button data-p="less" aria-label="One less">${icon('minus')}</button><output id="p-did">${done.n}${pm.type === 'hold' ? '<small>s</small>' : ''}</output><button data-p="more" aria-label="One more">${icon('plus')}</button></div></div><p class="p-best" id="p-best"></p>` : `<p class="p-cue">${last ? 'How was the cardio?' : esc(this.tip(nx))}</p>`}
      ${last ? `<div class="p-feel" role="group" aria-label="How did it feel?">${[['easy', 'Too easy'], ['right', 'Just right'], ['hard', 'Too hard']].map(([v, l]) => `<button data-feel="${v}" aria-pressed="${this.feel[done.key] === v}">${l}</button>`).join('')}</div>` : ''}`;
    this.paint();
    const beat = done && this.best();
    say(`${beat ? 'New best. ' : ''}${x.ready ? 'Next' : 'Rest. Next'}: ${this.name(nx)}, ${nx.max ? 'as many good reps as you can' : spoken(m, nx.t)}. ${this.tip(nx)}`);
  }
  // Did the set just logged beat every earlier one? Says so on the rest screen.
  best() {
    const el = $('#p-best', this.el), s = this.sets[this.sets.length - 1], was = this.old.get(bestKey(s.id, s.x));
    if (!el) return false;
    const beat = !!was && s.n > was.n && !this.sets.slice(0, -1).some((y) => bestKey(y.id, y.x) === bestKey(s.id, s.x) && y.n >= s.n);
    el.textContent = beat ? `New best. It was ${was.n}${MOVES[s.id].type === 'hold' ? ' s' : ''}.` : '';
    return beat;
  }
  // Counting speed, remembered for each move.
  pace(dir = 0) {
    const out = $('#p-pace', this.el), x = this.step, m = this.move;
    if (!out) return;
    const at = state.prefs.pace[m.id] || 0, secs = (d) => { state.prefs.pace[m.id] = at + d; const s = repSecs(m, x.x, state); state.prefs.pace[m.id] = at; return s; };
    if (dir && secs(dir * PACE.step) !== this.secs) state.prefs.pace[m.id] = at + dir * PACE.step;
    if (!state.prefs.pace[m.id]) delete state.prefs.pace[m.id];
    if (dir) { save(); return this.repace(); }
    out.textContent = `${this.secs} s a rep`;
    $('[data-p=slower]', this.el).disabled = this.secs >= PACE.max;
    $('[data-p=faster]', this.el).disabled = this.secs <= Math.min(PACE.min, m.tempo);
  }
  repace() { this.secs = repSecs(this.move, this.step.x, state); this.pace(); }
  controls() {
    const x = this.step, work = x.k === 'work';
    $('#p-ctrl', this.el).innerHTML = `
      <button class="round big" data-p="prev" aria-label="Back" ${this.i < 1 ? 'disabled' : ''}>${icon('prev')}</button>
      ${work || this.paused ? `<button class="p-main" data-p="toggle">${icon(this.paused ? 'play' : 'pause')}<span>${this.paused ? 'Resume' : 'Pause'}</span></button>` : `<button class="round big" data-p="toggle" aria-label="Pause">${icon('pause')}</button>`}
      ${work ? `<button class="p-main solid" data-p="done">${icon('check')}<span>Done</span></button>`
    : `<button class="p-main" data-p="plus" aria-label="Add 15 seconds"><span>+15 s</span></button><button class="p-main solid" data-p="done">${icon('next')}<span>Go</span></button>`}`;
  }
  bar() {
    const fills = this.el.querySelectorAll('.p-bar b');
    this.s.blocks.forEach((b, bi) => {
      const idx = this.list.map((x, k) => (x.block === bi && x.k === 'work' ? k : -1)).filter((k) => k >= 0);
      fills[bi].style.width = `${100 * idx.filter((k) => k < this.i).length / idx.length}%`;
    });
  }
  paint() {
    const x = this.step, out = $('#p-num', this.el), of = $('#p-of', this.el);
    if (!out) return;
    if (x.k === 'rest') { out.textContent = clock(this.total - this.t); return; }
    const m = this.move, each = m.side === 'each';
    if (m.type === 'hold') {
      const half = this.total / (each ? 2 : 1), second = each && this.t >= half;
      out.textContent = clock(each ? (second ? this.total - this.t : half - this.t) : this.total - this.t);
      of.textContent = each ? (second ? 'seconds, second side' : 'seconds, first side') : 'seconds';
    } else if (!state.prefs.count) {
      out.textContent = x.max ? 'Max' : x.t;
      of.textContent = m.side ? 'reps each side' : 'reps';
    } else {
      const shown = each && this.rep >= x.t ? this.rep - x.t : this.rep;
      out.textContent = shown;
      of.textContent = x.max ? 'aim for ' + x.t + ' or more' : `of ${x.t}${each ? (this.rep >= x.t ? ', second side' : ', first side') : m.side === 'alt' ? ' each side' : ''}`;
    }
  }

  // ---------- time ----------
  tick() {
    const now = performance.now(), dt = (now - this.last) / 1000;
    this.last = now;
    if (this.paused || this.stopped) return;
    this.t += dt;
    this.active += Math.min(dt, 1);
    const x = this.step, left = this.total - this.t;
    if (x.k === 'rest') {
      const c = Math.ceil(left);
      if (c <= 3 && c > 0 && c !== this.cue) { this.cue = c; beep(520, 0.1); }
      if (left <= 0) return dt > 3 ? this.holdAtStart() : this.go(this.i + 1);
      return this.paint();
    }
    const m = this.move, each = m.side === 'each';
    if (m.type === 'hold') {
      const c = Math.ceil(left);
      if (each && !this.halfway && this.t >= this.total / 2) { this.halfway = true; this.fig.flipped = true; beep(700, 0.2); say('Switch sides.'); }
      else if (!each && this.total >= 30 && !this.halfway && this.t >= this.total / 2) { this.halfway = true; say('Halfway.'); }
      if (c <= 3 && c > 0 && c !== this.cue) { this.cue = c; beep(520, 0.1); }
      if (left <= 0) return this.complete(x.t);
    } else if (state.prefs.count) {
      this.reps += dt / this.secs;
      const rep = Math.floor(this.reps + 1e-6), goal = x.t * (each ? 2 : 1);
      if (rep !== this.rep) {
        this.rep = rep;
        if (each && rep === x.t) { this.fig.flipped = true; beep(700, 0.2); say('Switch sides.'); }
        else if (rep >= goal && !x.max) return this.complete(x.t);
        else { const n = each && rep > x.t ? rep - x.t : rep, to = x.t - n; say(!x.max && to === 2 && x.t > 5 ? 'Two more.' : String(n)); }
      }
    }
    this.paint();
  }
  // Came back after the phone slept through a rest: wait for the person, not the clock.
  holdAtStart() { this.t = Math.max(0, this.total - 5); this.cue = -1; this.pause(true); }

  complete(n) {
    const x = this.step, m = this.move;
    if (x.key) this.sets.push({ key: x.key, id: m.id, x: x.x || 0, t: x.t, n, max: x.max });
    beep(990, 0.18); buzz([60, 40, 60]);
    hush();
    this.go(this.i + 1);
  }
  done() {
    const x = this.step;
    if (x.k === 'rest') return this.go(this.i + 1);
    const m = this.move, each = m.side === 'each';
    if (m.type === 'hold') return this.complete(Math.min(x.t, Math.round(this.t / (each ? 2 : 1))));
    // Tapping Done after the counter has started means "that's all I had"; otherwise you counted yourself.
    const counted = state.prefs.count && this.rep > 0;
    this.complete(counted ? (x.max ? this.rep : each ? Math.min(x.t, Math.ceil(this.rep / 2)) : Math.min(x.t, this.rep)) : x.t);
  }

  // ---------- input ----------
  toggle() { this.pause(!this.paused); }
  pause(on) {
    this.paused = on;
    this.el.classList.toggle('paused', on);
    if (on) hush(); else unlock();
    this.controls();
  }
  click(e) {
    const f = e.target.closest('[data-feel]');
    if (f) {
      const key = this.sets[this.sets.length - 1].key;
      this.feel[key] = this.feel[key] === f.dataset.feel ? undefined : f.dataset.feel;
      this.el.querySelectorAll('[data-feel]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.feel === this.feel[key]));
      return this.persist();
    }
    const a = e.target.closest('[data-p]')?.dataset.p;
    if (!a) return;
    if (a === 'toggle') this.toggle();
    else if (a === 'done') { if (this.paused) this.pause(false); this.done(); }
    else if (a === 'plus') { this.total += 15; this.cue = -1; this.paint(); }
    else if (a === 'prev') this.back();
    else if (a === 'less' || a === 'more') this.adjust(a === 'more' ? 1 : -1);
    else if (a === 'easier' || a === 'harder') this.swap(a === 'harder' ? 1 : -1);
    else if (a === 'slower' || a === 'faster') this.pace(a === 'slower' ? 1 : -1);
    else if (a === 'how') this.how();
    else if (a === 'leave') this.leave();
    else if (a === 'voice') {
      const order = ['full', 'beeps', 'off'], v = order[(order.indexOf(state.prefs.voice) + 1) % 3];
      state.prefs.voice = v; save(); if (v !== 'full') hush(); this.voiceIcon();
      toast({ full: 'Voice and beeps', beeps: 'Beeps only', off: 'Sound off' }[v]);
    }
  }
  back() {
    // From a set, go to the rest before it; from a rest, redo the set you just did.
    const to = this.i - 1;
    if (this.list[to].k === 'work' && this.list[to].key) this.sets.pop();
    if (this.paused) this.pause(false);
    this.go(to);
  }
  adjust(d) {
    const s = this.sets[this.sets.length - 1], m = MOVES[s.id];
    s.n = Math.max(0, s.n + d * (m.type === 'hold' ? 5 : 1));
    $('#p-did', this.el).innerHTML = `${s.n}${m.type === 'hold' ? '<small>s</small>' : ''}`;
    this.best();
    this.persist();
  }
  swap(dir) {
    const x = this.step, to = neighbour(state, x.id, dir, x.x);
    if (!to) return;
    const from = x.id;
    this.list.slice(this.i).forEach((y) => { if (y.k === 'work' && y.id === from && y.key === x.key) { y.id = to.m.id; y.t = to.t; y.x = to.x; y.max = y.max && openEnded(to.m); } });
    if (this.paused) this.pause(false);
    this.go(this.i);
    toast(`Switched to ${low(this.name(this.step))} for the rest of today`);
  }
  how() {
    const m = this.move, v = tier(m, this.step.x, state.profile), was = this.paused;
    this.pause(true);
    sheet(this.name(this.step), (v ? `<p class="cue">${esc(v.cue)}</p>` : '') + howTo(m), { onClose: () => { if (!was) this.pause(false); } });
  }
  leave() {
    const was = this.paused;
    this.pause(true);
    const any = this.sets.length > 0;
    let chosen = false;
    const d = sheet('Leave this workout?', `<div class="stack">
      <button class="btn" data-x="stay">Keep going</button>
      <button class="btn soft" data-x="later">Save my place for later today</button>
      ${any ? '<button class="btn soft" data-x="end">Finish here and count what I did</button>' : ''}
      <button class="btn plain" data-x="drop">Discard it</button></div>`, { onClose: () => { if (!chosen && !was) this.pause(false); } });
    d.addEventListener('click', (e) => {
      const a = e.target.closest('[data-x]')?.dataset.x;
      if (!a) return;
      chosen = a !== 'stay';
      d.close();
      if (a === 'end') this.finish(true);
      if (a === 'later') { this.persist(); this.shut(); this.onLeave(); }
      if (a === 'drop') { state.live = null; save(); this.shut(); this.onLeave(); }
    });
  }

  finish(early = false) {
    if (this.stopped) return;
    const changes = progress(state, this.s, this.sets, this.feel);
    const entry = { at: Date.now(), day: dayKey(), i: this.s.i ?? null, type: this.s.type, title: this.s.title, secs: Math.round(this.active), early, sets: this.sets, changes, bests: newBests(state.log, { day: dayKey(), sets: this.sets }) };
    record(entry, this.s);
    beep(660, 0.15); setTimeout(() => beep(880, 0.15), 160); setTimeout(() => beep(1180, 0.35), 320);
    say(early ? 'Good work. Saved.' : 'Workout complete. Nice work.');
    this.shut();
    this.onDone(entry);
  }
  shut() {
    this.stopped = true;
    clearInterval(this.timer);
    this.fig?.stop();
    removeEventListener('keydown', this.keys);
    document.removeEventListener('visibilitychange', this.hidden);
    keepAwake(false);
    if (!this.step || this.i < this.list.length - 1) hush();
    document.body.classList.remove('locked');
    this.el.remove();
  }
}

function record(entry, session) {
  if (session.i != null) { entry.b = session.block; entry.w = session.week; }
  state.log.push(entry);
  if (session.i != null && session.i >= state.next) state.next = session.i + 1;
  state.live = null;
  save();
}

export const howTo = (m) => `<ol class="how">${m.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol><p class="fix"><b>Watch for</b> ${esc(m.fix)}</p>`;

// ---------- the check-in: a few honest tests, one screen each ----------
export class CheckIn {
  constructor(session, { onDone, onLeave }) {
    this.s = session; this.onDone = onDone; this.onLeave = onLeave; this.n = 0; this.result = {}; this.active = 0;
    this.el = document.createElement('div');
    this.el.className = 'player check';
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-label', 'Check-in');
    document.body.append(this.el);
    document.body.classList.add('locked');
    unlock(); keepAwake(true);
    this.began = performance.now();
    this.el.addEventListener('click', (e) => this.click(e));
    this.show('intro');
  }
  show(mode) {
    const t = this.s.tests[this.n], m = MOVES[t.id];
    this.mode = mode;
    this.el.dataset.mode = mode === 'run' ? 'work' : 'rest';
    clearInterval(this.timer);
    this.fig?.stop();
    const last = state.checks[state.checks.length - 1]?.[t.field];
    const unit = t.mode === 'watch' ? 's' : '';
    if (mode === 'enter' && this.value == null) this.value = last ?? (t.field === 'push' ? 5 : t.field === 'pull' ? 0 : 20);
    this.el.innerHTML = `
      <div class="p-top"><button class="round" data-c="leave" aria-label="Leave check-in">${icon('close')}</button>
        <div class="p-bar" aria-hidden="true">${this.s.tests.map((_, i) => `<i style="flex:1"><b style="width:${i < this.n ? 100 : 0}%"></b></i>`).join('')}</div><span class="round ghost"></span></div>
      <p class="p-where">Test ${this.n + 1} of ${this.s.tests.length}</p>
      <div class="p-stage" id="c-stage"></div>
      <div class="p-info"><h1>${esc(m.name)}</h1>
        ${mode === 'intro' ? `<p class="p-cue">${esc(t.ask)}</p>${last != null ? `<p class="p-next">Last time: <b>${last}${unit ? ' s' : ''}</b></p>` : ''}` : ''}
        ${mode === 'run' ? '<div class="p-num"><output id="c-num">0</output><span>seconds</span></div><p class="p-cue">' + esc(t.mode === 'timed' ? 'Count your reps as you go.' : m.cue) + '</p>' : ''}
        ${mode === 'enter' ? `<p class="p-cue">${t.mode === 'watch' ? 'You held for' : 'How many did you get?'}</p><div class="stepper huge"><button data-c="less" aria-label="Less">${icon('minus')}</button><output id="c-val">${this.value}${unit ? '<small>s</small>' : ''}</output><button data-c="more" aria-label="More">${icon('plus')}</button></div>` : ''}
      </div>
      <div class="p-ctrl">${mode === 'intro' ? `<button class="p-main" data-c="skip"><span>Skip</span></button><button class="p-main solid" data-c="start">${icon('play')}<span>${t.mode === 'count' ? 'I’ve done them' : 'Start'}</span></button>`
    : mode === 'run' ? `<button class="p-main solid" data-c="stop">${icon('check')}<span>Stop</span></button>`
      : `<button class="p-main" data-c="retry"><span>Redo</span></button><button class="p-main solid" data-c="next">${icon('next')}<span>${this.n + 1 < this.s.tests.length ? 'Next test' : 'Finish'}</span></button>`}</div>`;
    this.fig = new Figure($('#c-stage', this.el), m.anim, { tempo: m.type === 'reps' ? m.tempo : 4, label: m.name });
    if (mode === 'run') {
      this.t0 = performance.now();
      beep(880, 0.25); say('Go.');
      this.timer = setInterval(() => {
        const s = (performance.now() - this.t0) / 1000;
        $('#c-num', this.el).textContent = t.mode === 'timed' ? clock(t.secs - s) : clock(Math.floor(s));
        if (t.mode === 'timed' && s >= t.secs) { beep(990, 0.4); buzz(200); say('Time. How many did you get?'); this.value = null; this.show('enter'); }
      }, 100);
    }
  }
  click(e) {
    const a = e.target.closest('[data-c]')?.dataset.c, t = this.s.tests[this.n];
    if (!a) return;
    if (a === 'start') { this.value = null; this.show(t.mode === 'count' ? 'enter' : 'run'); }
    if (a === 'stop') { this.value = t.mode === 'watch' ? Math.round((performance.now() - this.t0) / 1000) : null; this.show('enter'); }
    if (a === 'retry') { this.value = null; this.show('intro'); }
    if (a === 'less' || a === 'more') {
      this.value = Math.max(0, this.value + (a === 'more' ? 1 : -1));
      $('#c-val', this.el).innerHTML = `${this.value}${t.mode === 'watch' ? '<small>s</small>' : ''}`;
    }
    if (a === 'next') { this.result[t.field] = this.value; this.advance(); }
    if (a === 'skip') this.advance();
    if (a === 'leave') { this.shut(); this.onLeave(); }
  }
  advance() {
    this.value = null;
    if (++this.n < this.s.tests.length) return this.show('intro');
    const any = Object.keys(this.result).length;
    const before = state.checks[state.checks.length - 1] || null;
    const changes = any ? applyCheck(state, this.result) : [];
    if (any) state.checks.push({ day: dayKey(), ...this.result });
    const entry = { at: Date.now(), day: dayKey(), i: this.s.i ?? null, type: 'check', title: 'Check-in', secs: Math.round((performance.now() - this.began) / 1000), sets: [], changes, result: this.result, before, bests: newBests(state.log, { day: dayKey(), sets: [], result: this.result }) };
    record(entry, this.s);
    this.shut();
    this.onDone(entry);
  }
  shut() { clearInterval(this.timer); this.fig?.stop(); keepAwake(false); hush(); document.body.classList.remove('locked'); this.el.remove(); }
}
