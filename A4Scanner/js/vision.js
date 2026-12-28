// Image maths for the scanner. No DOM access in here: it runs inside worker.js.
// Images are plain {data: Uint8ClampedArray RGBA, width, height}. Quads are [TL, TR, BR, BL] of {x, y}.

/* ---------- geometry ---------- */
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const mod = (a, n) => ((a % n) + n) % n;

// maps the unit square (u, v) onto quad c
export function homography(c) {
  const [p0, p1, p2, p3] = c;
  const dx1 = p1.x - p2.x, dx2 = p3.x - p2.x, dx3 = p0.x - p1.x + p2.x - p3.x;
  const dy1 = p1.y - p2.y, dy2 = p3.y - p2.y, dy3 = p0.y - p1.y + p2.y - p3.y;
  const den = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / den, h = (dx1 * dy3 - dx3 * dy1) / den;
  return [p1.x - p0.x + g * p1.x, p3.x - p0.x + h * p3.x, p0.x,
          p1.y - p0.y + g * p1.y, p3.y - p0.y + h * p3.y, p0.y, g, h];
}
export const project = (H, u, v) => { const z = H[6] * u + H[7] * v + 1; return { x: (H[0] * u + H[1] * v + H[2]) / z, y: (H[3] * u + H[4] * v + H[5]) / z }; };
export function polyArea(p) { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i].x * q.y - q.x * p[i].y; } return Math.abs(a) / 2; }
export function isConvex(c) {
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const a = c[i], b = c[(i + 1) % 4], d = c[(i + 2) % 4];
    const z = (b.x - a.x) * (d.y - b.y) - (b.y - a.y) * (d.x - b.x);
    if (Math.abs(z) < 1e-6 || (sign && Math.sign(z) !== sign)) return false;
    sign = Math.sign(z);
  }
  return true;
}
const inside = (q, p) => q.every((a, i) => { const b = q[(i + 1) % 4]; return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) >= 0; });      // q clockwise
// clockwise from the corner that is the top-left one as the camera sees it: the side facing up becomes the top
export function orderCorners(pts) {
  const cx = pts.reduce((s, p) => s + p.x, 0) / 4, cy = pts.reduce((s, p) => s + p.y, 0) / 4;
  const s = pts.slice().sort((a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx));
  let k = 0, best = -Infinity;
  for (let i = 0; i < 4; i++) {
    const a = s[i], b = s[(i + 1) % 4], up = (b.x - a.x) / (dist(a, b) || 1);
    if (up > best) { best = up; k = i; }
  }
  return [s[k], s[(k + 1) % 4], s[(k + 2) % 4], s[(k + 3) % 4]];
}
// Real width / height of a flat rectangle seen in perspective. Uses the camera geometry (principal point in the
// middle of the photo, typical phone focal length unless the photo itself pins it down).
export function trueAspect(c, sw, sh) {
  const L = Math.max(sw, sh), m = [c[0], c[1], c[3], c[2]].map(p => [(p.x - sw / 2) / L, (p.y - sh / 2) / L, 1]);
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const [m1, m2, m3, m4] = m, c14 = cross(m1, m4);
  const k2 = dot(c14, m3) / dot(cross(m2, m4), m3), k3 = dot(c14, m2) / dot(cross(m3, m4), m2);
  const n2 = m2.map((v, i) => k2 * v - m1[i]), n3 = m3.map((v, i) => k3 * v - m1[i]);
  let f2 = 0.8 * 0.8;
  if (Math.abs(n2[2] * n3[2]) > 0.02) { const e = -(n2[0] * n3[0] + n2[1] * n3[1]) / (n2[2] * n3[2]); if (e > 0.6 * 0.6 && e < 1.3 * 1.3) f2 = e; }
  const len = n => Math.sqrt((n[0] * n[0] + n[1] * n[1]) / f2 + n[2] * n[2]);
  const r = len(n2) / len(n3);
  return isFinite(r) && r > 0 ? r : (dist(c[0], c[1]) + dist(c[3], c[2])) / (dist(c[1], c[2]) + dist(c[0], c[3]));
}

/* ---------- known sizes ---------- */
export const SHAPES = {
  a4: { name: 'A4', long: 297, short: 210 },
  letter: { name: 'Letter', long: 279.4, short: 215.9 },
  card: { name: 'Card', long: 85.6, short: 53.98 },
  passport: { name: 'Passport', long: 125, short: 88 }
};
export function guessShape(aspect, mode) {
  const r = Math.max(aspect, 1 / aspect);
  if (mode === 'id') return r > 1.47 && r < 1.72 ? 'card' : r > 1.34 && r <= 1.47 ? 'passport' : 'free';
  return r > 1.35 && r < 1.475 ? 'a4' : r > 1.24 && r <= 1.35 ? 'letter' : 'free';
}
// width / height to use for the straightened page
export function shapeAspect(shape, measured) {
  const s = SHAPES[shape]; if (!s) return measured;
  return measured >= 1 ? s.long / s.short : s.short / s.long;
}

/* ---------- finding the page ---------- */
function planes(img) {
  const { data: d, width: w, height: h } = img, n = w * h, out = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
  for (let i = 0, j = 0; i < n; i++, j += 4) { out[0][i] = d[j]; out[1][i] = d[j + 1]; out[2][i] = d[j + 2]; }
  return out;
}
export function luma(img) {
  const d = img.data, n = img.width * img.height, o = new Float32Array(n);
  for (let i = 0, j = 0; i < n; i++, j += 4) o[i] = (d[j] * 77 + d[j + 1] * 151 + d[j + 2] * 28) / 256;
  return o;
}
function blur3(p, w, h) {
  const t = new Float32Array(p.length), o = new Float32Array(p.length);
  for (let y = 0; y < h; y++) for (let x = 0, i = y * w; x < w; x++, i++) t[i] = (p[x ? i - 1 : i] + 2 * p[i] + p[x < w - 1 ? i + 1 : i]) / 4;
  for (let y = 0; y < h; y++) for (let x = 0, i = y * w; x < w; x++, i++) o[i] = (t[y ? i - w : i] + 2 * t[i] + t[y < h - 1 ? i + w : i]) / 4;
  return o;
}
// running maximum over 2r+1 pixels in three comparisons per pixel, whatever the radius (van Herk)
function maxRun(src, dst, off, step, n, r, g, h) {
  const k = 2 * r + 1;
  for (let i = 0; i < n; i++) { const v = src[off + i * step]; g[i] = i % k ? Math.max(g[i - 1], v) : v; }
  for (let i = n - 1; i >= 0; i--) { const v = src[off + i * step]; h[i] = i === n - 1 || (i + 1) % k === 0 ? v : Math.max(h[i + 1], v); }
  const last = ((n - 1) / k | 0) * k;                    // first pixel of the last block
  for (let i = 0; i < n; i++) dst[off + i * step] = i < r ? g[Math.min(n - 1, i + r)] : i + r >= n && i - r >= last ? h[i - r] : Math.max(h[i - r], g[Math.min(n - 1, i + r)]);
}
export function dilate(p, w, h, r) {
  const t = new Float32Array(p.length), o = new Float32Array(p.length), g = new Float32Array(Math.max(w, h)), k = new Float32Array(Math.max(w, h));
  for (let y = 0; y < h; y++) maxRun(p, t, y * w, 1, w, r, g, k);
  for (let x = 0; x < w; x++) maxRun(t, o, x, w, h, r, g, k);
  return o;
}
const negate = p => { for (let i = 0; i < p.length; i++) p[i] = -p[i]; return p; };
// closing wipes out print (dark strokes on bright paper) but keeps the outline of the sheet
export const closing = (p, w, h, r) => negate(dilate(negate(dilate(p, w, h, r)), w, h, r));

