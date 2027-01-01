// Checks the course and the files behind it. Run `node tools/check.mjs` after changing js/course-text.js or adding a file.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { brotliDecompressSync } from 'node:zlib';
import { units, lessons, words, helpers, readings, sentences, problems, chars, isHanzi } from '../js/course.js';
import { syllables, toneOf } from '../js/pinyin.js';

const root = new URL('../', import.meta.url), read = (f) => readFileSync(new URL(f, root), 'utf8');
const bad = [...problems];
const need = (ok, text) => { if (!ok) bad.push(text); };

// Words must be taught, or listed as helpers, before a sentence uses them.
const known = new Set(helpers.keys());
const check = (s, where) => { need(s.en, `${where}: no translation for ${s.zh}`); for (const t of s.tokens) need(known.has(t.zh), `${where}: ${t.zh} is used before it is taught, in ${s.zh}`); };
for (const l of lessons) {
  const at = `Unit ${l.unit.n}, ${l.title}`;
  l.words.forEach((w) => known.add(w.zh));
  l.sentences.forEach((s) => check(s, at));
  need(l.words.some((w) => w.zh.includes(l.key)), `${at}: the key character ${l.key} is not in its words`);
  need(l.words.length >= 4 && l.words.length <= 7, `${at}: ${l.words.length} words, aim for 4 to 7`);
  need(l.sentences.length >= 3, `${at}: needs at least 3 sentences`);
  l.notes.forEach((n) => need(n.body, `${at}: the note “${n.title}” has no text`));
  if (l === l.unit.lessons.at(-1)) {
    const r = l.unit.reading, name = `Unit ${l.unit.n} reading`;
    need(r && r.lines.length, `${name}: missing`);
    r?.lines.forEach((s) => check(s, name));
    need(r?.questions.length >= 2 && r.questions.every((q) => q.right && q.wrong.length >= 2), `${name}: needs 2 questions, each with a right answer and 2 wrong ones`);
  }
}

// One pinyin syllable for each character, apart from a closing 儿 as in 哪儿 nǎr.
for (const w of [...words.values(), ...helpers.values()]) {
  const s = syllables(w.py), n = chars(w.zh).length;
  need(w.en, `${w.zh}: no meaning`);
  need(s.length === n || (w.zh.endsWith('儿') && s.length === n - 1), `${w.zh}: ${n} characters but pinyin “${w.py}”`);
  need(s.every((x) => toneOf(x) >= 1 && toneOf(x) <= 5), `${w.zh}: no tone in “${w.py}”`);
}

// Strokes for everything that can be written, and a font that holds everything that can be shown.
const strokes = JSON.parse(read('data/strokes.json')).chars;
const taught = new Set([...words.keys(), ...helpers.keys(), ...units.map((u) => u.zh), '优良中'].flatMap(chars));
const bare = [...taught].filter((c) => !strokes[c]);
need(!bare.length, `No strokes for ${bare.join('')}. Run tools/build.py.`);
const font = fontChars(readFileSync(new URL('fonts/wenkai.woff2', root)));
const shown = new Set(readdirSync(new URL('js/', root)).filter((f) => f !== 'syllables.js').flatMap((f) => [...read('js/' + f)].filter((c) => isHanzi(c) || '，。？！、：；'.includes(c))));
const lost = [...shown].filter((c) => !font.has(c.codePointAt(0)));
need(!lost.length, `Not in the font: ${lost.join('')}. Run tools/build.py.`);

// Everything the app loads must be saved for offline use.
const saved = [...read('sw.js').match(/ASSETS = \[([^]*?)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
saved.forEach((f) => need(existsSync(new URL(f, root)), `sw.js lists ${f}, which does not exist`));
const files = new Set(['data/strokes.json', ...[...read('index.html').matchAll(/(?:href|src)="([^"]+)"/g)].map((m) => m[1]).filter((f) => f !== 'assets/icon-192.png')]);
for (const f of files) { // a Set also visits what is added along the way
  if (f.startsWith('js/')) for (const [, name] of read(f).matchAll(/^import[^]*?'\.\/([\w-]+\.js)'/gm)) files.add('js/' + name);
  if (f.endsWith('.css')) for (const [, name] of read(f).matchAll(/url\(\.\.\/([^)]+)\)/g)) files.add(name);
}
files.forEach((f) => need(saved.includes(f), `${f} is missing from ASSETS in sw.js, so it will not work offline`));

console.log(`${units.length} units, ${lessons.length} lessons, ${words.size} words, ${sentences.length} sentences, ${readings.length} readings, ${taught.size} characters to write`);
if (bad.length) { console.log(bad.map((b) => '- ' + b).join('\n')); process.exitCode = 1; } else console.log('All good.');

// The characters in a WOFF2 font, read from its cmap table.
function fontChars(b) {
  let p = 48, at = 0, cmap;
  const num = () => { let n = 0, c; do { c = b[p++]; n = n * 128 + (c & 127); } while (c & 128); return n; };
  for (let i = b.readUInt16BE(12); i; i--) {
    const flags = b[p++], id = flags & 63; let tag = id;
    if (id === 63) { tag = b.toString('latin1', p, p + 4); p += 4; }
    let size = num();
    // Tables 10 and 11 (glyf and loca) are transformed unless marked otherwise.
    if ((id === 10 || id === 11) ? flags >> 6 !== 3 : flags >> 6) size = num();
    if (tag === 0 || tag === 'cmap') cmap = [at, size];
    at += size;
  }
  const t = brotliDecompressSync(b.subarray(p, p + b.readUInt32BE(20))).subarray(cmap[0], cmap[0] + cmap[1]), out = new Set();
  for (let i = 0; i < t.readUInt16BE(2); i++) {
    const o = t.readUInt32BE(8 + i * 8), kind = t.readUInt16BE(o);
    if (kind === 12) for (let g = 0; g < t.readUInt32BE(o + 12); g++) { const q = o + 16 + g * 12; for (let c = t.readUInt32BE(q); c <= t.readUInt32BE(q + 4); c++) out.add(c); }
    if (kind === 4) { const n = t.readUInt16BE(o + 6); for (let g = 0; g < n; g += 2) for (let c = t.readUInt16BE(o + 16 + n + g); c <= t.readUInt16BE(o + 14 + g) && c < 65535; c++) out.add(c); }
  }
  return out;
}
