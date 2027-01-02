// Shared pieces of the interface: icons, pinyin, sentences, sheets and the back button.
import { state } from './store.js';
import { syllables, toneOf } from './pinyin.js';
import { lookup, chars } from './course.js';

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export function el(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }
export const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
export const shuffle = (a) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

const P = {
  learn: '<path d="M4 4h16v16H4z"/><path d="M12 4v16M4 12h16" stroke-dasharray="2 2.4"/>',
  practise: '<path d="M14.5 4.5 19.5 9.5 9 20H4v-5z"/><path d="m12 7 5 5"/>',
  read: '<path d="M12 6.500C10 4.8 7 4.5 3.5 5v13.500c3.5-.5 6.5-.2 8.5 1.5 2-1.7 5-2 8.5-1.500V5C17 4.5 14 4.8 12 6.500zM12 6.500V20"/>',
  words: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>',
  me: '<path d="M5 20V10M12 20V4M19 20v-7"/>',
  play: '<path d="M4 9.500v5h3.500L12 18.500v-13L7.5 9.500z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.500a7.8 7.8 0 0 1 0 11"/>',
  slow: '<path d="M4 9.500v5h3.500L12 18.500v-13L7.5 9.500z"/><path d="M16 12h5"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  check: '<path d="m5 12.5 4.5 4.500L19 7.5"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.500a6.5 6.5 0 0 0 13 0M12 18v3"/>',
  watch: '<path d="M8 5.5v13L18.5 12z"/>',
  stop: '<rect x="7" y="7" width="10" height="10" rx="1.5"/>',
  next: '<path d="m9 5 7 7-7 7"/>',
  again: '<path d="M4.5 12a7.5 7.5 0 1 0 2.3-5.400L4.5 9M4.5 4.500V9H9"/>',
  hint: '<path d="M9 18h6M10 21h4M8.5 14.500a6 6 0 1 1 7 0c-.6.5-1 1.2-1 2v.5h-5v-.5c0-.8-.4-1.5-1-2z"/>',
};
export const icon = (n) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`;

// Pinyin with each syllable in the colour of its tone
export const pinyin = (py) => syllables(py).map((s) => `<i class="t${toneOf(s)}">${s}</i>`).join('');
export const hanzi = (zh, cls = '') => `<span class="zh ${cls}" lang="zh-Hans">${zh}</span>`;
// Chinese inside an English sentence
export const mixed = (s) => esc(s).replace(/[\u2e80-\u9fff…]*[\u2e80-\u9fff]+…?/g, (m) => `<span class="zh" lang="zh-Hans">${m}</span>`);

// Should a word carry its pinyin? It can fade away as the word settles.
export function showPinyin(zh) {
  const p = state.prefs.pinyin;
  if (p === 'off') return false;
  return p === 'on' || !(state.cards[zh]?.s >= 14);
}
// Keeps a word and its punctuation on the same line.
export const punctuated = (t, word) => (t.pre || t.post ? `<span class="keep">${t.pre ? `<span class="punct">${t.pre}</span>` : ''}${word}${t.post ? `<span class="punct">${t.post}</span>` : ''}</span>` : word);
export const token = (t, { tap = true, py = showPinyin(t.zh) } = {}) => punctuated(t, `<${tap ? 'button type="button"' : 'span'} class="tok" data-zh="${t.zh}"><span class="py">${py ? pinyin(t.py || t.w.py) : '&nbsp;'}</span>${hanzi(t.zh)}</${tap ? 'button' : 'span'}>`);
export const sentence = (s, opt) => `<div class="line">${s.tokens.map((t) => token(t, opt)).join('')}</div>`;

// The writing-book square that runs through the whole app
export const square = (inner = '', cls = '') => `<span class="square ${cls}">${inner}</span>`;
export const wordSquares = (w, cls = '') => {
  const s = syllables(w.py), cs = chars(w.zh), even = cs.length === s.length;
  return `<div class="squares n${cs.length} ${cls}">${cs.map((c, i) => `<div class="column"><span class="strip">${even ? pinyin(s[i]) : i === 0 ? pinyin(w.py) : ''}</span><button type="button" class="square" data-char="${c}" aria-label="Show how to write ${c}">${hanzi(c)}</button></div>`).join('')}</div>`;
};

const LINES = { 1: 'M6 7H42', 2: 'M6 27C19 27 31 21 42 5', 3: 'M6 21C11 35 25 41 32 29 36 23 39 18 42 13', 4: 'M6 5C17 8 31 19 42 35' };
export const contour = (tone, cls = '') => `<svg class="contour t${tone} ${cls}" viewBox="0 0 48 40" aria-hidden="true">${tone === 5 ? '<circle cx="24" cy="22" r="4"/>' : `<path d="${LINES[tone]}"/>`}</svg>`;
export const TONE = { 1: 'high and flat', 2: 'rising', 3: 'low dip', 4: 'falling', 5: 'light' };

export function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('on');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 3200);
}

// ---------- layers: anything that opens on top, closed by the phone's own back gesture ----------
const layers = [];
const settle = () => {
  $('#app').inert = layers.length > 0;
  layers.forEach((l, i) => { l.node.inert = i < layers.length - 1; });
  document.documentElement.classList.toggle('covered', layers.length > 0);
};
export function open(node, { onClose, guard } = {}) {
  const layer = { node, onClose, guard, from: document.activeElement, force: false };
  layers.push(layer); document.body.append(node); history.pushState({ layer: layers.length }, ''); settle();
  node.tabIndex = -1; node.focus({ preventScroll: true });
  layer.close = (then) => { if (!layers.includes(layer)) { then?.(); return; } layer.force = true; layer.then = then; history.back(); };
  return layer;
}
addEventListener('popstate', () => {
  const l = layers[layers.length - 1];
  if (!l) return;
  if (!l.force && l.guard?.()) { history.pushState({ layer: layers.length }, ''); return; }
  layers.pop(); settle();
  l.node.classList.add('leaving');
  setTimeout(() => l.node.remove(), matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 180);
  l.onClose?.(); l.from?.focus?.({ preventScroll: true }); l.then?.();
});
addEventListener('keydown', (e) => { if (e.key === 'Escape' && layers.length) history.back(); });

export function sheet(html, { label, onClose } = {}) {
  const node = el(`<div class="scrim"><section class="sheet" role="dialog" aria-modal="true" aria-label="${esc(label || '')}"><button class="round sheet-x" aria-label="Close">${icon('close')}</button><div class="sheet-in">${html}</div></section></div>`);
  const layer = open(node, { onClose });
  node.addEventListener('click', (e) => { if (e.target === node || e.target.closest('.sheet-x')) layer.close(); });
  layer.body = $('.sheet-in', node);
  return layer;
}
export function ask({ title, body, yes, no = 'Cancel', danger = false }) {
  return new Promise((done) => {
    let said = false;
    const s = sheet(`<h2>${title}</h2><p class="soft">${body}</p><div class="stack"><button class="btn ${danger ? 'danger' : ''}" data-yes>${yes}</button><button class="btn quiet" data-no>${no}</button></div>`, { label: title, onClose: () => done(said) });
    $('[data-yes]', s.node).onclick = () => { said = true; s.close(); };
    $('[data-no]', s.node).onclick = () => s.close();
  });
}
export const gloss = (zh) => lookup(zh);
