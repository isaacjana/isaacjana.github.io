// One scan at a time: look, brightness, rotation, and the corner editor.
import { $, el, toast, menu } from './ui.js';
import { free, decode, roundCard, preview, lookSamples, findCorners, aspectOf } from './imaging.js';
import { dist, isConvex, orderCorners, guessShape } from './vision.js';

const LOOKS = [['clean', 'Clean'], ['original', 'Original'], ['grey', 'Grey'], ['bw', 'B&W']];
const SHAPE_NAMES = { a4: 'A4', letter: 'Letter', card: 'ID card', passport: 'Passport page', free: 'As it is' };
let api = {}, page = null, touched = false, drawn = 0, samplesFor = '';
export const setupEditor = a => { api = a; };                     // {doc(), name(i), go(), back(), changed(page), retake(i), remove(i), move(i, by), image(page)}
const pages = () => api.doc().pages, index = () => pages().indexOf(page);

/* ---------- scan screen ---------- */
export function openPage(p) { page = p; touched = false; samplesFor = ''; $('looks').textContent = ''; paint(); }
// leaving the screen: build the full-quality version of what was changed
export function commitPage() { if (page && touched) { touched = false; api.changed(page); } }
export const resizeEditor = () => { if (page && !$('page').hidden) draw(); if (cr && !$('crop').hidden) layoutCrop(); };

function paint() {
  const i = index(), n = pages().length;
  $('pgTitle').textContent = api.name(i) + (n > 1 && !/Page/.test(api.name(i)) ? '' : n > 1 ? ` of ${n}` : '');
  $('pgPrev').disabled = i <= 0; $('pgNext').disabled = i >= n - 1;
  $('tone').value = Math.round((page.tone || 0) * 100);
  $('applyAll').hidden = !(n > 1 && pages().some(p => p !== page && (p.look !== page.look || p.tone !== page.tone)));
  samples(); draw();                                                // samples first: the strip takes its space before the scan is fitted
}
async function draw() {                                            // latest request wins
  const id = ++drawn, p = page, st = $('pgStage'), W = st.clientWidth - 32, H = st.clientHeight - 20, dpr = Math.min(2, devicePixelRatio || 1);
  $('pgSpin').hidden = false;
  try {
    if (p.ready) await p.ready;
    if (id !== drawn || p !== page) return;
    const px = Math.round(Math.min(1600, Math.max(W, H) * dpr)), src = touched || !p.out ? await preview(p, px) : await decode(p.out, px);
    if (id !== drawn || p !== page) return free(src);
    const k = Math.min(W / src.width, H / src.height), c = $('pgCanvas');
    c.width = src.width; c.height = src.height; c.style.width = src.width * k + 'px'; c.style.height = src.height * k + 'px';
    const x = c.getContext('2d'); roundCard(x, p, c.width, c.height); x.drawImage(src, 0, 0); free(src);
  } catch (e) { if (id === drawn) toast('This scan could not be shown'); } finally { if (id === drawn) $('pgSpin').hidden = true; }
}
async function samples() {
  const box = $('looks'), key = page.id + JSON.stringify(page.corners) + page.shape;
  if (!box.children.length) for (const [id, name] of LOOKS) {
    const b = el('button'), t = el('span', 't'); b.append(t, name); b.dataset.v = id; b.onclick = () => { if (page.look !== id) { page.look = id; api.prefer(id); edited(); } }; box.append(b);
  }
  for (const b of box.children) b.setAttribute('aria-pressed', b.dataset.v === page.look);
  if (samplesFor === key) return; samplesFor = key;
  const p = page;
  try {
    if (p.ready) await p.ready; if (p !== page) return;
    const out = await lookSamples({ ...p, tone: 0 }, LOOKS.map(l => l[0])); if (p !== page) return out.forEach(free);
    out.forEach((c, i) => { if (box.children[i]) box.children[i].firstChild.style.backgroundImage = `url(${c.toDataURL('image/jpeg', 0.75)})`; free(c); });
  } catch (e) { samplesFor = ''; }
}
function edited() { touched = true; paint(); }

