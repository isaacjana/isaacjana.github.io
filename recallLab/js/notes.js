// Turning pasted notes into lines, words and cards. Pure functions only.

const BULLET = /^(?:([-*•·▪◦‣–])|(\d{1,2}[.)])|([a-z][.)]))\s+/;
const NOT_TERMS = /^(notes?|n\.?b\.?|examples?|e\.?g\.?|i\.?e\.?|tips?|hint|warning|important|remember|recall|sources?|fig(ure)?\.?|table|week|lecture|lec|chapter|ch\.?|section|unit|part|slides?|pages?|step|references?|readings?|see|see also|aims?|objectives?|learning (objectives|outcomes)|date|time|lecturer|professor|module|course|url|https?|doi|q|a|question|answer|summary|conclusion|introduction)[\s\d.]*$/i;
const ABBREV = /(?:^|[\s(])(?:e\.g|i\.e|et al|etc|vs|cf|dr|mr|mrs|ms|prof|fig|eq|approx|no|vol|pp|p|ca|st|[A-Z])\.$/i;
const LEANS_BACK = /^(it|its|this|these|those|they|their|them|such|he|she|his|her|however|therefore|thus|hence|instead|otherwise)\b/i;
const squash = s => s.replace(/\s+/g, ' ').trim();

// Splits a paragraph into sentences. A sentence that only makes sense after the one before ("It then…") stays with it.
export function sentences(text) {
  const out = [];
  let start = 0;
  const cut = /[.!?]["'”’)\]]*\s+(?=["'“‘([]*[\p{Lu}\p{N}])/gu;
  for (let m; (m = cut.exec(text));) {
    const piece = text.slice(start, m.index + 1);
    if (m[0][0] === '.' && ABBREV.test(piece)) continue;
    if (LEANS_BACK.test(text.slice(cut.lastIndex))) continue;
    out.push(text.slice(start, cut.lastIndex).trim());
    start = cut.lastIndex;
  }
  const last = text.slice(start).trim();
  if (last) out.push(last);
  return out;
}

export function splitTerm(text) {
  const m = /^([^:.!?]{2,60}?)(?::\s+|\s+[–—-]\s+)(\S.*)$/s.exec(text);
  if (!m) return null;
  const term = m[1].trim(), def = m[2].trim();
  if (/\d$/.test(term) && /^\d/.test(def)) return null; // a range such as "5 - 10 mg"
  if (!/\p{L}/u.test(term) || NOT_TERMS.test(term) || term.split(/\s+/).length > 7 || def.length < 8 || !/\s/.test(def)) return null;
  return { front: term, back: def };
}

// Returns blocks: { kind: 'h' | 'li' | 'p', marker, text, ctx, parts: [sentence], pair: { front, back, src } | null }
export function parseNotes(raw) {
  const lines = String(raw || '').replace(/\r\n?/g, '\n').split('\n').map(squash);
  const blocks = [];
  let ctx = '', open = null;
  const push = b => { blocks.push(b); open = b.kind === 'h' ? null : b; };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line) { open = null; continue; }
    const hash = /^#{1,6}\s+(.+)$/.exec(line);
    const bullet = BULLET.exec(line);
    // a line broken by copy and paste carries on the one above
    if (open && !hash && !bullet && /^[\p{Ll}(]/u.test(line) && !/[.!?:]$/.test(open.text)) {
      open.text = /\p{Ll}-$/u.test(open.text) ? open.text.slice(0, -1) + line : open.text + ' ' + line;
      continue;
    }
    const after = lines.slice(i + 1).find(Boolean);
    const words = line.split(' ').length;
    const isTitle = !bullet && line.length <= 60 && words <= 8 && after && !/^\p{Ll}/u.test(after) &&
      (/:$/.test(line) || (!lines[i - 1] && /^[\p{Lu}\p{N}]/u.test(line) && !/[.!?,;]$/.test(line) && !splitTerm(line) && !/^[QA][:.]/.test(line)));
    if (hash || isTitle) {
      const text = (hash ? hash[1] : line).replace(/:$/, '').trim();
      ctx = text;
      push({ kind: 'h', text });
    } else if (bullet) push({ kind: 'li', marker: bullet[1] ? '•' : bullet[2] || bullet[3], text: line.slice(bullet[0].length), ctx });
    else push({ kind: 'p', text: line, ctx });
  }
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    b.pair = null;
    if (b.kind === 'h') { b.parts = []; continue; }
    b.parts = sentences(b.text);
    const q = /^Q\s*[:.]\s*(.+)$/is.exec(b.text), a = blocks[i + 1] && /^A(?:ns(?:wer)?)?\s*[:.]\s*(.+)$/is.exec(blocks[i + 1].text);
    const pair = q && a && blocks[i + 1].kind !== 'h' ? { front: q[1].trim(), back: a[1].trim() } : splitTerm(b.text);
    if (pair) b.pair = { ...pair, src: b.text };
  }
  return blocks;
}