// strongest gradient over the given channels
function gradient(chs, w, h) {
  const n = w * h, gx = new Float32Array(n), gy = new Float32Array(n), mag = new Float32Array(n);
  for (const p of chs) for (let y = 1; y < h - 1; y++) for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) {
    const a = p[i - w - 1], b = p[i - w], c = p[i - w + 1], d = p[i - 1], e = p[i + 1], f = p[i + w - 1], g = p[i + w], k = p[i + w + 1];
    const X = (c + 2 * e + k - a - 2 * d - f) / 8, Y = (f + 2 * g + k - a - 2 * b - c) / 8, m = X * X + Y * Y;
    if (m > mag[i]) { mag[i] = m; gx[i] = X; gy[i] = Y; }
  }
  for (let i = 0; i < n; i++) mag[i] = Math.sqrt(mag[i]);
  return { gx, gy, mag };
}
function percentile(a, q, step = 7) { const s = new Float32Array(Math.ceil(a.length / step)); for (let i = 0, j = 0; i < a.length; i += step) s[j++] = a[i]; s.sort(); return s[Math.min(s.length - 1, (s.length * q) | 0)]; }

const TB = 90;                                       // Hough angle bins, 2 degrees each
const COS = new Float32Array(TB), SIN = new Float32Array(TB);
for (let i = 0; i < TB; i++) { COS[i] = Math.cos(i * Math.PI / TB); SIN[i] = Math.sin(i * Math.PI / TB); }

// straight lines through the thinned edges, strongest first: {nx, ny, r} with nx*x + ny*y = r
function findLines(g, w, h, want, floor) {
  const { gx, gy, mag } = g, D = Math.ceil(Math.hypot(w, h)), RB = D + 2, acc = new Float32Array(TB * RB), pts = [];
  const thr = Math.max(floor, percentile(mag, 0.8)), cap = thr * 2.5;
  for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
    const i = y * w + x, m = mag[i]; if (m < thr) continue;
    const ax = Math.abs(gx[i]), ay = Math.abs(gy[i]);                                 // non-maximum suppression
    const o = ax > 2.4 * ay ? 1 : ay > 2.4 * ax ? w : gx[i] * gy[i] > 0 ? w + 1 : w - 1;
    if (mag[i - o] > m || mag[i + o] >= m) continue;
    let t = Math.atan2(gy[i], gx[i]); if (t < 0) t += Math.PI; if (t >= Math.PI) t -= Math.PI;
    pts.push(x, y, t, Math.min(m, cap) / cap);
    const b = Math.round(t * TB / Math.PI);
    for (let k = -3; k <= 3; k++) {
      const tb = mod(b + k, TB), r = Math.round((x * COS[tb] + y * SIN[tb] + D) / 2);
      acc[tb * RB + r] += (Math.min(m, cap) / cap) * (1 - Math.abs(k) * 0.12);
    }
  }
  const lines = [], used = [];
  for (let c = 0; c < want * 3 && lines.length < want; c++) {
    let best = 0, bi = -1;
    for (let i = 0; i < acc.length; i++) if (acc[i] > best) { best = acc[i]; bi = i; }
    if (best < Math.min(w, h) * 0.07) break;
    const tb = (bi / RB) | 0, rb = bi % RB;
    for (let dt = -4; dt <= 4; dt++) {                                                // clear the peak and its echoes
      let t = tb + dt, r0 = rb; if (t < 0 || t >= TB) { t = mod(t, TB); r0 = Math.round((D - (rb * 2 - D)) / 2); }
      for (let dr = -3; dr <= 3; dr++) if (r0 + dr >= 0 && r0 + dr < RB) acc[t * RB + r0 + dr] = 0;
    }
    // least-squares fit through the edge pixels that voted for it
    let nx = COS[tb], ny = SIN[tb], r = rb * 2 - D;
    for (let it = 0; it < 2; it++) {
      const tol = it ? 1.6 : 3, ang = Math.atan2(ny, nx); let sw = 0, sx = 0, sy = 0, sxx = 0, sxy = 0, syy = 0;
      for (let j = 0; j < pts.length; j += 4) {
        const x = pts[j], y = pts[j + 1]; if (Math.abs(x * nx + y * ny - r) > tol) continue;
        const da = Math.abs(mod(pts[j + 2] - ang + Math.PI / 2, Math.PI) - Math.PI / 2); if (da > 0.3) continue;
        const q = pts[j + 3]; sw += q; sx += q * x; sy += q * y; sxx += q * x * x; sxy += q * x * y; syy += q * y * y;
      }
      if (sw < 4) break;
      const mx = sx / sw, my = sy / sw, a = 0.5 * Math.atan2(2 * (sxy / sw - mx * my), (sxx / sw - mx * mx) - (syy / sw - my * my));
      nx = -Math.sin(a); ny = Math.cos(a); r = mx * nx + my * ny;
    }
    if (ny < 0 || (ny === 0 && nx < 0)) { nx = -nx; ny = -ny; r = -r; }
    if (used.some(u => Math.abs(u.nx * nx + u.ny * ny) > 0.9994 && Math.abs(u.r - Math.sign(u.nx * nx + u.ny * ny) * r) < 1.5)) continue;
    const L = { nx, ny, r }; used.push(L); lines.push(L);
  }
  return lines;
}

