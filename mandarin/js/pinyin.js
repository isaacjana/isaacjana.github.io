// Small helpers for pinyin: finding tones, dropping them, and the spoken changes of 不 and 一.
const MARKS = { ā: 'a1', á: 'a2', ǎ: 'a3', à: 'a4', ē: 'e1', é: 'e2', ě: 'e3', è: 'e4', ī: 'i1', í: 'i2', ǐ: 'i3', ì: 'i4', ō: 'o1', ó: 'o2', ǒ: 'o3', ò: 'o4', ū: 'u1', ú: 'u2', ǔ: 'u3', ù: 'u4', ǖ: 'ü1', ǘ: 'ü2', ǚ: 'ü3', ǜ: 'ü4' };
const BACK = Object.fromEntries(Object.entries(MARKS).map(([k, v]) => [v, k]));

// 1 to 4, or 5 for the light (neutral) tone
export const toneOf = (syl) => { for (const c of syl) if (MARKS[c]) return +MARKS[c][1]; return 5; };
export const strip = (s) => [...s].map((c) => (MARKS[c] ? MARKS[c][0] : c)).join('');
export const syllables = (py) => py.split(' ').filter(Boolean);
export const tones = (py) => syllables(py).map(toneOf);

// Puts a tone mark on a plain syllable, following the usual rule: a or e first, the o of ou, else the last vowel.
export function mark(plain, tone) {
  if (tone < 1 || tone > 4) return plain;
  const v = [...plain];
  let i = v.findIndex((c) => c === 'a' || c === 'e');
  if (i < 0) i = plain.indexOf('ou');
  if (i < 0) for (let k = v.length - 1; k >= 0; k--) if ('iouü'.includes(v[k])) { i = k; break; }
  if (i >= 0) v[i] = BACK[v[i] + tone];
  return v.join('');
}

// What someone might type when searching: no tones, no spaces, v for ü
export const loose = (s) => strip(s.toLowerCase()).replace(/ü/g, 'u').replace(/v/g, 'u').replace(/[\s'’\d]/g, '');

const NUMBERS = new Set('零一二三四五六七八九十'), COUNTERS = new Set(['个', '只', '口', '块', '件', '杯', '张', '本', '次', '公斤', '年', '天', '些', '家', '百', '千']);

// Pinyin for each word of a sentence as it is really said: 不 and 一 change before other tones.
export function spoken(words) {
  return words.map((w, i) => {
    const next = words[i + 1], before = words[i - 1];
    const t = next && !w.stop ? toneOf(syllables(next.py)[0] || '') : 0;
    if (w.zh === '不' && t === 4) return 'bú';
    if (w.zh === '一' && t && COUNTERS.has(next.zh) && !(before && NUMBERS.has(before.zh))) return t === 4 ? 'yí' : 'yì';
    return w.py;
  });
}
