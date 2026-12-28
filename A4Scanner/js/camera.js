// Live camera: follows the page, decides when to take the picture, and hands over the sharpest frame.
import { $, icon } from './ui.js';
import { live, canvas, free } from './imaging.js';
import { dist, likeness, sharpness } from './vision.js';

const video = $('video'), overlay = $('overlay'), quadEl = $('quad'), hintEl = $('hint');
const HOLD_MS = 650, RING = 238.8;
let stream = null, track = null, running = 0, busyShot = false, devices = [], deviceId = null;
let prev = null, since = 0, prevSig = null, lastSig = null, lastShot = 0, smooth = null, det = null, missed = 0, reset = true, hintKey = '', noStill = false;
let api = {};                                        // {active(), mode(), back(), onShot(canvas, outline)}
export const cam = { auto: true, get on() { return !!stream; } };
export const setupCamera = a => { api = a; };

const setRing = f => { $('ring').style.strokeDashoffset = RING * (1 - Math.min(1, f)); };
function hint(text, cls, ic) {
  const key = text + '|' + cls; if (key === hintKey) return; hintKey = key;
  hintEl.hidden = !text; hintEl.className = cls || ''; hintEl.innerHTML = (ic ? icon(ic) : '') + '<span></span>'; hintEl.lastChild.textContent = text;
}
export function resetTracking(forget) { prev = prevSig = smooth = det = null; since = 0; missed = 0; reset = true; hintKey = '?'; quadEl.setAttribute('hidden', ''); setRing(0); if (forget) lastSig = null; }
export const forgetLast = () => { lastSig = null; };

export async function startCamera() {
  stopCamera();
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('nocam');
  const size = { width: { ideal: 3840 }, height: { ideal: 2160 } };
  stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: deviceId ? { deviceId: { exact: deviceId }, ...size } : { facingMode: { ideal: 'environment' }, ...size } });
  if (!api.active()) { stopCamera(); return; }                          // left the screen while the permission prompt was open
  noStill = false; track = stream.getVideoTracks()[0]; video.srcObject = stream; await video.play().catch(() => {});
  track.onended = () => { if (api.active()) hint('The camera stopped. Close it and open it again'); };
  const caps = track.getCapabilities ? track.getCapabilities() : {};
  $('torchBtn').hidden = !caps.torch; $('torchBtn').setAttribute('aria-pressed', 'false');
  if (caps.focusMode && caps.focusMode.includes('continuous')) track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
  const zoom = caps.zoom && caps.zoom.max >= 2 && caps.zoom.min <= 1; $('zoomBtn').hidden = !zoom; $('zoomBtn').textContent = '1×';
  try { devices = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput'); } catch (e) { devices = []; }
  $('swapBtn').hidden = devices.length < 2 || matchMedia('(pointer:coarse)').matches;
}
export function stopCamera() { running++; if (stream) { stream.getTracks().forEach(t => t.stop()); stream = track = null; video.srcObject = null; } }
export function runCamera() { video.play().catch(() => {}); loop(++running); }
export const pauseCamera = () => { running++; video.pause(); };

$('torchBtn').onclick = async () => { const on = $('torchBtn').getAttribute('aria-pressed') !== 'true'; try { await track.applyConstraints({ advanced: [{ torch: on }] }); $('torchBtn').setAttribute('aria-pressed', on); } catch (e) {} };
$('zoomBtn').onclick = async () => { const z = $('zoomBtn').textContent === '1×' ? 2 : 1; try { await track.applyConstraints({ advanced: [{ zoom: z }] }); $('zoomBtn').textContent = z + '×'; } catch (e) {} };
$('swapBtn').onclick = async () => {
  const now = track && track.getSettings().deviceId, i = devices.findIndex(d => d.deviceId === now); deviceId = devices[(i + 1) % devices.length].deviceId;
  try { await startCamera(); resetTracking(); runCamera(); } catch (e) { deviceId = null; hint('That camera could not be opened'); }
};
$('autoBtn').onclick = () => { cam.auto = !cam.auto; $('autoBtn').setAttribute('aria-pressed', cam.auto); since = 0; setRing(0); };
$('shutter').onclick = () => capture(false);