// Running totals of how much real edge lies along a line, so any stretch of it can be scored in constant time.
function profile(L, g, chs, w, h, T0, T1) {
  const { gx, gy } = g, dx = -L.ny, dy = L.nx, px = L.nx * L.r, py = L.ny * L.r, D = Math.ceil(Math.hypot(w, h));
  const N = 2 * D + 2, sup = new Float32Array(N), pol = new Float32Array(N), str = new Float32Array(N), step = [new Float32Array(N), new Float32Array(N), new Float32Array(N)], gap = 4;
  for (let k = 0; k <= 2 * D; k++) {
    const t = k - D, x = px + dx * t, y = py + dy * t; let best = 0, sg = 0;
    if (x > 0 && y > 0 && x < w - 1 && y < h - 1) for (let o = -1.5; o <= 1.5; o += 0.75) {
      const xi = Math.round(x + L.nx * o), yi = Math.round(y + L.ny * o); if (xi < 1 || yi < 1 || xi > w - 2 || yi > h - 2) continue;
      const i = yi * w + xi, a = gx[i] * L.nx + gy[i] * L.ny, b = Math.abs(gx[i] * dx + gy[i] * dy), m = Math.abs(a) - 0.6 * b;
      if (m > best) { best = m; sg = Math.sign(a); }
    }
    const s = Math.min(1, Math.max(0, (best - T0) / (T1 - T0)));
    sup[k + 1] = sup[k] + s; pol[k + 1] = pol[k] + s * sg; str[k + 1] = str[k] + best;
    const xa = Math.round(x + L.nx * gap), ya = Math.round(y + L.ny * gap), xb = Math.round(x - L.nx * gap), yb = Math.round(y - L.ny * gap);
    const ok = xa >= 0 && ya >= 0 && xb >= 0 && yb >= 0 && xa < w && ya < h && xb < w && yb < h;
    for (let c = 0; c < 3; c++) step[c][k + 1] = step[c][k] + (ok ? chs[c][ya * w + xa] - chs[c][yb * w + xb] : 0);
  }
  L.str = str; L.step = step; L.sup = sup; L.pol = pol; L.D = D; L.dx = dx; L.dy = dy;
  return L;
}
const meet = (a, b) => { const d = a.nx * b.ny - a.ny * b.nx; return { x: (a.r * b.ny - b.r * a.ny) / d, y: (a.nx * b.r - b.nx * a.r) / d }; };

// Finds the sheet (mode 'doc') or the card (mode 'id') in a small image, about 320 px on its long side.
// Returns {pts, score, aspect, edge} in the coordinates of that image, or null. `prior` is the last quad, for steadiness.
export function detectQuad(img, { mode = 'doc', prior = null, minScore } = {}) {
  const w = img.width, h = img.height, frame = w * h, chs = planes(img).map(p => blur3(p, w, h)), lum = blur3(luma(img), w, h);
  const raw = gradient(chs, w, h), closed = gradient([closing(lum, w, h, Math.max(2, Math.round(Math.max(w, h) / 90)))], w, h);
  const noise = percentile(raw.mag, 0.5), T0 = Math.max(0.7, Math.min(2.5, noise * 0.9)), T1 = Math.max(2.6, Math.min(9, noise * 3));
  // edges of either map count as support
  const both = { gx: raw.gx, gy: raw.gy };
  const lines = [];
  for (const L of [...findLines(closed, w, h, 20, 1.1), ...findLines(raw, w, h, 22, 1.4)]) {
    if (lines.some(u => { const c = u.nx * L.nx + u.ny * L.ny; return Math.abs(c) > 0.9998 && Math.abs(u.r - Math.sign(c) * L.r) < 1; })) continue;
    lines.push(profile(L, both, chs, w, h, T0, T1));
  }
  // opposite sides: roughly parallel lines that do not cross inside the picture
  const pairs = [], minSide = Math.min(w, h) * (mode === 'id' ? 0.12 : 0.2);
  for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length; j++) {
    const a = lines[i], b = lines[j], c = Math.abs(a.nx * b.nx + a.ny * b.ny); if (c < 0.8) continue;
    if (c < 0.99999) { const p = meet(a, b); if (p.x > -w * 0.1 && p.x < w * 1.1 && p.y > -h * 0.1 && p.y < h * 1.1) continue; }
    const mx = w / 2, my = h / 2, s = Math.sign(a.nx * b.nx + a.ny * b.ny);
    if (Math.abs((a.nx * mx + a.ny * my - a.r) - s * (b.nx * mx + b.ny * my - b.r)) < minSide * 0.6) continue;
    pairs.push([a, b]);
  }
  const minArea = frame * (mode === 'id' ? 0.03 : 0.09), slack = Math.max(w, h) * 0.02;
  const over = (L, a, b) => { const n = Math.max(1, b - a); return Math.max(Math.abs(L.pol[b] - L.pol[a]) / n, Math.min(1, Math.max(0, ((L.sup[b] - L.sup[a]) / n - 0.7) / 0.25))); };
  const side = (L, p, q, cx, cy) => {                                     // how well is the edge p-q backed by the photo
    let a = (p.x - L.nx * L.r) * L.dx + (p.y - L.ny * L.r) * L.dy + L.D, b = (q.x - L.nx * L.r) * L.dx + (q.y - L.ny * L.r) * L.dy + L.D;
    if (a > b) [a, b] = [b, a];
    const len = b - a, cut = len * 0.05, at = v => Math.max(0, Math.min(2 * L.D, Math.round(v))), A = at(a + cut), B = at(b - cut), n = Math.max(1, B - A);
    const inward = Math.sign(cx * L.nx + cy * L.ny - L.r), e = Math.max(8, len * 0.14), e0 = at(a - e), e1 = at(a - 3), e2 = at(b + 3), e3 = at(b + e);
    // x: how much of the edge carries on past the corners (floor tiles, table rulings and desk edges do, paper does not)
    // st: 1 when the colour differs across the edge (a sheet on a table), 0 for a thin line with the same colour on both sides (grout, rulings)
    const jump = Math.max(...L.step.map(v => Math.abs(v[B] - v[A]))) / n, st = Math.min(1, jump / (1.1 * (L.str[B] - L.str[A]) / n + 0.5));
    return { st, s: (L.sup[B] - L.sup[A]) / n, p: inward * (L.pol[B] - L.pol[A]) / n, len, x: (over(L, e0, e1) + over(L, e2, e3)) / 2 };
  };
  let best = null; const cards = [];
  for (let i = 0; i < pairs.length; i++) for (let j = i + 1; j < pairs.length; j++) {
    const [a, b] = pairs[i], [c, d] = pairs[j]; if (a === c || a === d || b === c || b === d) continue;
    if (Math.abs(a.nx * c.nx + a.ny * c.ny) > 0.6 || Math.abs(b.nx * d.nx + b.ny * d.ny) > 0.6) continue;
    const q = [meet(a, c), meet(c, b), meet(b, d), meet(d, a)];
    if (q.some(p => p.x < -slack || p.y < -slack || p.x > w + slack || p.y > h + slack) || !isConvex(q)) continue;
    const area = polyArea(q); if (area < minArea) continue;
    const cx = (q[0].x + q[1].x + q[2].x + q[3].x) / 4, cy = (q[0].y + q[1].y + q[2].y + q[3].y) / 4;
    const S = [side(a, q[3], q[0], cx, cy), side(c, q[0], q[1], cx, cy), side(b, q[1], q[2], cx, cy), side(d, q[2], q[3], cx, cy)];
    if (S.some(v => v.len < minSide)) continue;
    let mn = 1, mean = 0, per = 0, polm = 0, ext = 0, inward = 0;
    for (const v of S) { const e = v.s * (0.45 + 0.55 * Math.min(1, Math.abs(v.p) / (v.s || 1))) * (0.55 + 0.45 * v.st); mn = Math.min(mn, e); mean += e * v.len; per += v.len; ext += v.x; polm += Math.abs(v.p); inward += v.p; }
    mean /= per;
    if (mn < 0.22) continue;
    let score = 0.6 * mean + 0.4 * mn - 0.09 * ext;
    if (score < 0.35 || ext > 2.2) continue;
    const o = orderCorners(q), asp = trueAspect(o, w, h), r = Math.max(asp, 1 / asp);
    if (mode === 'id') {
      const off = Math.log(r / 1.586), fit = Math.exp(-off * off / (2 * 0.07 * 0.07));
      if (r > 2.1) continue;
      score *= (0.62 + 0.38 * fit) * Math.pow(area / frame, 0.07) * 1.1;
    } else {
      if (r > 4.2) continue;
      const a4 = Math.exp(-Math.pow(Math.log(r / 1.4142) / 0.05, 2) / 2);
      score *= (0.93 + 0.07 * a4) * (0.86 + 0.14 * Math.max(0, inward / (polm || 1))) * Math.pow(area / frame, 0.16) * 1.12;
    }
    if (prior && Math.max(...o.map((p, k) => dist(p, prior[k]))) < Math.max(w, h) * 0.03) score *= 1.08;
    if (!best || score > best.score) best = { pts: o, score, aspect: asp, area };
    if (mode === 'id' && score > 0.5 && guessShape(asp, 'id') === 'card') cards.push({ pts: o, score, aspect: asp, area });
  }
  // a portrait or a box printed on a card can have crisper edges than the card: prefer the card around it
  if (best) for (const c of cards.sort((a, b) => b.score - a.score)) if (c.area > best.area * 1.5 && c.score > best.score * 0.93 && best.pts.every(p => inside(c.pts, p))) { best = c; break; }
  if (!best || best.score < (minScore ?? 0.5)) return null;
  const m = Math.max(2, Math.max(w, h) * 0.008);
  best.edge = best.pts.some(p => p.x < m || p.y < m || p.x > w - m || p.y > h - m);
  best.lum = lum; best.w = w; best.h = h;
  return best;
}