$('tone').oninput = () => { page.tone = $('tone').value / 100; touched = true; draw(); };
$('tone').onchange = () => paint();
$('tone').ondblclick = () => { page.tone = 0; edited(); };
$('applyAll').onclick = () => {
  for (const p of pages()) if (p !== page && (p.look !== page.look || p.tone !== page.tone)) { p.look = page.look; p.tone = page.tone; api.changed(p); }
  paint(); toast('All scans now use this look');
};
$('tRotate').onclick = () => { const c = page.corners; page.corners = [c[3], c[0], c[1], c[2]]; edited(); };
$('tRetake').onclick = () => { const i = index(); touched = false; api.retake(i); };
$('tDelete').onclick = () => { const i = index(); touched = false; api.remove(i); };
$('tCrop').onclick = async () => { commitPage(); if (page.ready) await page.ready; api.go('crop', page); openCrop(page); };
const step = by => { const p = pages()[index() + by]; if (p) { commitPage(); page = p; paint(); } };
$('pgPrev').onclick = () => step(-1); $('pgNext').onclick = () => step(1);
$('pgDone').onclick = () => api.back();
$('pgMore').onclick = async () => {
  const i = index(), n = pages().length, items = [];
  if (i > 0) items.push({ id: 'left', icon: 'back', label: 'Move earlier' });
  if (i < n - 1) items.push({ id: 'right', icon: 'next', label: 'Move later' });
  items.push({ id: 'image', icon: 'photos', label: 'Save this scan as an image' });
  const a = await menu(api.name(i), items);
  if (a === 'left' || a === 'right') { api.move(i, i + (a === 'left' ? -1 : 1)); paint(); } else if (a === 'image') { commitPage(); api.image([page]); }
};
document.addEventListener('keydown', e => {
  if ($('page').hidden || $('menu').open || e.target.matches('input')) return;
  if (e.key === 'ArrowLeft') step(-1); else if (e.key === 'ArrowRight') step(1);
});