const wait = ms => new Promise(r => setTimeout(r, ms));
let small = null;
async function loop(id) {
  while (id === running) {
    const t = performance.now();
    if (api.active() && !document.hidden && !busyShot && stream && video.videoWidth) {
      try { await look(id); } catch (e) { await wait(400); }
    }
    await wait(Math.max(20, 80 - (performance.now() - t)));
  }
}
async function look(id) {
  const vw = video.videoWidth, vh = video.videoHeight, k = 320 / Math.max(vw, vh), w = Math.round(vw * k), h = Math.round(vh * k);
  small ||= canvas(w, h); if (small.width !== w || small.height !== h) { small.width = w; small.height = h; }
  const x = small.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'medium'; x.drawImage(video, 0, 0, w, h);
  const img = x.getImageData(0, 0, w, h), mode = api.mode();
  const r = await live.call('live', { img: { data: img.data, width: w, height: h }, mode, reset }, [img.data.buffer]); reset = false;
  if (id !== running || busyShot || !api.active()) return;
  follow(r, vw, vh, 1 / k, mode);
}
function follow({ det: d, light }, vw, vh, k, mode) {
  const back = api.back(), id = mode === 'id', now = performance.now();
  overlay.setAttribute('viewBox', `0 0 ${vw} ${vh}`); quadEl.setAttribute('stroke-width', Math.max(vw, vh) / 200);
  if (!d) {
    if (++missed > 3) {
      det = smooth = prev = prevSig = null; since = 0; setRing(0); quadEl.setAttribute('hidden', '');
      if (light < 38) hint($('torchBtn').hidden ? 'It is dark here. Find more light' : 'It is dark here. Turn on the torch');
      else hint(id ? `Point at the ${back ? 'back' : 'front'} of the card` : 'Point at the page, all four corners in view');
    }
    return;
  }
  missed = 0; const pts = d.pts.map(p => ({ x: p.x * k, y: p.y * k })), diag = Math.hypot(vw, vh);
  det = { ...d, pts };
  smooth = smooth ? smooth.map((p, i) => dist(p, pts[i]) > diag * 0.12 ? pts[i] : { x: p.x + (pts[i].x - p.x) * 0.55, y: p.y + (pts[i].y - p.y) * 0.55 }) : pts;
  quadEl.removeAttribute('hidden'); quadEl.setAttribute('points', smooth.map(p => p.x.toFixed(1) + ',' + p.y.toFixed(1)).join(' '));
  const moved = prev ? Math.max(...pts.map((p, i) => dist(p, prev[i]))) / diag : 1;
  const calm = moved < 0.014 && prevSig && likeness(d.sig, prevSig) > 0.8;
  if (!calm) since = moved < 0.035 && prevSig ? Math.min(now, since + 260) : now;       // one shaky frame costs a little time, real movement starts over
  prev = pts; prevSig = d.sig;
  const fresh = !lastSig || likeness(d.sig, lastSig) < 0.74, held = now - since, long = Math.max(dist(pts[0], pts[1]), dist(pts[1], pts[2]));
  quadEl.classList.toggle('hold', held > 150 && fresh); quadEl.classList.toggle('done', !fresh);
  if (d.edge) { since = now; setRing(0); hint(id ? 'Move back so the whole card is in view' : 'Move back so the whole page is in view'); return; }
  if (!fresh) {
    setRing(0);
    if (back) hint('Now flip the card over', 'flip', 'flip'); else hint(id ? 'Saved. Next card, or tap Done' : 'Saved. Next page, or tap Done', '', 'ok');
    return;
  }
  if (d.area < (id ? 0.045 : 0.13) || long < Math.min(id ? 420 : 640, Math.max(vw, vh) * 0.3)) { since = now; setRing(0); hint('Move closer'); return; }
  if (!cam.auto) { setRing(0); hint(id ? 'Card found. Tap the button to scan' : 'Page found. Tap the button to scan', 'good'); return; }
  setRing(held / HOLD_MS); hint('Hold still…', 'good');
  if (held >= HOLD_MS && Date.now() - lastShot > 1200) capture(true);
}

const grabFrame = () => { const c = canvas(video.videoWidth, video.videoHeight); c.getContext('2d', { willReadFrequently: true }).drawImage(video, 0, 0); return c; };
function focus(c, q) {                               // sharpness of a window around the middle of the page, at full resolution
  const s = Math.min(560, c.width, c.height), cx = q ? q.reduce((a, p) => a + p.x, 0) / 4 : c.width / 2, cy = q ? q.reduce((a, p) => a + p.y, 0) / 4 : c.height / 2;
  const x = Math.max(0, Math.min(c.width - s, cx - s / 2)) | 0, y = Math.max(0, Math.min(c.height - s, cy - s / 2)) | 0, d = c.getContext('2d', { willReadFrequently: true }).getImageData(x, y, s, s);
  return sharpness(d, [{ x: 0, y: 0 }, { x: s, y: 0 }, { x: s, y: s }, { x: 0, y: s }]);
}
// a real still photo where the video stream is low-resolution and the browser offers one (mostly Android)
async function still() {
  if (noStill || !('ImageCapture' in window) || !track || Math.max(video.videoWidth, video.videoHeight) >= 2560) return null;
  try {
    const blob = await Promise.race([new ImageCapture(track).takePhoto(), wait(2500).then(() => { throw new Error('slow'); })]), b = await createImageBitmap(blob);
    if (Math.max(b.width, b.height) < Math.max(video.videoWidth, video.videoHeight) * 1.25 || (b.width > b.height) !== (video.videoWidth > video.videoHeight)) { b.close(); noStill = true; return null; }
    const k = Math.min(1, 4000 / Math.max(b.width, b.height)), c = canvas(Math.round(b.width * k), Math.round(b.height * k)); c.getContext('2d', { willReadFrequently: true }).drawImage(b, 0, 0, c.width, c.height); b.close(); return c;
  } catch (e) { noStill = true; return null; }                                  // slow or refused once: use video frames from now on
}
export async function capture(isAuto) {
  if (busyShot || !stream || !video.videoWidth) return;
  busyShot = true;
  try {
    const at = det, sig = det && det.sig, steady = performance.now() - since > 250; let best = await still(); const photo = !!best;
    if (!best) for (let i = 0, top = -1; i < 3; i++) {                                   // sharpest of three frames
      const c = grabFrame(), s = focus(c, at && at.pts);
      if (s > top) { top = s; if (best) free(best); best = c; } else free(c);
      if (i < 2) await wait(60);
    }
    $('flash').classList.remove('go'); void $('flash').offsetWidth; $('flash').classList.add('go');
    navigator.vibrate && navigator.vibrate(30);
    lastSig = sig || null; lastShot = Date.now(); since = performance.now(); setRing(0);
    api.onShot(best, at && steady && !photo ? at.pts : null);                 // a still photo frames the scene differently, so it is searched afresh
  } finally { busyShot = false; }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && api.active && api.active() && stream) video.play().catch(() => {}); });