function half(img) {
  const { data: s, width: w } = img, W = w >> 1, H = img.height >> 1, o = new Uint8ClampedArray(W * H * 4);
  for (let y = 0, k = 0; y < H; y++) for (let x = 0; x < W; x++, k += 4) { const p = (y * w + x) * 8; for (let c = 0; c < 4; c++) o[k + c] = (s[p + c] + s[p + 4 + c] + s[p + w * 4 + c] + s[p + w * 4 + 4 + c]) / 4; }
  return { data: o, width: W, height: H };
}
// Finds what should be scanned: the sheet, or in 'id' mode the card itself, also when it lies on an A4 sheet.
// Adds `on` = the sheet's quad when the card was found on one.
export function findPage(img, opts = {}) {
  let d = detectQuad(img, opts);
  if (!d && Math.max(img.width, img.height) > 250) {                         // busy cloth or carpet: its pattern melts away at half size
    d = detectQuad(half(img), { ...opts, prior: null, minScore: 0.6 });
    if (d) { d.pts = d.pts.map(p => ({ x: p.x * 2 + 0.5, y: p.y * 2 + 0.5 })); d.lum = luma(img); d.w = img.width; d.h = img.height; }
  }
  if (opts.mode !== 'id' || (d && guessShape(d.aspect, 'id') === 'card')) return d;
  const sheet = detectQuad(img, { mode: 'doc' });
  if (!sheet || guessShape(sheet.aspect, 'doc') === 'free') return d;
  const land = sheet.aspect > 1, long = 340, short = Math.round(long / 1.4142), flat = warp(img, sheet.pts, land ? long : short, land ? short : long);
  const c = detectQuad(flat, { mode: 'id', minScore: 0.45 });
  if (!c || c.edge) return d;
  // it must have the shape of a card or passport and the right size next to an A4 sheet, or it is just a box printed on a card
  const kind = guessShape(c.aspect, 'id'), part = Math.max(dist(c.pts[0], c.pts[1]), dist(c.pts[1], c.pts[2])) / long;
  if (!(kind === 'card' && part > 0.22 && part < 0.38) && !(kind === 'passport' && part > 0.36 && part < 0.5)) return d;
  const H = homography(sheet.pts), back = p => project(H, p.x / flat.width, p.y / flat.height);
  return { ...d, ...sheet, pts: orderCorners(c.pts.map(back)), score: c.score, aspect: c.aspect, edge: false, on: sheet.pts };
}

