// Everything that turns a photo into a finished page: decoding, the worker calls, thumbnails and export images.
import { packBits, canDeflate } from './output.js';

class Rpc {
  constructor() { this.n = 0; this.wait = new Map(); }
  start() {
    this.w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    this.w.onmessage = e => { const p = this.wait.get(e.data.id); if (!p) return; this.wait.delete(e.data.id); e.data.err ? p[1](new Error(e.data.err)) : p[0](e.data.out); };
    this.w.onerror = e => { for (const p of this.wait.values()) p[1](new Error(e.message || 'worker')); this.wait.clear(); this.w.terminate(); this.w = null; };
  }
  call(op, args, move) {
    if (!this.w) this.start();
    return new Promise((ok, no) => { const id = ++this.n; this.wait.set(id, [ok, no]); this.w.postMessage({ id, op, args }, move || []); });
  }
}
export const live = new Rpc();                      // follows the camera
const heavy = new Rpc();                            // processes photos, one job at a time
let chain = Promise.resolve();
const serial = fn => { const p = chain.then(fn); chain = p.catch(() => {}); return p; };

export const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
export const free = c => { c.width = c.height = 0; };                                  // Safari holds on to canvas memory otherwise
const blobOf = (c, type, q) => new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('encode')), type, q));
const bitsOf = c => { const d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height); return { data: d.data, width: d.width, height: d.height }; };

async function bitmap(blob) {
  try { return await createImageBitmap(blob, { imageOrientation: 'from-image' }); } catch (e) {
    const url = URL.createObjectURL(blob), im = new Image();                              // formats only <img> can open, such as HEIC in Safari
    try { im.src = url; await im.decode(); return im; } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
  }
}
export async function decode(blob, max = 4000) {
  const b = await bitmap(blob), w = b.naturalWidth || b.width, h = b.naturalHeight || b.height, k = Math.min(1, max / Math.max(w, h)), c = canvas(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k)));
  const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(b, 0, 0, c.width, c.height); b.close && b.close();
  return c;
}

let idle = 0;
// Runs fn with the page's photo loaded in the worker.
function withPhoto(page, fn, ready) {
  return serial(async () => {
    clearTimeout(idle);
    if (!(await heavy.call('has', { key: page.id }))) {
      const c = ready || await decode(page.src), img = bitsOf(c); if (!ready) free(c);
      await heavy.call('load', { key: page.id, img }, [img.data.buffer]);
    }
    try { return await fn(); } finally { idle = setTimeout(() => serial(() => heavy.call('drop')).catch(() => {}), 20000); }
  });
}
const toCanvas = img => { const c = canvas(img.width, img.height); c.getContext('2d').putImageData(new ImageData(img.data, img.width, img.height), 0, 0); return c; };
const recipe = p => ({ corners: p.corners.map(({ x, y }) => ({ x, y })), shape: p.shape, look: p.look, tone: p.tone, id: p.mode === 'id' });

async function finish(page) {
  const img = await heavy.call('render', { opts: recipe(page) }), c = toCanvas(img), k = Math.min(1, 360 / Math.max(c.width, c.height)), t = canvas(Math.round(c.width * k), Math.round(c.height * k));
  const x = t.getContext('2d'); x.imageSmoothingQuality = 'high'; x.fillStyle = '#fff'; x.fillRect(0, 0, t.width, t.height); roundCard(x, page, t.width, t.height); x.drawImage(c, 0, 0, t.width, t.height);
  const [out, thumb] = await Promise.all([page.look === 'bw' ? blobOf(c, 'image/png') : blobOf(c, 'image/jpeg', 0.92), blobOf(t, 'image/jpeg', 0.8)]);
  Object.assign(page, { out, thumb, w: c.width, h: c.height, ocr: null, rev: (page.rev || 0) + 1 }); free(c); free(t);
  return page;
}
// ID cards have rounded corners; clip so the table behind them does not show
export function roundCard(x, page, w, h) { if (page.shape === 'card' && x.roundRect) { x.beginPath(); x.roundRect(0, 0, w, h, Math.max(w, h) * 0.0372); x.clip(); } }
const wholePhoto = p => [{ x: 0, y: 0 }, { x: p.sw, y: 0 }, { x: p.sw, y: p.sh }, { x: 0, y: p.sh }];

