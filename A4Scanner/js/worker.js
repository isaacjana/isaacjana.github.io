// Heavy lifting off the main thread. The app runs two of these: one follows the live camera, one processes photos.
import * as V from './vision.js';

let prior = null, src = null;
const pack = d => ({ pts: d.pts, aspect: d.aspect, score: d.score, edge: d.edge });

const ops = {
  // one small camera frame -> where is the page, and what is on it
  live({ img, mode, reset }) {
    if (reset) prior = null;
    const d = V.trackPage(img, { mode, prior }); let light = 0;
    for (let i = 1; i < img.data.length; i += 404) light += img.data[i];
    light /= Math.ceil(img.data.length / 404);
    prior = d ? d.pts : null;
    return { light, det: d && { ...pack(d), on: !!d.on, area: V.polyArea(d.pts) / (img.width * img.height), sig: V.signature(d) } };
  },
  load({ key, img }) { src = { key, img }; return true; },
  has: ({ key }) => !!src && src.key === key,
  drop() { src = null; return true; },
  // exact corners of the page in the loaded photo. hint: the outline the live camera was already holding on to
  detect({ mode, hint }) {
    const { img } = src, w = img.width, h = img.height, full = [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: h }, { x: 0, y: h }]; let best = null;
    for (const long of [320, 520]) {
      const k = Math.min(1, long / Math.max(w, h)), small = V.warp(img, full, Math.round(w * k), Math.round(h * k)), prior = hint && hint.map(p => ({ x: p.x * small.width / w, y: p.y * small.height / h })), d = V.findPage(small, { mode, prior });
      if (hint && (!d || d.pts.some((p, i) => V.dist(p, prior[i]) > Math.max(small.width, small.height) * 0.05))) { best = { score: 1, pts: hint }; continue; }
      if (d && (!best || d.score > best.score * 1.1)) best = { ...pack(d), pts: d.pts.map(p => ({ x: p.x * w / small.width, y: p.y * h / small.height })) };
      if (best && best.score > 0.7) break;
    }
    if (!best) return null;
    const long = Math.min(1800, Math.max(w, h)), k = long / Math.max(w, h), mid = k < 1 ? V.warp(img, full, Math.round(w * k), Math.round(h * k)) : img, kx = mid.width / w, ky = mid.height / h;
    const q = V.refineQuad(V.luma(mid), mid.width, mid.height, best.pts.map(p => ({ x: p.x * kx, y: p.y * ky }))).map(p => ({ x: p.x / kx, y: p.y / ky }));
    const aspect = V.trueAspect(q, w, h);
    return { corners: q, aspect, shape: V.guessShape(aspect, mode), score: best.score };
  },
  aspect: ({ corners }) => V.trueAspect(corners, src.img.width, src.img.height),
  render: ({ opts }) => V.renderPage(src.img, opts),
  // small samples of every look, for the picker
  looks: ({ opts, looks }) => looks.map(look => V.renderPage(src.img, { ...opts, look, maxLong: 420 }))
};

self.onmessage = e => {
  const { id, op, args } = e.data;
  try {
    const out = ops[op](args || {}), move = [];
    for (const v of Array.isArray(out) ? out : [out]) if (v && v.data && v.data.buffer) move.push(v.data.buffer);
    self.postMessage({ id, out }, move);
  } catch (err) { self.postMessage({ id, err: String(err && err.message || err) }); }
};