// Moves each side of a rough quad onto the exact edge in a larger image, to a fraction of a pixel.
export function refineQuad(p, w, h, quad, radii = [0.034, 0.011]) {
  let q = quad.map(v => ({ ...v }));
  const at = (x, y) => { const x0 = x | 0, y0 = y | 0, ax = x - x0, ay = y - y0, i = y0 * w + x0; return (p[i] * (1 - ax) + p[i + 1] * ax) * (1 - ay) + (p[i + w] * (1 - ax) + p[i + w + 1] * ax) * ay; };
  for (const rf of radii) {
    const R = Math.max(3, rf * Math.sqrt(polyArea(q)), rf > 0.02 ? Math.max(w, h) / 220 : 0), lines = [];
    for (let s = 0; s < 4; s++) {
      const a = q[s], b = q[(s + 1) % 4], len = dist(a, b), ux = (b.x - a.x) / len, uy = (b.y - a.y) / len, nx = -uy, ny = ux, hits = [], K = 72;
      const old = { nx, ny, r: a.x * nx + a.y * ny };
      const st = Math.max(0.5, R / 26), bw = Math.max(1.5, st), prof = []; let vote = 0;
      for (let k = 0; k < K; k++) {
        const t = len * (0.07 + 0.86 * k / (K - 1)), x = a.x + ux * t, y = a.y + uy * t, g = [];
        for (let o = -R; o <= R + 1e-6; o += st) {
          const x1 = x + nx * (o - bw), y1 = y + ny * (o - bw), x2 = x + nx * (o + bw), y2 = y + ny * (o + bw);
          g.push(Math.min(x1, x2) < 0 || Math.min(y1, y2) < 0 || Math.max(x1, x2) >= w - 1.01 || Math.max(y1, y2) >= h - 1.01 ? 0 : at(x2, y2) - at(x1, y1));
        }
        prof.push([x, y, g]); const mx = Math.max(...g), mi = Math.min(...g); vote += mx + mi;
      }
      const sg = vote >= 0 ? 1 : -1;                                               // the side is light-to-dark or dark-to-light throughout
      for (const [x, y, g] of prof) {
        let m = 0, j = -1; for (let i = 1; i < g.length - 1; i++) { const v = g[i] * sg * (1 - 0.35 * Math.abs(i - (g.length - 1) / 2) / g.length); if (v > m) { m = v; j = i; } }
        if (j < 0 || m < 2) continue;
        const l = g[j - 1] * sg, c = g[j] * sg, r = g[j + 1] * sg, den = l - 2 * c + r, off = -R + (j + (den < 0 ? Math.max(-0.5, Math.min(0.5, 0.5 * (l - r) / den)) : 0)) * st;
        hits.push([x + nx * off, y + ny * off, Math.min(m, 40)]);
      }
      if (hits.length < K * 0.3) { lines.push(old); continue; }
      let bl = null, bs = 0; const tol = Math.max(1, R * 0.09);                       // best line through pairs of hits, then a fit to its inliers
      for (let i = 0; i < hits.length; i += 3) for (let j = i + (hits.length >> 2); j < hits.length; j += 3) {
        const A = hits[i], B = hits[j], l = Math.hypot(B[0] - A[0], B[1] - A[1]); if (l < len * 0.2) continue;
        const mx = -(B[1] - A[1]) / l, my = (B[0] - A[0]) / l, r = A[0] * mx + A[1] * my; let sc = 0;
        for (const v of hits) if (Math.abs(v[0] * mx + v[1] * my - r) < tol) sc += 8 + v[2];
        if (sc > bs) { bs = sc; bl = { nx: mx, ny: my, r }; }
      }
      if (!bl) { lines.push(old); continue; }
      let sw = 0, sx = 0, sy = 0, sxx = 0, sxy = 0, syy = 0, cnt = 0;
      for (const v of hits) if (Math.abs(v[0] * bl.nx + v[1] * bl.ny - bl.r) < tol) { cnt++; sw++; sx += v[0]; sy += v[1]; sxx += v[0] * v[0]; sxy += v[0] * v[1]; syy += v[1] * v[1]; }
      if (cnt < K * 0.25) { lines.push(old); continue; }
      const mx = sx / sw, my = sy / sw, an = 0.5 * Math.atan2(2 * (sxy / sw - mx * my), (sxx / sw - mx * mx) - (syy / sw - my * my));
      lines.push({ nx: -Math.sin(an), ny: Math.cos(an), r: -mx * Math.sin(an) + my * Math.cos(an) });
    }
    const nq = [meet(lines[3], lines[0]), meet(lines[0], lines[1]), meet(lines[1], lines[2]), meet(lines[2], lines[3])];
    if (nq.some((v, i) => !isFinite(v.x) || dist(v, q[i]) > R * 3) || !isConvex(nq)) break;
    q = nq;
  }
  return q;
}

// Same, for live video: also settles each side on the exact edge, so the outline holds still from frame to frame.
export function trackPage(img, opts) {
  const d = findPage(img, opts); if (!d) return null;
  const q = refineQuad(d.lum, d.w, d.h, d.pts, [0.03]), far = Math.max(...q.map((p, i) => dist(p, d.pts[i])));
  if (far < Math.max(d.w, d.h) * 0.03) d.pts = q;
  return d;
}

/* ---------- straightening ---------- */
// Straightens quad c into a W x H image. Shrinking by more than a little averages several samples per pixel so print stays smooth.
export function warp(src, c, W, H) {
  const out = new Uint8ClampedArray(W * H * 4), s = src.data, sw = src.width, sh = src.height, M = homography(c);
  const k = Math.max(dist(c[0], c[1]), dist(c[3], c[2])) / W, k2 = Math.max(dist(c[1], c[2]), dist(c[0], c[3])) / H, n = Math.max(1, Math.min(4, Math.round(Math.max(k, k2) * 0.95)));
  const f = 1 / (n * n), mx = sw - 1.001, my = sh - 1.001;
  for (let y = 0, o = 0; y < H; y++) for (let x = 0; x < W; x++, o += 4) {
    let r = 0, g = 0, b = 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const u = (x + (i + 0.5) / n) / W, v = (y + (j + 0.5) / n) / H, z = M[6] * u + M[7] * v + 1;
      let fx = (M[0] * u + M[1] * v + M[2]) / z - 0.5, fy = (M[3] * u + M[4] * v + M[5]) / z - 0.5;
      if (!(fx > 0)) fx = 0; else if (fx > mx) fx = mx;
      if (!(fy > 0)) fy = 0; else if (fy > my) fy = my;
      const x0 = fx | 0, y0 = fy | 0, ax = fx - x0, ay = fy - y0, p = (y0 * sw + x0) * 4, q = p + sw * 4;
      const a = (1 - ax) * (1 - ay), e = ax * (1 - ay), t = (1 - ax) * ay, l = ax * ay;
      r += s[p] * a + s[p + 4] * e + s[q] * t + s[q + 4] * l;
      g += s[p + 1] * a + s[p + 5] * e + s[q + 1] * t + s[q + 5] * l;
      b += s[p + 2] * a + s[p + 6] * e + s[q + 2] * t + s[q + 6] * l;
    }
    out[o] = r * f; out[o + 1] = g * f; out[o + 2] = b * f; out[o + 3] = 255;
  }
  return { data: out, width: W, height: H };
}

