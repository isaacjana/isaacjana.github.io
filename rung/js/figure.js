// The animated coach. Every pose is a small set of joint targets; two-bone IK places knees
// and elbows, so hands and feet stay planted while the body moves between keyframes.
// Units are roughly centimetres, y is up, the floor is y = 0, and the figure faces right.

const TORSO = 48, UARM = 27, FARM = 26, THIGH = 40, SHIN = 40;
const RAD = Math.PI / 180;
const DEFAULT_BOX = [-112, -14, 224, 190];

const pt = (x, y) => ({ x, y });
const polar = (p, deg, len) => pt(p.x + Math.cos(deg * RAD) * len, p.y + Math.sin(deg * RAD) * len);

// Joint between a and b. side +1 puts it on the left of a→b (knees), −1 on the right (elbows).
function joint(a, b, l1, l2, side) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const raw = Math.hypot(dx, dy) || 0.001;
  const d = Math.min(Math.max(raw, Math.abs(l1 - l2) + 0.5), l1 + l2 - 0.05);
  const ux = dx / raw, uy = dy / raw;
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const off = Math.sqrt(Math.max(0, l1 * l1 - along * along)) * side;
  return {
    mid: pt(a.x + ux * along - uy * off, a.y + uy * along + ux * off),
    end: pt(a.x + ux * d, a.y + uy * d),
  };
}

// A limb is [x, y] (reach for that point) or [angle, angle, 'a'] (absolute segment angles).
function limb(from, spec, l1, l2, side) {
  if (spec.length === 3) {
    const mid = polar(from, spec[0], l1);
    return { a: from, mid, end: polar(mid, spec[1], l2) };
  }
  const j = joint(from, pt(spec[0], spec[1]), l1, l2, side);
  return { a: from, mid: j.mid, end: j.end };
}

const num = (n) => Math.round(n * 10) / 10;

