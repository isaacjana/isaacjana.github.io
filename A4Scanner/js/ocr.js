// Text recognition with Tesseract. The library and the language file are fetched once, on first use; the scan itself never leaves the browser.
const BASE = 'https://cdn.jsdelivr.net/npm/';
export const LANGS = [
  ['eng', 'English'], ['msa', 'Malay'], ['ind', 'Indonesian'], ['fil', 'Filipino'], ['chi_sim', 'Chinese (simplified)'], ['chi_tra', 'Chinese (traditional)'], ['tam', 'Tamil'], ['hin', 'Hindi'],
  ['ara', 'Arabic'], ['jpn', 'Japanese'], ['kor', 'Korean'], ['tha', 'Thai'], ['vie', 'Vietnamese'], ['spa', 'Spanish'], ['fra', 'French'], ['deu', 'German'], ['ita', 'Italian'], ['por', 'Portuguese'], ['nld', 'Dutch']
];
let worker = null, lang = '';

async function ready(l) {
  if (worker && lang === l) return worker;
  if (worker) { await worker.terminate(); worker = null; }
  const T = (await import(BASE + 'tesseract.js@7.0.0/dist/tesseract.esm.min.js')).default;
  worker = await T.createWorker(l === 'eng' ? 'eng' : [l, 'eng'], 1, { workerPath: BASE + 'tesseract.js@7.0.0/dist/worker.min.js', corePath: BASE + 'tesseract.js-core@7.0.0', errorHandler() {} });
  lang = l;
  return worker;
}
const joined = /[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff\u0e00-\u0e7f]/;            // scripts written without spaces between words

export async function readText(blob, w, h, l) {
  const { data } = await (await ready(l)).recognize(blob, {}, { text: true, blocks: true }), words = [];
  for (const b of data.blocks || []) for (const p of b.paragraphs) for (const ln of p.lines) {
    const ws = ln.words.filter(v => v.text.trim() && v.confidence > 25);
    ws.forEach((v, i) => words.push([v.text.trim(), v.bbox.x0 / w, ln.bbox.y0 / h, v.bbox.x1 / w, ln.bbox.y1 / h, i === ws.length - 1 || (joined.test(v.text) && joined.test(ws[i + 1].text)) ? 1 : 0].map(n => typeof n === 'number' ? Math.round(n * 1e5) / 1e5 : n)));
  }
  return { lang: l, words, text: (data.text || '').replace(/\n{3,}/g, '\n\n').trim() };
}
export async function closeReader() { if (worker) { const w = worker; worker = null; await w.terminate(); } }