/* ---------- looks ---------- */
// How bright and what colour the bare paper is at every spot, on a coarse grid. Dividing by it removes shadows, uneven
// light and colour casts. Pictures and solid colour blocks are left out and filled in from the paper around them.
function paperMap(img) {
  const { data: d, width: W, height: H } = img, cell = Math.max(2, Math.round(Math.max(W, H) / 440)), w = Math.ceil(W / cell), h = Math.ceil(H / cell), n = w * h;
  let ch = [0, 1, 2].map(() => new Float32Array(n)); const st = cell > 5 ? 2 : 1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let r = 0, g = 0, b = 0, c = 0; const y1 = Math.min(H, (y + 1) * cell), x1 = Math.min(W, (x + 1) * cell);
    for (let j = y * cell; j < y1; j += st) for (let i = x * cell; i < x1; i += st) { const p = (j * W + i) * 4; r += d[p]; g += d[p + 1]; b += d[p + 2]; c++; }
    const i = y * w + x; ch[0][i] = r / c; ch[1][i] = g / c; ch[2][i] = b / c;
  }
  ch = ch.map(p => closing(p, w, h, 5));
  const lum = new Float32Array(n); for (let i = 0; i < n; i++) lum[i] = (ch[0][i] * 77 + ch[1][i] * 151 + ch[2][i] * 28) / 256;
  const top = percentile(lum, 0.9, 1);                                       // overall paper colour, from the brighter cells
  let sr = 0, sg = 0, sb = 0; for (let i = 0; i < n; i++) if (lum[i] >= top * 0.9) { sr += ch[0][i]; sg += ch[1][i]; sb += ch[2][i]; }
  const m = (sr + sg + sb) / 3 || 1, kr = m / (sr || 1), kg = m / (sg || 1), kb = m / (sb || 1);
  let hole = new Float32Array(n), any = false;
  for (let i = 0; i < n; i++) {
    const r = ch[0][i] * kr, g = ch[1][i] * kg, b = ch[2][i] * kb, mx = Math.max(r, g, b), sat = (mx - Math.min(r, g, b)) / (mx || 1);
    if (sat > 0.2 || lum[i] < top * 0.3) { hole[i] = 1; any = true; }
  }
  if (any) {
    hole = dilate(enclose(closing(hole, w, h, 6), w, h), w, h, 3);
    let left = 0; for (let i = 0; i < n; i++) left += hole[i];
    if (left > n * 0.85) ch.forEach((p, c) => p.fill([sr, sg, sb][c] / (sr + sg + sb) * 3 * top));       // hardly any bare paper: use one flat value
    else for (const p of ch) fillHoles(p, hole, w, h);
  }
  ch = ch.map(p => blur3(blur3(p, w, h), w, h));
  return { ch, w, h, cell };
}
// greyish patches fully surrounded by a picture belong to the picture
function enclose(hole, w, h) {
  const seen = new Uint8Array(w * h), stack = new Int32Array(w * h);
  for (let s = 0; s < seen.length; s++) {
    if (seen[s] || hole[s]) continue;
    let sp = 0, size = 0, open = false; const start = s, list = []; stack[sp++] = start; seen[start] = 1;
    while (sp) {
      const i = stack[--sp], x = i % w, y = (i / w) | 0; size++; list.push(i);
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) open = true;
      if (x > 0 && !seen[i - 1] && !hole[i - 1]) { seen[i - 1] = 1; stack[sp++] = i - 1; }
      if (x < w - 1 && !seen[i + 1] && !hole[i + 1]) { seen[i + 1] = 1; stack[sp++] = i + 1; }
      if (y > 0 && !seen[i - w] && !hole[i - w]) { seen[i - w] = 1; stack[sp++] = i - w; }
      if (y < h - 1 && !seen[i + w] && !hole[i + w]) { seen[i + w] = 1; stack[sp++] = i + w; }
    }
    if (!open && size < w * h * 0.15) for (const i of list) hole[i] = 1;
  }
  return hole;
}
// Smoothly continues the known cells into the unknown ones, coarse to fine
function fillHoles(p, hole, w, h) {
  const lv = [{ p, k: Float32Array.from(hole, v => 1 - v), w, h }];
  while (Math.min(lv.at(-1).w, lv.at(-1).h) > 2) {
    const a = lv.at(-1), W = (a.w + 1) >> 1, H = (a.h + 1) >> 1, q = new Float32Array(W * H), k = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let s = 0, c = 0; for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const xx = x * 2 + i, yy = y * 2 + j; if (xx >= a.w || yy >= a.h) continue; const o = yy * a.w + xx; s += a.p[o] * a.k[o]; c += a.k[o]; }
      if (c > 0) { q[y * W + x] = s / c; k[y * W + x] = Math.min(1, c); }
    }
    lv.push({ p: q, k, w: W, h: H });
  }
  for (let l = lv.length - 2; l >= 0; l--) {
    const a = lv[l], b = lv[l + 1];
    for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) {
      const o = y * a.w + x; if (a.k[o] >= 1) continue;
      const fx = Math.max(0, Math.min(b.w - 1, x / 2 - 0.25)), fy = Math.max(0, Math.min(b.h - 1, y / 2 - 0.25)), x0 = fx | 0, y0 = fy | 0, x1 = Math.min(b.w - 1, x0 + 1), y1 = Math.min(b.h - 1, y0 + 1), ax = fx - x0, ay = fy - y0;
      const v = (b.p[y0 * b.w + x0] * (1 - ax) + b.p[y0 * b.w + x1] * ax) * (1 - ay) + (b.p[y1 * b.w + x0] * (1 - ax) + b.p[y1 * b.w + x1] * ax) * ay;
      a.p[o] = a.p[o] * a.k[o] + v * (1 - a.k[o]); a.k[o] = 1;
    }
  }
}
// brightness detail to add back per pixel (unsharp mask), as a Float32 row function that needs no full-size copy
function sharpener(d, w, h, step, amount) {
  const row = y => { const o = new Float32Array(w), b = Math.max(0, Math.min(h - 1, y)) * w * 4; for (let x = 0, p = b; x < w; x++, p += 4) o[x] = (d[p] * 77 + d[p + 1] * 151 + d[p + 2] * 28) / 256; return o; };
  const keep = new Map(); let last = -1e9;
  const get = y => { const k = Math.max(0, Math.min(h - 1, y)); if (!keep.has(k)) keep.set(k, row(k)); return keep.get(k); };
  return y => {
    const a = get(y - step), b = get(y), c = get(y + step), o = new Float32Array(w);
    for (let x = 0; x < w; x++) { const l = x < step ? 0 : x - step, r = x + step >= w ? w - 1 : x + step; o[x] = amount * (b[x] - (a[l] + 2 * a[x] + a[r] + 2 * b[l] + 4 * b[x] + 2 * b[r] + c[l] + 2 * c[x] + c[r]) / 16); }
    if (y > last) { keep.delete(y - step); last = y; }
    return o;
  };
}