/* ---------- words ---------- */
let segmenter;
// The parts of a sentence that can be hidden: words without their surrounding punctuation.
export function wordsOf(text) {
  const out = [];
  for (const m of text.matchAll(/\S+/g)) {
    let s = m.index, e = s + m[0].length;
    if (/[\u3040-\u30ff\u3400-\u9fff]/.test(m[0]) && typeof Intl !== 'undefined' && Intl.Segmenter) {
      segmenter ||= new Intl.Segmenter(undefined, { granularity: 'word' });
      for (const seg of segmenter.segment(m[0])) if (seg.isWordLike) out.push({ s: s + seg.index, e: s + seg.index + seg.segment.length });
      continue;
    }
    while (s < e && /["'“”‘’([{<]/.test(text[s])) s++;
    while (e > s && /["'“”‘’)\]}>.,;:!?…]/.test(text[e - 1])) {
      if (text[e - 1] === ')' && text.slice(s, e - 1).includes('(')) break;
      e--;
    }
    if (/[\p{L}\p{N}]/u.test(text.slice(s, e))) out.push({ s, e });
  }
  return out;
}

// Tapping a word in a sentence. blanks: [{ id, s, e }]. Says what to do: remove one, stretch one (perhaps swallowing its neighbour) or add one.
export function tapWord(text, blanks, word) {
  const hit = blanks.find(b => word.s < b.e && word.e > b.s);
  if (hit) return { remove: hit.id };
  const touching = (from, to) => /^[\s\-–/]*$/.test(text.slice(from, to));
  const before = blanks.find(b => b.e <= word.s && touching(b.e, word.s));
  const after = blanks.find(b => b.s >= word.e && touching(word.e, b.s));
  if (before) return { stretch: before.id, s: before.s, e: after ? after.e : word.e, remove: after ? after.id : null };
  if (after) return { stretch: after.id, s: word.s, e: after.e, remove: null };
  return { add: { s: word.s, e: word.e } };
}

/* ---------- keeping cards in step with edited notes ---------- */
const bag = s => new Set(s.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []);
function alike(a, b) { const x = bag(a), y = bag(b); let n = 0; for (const w of x) if (y.has(w)) n++; return n / (x.size + y.size - n || 1); }
function findWord(text, answer, near) {
  let best = -1;
  for (let i = text.indexOf(answer); i >= 0; i = text.indexOf(answer, i + 1)) {
    if (/[\p{L}\p{N}]/u.test(text[i - 1] || ' ') || /[\p{L}\p{N}]/u.test(text[i + answer.length] || ' ')) continue;
    if (best < 0 || Math.abs(i - near) < Math.abs(best - near)) best = i;
  }
  return best;
}

// Works out what a new version of the notes means for the topic's cards. Reworded lines keep their cards and progress.
// Returns { update: [card], add: [{ front, back, src, ctx }], lost: [card] }; the cards passed in are not changed.
export function syncCards(oldNotes, newNotes, cards, skip = []) {
  const scan = notes => {
    const parts = new Map(), pairs = new Map();
    for (const b of parseNotes(notes)) { for (const p of b.parts) parts.set(p, b.ctx); if (b.pair) pairs.set(b.pair.src, { ...b.pair, ctx: b.ctx }); }
    return { parts, pairs };
  };
  const was = scan(oldNotes), now = scan(newNotes);
  const update = [], lost = [], add = [], taken = new Set();
  for (const c of cards) {
    if (!c.src) continue;
    const place = c.type === 'blank' ? now.parts.get(c.src) : now.pairs.get(c.src)?.ctx;
    if (place !== undefined) { if (c.type === 'qa') taken.add(c.src); if (place !== c.ctx) update.push({ ...c, ctx: place }); continue; }
    let best = null, top = 0.45;
    if (c.type === 'blank') {
      const answer = c.text.slice(c.s, c.e);
      for (const [text, ctx] of now.parts) {
        if (was.parts.has(text)) continue;
        const at = findWord(text, answer, c.s), score = alike(text, c.src);
        if (at >= 0 && score > top) { top = score; best = { ...c, text, src: text, ctx, s: at, e: at + answer.length }; }
      }
    } else {
      for (const [src, p] of now.pairs) {
        if (was.pairs.has(src) || taken.has(src)) continue;
        const score = alike(src, c.src) + (p.front === c.front ? 0.5 : 0);
        if (score > top) { top = score; best = { ...c, front: p.front, back: p.back, src, ctx: p.ctx }; }
      }
      if (best) taken.add(best.src);
    }
    best ? update.push(best) : lost.push(c);
  }
  for (const [src, p] of now.pairs) if (!taken.has(src) && !skip.includes(src)) add.push(p);
  return { update, add, lost };
}