/* ---------- corners ---------- */
let cr = null;                                                       // {page, q, shape, k, grips, chosen}
const NS = 'http://www.w3.org/2000/svg', svgEl = (t, a) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); return e; };
export function openCrop(p) {
  closeCrop();
  cr = { page: p, q: p.corners.map(({ x, y }) => ({ x, y })), shape: p.shape, chosen: false, url: URL.createObjectURL(p.src) };
  $('crImg').src = cr.url;
  $('crSvg').querySelectorAll('.grip').forEach(g => g.remove());
  cr.grips = [];
  const names = ['Top left corner', 'Top right corner', 'Bottom right corner', 'Bottom left corner', 'Top edge', 'Right edge', 'Bottom edge', 'Left edge'];
  for (const i of [4, 5, 6, 7, 0, 1, 2, 3]) {
    const g = svgEl('g', { class: 'grip', tabindex: 0, role: 'button', 'aria-label': names[i] + '. Move with the arrow keys' });
    g.append(svgEl('circle', { class: 'hit', r: i > 3 ? 22 : 28 }), i > 3 ? svgEl('line', { class: 'barDot' }) : svgEl('circle', { class: 'dot', r: 11 }));
    let off = null;
    g.onpointerdown = e => { e.preventDefault(); g.setPointerCapture(e.pointerId); g.focus({ preventScroll: true }); const p0 = where(e), c = spot(i); off = { x: c.x - p0.x, y: c.y - p0.y }; loupe(i, e); };
    g.onpointermove = e => { if (!off) return; const v = where(e); put(i, { x: v.x + off.x, y: v.y + off.y }); loupe(i, e); };
    g.onpointerup = g.onpointercancel = () => { off = null; $('loupe').hidden = true; reguess(); };
    g.onkeydown = e => {
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!d) return; e.preventDefault();
      const c = spot(i), s = (e.shiftKey ? 12 : 1) / cr.k; put(i, { x: c.x + d[0] * s, y: c.y + d[1] * s }); reguess();
    };
    cr.grips[i] = g; $('crSvg').append(g);
  }
  layoutCrop(); chips();
}
export function closeCrop() { if (cr) { URL.revokeObjectURL(cr.url); $('loupe').hidden = true; cr = null; } }
const where = e => { const r = $('crBox').getBoundingClientRect(); return { x: (e.clientX - r.left) / cr.k, y: (e.clientY - r.top) / cr.k }; };
const spot = i => i < 4 ? cr.q[i] : { x: (cr.q[i - 4].x + cr.q[(i - 3) % 4].x) / 2, y: (cr.q[i - 4].y + cr.q[(i - 3) % 4].y) / 2 };
const inside = v => ({ x: Math.max(0, Math.min(cr.page.sw, v.x)), y: Math.max(0, Math.min(cr.page.sh, v.y)) });
function cross(a, b, c, d) { const x1 = b.x - a.x, y1 = b.y - a.y, x2 = d.x - c.x, y2 = d.y - c.y, z = x1 * y2 - y1 * x2; if (Math.abs(z) < 1e-6) return null; const t = ((c.x - a.x) * y2 - (c.y - a.y) * x2) / z; return { x: a.x + t * x1, y: a.y + t * y1 }; }
function put(i, v) {
  if (i < 4) cr.q[i] = inside(v);
  else {                                                             // slide an edge: its ends travel along the neighbouring edges
    const a = i - 4, b = (a + 1) % 4, z = (a + 3) % 4, c = (a + 2) % 4, q = cr.q, v2 = { x: v.x + q[b].x - q[a].x, y: v.y + q[b].y - q[a].y };
    const A = cross(v, v2, q[z], q[a]), B = cross(v, v2, q[c], q[b]); if (!A || !B) return;
    const n = q.slice(); n[a] = inside(A); n[b] = inside(B); if (isConvex(n)) cr.q = n;
  }
  drawCrop();
}
function layoutCrop() {
  const st = $('crStage'), W = st.clientWidth - 48, H = st.clientHeight - 48, k = Math.min(W / cr.page.sw, H / cr.page.sh); cr.k = k;
  $('crBox').style.width = cr.page.sw * k + 'px'; $('crBox').style.height = cr.page.sh * k + 'px'; drawCrop();
}
function drawCrop() {
  const k = cr.k, P = cr.q.map(p => ({ x: p.x * k, y: p.y * k })), pts = P.map(p => p.x.toFixed(1) + ',' + p.y.toFixed(1));
  $('crPoly').setAttribute('points', pts.join(' ')); $('crShade').setAttribute('d', `M0 0H${cr.page.sw * k}V${cr.page.sh * k}H0ZM${pts.join('L')}Z`);
  cr.grips.forEach((g, i) => {
    const c = spot(i); g.setAttribute('transform', `translate(${(c.x * k).toFixed(1)} ${(c.y * k).toFixed(1)})`);
    if (i > 3) { const a = P[i - 4], b = P[(i - 3) % 4], l = dist(a, b) || 1, x = (b.x - a.x) / l * 13, y = (b.y - a.y) / l * 13, n = g.lastChild; n.setAttribute('x1', -x); n.setAttribute('y1', -y); n.setAttribute('x2', x); n.setAttribute('y2', y); g.style.display = l < 90 ? 'none' : ''; }
  });
}
function loupe(i, e) {                                                // enlarged view of what is under the finger
  const lp = $('loupe'), x = lp.getContext('2d'), im = $('crImg'), S = lp.width, c = spot(i); if (!im.naturalWidth) return;
  const box = $('crStage').getBoundingClientRect(); lp.classList.toggle('right', e.clientX - box.left < 170 && e.clientY - box.top < 190); lp.hidden = false;
  const R = 34 / cr.k, s = S / (2 * R); x.fillStyle = '#000'; x.fillRect(0, 0, S, S); x.drawImage(im, (c.x - R), (c.y - R), 2 * R, 2 * R, 0, 0, S, S);
  x.strokeStyle = '#34d399'; x.lineWidth = 4; x.lineJoin = 'round'; x.beginPath(); cr.q.forEach((p, j) => x[j ? 'lineTo' : 'moveTo']((p.x - c.x) * s + S / 2, (p.y - c.y) * s + S / 2)); x.closePath(); x.stroke();
}
function chips() {
  const box = $('shapeChips'); box.textContent = '';
  for (const id of api.doc().mode === 'id' ? ['card', 'passport', 'a4', 'letter', 'free'] : ['a4', 'letter', 'card', 'passport', 'free']) {
    const b = el('button', '', SHAPE_NAMES[id]); b.setAttribute('aria-pressed', id === cr.shape); b.onclick = () => { cr.shape = id; cr.chosen = true; chips(); }; box.append(b);
    if (id === cr.shape) requestAnimationFrame(() => box.scrollTo({ left: b.offsetLeft - (box.clientWidth - b.offsetWidth) / 2 }));
  }
}
async function reguess() {                                            // the page size follows the corners until one is picked by hand
  if (cr.chosen || !isConvex(cr.q)) return; const c = cr;
  const a = await aspectOf(c.page, c.q).catch(() => 0); if (a && cr === c && !c.chosen) { c.shape = guessShape(a, api.doc().mode); chips(); }
}
$('crCancel').onclick = () => api.back();
$('crAuto').onclick = async () => {
  const c = cr; $('crAuto').disabled = true;
  try { const d = await findCorners(c.page, api.doc().mode); if (cr !== c) return; if (!d) return toast('No clear edges found. Place the dots by hand'); c.q = d.corners; if (!c.chosen) c.shape = d.shape; drawCrop(); chips(); } catch (e) { toast('That did not work. Place the dots by hand'); } finally { $('crAuto').disabled = false; }
};
$('crFull').onclick = () => { const { sw: w, sh: h } = cr.page; cr.q = [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: h }, { x: 0, y: h }]; cr.shape = 'free'; drawCrop(); chips(); };
$('crDone').onclick = () => {
  let q = cr.q; if (!isConvex(q)) q = orderCorners(q);
  if (!isConvex(q)) return toast('The four dots need to form a four-sided shape');
  const p = cr.page; p.corners = q.map(({ x, y }) => ({ x, y })); p.shape = cr.shape; samplesFor = ''; api.changed(p); api.back();
};