// Applies a look in place. look: clean | grey | bw | original. tone: -1 (darker) .. 1 (lighter). card: a card fills the picture, so there is no paper to whiten.
export function applyLook(img, look, { tone = 0, card = false } = {}) {
  const { data: d, width: w, height: h } = img, gam = Math.pow(2, -tone * 1.1), step = Math.max(1, Math.round(Math.max(w, h) / 2000));
  if (look === 'original') {
    if (tone) { const lut = new Uint8ClampedArray(256); for (let i = 0; i < 256; i++) lut[i] = 255 * Math.pow(i / 255, gam); for (let p = 0; p < d.length; p += 4) { d[p] = lut[d[p]]; d[p + 1] = lut[d[p + 1]]; d[p + 2] = lut[d[p + 2]]; } }
    return img;
  }
  const map = card ? null : paperMap(img);
  // normalise against the paper and sharpen; values are relative to paper = 1
  const src = card ? d : d.slice(), sharp = sharpener(card ? d.slice() : src, w, h, step, card ? 0.6 : 0.9);
  const f0 = new Float32Array(w * 3), cx0 = new Int32Array(w), cx1 = new Int32Array(w), cax = new Float32Array(w);
  if (map) for (let x = 0; x < w; x++) { const fx = Math.max(0, Math.min(map.w - 1, (x + 0.5) / map.cell - 0.5)); cx0[x] = fx | 0; cx1[x] = Math.min(map.w - 1, cx0[x] + 1); cax[x] = fx - cx0[x]; }
  const scale = y => {                                                       // paper colour along one row
    const fy = Math.max(0, Math.min(map.h - 1, (y + 0.5) / map.cell - 0.5)), y0 = (fy | 0) * map.w, y1 = Math.min(map.h - 1, (fy | 0) + 1) * map.w, ay = fy - (fy | 0);
    for (let c = 0; c < 3; c++) { const m = map.ch[c]; for (let x = 0; x < w; x++) { const a = m[y0 + cx0[x]] * (1 - cax[x]) + m[y0 + cx1[x]] * cax[x], b = m[y1 + cx0[x]] * (1 - cax[x]) + m[y1 + cx1[x]] * cax[x]; f0[x * 3 + c] = 1 / Math.max(8, a * (1 - ay) + b * ay); } }
  };
  // tonal range: where print and paper sit after normalising
  const hist = new Uint32Array(320); let cnt = 0;
  for (let y = 0; y < h; y += 5) { if (map) scale(y); for (let x = 0, p = y * w * 4; x < w; x += 3, p += 12) {
    const v = map ? (d[p] * f0[x * 3] * 77 + d[p + 1] * f0[x * 3 + 1] * 151 + d[p + 2] * f0[x * 3 + 2] * 28) / 256 : (d[p] * 77 + d[p + 1] * 151 + d[p + 2] * 28) / 65280; hist[Math.min(319, (v * 255) | 0)]++; cnt++; } }
  const pct = q => { let a = 0; for (let i = 0; i < 320; i++) { a += hist[i]; if (a >= cnt * q) return i / 255; } return 1; };

  if (look === 'bw') { threshold(img, map, scale, f0, sharp, tone, src); return card ? img : trimEdges(img); }

  let bp, wp, g;
  if (card) { bp = Math.min(0.05, pct(0.004)); wp = Math.max(0.62, Math.min(1, pct(0.99) * 1.02)); g = 1; }
  else { bp = Math.min(0.42, pct(0.004) * 0.9); wp = 0.93; g = 1.12; }
  const lut = new Uint8ClampedArray(1025); for (let i = 0; i <= 1024; i++) { const t = Math.max(0, Math.min(1, (i / 1024 * 1.1 - bp) / (wp - bp))); lut[i] = 255 * Math.pow(t, g * gam); }
  const K = 1024 / 1.1, put = v => lut[v <= 0 ? 0 : v >= 1.1 ? 1024 : (v * K) | 0];
  for (let y = 0, p = 0; y < h; y++) {
    if (map) scale(y); const s = sharp(y);
    for (let x = 0; x < w; x++, p += 4) {
      const a = map ? f0[x * 3] : 1 / 255, b = map ? f0[x * 3 + 1] : 1 / 255, c = map ? f0[x * 3 + 2] : 1 / 255, e = s[x];
      const r = put((src[p] + e) * a), q = put((src[p + 1] + e) * b), t = put((src[p + 2] + e) * c);
      if (look === 'grey') d[p] = d[p + 1] = d[p + 2] = (r * 77 + q * 151 + t * 28) >> 8; else { d[p] = r; d[p + 1] = q; d[p + 2] = t; }
    }
  }
  return card ? img : trimEdges(img);
}
// Paints over the thin slivers of table that remain where a sheet's edge is not perfectly straight.
function trimEdges(img) {
  const { data: d, width: w, height: h } = img, max = Math.round(Math.max(w, h) * 0.013);
  const run = (start, step) => {
    let k = 0; for (let p = start * 4; k < max && Math.min(d[p], d[p + 1], d[p + 2]) < 215; p += step * 4) k++;
    if (k && k < max) for (let j = 0, p = start * 4; j < k + 1; j++, p += step * 4) d[p] = d[p + 1] = d[p + 2] = 255;
  };
  for (let x = 0; x < w; x++) { run(x, w); run((h - 1) * w + x, -w); }
  for (let y = 0; y < h; y++) { run(y * w, 1); run(y * w + w - 1, -1); }
  return img;
}
// Pure black and white: the cut-off follows how dark the print is around each spot, so faint and bold text both survive.
function threshold(img, map, scale, f0, sharp, tone, src) {
  const { data: d, width: w, height: h } = img, n = w * h, v = new Uint8ClampedArray(n);
  for (let y = 0, i = 0; y < h; y++) {
    if (map) scale(y); const s = sharp(y);
    for (let x = 0; x < w; x++, i++) { const p = i * 4; v[i] = map ? 0.9375 * ((src[p] + s[x]) * f0[x * 3] * 77 + (src[p + 1] + s[x]) * f0[x * 3 + 1] * 151 + (src[p + 2] + s[x]) * f0[x * 3 + 2] * 28) : (src[p] * 77 + src[p + 1] * 151 + src[p + 2] * 28) / 256 + s[x]; }
  }
  const B = Math.max(8, Math.round(Math.max(w, h) / 150)), bw = Math.ceil(w / B), bh = Math.ceil(h / B), lo = new Float32Array(bw * bh), hi = new Float32Array(bw * bh), hist = new Uint16Array(256);
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
    hist.fill(0); let c = 0; for (let j = y * B; j < Math.min(h, (y + 1) * B); j++) for (let i = x * B; i < Math.min(w, (x + 1) * B); i++) { hist[v[j * w + i]]++; c++; }
    let a = 0, k = 0; while ((a += hist[k]) < c * 0.04) k++; lo[y * bw + x] = k; a = 0; k = 255; while ((a += hist[k]) < c * 0.2) k--; hi[y * bw + x] = k;
  }
  let dark = dilate(lo.map(a => -a), bw, bh, 1).map(a => -a), light = dilate(hi, bw, bh, 1);
  const cut = new Float32Array(bw * bh); for (let i = 0; i < cut.length; i++) { const a = dark[i], b = light[i]; cut[i] = b - a < 34 ? 140 : a + (b - a) * (0.56 - tone * 0.3); }
  const soft = blur3(cut, bw, bh);
  for (let y = 0, i = 0; y < h; y++) {
    const fy = Math.max(0, Math.min(bh - 1, (y + 0.5) / B - 0.5)), y0 = fy | 0, y1 = Math.min(bh - 1, y0 + 1), ay = fy - y0;
    for (let x = 0; x < w; x++, i++) {
      const fx = Math.max(0, Math.min(bw - 1, (x + 0.5) / B - 0.5)), x0 = fx | 0, x1 = Math.min(bw - 1, x0 + 1), ax = fx - x0;
      const t = (soft[y0 * bw + x0] * (1 - ax) + soft[y0 * bw + x1] * ax) * (1 - ay) + (soft[y1 * bw + x0] * (1 - ax) + soft[y1 * bw + x1] * ax) * ay, o = v[i] < t ? 0 : 255, p = i * 4;
      d[p] = d[p + 1] = d[p + 2] = o;
    }
  }
  return img;
}

