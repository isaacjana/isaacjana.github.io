// Writing practice: checks each stroke for shape, direction and order against real stroke data.
import { el, $, icon } from './ui.js';
import { sound, buzz } from './speech.js';

let data = null, loading = null;
export const loadStrokes = () => (loading ??= fetch('data/strokes.json').then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).then((j) => (data = j.chars)).catch((e) => { loading = null; throw e; }));
export const strokeCount = (c) => data?.[c]?.strokes.length || 0;
export const hasStrokes = (c) => !!data?.[c];

const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
export function make(box, c, opt = {}) {
  const size = Math.round(box.getBoundingClientRect().width) || 240;
  box.replaceChildren();
  return window.HanziWriter.create(box, c, {
    width: size, height: size, padding: size * 0.07,
    strokeColor: css('--ink'), outlineColor: css('--trace'), drawingColor: css('--ink'), highlightColor: css('--red'),
    drawingWidth: Math.max(12, size * 0.07), strokeAnimationSpeed: 1.3, delayBetweenStrokes: 160, strokeFadeDuration: 250,
    charDataLoader: (ch, ok, fail) => loadStrokes().then((d) => (d[ch] ? ok(d[ch]) : fail('no data'))).catch(fail),
    ...opt,
  });
}

// Draws a character stroke by stroke inside a square. Falls back to the printed character if anything is missing.
export async function animate(box) {
  const c = box.dataset.char;
  try {
    const d = await loadStrokes();
    if (!d[c] || !window.HanziWriter || !box.isConnected) return;
    const w = make(box, c, { showCharacter: false, showOutline: true });
    await w.animateCharacter();
  } catch (e) { /* keep the printed character */ }
}

// A writing pad for one word. mode: 'trace' shows the outline, 'recall' is from memory.
// done({ mistakes, strokes, hints }) is called once every character is finished.
export function pad(word, cs, mode, done) {
  const node = el(`<div class="pad"><div class="pad-chars">${cs.length > 1 ? cs.map(() => '<span class="square mini"></span>').join('') : ''}</div><div class="square big" id="ink"></div>
    <p class="pad-note soft" aria-live="polite"></p>
    <div class="pad-tools"><button class="tool" data-show>${icon('watch')}<span>Show me</span></button><button class="tool" data-hint>${icon('hint')}<span>Hint</span></button></div></div>`);
  const note = $('.pad-note', node), minis = [...node.querySelectorAll('.mini')];
  let i = 0, w, at = 0, mistakes = 0, hints = 0, strokes = 0, outline = mode === 'trace', token = 0;
  const say = (t) => { note.textContent = t; };
  const begin = async () => {
    const mine = ++token, box = $('#ink', node);
    at = 0; minis.forEach((m, k) => m.classList.toggle('now', k === i));
    w = make(box, cs[i], { showCharacter: false, showOutline: outline });
    say(outline ? 'Trace each stroke in order.' : 'Write it from memory.');
    quiz(mine);
  };
  const quiz = (mine) => w.quiz({
    quizStartStrokeNum: at, leniency: 1.15, showHintAfterMisses: 3, highlightOnComplete: false,
    onMistake: (d) => { mistakes++; buzz(20); say(d.mistakesOnStroke >= 2 ? 'Follow the red stroke.' : d.isBackwards ? 'Right line, wrong direction.' : 'Not quite. Try that stroke again.'); },
    onCorrectStroke: (d) => { at = d.strokeNum + 1; sound('stroke'); say(d.strokesRemaining ? `${d.strokesRemaining} to go` : ''); },
    onComplete: () => {
      if (mine !== token) return;
      strokes += strokeCount(cs[i]);
      if (minis[i]) { minis[i].innerHTML = `<span class="zh" lang="zh-Hans">${cs[i]}</span>`; minis[i].classList.remove('now'); }
      i++;
      if (i < cs.length) setTimeout(begin, 420); else { $('.pad-tools', node).hidden = true; done({ mistakes, strokes, hints }); }
    },
  });
  $('[data-hint]', node).onclick = () => { if (i < cs.length) { hints++; w.highlightStroke(at); } };
  $('[data-show]', node).onclick = async () => {
    if (i >= cs.length) return;
    hints += 2; const mine = ++token; w.cancelQuiz(); say('Watch the order.');
    outline = true; await w.hideCharacter({ duration: 0 }); await w.showOutline({ duration: 0 }); await w.animateCharacter();
    if (mine !== token) return;
    setTimeout(() => { if (mine === token && node.isConnected) begin(); }, 500);
  };
  node.start = () => loadStrokes().then(begin).catch(() => { say('The writing data could not load. Check your connection, then try again.'); });
  return node;
}