// First pass over a fresh photo. Resolves true when the page's edges were found.
export function process(page, photo, mode, hint) {
  return withPhoto(page, async () => {
    page.src = await blobOf(photo, 'image/jpeg', 0.93); free(photo);
    const d = await heavy.call('detect', { mode, hint });
    page.corners = d ? d.corners : wholePhoto(page); page.shape = d ? d.shape : 'free';
    await finish(page); return !!d;
  }, photo);
}
export const rerender = page => withPhoto(page, () => finish(page));
export const preview = (page, maxLong) => withPhoto(page, async () => toCanvas(await heavy.call('render', { opts: { ...recipe(page), maxLong } })));
export const lookSamples = (page, looks) => withPhoto(page, async () => (await heavy.call('looks', { opts: recipe(page), looks })).map(toCanvas));
export const findCorners = (page, mode) => withPhoto(page, () => heavy.call('detect', { mode }));
export const aspectOf = (page, corners) => withPhoto(page, () => heavy.call('aspect', { corners }));

/* ---------- export ---------- */
// Prints a note diagonally across a scan, repeated, light enough to read through.
export function stamp(x, w, h, text) {
  if (!text) return;
  const wide = Math.max(w, h) / Math.min(w, h), card = wide > 1.5 && wide < 1.7, size = Math.max(w, h) * (card ? 0.05 : 0.03), R = Math.hypot(w, h) / 2;
  x.save(); x.beginPath(); x.rect(0, 0, w, h); x.clip(); x.translate(w / 2, h / 2); x.rotate(-0.42);
  x.font = `600 ${size}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.lineWidth = size * 0.14;
  x.strokeStyle = 'rgba(255,255,255,.35)'; x.fillStyle = card ? 'rgba(28,44,92,.40)' : 'rgba(28,44,92,.30)';
  const step = x.measureText(text).width + size * (card ? 2.4 : 5), gap = size * (card ? 3.6 : 6.5); let row = 0;
  for (let y = 0; y <= R + gap; y += gap, row++) for (const s of y ? [-1, 1] : [1]) for (let k = -Math.ceil(R / step) - 1; k <= Math.ceil(R / step) + 1; k++) {
    const px = k * step - (row % 2 ? 0 : step / 2) , py = y * s; x.strokeText(text, px, py); x.fillText(text, px, py);
  }
  x.restore();
}
const SIZES = { small: { page: 1500, card: 900, q: 0.55 }, standard: { page: 2339, card: 1400, q: 0.76 }, best: { page: Infinity, card: Infinity, q: 0.92 } };
const cache = new WeakMap();
// {bytes, w, h, bits} ready to go into the PDF
export function pdfImage(page, size, note) {
  const key = [page.rev, size, note].join('|'), had = cache.get(page); if (had && had.key === key) return had.value;
  const value = (async () => {
    const S = SIZES[size], max = page.shape === 'card' ? S.card : S.page, long = Math.max(page.w, page.h);
    if (page.look === 'bw' && !note && canDeflate) {
      const c = await decode(page.out, Infinity), d = bitsOf(c), bytes = await packBits(d.data, d.width, d.height); free(c);
      return { bytes, w: d.width, h: d.height, bits: 1 };
    }
    if (!note && page.look !== 'bw' && size === 'best') return { bytes: new Uint8Array(await page.out.arrayBuffer()), w: page.w, h: page.h, bits: 8 };
    const c = await decode(page.out, Math.min(max, long)); stamp(c.getContext('2d'), c.width, c.height, note);
    const bytes = new Uint8Array(await (await blobOf(c, 'image/jpeg', S.q)).arrayBuffer()), out = { bytes, w: c.width, h: c.height, bits: 8 }; free(c); return out;
  })();
  value.catch(() => cache.delete(page)); cache.set(page, { key, value }); return value;
}
// one scan as a JPEG
export async function pageJpeg(page, note) {
  if (!note && page.look !== 'bw' && page.shape !== 'card') return page.out;
  const c = await decode(page.out, Infinity), x = c.getContext('2d'); stamp(x, c.width, c.height, note);
  if (page.shape === 'card') { const r = Math.max(c.width, c.height) * 0.0372; x.globalCompositeOperation = 'destination-in'; x.beginPath(); x.roundRect(0, 0, c.width, c.height, r); x.fill(); x.globalCompositeOperation = 'destination-over'; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); }
  const b = await blobOf(c, 'image/jpeg', 0.9); free(c); return b;
}