// Outline around two circles: the shape of a limb segment.
function capsule(p, r1, q, r2) {
  const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy);
  if (d <= Math.abs(r1 - r2) + 0.01) {
    const [c, r] = r1 > r2 ? [p, r1] : [q, r2];
    return `M${num(c.x - r)} ${num(-c.y)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
  }
  const base = Math.atan2(dy, dx), spread = Math.acos((r1 - r2) / d);
  const at = (c, r, a) => `${num(c.x + Math.cos(a) * r)} ${num(-(c.y + Math.sin(a) * r))}`;
  const big = spread > Math.PI / 2 ? 1 : 0;
  return `M${at(p, r1, base + spread)}A${r1} ${r1} 0 ${1 - big} 0 ${at(p, r1, base - spread)}` +
    `L${at(q, r2, base - spread)}A${r2} ${r2} 0 ${big} 0 ${at(q, r2, base + spread)}z`;
}
const dot = (c, r) => `M${num(c.x - r)} ${num(-c.y)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
const between = (p, q, k) => pt(p.x + (q.x - p.x) * k, p.y + (q.y - p.y) * k);

// Turn a pose into path data, keyed by layer.
function solve(pose) {
  const front = pose.v ? 1 : 0;
  const hip = pt(pose.h[0], pose.h[1]);
  const t = pose.t;
  const chest = polar(hip, t, TORSO);
  const waist = polar(between(hip, chest, 0.5), t - 90, -(pose.c || 0)); // + rounds the back
  const headDir = pose.n ?? t;
  const head = polar(chest, headDir, 18);
  const wide = (p, k) => front ? pt(p.x + k, p.y) : p;

  const sA = wide(chest, 11), sB = wide(chest, -11), hA = wide(hip, 6), hB = wide(hip, -6);
  const e = pose.e || [-1, -1], kn = pose.k || [1, 1];
  const near = { arm: limb(sA, pose.A, UARM, FARM, e[0]), leg: limb(hA, pose.F, THIGH, SHIN, kn[0]) };
  const far = { arm: limb(sB, pose.B, UARM, FARM, e[1]), leg: limb(hB, pose.G, THIGH, SHIN, kn[1]) };
  const feet = pose.a || [0, 0];

  const arm = (l) => capsule(l.a, 5.6, l.mid, 4.4) + capsule(l.mid, 4.4, l.end, 3.3) + dot(l.end, 4.2);
  const leg = (l) => capsule(l.a, 8.4, l.mid, 6) + capsule(l.mid, 6, l.end, 3.9);
  const shorts = (l) => capsule(l.a, 9.4, between(l.a, l.mid, 0.52), 8.4);
  const shoe = (l, deg) => {
    const heel = polar(polar(l.end, deg, -3.5), deg - 90, 1.6), toe = polar(polar(l.end, deg, 11), deg - 90, 2.4);
    return capsule(heel, 4, toe, 2.8);
  };
  const trunk = front
    ? capsule(wide(chest, 7), 7.5, wide(hip, 4), 7.5) + capsule(wide(chest, -7), 7.5, wide(hip, -4), 7.5) + capsule(chest, 8, hip, 9)
    : capsule(chest, 9.6, waist, 8.4) + capsule(waist, 8.4, hip, 9);
  const neckBase = polar(chest, t, 4);
  const face = front ? null : polar(head, headDir - 90, 1);
  // Hair: a cap on the back and crown, leaving the face clear.
  const up = (k) => polar(head, headDir, k);
  const hair = front
    ? capsule(polar(up(4.6), headDir + 90, 2.4), 7.2, polar(up(4.6), headDir - 90, 2.4), 7.2)
    : capsule(polar(up(1.6), headDir + 90, 4.2), 7, polar(up(6.2), headDir - 90, 2.6), 5.2);
  return {
    farArm: arm(far.arm), farLeg: leg(far.leg), farShorts: shorts(far.leg), farShoe: shoe(far.leg, front ? 180 - feet[1] : feet[1]),
    neck: capsule(neckBase, 4.6, polar(head, headDir, -4), 4.4),
    head: dot(face || head, 9.6), hair,
    trunk, hips: dot(hip, 9.2),
    leg: leg(near.leg), shorts: shorts(near.leg), shoe: shoe(near.leg, feet[0]),
    arm: arm(near.arm),
    shadow: [hip, chest, head, near.leg.end, far.leg.end, near.arm.end].map((p) => p.x),
  };
}

const LAYERS = [
  ['farArm', 'skin2'], ['farLeg', 'skin2'], ['farShorts', 'shorts2'], ['farShoe', 'shoe2'],
  ['neck', 'skin'], ['head', 'skin'], ['hair', 'hair'],
  ['trunk', 'top'], ['leg', 'skin'], ['hips', 'shorts'], ['shorts', 'shorts'], ['shoe', 'shoe'], ['arm', 'skin'],
];
// In a front view both sides are equally near, so the far limbs use the near colours.
const layerClass = (cls, pose) => (pose.v ? cls.replace('2', '') : cls);

const mix = (a, b, k) => a + (b - a) * k;
function blend(a, b, k) {
  const list = (x, y) => x.map((v, i) => (typeof v === 'number' ? mix(v, y[i], k) : v));
  const out = { v: a.v, e: a.e, k: a.k, t: mix(a.t, b.t, k), c: mix(a.c || 0, b.c || 0, k), n: mix(a.n ?? a.t, b.n ?? b.t, k) };
  for (const key of ['h', 'A', 'B', 'F', 'G']) out[key] = list(a[key], b[key]);
  out.a = list(a.a || [0, 0], b.a || [0, 0]);
  return out;
}

// frames: [[pose, weight], ...]. Weight is how long the move towards the next frame takes.
export function poseAt(anim, phase) {
  const f = anim.frames;
  if (f.length === 1) return f[0][0];
  const total = f.reduce((s, x) => s + x[1], 0);
  let at = (((phase % 1) + 1) % 1) * total, i = 0;
  while (at > f[i][1] && i < f.length - 1) at -= f[i++][1];
  const k = Math.min(1, at / f[i][1]);
  return blend(f[i][0], f[(i + 1) % f.length][0], k * k * (3 - 2 * k));
}

// Swap near and far limbs, used for the second side of one-sided moves.
const mirror = (p) => ({ ...p, A: p.B, B: p.A, F: p.G, G: p.F, a: p.a && [p.a[1], p.a[0]], e: p.e && [p.e[1], p.e[0]], k: p.k && [p.k[1], p.k[0]] });

const rect = (x, y, w, h, cls = 'prop', r = 2) => `<rect class="${cls}" x="${x}" y="${-(y + h)}" width="${w}" height="${h}" rx="${r}"/>`;
export const PROPS = {
  wallRight: (x = 74) => rect(x, 0, 60, 260, 'wall', 0),
  wallLeft: (x = -6) => rect(x - 60, 0, 60, 260, 'wall', 0),
  counter: (x = 46, top = 50) => rect(x + 6, 0, 52, top - 4, 'prop2') + rect(x, top - 5, 70, 5),
  chair: (x = -46, seat = 42, back = -1) =>
    rect(x + 3, 0, 4, seat, 'prop2') + rect(x + 31, 0, 4, seat, 'prop2') + rect(x, seat - 4, 38, 5) + (back ? rect(back < 0 ? x : x + 34, seat, 4, 42, 'prop2') : ''),
  table: (x = -78, top = 78, w = 96) => rect(x + 4, 0, 5, top, 'prop2') + rect(x + w - 9, 0, 5, top, 'prop2') + rect(x, top - 4, w, 6),
  bar: (x = 0, y = 178) => rect(x - 64, 0, 5, y + 4, 'prop2') + rect(x + 59, 0, 5, y + 4, 'prop2') + rect(x - 64, y - 2, 128, 4),
  post: (x = 38) => rect(x, 0, 8, 260, 'prop'),
  blocks: (x = 0, h = 20) => rect(x - 3, 0, 18, h),
  couch: (x = -62) => rect(x - 32, 12, 40, 40, 'prop', 8) + rect(x - 28, 0, 6, 12, 'prop2') + rect(x - 4, 0, 6, 12, 'prop2'),
};

const boxOf = (anim) => anim.box || DEFAULT_BOX;
const viewBox = ([x, y, w, h]) => `${x} ${-(y + h)} ${w} ${h}`;

function markup(anim, pose, label) {
  const d = solve(pose);
  const lo = Math.min(...d.shadow) - 8, hi = Math.max(...d.shadow) + 10;
  const props = (anim.props || []).map(([name, ...args]) => PROPS[name](...args)).join('');
  return `<svg class="fig" preserveAspectRatio="xMidYMax meet" viewBox="${viewBox(boxOf(anim))}" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}>` +
    `<rect class="ground" x="-600" y="0" width="1200" height="200"/>` +
    `<ellipse class="shade" cx="${num((lo + hi) / 2)}" cy="2" rx="${num((hi - lo) / 2)}" ry="4"/>${props}` +
    LAYERS.map(([key, cls]) => `<path class="${layerClass(cls, pose)}" data-l="${key}" d="${d[key]}"/>`).join('') + '</svg>';
}

// A still frame, for lists and previews.
export const still = (anim, phase = anim.still ?? 0.5, label = '') => markup(anim, poseAt(anim, phase), label);

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const running = new Set();
let raf = 0;
function tick(now) {
  raf = 0;
  for (const f of running) {
    if (!f.el.isConnected) { running.delete(f); continue; }
    f.draw(now);
  }
  if (running.size) raf = requestAnimationFrame(tick);
}

// A moving figure. Drive it from a clock (player) or let it loop by itself (previews).
export class Figure {
  constructor(el, anim, { tempo = 3, label = '', phase = null } = {}) {
    this.el = el; this.anim = anim; this.tempo = tempo; this.phase = phase; this.flipped = false;
    this.start = performance.now();
    el.innerHTML = markup(anim, poseAt(anim, phase ? phase() : 0), label);
    this.paths = Object.fromEntries([...el.querySelectorAll('[data-l]')].map((p) => [p.dataset.l, p]));
    this.shade = el.querySelector('.shade');
    if (calm() && !phase) { this.render(anim.still ?? 0.5); return; }
    running.add(this);
    if (!raf) raf = requestAnimationFrame(tick);
  }
  draw(now) { this.render(this.phase ? this.phase() : (now - this.start) / 1000 / this.tempo); }
  render(phase) {
    let pose = poseAt(this.anim, phase);
    if (this.flipped) pose = mirror(pose);
    const d = solve(pose);
    for (const [key] of LAYERS) this.paths[key].setAttribute('d', d[key]);
    const lo = Math.min(...d.shadow) - 8, hi = Math.max(...d.shadow) + 10;
    this.shade.setAttribute('cx', num((lo + hi) / 2));
    this.shade.setAttribute('rx', num((hi - lo) / 2));
  }
  stop() { running.delete(this); }
}