/* ---------- pages ---------- */
// Output size of a straightened page, capped at 300 dpi for paper and 600 dpi for cards, never much above what the photo holds.
export function pageSize(corners, shape, sw, sh, maxLong) {
  const measured = trueAspect(corners, sw, sh), asp = shapeAspect(shape, measured), px = Math.max(dist(corners[0], corners[1]), dist(corners[1], corners[2]), dist(corners[2], corners[3]), dist(corners[3], corners[0]));
  const small = shape === 'card' || shape === 'passport', cap = maxLong || (small ? 2022 : 3508), long = Math.round(Math.max(Math.min(cap, small ? 1000 : 1400), Math.min(cap, px * 1.05)));
  return asp >= 1 ? { w: long, h: Math.round(long / asp) } : { w: Math.round(long * asp), h: long };
}
// Straightened, cleaned picture of one page.
export function renderPage(src, { corners, shape, look, tone = 0, id, maxLong }) {
  const { w, h } = pageSize(corners, shape, src.width, src.height, maxLong), card = shape === 'card' || shape === 'passport' || (!!id && shape === 'free');
  return applyLook(warp(src, corners, w, h), look, { tone, card });
}
// How crisp the picture is inside the quad (higher is sharper): used to pick the best frame of a burst.
export function sharpness(img, q) {
  const { data: d, width: w, height: h } = img, xs = q.map(p => p.x), ys = q.map(p => p.y);
  const x0 = Math.max(1, Math.min(...xs) | 0), x1 = Math.min(w - 2, Math.max(...xs) | 0), y0 = Math.max(1, Math.min(...ys) | 0), y1 = Math.min(h - 2, Math.max(...ys) | 0), st = Math.max(1, Math.round((y1 - y0) / 260));
  let s = 0, n = 0;
  for (let y = y0; y <= y1; y += st) for (let x = x0, p = (y * w + x0) * 4 + 1; x <= x1; x += 2, p += 8) { const v = 2 * d[p] - d[p - 4] - d[p + 4], u = 2 * d[p] - d[p - w * 4] - d[p + w * 4]; s += v * v + u * u; n++; }
  return n ? Math.sqrt(s / n) : 0;
}

/* ---------- telling "still the same page" from "card flipped / next page" ---------- */
const SG = 40;
export function signature(det) {
  const { lum, w, h } = det, H = homography(det.pts), sig = new Float32Array(SG * SG);
  for (let j = 0; j < SG; j++) for (let i = 0; i < SG; i++) {
    let s = 0;
    for (let k = 0; k < 4; k++) {
      const q = project(H, (i + 0.25 + 0.5 * (k & 1)) / SG, (j + 0.25 + 0.5 * (k >> 1)) / SG);
      s += lum[Math.min(h - 1, Math.max(0, q.y | 0)) * w + Math.min(w - 1, Math.max(0, q.x | 0))];
    }
    sig[j * SG + i] = s / 4;
  }
  const med = Float32Array.from(sig).sort()[sig.length >> 1] || 1;
  for (let i = 0; i < sig.length; i++) sig[i] *= 200 / med;
  return sig;
}
// How alike two signatures are, 0..1. Compares the pattern of light and dark rather than brightness, so two pages of
// plain text still tell apart, and forgives shifts of one cell.
export function likeness(a, b) {
  const flat = s => {                                                        // remove slow shading, keep structure
    const o = new Float32Array(SG * SG); let e = 0;
    for (let j = 0; j < SG; j++) for (let i = 0; i < SG; i++) {
      let m = 0, n = 0; for (let y = Math.max(0, j - 4); y <= Math.min(SG - 1, j + 4); y += 2) for (let x = Math.max(0, i - 4); x <= Math.min(SG - 1, i + 4); x += 2) { m += s[y * SG + x]; n++; }
      const v = Math.max(-40, Math.min(40, s[j * SG + i] - m / n)); o[j * SG + i] = v;
      if (i > 1 && j > 1 && i < SG - 2 && j < SG - 2) e += v * v;
    }
    return { o, rms: Math.sqrt(e / ((SG - 4) * (SG - 4))) };
  };
  const A = flat(a), B = flat(b), blank = 1.6;
  if (A.rms < blank && B.rms < blank) return 1;                              // two empty pages
  if (Math.min(A.rms, B.rms) < 0.35 * Math.max(A.rms, B.rms)) return 0;
  let best = 0;
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
    let ab = 0, aa = 0, bb = 0;
    for (let j = 2; j < SG - 2; j++) for (let i = 2; i < SG - 2; i++) { const p = A.o[j * SG + i], q = B.o[(j + dj) * SG + i + di]; ab += p * q; aa += p * p; bb += q * q; }
    best = Math.max(best, ab / Math.sqrt(aa * bb || 1));
  }
  return best;
}
