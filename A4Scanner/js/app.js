// A4 Scanner: screens, the current document, saving and sharing.
import { $, el, icon, uid, toast, hideToast, busy, menu, confirmDanger, plural, fileSize } from './ui.js';
import { process, rerender, decode, pdfImage, pageJpeg, stamp, canvas, free } from './imaging.js';
import { computeSheets, buildPdf } from './output.js';
import { cam, setupCamera, startCamera, stopCamera, runCamera, pauseCamera, resetTracking, forgetLast } from './camera.js';
import { setupEditor, openPage, commitPage, openCrop, closeCrop, resizeEditor } from './editor.js';
import { store } from './store.js';
import { LANGS, readText, closeReader } from './ocr.js';

/* ---------- state ---------- */
let doc = null;                      // {id, name, mode: 'id' | 'doc', layout, size, note, ocr, created, updated, pages}
let library = [], cur = 'home', retake = null, stored = true;
const pref = (k, v) => { try { if (v === undefined) return localStorage.getItem('a4scanner:' + k); localStorage.setItem('a4scanner:' + k, v); } catch (e) {} return null; };
const LAYOUTS = { id: [['actual', 'Actual size'], ['large', 'Enlarged']], doc: [['full', 'Full page'], ['two', '2 per page'], ['four', '4 per page']] };

const scanName = i => {
  if (doc.mode !== 'id') return 'Page ' + (i + 1);
  return (i % 2 ? 'Back' : 'Front') + (doc.pages.length > 2 ? ' ' + ((i >> 1) + 1) : '');
};
function newDoc(mode) {
  const base = `${mode === 'id' ? 'ID card' : 'Scan'} ${new Date().toLocaleDateString('en-CA')}`; let name = base;
  for (let i = 2; library.some(d => d.name === name); i++) name = `${base} (${i})`;
  doc = { id: uid(), name, mode, layout: LAYOUTS[mode][0][0], size: pref('size') || 'standard', note: '', ocr: '', created: Date.now(), updated: Date.now(), pages: [] };
}
/* ---------- saving to this browser ---------- */
async function saveDoc(d = doc) {
  if (!d || !d.pages) return;
  d.updated = Date.now(); if (!library.includes(d)) library.unshift(d);
  const first = d.pages.find(p => p.thumb); d.thumb = first ? first.thumb : null; d.count = d.pages.length;
  if (!store.keep || !stored) return;
  const { pages, ...meta } = d;
  try { await store.putDoc({ ...meta, order: pages.map(p => p.id) }); } catch (e) { storageFailed(e); }
}
async function savePage(p) {
  if (!store.keep || !stored || !p.src || !p.out) return;
  const { ready, quick, thumbUrl, thumbRev, ...rest } = p;
  try { await store.putPage(rest); } catch (e) { storageFailed(e); }
}
function storageFailed(e) {
  if (!stored) return; stored = false;
  toast(e && e.name === 'QuotaExceededError' ? 'This device is out of space. Save your PDF before you leave' : 'Scans cannot be kept in this browser. Save your PDF before you leave', '', null, 7000);
}
async function removeDoc(d) { library = library.filter(x => x !== d); if (doc === d) doc = null; try { await store.delDoc(d.id); } catch (e) {} }

/* ---------- processing ---------- */
// p.ready is the promise of unfinished work on a page; the review and the PDF wait for it
function track(p, job, after) {
  const d = doc, mine = p.ready = job.then(async v => { if (p.ready === mine) p.ready = null; if (d.pages && d.pages.includes(p)) { await savePage(p); await saveDoc(d); } after && after(v); refreshSoon(); return v; },
    () => { if (p.ready === mine) p.ready = null; if (!p.out) { d.pages && d.pages.splice(d.pages.indexOf(p), 1); toast('That photo could not be processed'); if (cur === 'cam') camUI(); } refreshSoon(); });
  return mine;
}
const changed = p => { track(p, rerender(p)); refreshSoon(); };
function addPhoto(photo, at, outline) {
  const p = { id: uid(), doc: doc.id, mode: doc.mode, sw: photo.width, sh: photo.height, look: pref('look:' + doc.mode) || 'clean', tone: 0 };
  const k = 120 / Math.max(photo.width, photo.height), t = canvas(Math.round(photo.width * k), Math.round(photo.height * k)); t.getContext('2d').drawImage(photo, 0, 0, t.width, t.height); p.quick = t.toDataURL('image/jpeg', 0.7); free(t);
  if (at != null && doc.pages[at]) { const old = doc.pages[at]; doc.pages[at] = p; store.delPage(old.id).catch(() => {}); } else doc.pages.push(p);
  const found = track(p, process(p, photo, doc.mode, outline)); found.then(() => { delete p.quick; });
  return { page: p, found };
}

/* ---------- navigation ---------- */
function show(name) {
  if (cur === 'cam' && name !== 'cam') { pauseCamera(); if (name === 'home') stopCamera(); }
  if (cur === 'page' && name !== 'page') commitPage();
  if (cur === 'crop' && name !== 'crop') closeCrop();
  hideToast(); cur = name; document.body.dataset.s = name;
  for (const s of ['home', 'cam', 'review', 'page', 'crop']) $(s).hidden = s !== name;
}
function go(name, replace) { history[replace ? 'replaceState' : 'pushState']({ s: name }, ''); show(name); }
const back = () => history.back(), later = (...a) => setTimeout(() => toast(...a), 80);      // for messages after going back, which happens asynchronously
history.replaceState({ s: 'home' }, '');
window.addEventListener('popstate', e => {
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  const s = (e.state && e.state.s) || 'home', editing = cur === 'crop' ? lastPage : null;
  if (s === 'review' && cur === 'review') return back();                     // a retake leaves a second review entry behind: skip it
  if (s !== 'cam') retake = null;
  if (s === 'page' && doc && editing && doc.pages.includes(editing)) { show('page'); openPage(editing); } else if (s === 'review' && doc && doc.pages.length) { show('review'); drawReview(); } else if (s === 'cam' && doc) enterCam(true); else { if (s !== 'home') history.replaceState({ s: 'home' }, ''); goHome(); }
});
let lastPage = null;
const editPage = p => { lastPage = p; go('page'); openPage(p); };

/* ---------- home ---------- */
const when = t => { const d = new Date(t), days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5); return days === 0 ? 'Today ' + d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : days === 1 ? 'Yesterday' : d.toLocaleDateString([], { day: 'numeric', month: 'short', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }); };
let urls = [];
function goHome() {
  retake = null; show('home');
  if (doc) { const d = doc; doc = null; if (!d.pages.length) removeDoc(d); else if (store.keep && stored && !d.pages.some(p => p.ready)) delete d.pages; }       // reloaded from storage when opened again
  closeReader(); drawHome();
}
function drawHome() {
  urls.forEach(u => URL.revokeObjectURL(u)); urls = [];
  const list = $('docList'); list.textContent = '';
  for (const d of library.slice().sort((a, b) => b.updated - a.updated)) {
    const li = el('li'), b = el('button', 'open'), t = el('span', 't'), s = el('span'), m = el('button', 'iconBtn');
    if (d.thumb) { const u = URL.createObjectURL(d.thumb); urls.push(u); t.style.backgroundImage = `url(${u})`; }
    s.append(el('b', '', d.name), el('span', '', `${plural(d.count || 0, 'scan')}, ${when(d.updated)}`)); b.append(t, s); b.onclick = () => openDoc(d);
    m.innerHTML = icon('more'); m.setAttribute('aria-label', 'Options for ' + d.name);
    m.onclick = async () => { if (await confirmDanger(d.name, 'Delete this scan')) { await removeDoc(d); drawHome(); toast('Scan deleted'); } };
    li.append(b, m); list.append(li);
  }
  $('recent').hidden = !library.length; $('tips').hidden = !!library.length;
  $('keepNote').textContent = store.keep ? 'Scans stay in this browser. Nothing is uploaded.' : 'Scans are forgotten when you close this page. Nothing is uploaded.';
}
async function openDoc(d) {
  if (!d.pages) {
    try { const got = await store.pages(d.id), by = new Map(got.map(p => [p.id, p])); d.pages = (d.order || got.map(p => p.id)).map(id => by.get(id)).filter(Boolean); } catch (e) { return toast('This scan could not be opened'); }
    if (!d.pages.length) { await removeDoc(d); drawHome(); return toast('This scan is empty and was removed'); }
  }
  doc = d; go('review'); openReview();
}
$('settingsBtn').onclick = async () => {
  const a = await menu('Settings', [
    store.keep ? { id: 'off', icon: 'close', label: 'Stop keeping scans', note: 'Deletes the scans kept in this browser and forgets new ones when you close the page' } : { id: 'on', icon: 'ok', label: 'Keep scans in this browser', note: 'So you can come back to them. They never leave this device' },
    ...(library.length && store.keep ? [{ id: 'clear', icon: 'trash', label: 'Delete all scans', danger: true }] : [])
  ], 'Close');
  if (a === 'on') { store.keep = true; for (const d of library) if (d.pages) { for (const p of d.pages) await savePage(p); await saveDoc(d); } toast('Scans are kept in this browser'); }
  if (a === 'clear' || a === 'off') {
    if (library.length && !(await confirmDanger(`Delete ${plural(library.length, 'scan')} from this browser?`, 'Delete'))) return;
    if (a === 'off') store.keep = false; library = []; try { await store.clear(); } catch (e) {} toast(a === 'off' ? 'Scans are no longer kept' : 'All scans deleted');
  }
  drawHome();
};

/* ---------- camera ---------- */
async function begin(mode) { newDoc(mode); await enterCam(); }
async function enterCam(inPlace) {
  const from = cur; $('homeErr').hidden = true;
  if (inPlace) show('cam'); else go('cam', from === 'review');
  camUI(); resetTracking();
  if (!cam.on) {
    try { await startCamera(); } catch (e) {
      if (cur !== 'cam') return;
      const text = e && e.name === 'NotAllowedError' ? 'The camera is blocked for this page. Allow it in your browser settings, or use photos instead.' : 'No camera could be opened here. You can still scan from photos.';
      if (doc && doc.pages.length) { go('review', true); drawReview(); toast(text, '', null, 6000); } else { back(); $('homeErr').textContent = text; $('homeErr').hidden = false; }
      return;
    }
  }
  if (cur === 'cam') runCamera();
}
function camUI() {
  if (!doc) return;
  const n = doc.pages.length, i = retake != null ? retake : n, steps = $('steps'); steps.textContent = '';
  const chip = (cls, a, b) => { const s = el('div', 'step ' + cls), k = el('i'); if (a === 'ok') k.innerHTML = icon('ok'); else k.textContent = a; s.append(k, b); steps.append(s); };
  if (doc.mode === 'id') ['Front', 'Back'].forEach((t, k) => chip(k === i % 2 ? 'on' : k < i % 2 ? 'ok' : '', k < i % 2 ? 'ok' : k + 1, t)); else chip('on', i + 1, retake != null ? 'Retake' : 'Page');
  const last = doc.pages[n - 1]; $('doneBtn').hidden = !n; $('count').textContent = n;
  if (last && last.quick) $('lastThumb').style.backgroundImage = `url(${last.quick})`;
}
setupCamera({
  active: () => cur === 'cam', mode: () => doc ? doc.mode : 'doc', back: () => !!doc && doc.mode === 'id' && (retake != null ? retake : doc.pages.length) % 2 === 1,
  onShot(photo, outline) {
    const at = retake, { page: p, found } = addPhoto(photo, at, outline), i = doc.pages.indexOf(p); retake = null; camUI();
    const th = $('lastThumb'); th.classList.remove('pop'); void th.offsetWidth; th.classList.add('pop');
    found.then(ok => { if (ok === false && doc && doc.pages.includes(p) && (cur === 'cam' || cur === 'review')) { if (cur === 'cam') go('review', true); lastPage = p; go('crop'); openCrop(p); toast('No clear edges found. Place the dots by hand'); } });
    if (at != null || (doc.mode === 'id' && doc.pages.length % 2 === 0)) setTimeout(() => { if (cur === 'cam') { go('review', true); openReview(); } }, 450);
    else toast(`${scanName(i)} saved`, 'Retake', () => { if (!doc) return; const k = doc.pages.indexOf(p); if (k < 0) return; doc.pages.splice(k, 1); store.delPage(p.id).catch(() => {}); saveDoc(); forgetLast(); camUI(); }, 3500);
  }
});
$('modeId').onclick = () => begin('id');
$('modeDoc').onclick = () => begin('doc');
$('doneBtn').onclick = () => { retake = null; go('review', true); openReview(); };
$('camClose').onclick = () => { if (doc && doc.pages.length) { retake = null; go('review', true); openReview(); } else back(); };

/* ---------- photos ---------- */
async function importFiles(files) {
  const list = [...files]; if (!list.length) return;
  if (cur === 'home' || !doc) {
    const mode = await menu(list.length > 1 ? `What is in these ${list.length} photos?` : 'What is in this photo?', [{ id: 'id', icon: 'photos', label: 'ID card', note: 'Front and back on one A4 page' }, { id: 'doc', icon: 'text', label: 'Document or receipt', note: 'Every photo becomes a page' }]);
    if (!mode) return; newDoc(mode);
  }
  const at = retake; let bad = 0; const jobs = []; retake = null;
  await busy('Opening photos…', async say => {
    for (const [i, f] of list.entries()) {
      if (list.length > 1) say(`Opening photo ${i + 1} of ${list.length}…`);
      try { const job = addPhoto(await decode(f), i === 0 ? at : null); jobs.push(job); await job.found; } catch (e) { bad++; }
    }
  });
  if (bad) toast(bad === list.length ? 'These files could not be opened. Use JPG or PNG photos' : `${plural(bad, 'file')} could not be opened`, '', null, 6000);
  if (!doc.pages.length) { doc = null; return; }
  if (cur !== 'review') go('review', cur === 'cam');
  openReview();
  const miss = []; for (const j of jobs) if ((await j.found) === false && doc.pages.includes(j.page)) miss.push(j.page);
  if (miss.length && cur === 'review') { lastPage = miss[0]; go('crop'); openCrop(miss[0]); toast(miss.length > 1 ? `No clear edges in ${miss.length} photos. Tap each scan to set its corners` : 'No clear edges found. Place the dots by hand', '', null, 6000); }
}
$('homeImport').onclick = $('importBtn').onclick = () => $('file').click();
$('file').onchange = e => { const f = [...e.target.files]; e.target.value = ''; importFiles(f); };
$('homeImportLbl').textContent = matchMedia('(hover:hover) and (pointer:fine)').matches ? 'Choose photos, drop them here or paste' : 'Use photos instead';
const dropped = dt => [...(dt ? dt.files : [])].filter(f => /^image\/|^$/.test(f.type)), canDrop = () => ['home', 'cam', 'review'].includes(cur);
let dragDepth = 0;
addEventListener('dragenter', e => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files') && canDrop()) { dragDepth++; $('drop').hidden = false; } });
addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; $('drop').hidden = true; } });
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); dragDepth = 0; $('drop').hidden = true; if (!canDrop()) return; const f = dropped(e.dataTransfer); if (f.length) importFiles(f); else if (e.dataTransfer.files.length) toast('Only photos can be scanned'); });
addEventListener('paste', e => { const f = dropped(e.clipboardData); if (f.length && canDrop()) { e.preventDefault(); importFiles(f); } });

/* ---------- review ---------- */
let pdfReady = null, pdfGen = 0, drawGen = 0, soon = 0, seen = null;
function openReview() { if (!doc || !doc.pages.length) return goHome(); drawReview(); }
function refreshSoon() { clearTimeout(soon); soon = setTimeout(() => { if (cur === 'review') drawReview(); }, 40); }
const seg = (box, val) => box.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === val));
function drawReview() {
  if (!doc) return; if (!doc.pages.length) { back(); return; }
  if (document.activeElement !== $('fname')) $('fname').value = doc.name;
  if (document.activeElement !== $('note')) $('note').value = doc.note || '';
  const ls = $('layoutSeg'); if (ls.dataset.mode !== doc.mode) { ls.dataset.mode = doc.mode; ls.textContent = ''; for (const [v, t] of LAYOUTS[doc.mode]) { const b = el('button', '', t); b.dataset.v = v; ls.append(b); } }
  seg(ls, doc.layout); seg($('sizeSeg'), doc.size);
  $('ocrSwitch').setAttribute('aria-checked', !!doc.ocr); $('langRow').hidden = !doc.ocr; if (doc.ocr) $('lang').value = doc.ocr;
  $('stripHelp').textContent = doc.pages.length > 1 ? 'tap to edit, hold to move' : 'tap to edit';
  drawStrip(); drawSheets(); buildSoon(0);
}
function drawStrip() {
  const row = $('strip'), keep = row.scrollLeft; row.textContent = '';
  doc.pages.forEach((p, i) => {
    const b = el('button', 'scan'), t = el('span', 't');
    if (p.ready || !p.thumb) t.append(el('span', 'spin')); else { p.thumbUrl && p.thumbRev === p.rev || (p.thumbUrl && URL.revokeObjectURL(p.thumbUrl), p.thumbUrl = URL.createObjectURL(p.thumb), p.thumbRev = p.rev); t.style.backgroundImage = `url(${p.thumbUrl})`; }
    b.append(t, scanName(i)); b.onclick = () => { if (!justDragged && p.out) editPage(p); }; row.append(b);
  });
  const add = el('button', 'scan add'), t = el('span', 't'); t.innerHTML = icon('plus'); add.append(t, doc.mode === 'id' && doc.pages.length % 2 ? 'Add back' : 'Add'); add.onclick = () => { retake = null; enterCam(); }; row.append(add);
  row.scrollLeft = keep;
}
function drawSheets() {
  const gen = ++drawGen, box = $('sheets'), ready = doc.pages.every(p => p.out), sheets = computeSheets(doc), at = box.scrollLeft;
  const wide = matchMedia('(min-width:900px)').matches, W = (wide ? box.clientWidth : Math.min(innerWidth, 620)) - 48, H = wide ? Math.max(240, box.clientHeight - 24) : Math.max(230, innerHeight * 0.42);
  if (seen) seen.disconnect(); box.textContent = ''; $('dots').textContent = '';
  seen = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { seen.unobserve(e.target); drawSheet(e.target, e.target.sheet, gen).catch(() => {}); } }, { root: box, rootMargin: '0px 100%' });
  sheets.forEach((s, i) => {
    const wrap = el('div', 'sheetWrap'), c = el('canvas'), w = Math.min(W, H * s.w / s.h); c.sheet = s; c.css = w; c.style.width = w + 'px'; c.style.height = w * s.h / s.w + 'px'; c.width = c.height = 1;
    c.setAttribute('role', 'img'); c.setAttribute('aria-label', `PDF page ${i + 1} of ${sheets.length}`); wrap.append(c); box.append(wrap); seen.observe(c);
    if (sheets.length > 1 && sheets.length <= 20) $('dots').append(el('i'));
  });
  if (!sheets.length) { const w = el('div', 'sheetWrap'); w.append(el('div', 'spin')); box.append(w); }
  box.scrollLeft = at; markDot();
  const half = doc.mode === 'id' && doc.pages.length % 2, sized = doc.layout === 'actual' && doc.pages.some(p => p.shape === 'card' || p.shape === 'passport');
  $('pageNote').textContent = !ready ? 'Straightening…' : [plural(sheets.length, 'A4 page'), half ? 'back not scanned yet' : sized ? 'prints at actual size' : ''].filter(Boolean).join(', ');
}
async function drawSheet(c, sheet, gen) {
  const s = c.css * Math.min(2, devicePixelRatio || 1) / sheet.w, W = Math.round(sheet.w * s), H = Math.round(sheet.h * s), off = canvas(W, H), x = off.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.imageSmoothingQuality = 'high';
  for (const it of sheet.items) {
    const im = await decode(it.page.out, Math.max(it.w, it.h) * s * 1.5); if (gen !== drawGen) return free(im);
    x.save(); x.setTransform(s, 0, 0, s, it.x * s, (sheet.h - it.y - it.h) * s); x.beginPath(); if (it.r && x.roundRect) x.roundRect(0, 0, it.w, it.h, it.r); else x.rect(0, 0, it.w, it.h); x.clip();
    x.drawImage(im, 0, 0, it.w, it.h); if (doc && doc.note) { x.scale(it.w / im.width, it.h / im.height); stamp(x, im.width, im.height, doc.note); } x.restore(); free(im);
  }
  c.width = W; c.height = H; c.getContext('2d').drawImage(off, 0, 0); free(off);
}
const markDot = () => { const b = $('sheets'), i = Math.round(b.scrollLeft / (b.clientWidth || 1)); [...$('dots').children].forEach((d, j) => d.classList.toggle('on', i === j)); };
$('sheets').onscroll = markDot;

/* the PDF is always built ahead of the tap, because sharing must start straight from it */
let buildTimer = 0;
function buildSoon(ms) { clearTimeout(buildTimer); $('saveSize').textContent = ''; const gen = ++pdfGen; pdfReady = new Promise((ok, no) => { buildTimer = setTimeout(() => make(gen).then(ok, no), ms); }); pdfReady.then(b => { if (gen === pdfGen) $('saveSize').textContent = fileSize(b.size); }, () => {}); }
async function make(gen) {
  const d = doc, live = () => { if (gen !== pdfGen) throw new Error('stale'); };
  await Promise.all(d.pages.map(p => p.ready)); live();
  if (d.ocr) await recognise(d, live);
  const images = new Map(); for (const p of d.pages) { images.set(p, await pdfImage(p, d.size, d.note)); live(); }
  return buildPdf(computeSheets(d), images, d.name, !!d.ocr);
}
// waits for the newest build, however often it was restarted meanwhile
async function newestPdf() { for (;;) { const p = pdfReady; try { const b = await p; if (p === pdfReady) return b; } catch (e) { if (p === pdfReady) throw e; } } }

const pdfName = () => (doc.name.trim().replace(/[\\/:*?"<>|]+/g, '-').replace(/\.pdf$/i, '') || 'scan');
let canShare = false;
try { canShare = !!(navigator.canShare && navigator.canShare({ files: [new File([''], 'a.pdf', { type: 'application/pdf' })] })) && matchMedia('(pointer:coarse)').matches; } catch (e) {}
$('downloadBtn').hidden = !canShare; $('saveLbl').textContent = canShare ? 'Share PDF' : 'Download PDF';
if (!canShare) $('saveBtn').querySelector('use').setAttribute('href', '#i-down');
function download(blob, name) { const u = URL.createObjectURL(blob), a = el('a'); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); }
async function share(files, again) {
  try { await navigator.share({ files }); } catch (e) {
    if (e.name === 'AbortError') return;
    if (e.name === 'NotAllowedError' && !again) return toast('Your file is ready', 'Share', () => share(files, true), 15000);        // the tap was too long ago for the browser
    for (const f of files) download(f, f.name);
  }
}
async function getPdf() {
  let done = false; const p = newestPdf().finally(() => { done = true; }); p.catch(() => {}); await Promise.race([p, new Promise(r => setTimeout(r, 120))]);
  return done ? p : busy(doc.ocr ? 'Reading the text…' : 'Making your PDF…', () => p);
}
async function savePdf(viaShare) {
  try { const b = await getPdf(), name = pdfName() + '.pdf'; if (viaShare) await share([new File([b], name, { type: 'application/pdf' })]); else { download(b, name); toast('PDF saved to your downloads'); } } catch (e) { toast('The PDF could not be made. Try a smaller file size'); }
}
$('saveBtn').onclick = () => savePdf(canShare);
$('downloadBtn').onclick = () => savePdf(false);
async function saveImages(pages) {
  const d = doc, files = await busy('Preparing images…', async () => { const out = []; for (const p of pages) { if (p.ready) await p.ready; out.push(new File([await pageJpeg(p, d.note)], `${pdfName()}${d.pages.length > 1 ? ' - ' + scanName(d.pages.indexOf(p)) : ''}.jpg`, { type: 'image/jpeg' })); } return out; }).catch(() => null);
  if (!files) return toast('The images could not be made');
  if (canShare && navigator.canShare({ files })) return share(files);
  for (const f of files) { download(f, f.name); await new Promise(r => setTimeout(r, 250)); }
  toast(plural(files.length, 'image') + ' saved to your downloads');
}

/* options */
$('layoutSeg').onclick = e => { const b = e.target.closest('button'); if (b && b.dataset.v !== doc.layout) { doc.layout = b.dataset.v; saveDoc(); drawReview(); } };
$('sizeSeg').onclick = e => { const b = e.target.closest('button'); if (b && b.dataset.v !== doc.size) { doc.size = b.dataset.v; pref('size', doc.size); saveDoc(); seg($('sizeSeg'), doc.size); buildSoon(0); } };
$('fname').oninput = () => { doc.name = $('fname').value; buildSoon(600); };
$('fname').onchange = () => { if (!doc.name.trim()) { doc.name = 'Scan'; $('fname').value = doc.name; } saveDoc(); };
let noteTimer = 0;
$('note').oninput = () => { doc.note = $('note').value.trim(); clearTimeout(noteTimer); noteTimer = setTimeout(() => { if (doc) { drawSheets(); buildSoon(0); saveDoc(); } }, 350); };
for (const id of ['fname', 'note']) $(id).onkeydown = e => { if (e.key === 'Enter') e.target.blur(); };
$('revBack').onclick = back;
$('revMore').onclick = async () => {
  const a = await menu(doc.name, [{ id: 'text', icon: 'text', label: 'Copy the text', note: 'Reads the words in your scans' }, { id: 'images', icon: 'photos', label: doc.pages.length > 1 ? 'Save scans as images' : 'Save as an image' }, { id: 'delete', icon: 'trash', label: 'Delete this scan', danger: true }]);
  if (a === 'images') saveImages(doc.pages); else if (a === 'text') showText();
  else if (a === 'delete' && await confirmDanger(`Delete "${doc.name}"?`, 'Delete')) { const d = doc; await removeDoc(d); back(); later('Scan deleted'); }
};

/* pages: remove, move, retake */
function removePage(i) {
  const d = doc, p = d.pages[i], name = scanName(i); d.pages.splice(i, 1); store.delPage(p.id).catch(() => {}); saveDoc(); back();
  later(`${name} deleted`, 'Undo', async () => {
    d.pages ||= []; d.pages.splice(Math.min(i, d.pages.length), 0, p); await savePage(p); await saveDoc(d);
    if (doc === d && cur === 'review') drawReview(); else if (cur === 'home') { doc = d; go('review'); openReview(); }
  }, 6000);
}
function movePage(from, to) { const [p] = doc.pages.splice(from, 1); doc.pages.splice(to, 0, p); saveDoc(); }
setupEditor({ doc: () => doc, name: scanName, go: (n, p) => { lastPage = p; go(n); }, back, changed, remove: removePage, move: movePage, image: saveImages, prefer: l => pref('look:' + doc.mode, l),
  retake: i => { retake = i; forgetLast(); history.replaceState({ s: 'cam' }, ''); enterCam(true); } });

/* hold and drag a scan to reorder */
let justDragged = false;
(() => {
  const row = $('strip'); let it = null;
  const begin = () => { if (!it) return; it.on = true; it.el.classList.add('drag'); navigator.vibrate && navigator.vibrate(12); try { row.setPointerCapture(it.pid); } catch (e) {} };
  const stop = commit => {
    if (!it) return; clearTimeout(it.timer); const d = it; it = null; if (!d.on) return;
    d.el.classList.remove('drag'); justDragged = true; setTimeout(() => { justDragged = false; }, 50);
    if (commit && d.to !== d.from) movePage(d.from, d.to); drawReview();
  };
  row.addEventListener('pointerdown', e => {
    const b = e.target.closest('.scan:not(.add)'); if (!b || doc.pages.length < 2 || e.button) return;
    const all = [...row.querySelectorAll('.scan:not(.add)')]; it = { el: b, pid: e.pointerId, x: e.clientX, y: e.clientY, from: all.indexOf(b), to: all.indexOf(b), all, box: all.map(a => ({ x: a.offsetLeft + a.offsetWidth / 2, y: a.offsetTop + a.offsetHeight / 2, l: a.offsetLeft, t: a.offsetTop })), scroll: row.scrollLeft, touch: e.pointerType !== 'mouse' };
    if (it.touch) it.timer = setTimeout(begin, 260);
  });
  row.addEventListener('pointermove', e => {
    if (!it) return; const dx = e.clientX - it.x + row.scrollLeft - it.scroll, dy = e.clientY - it.y;
    if (!it.on) { if (Math.hypot(dx, dy) > 7) { if (it.touch) { clearTimeout(it.timer); it = null; } else begin(); } if (!it || !it.on) return; }
    it.el.style.transform = `translate(${dx}px,${dy}px) scale(1.06)`;
    const cx = it.box[it.from].x + dx, cy = it.box[it.from].y + dy; let best = 0, bd = Infinity; it.box.forEach((b, j) => { const d = Math.hypot(b.x - cx, (b.y - cy) * 1.2); if (d < bd) { bd = d; best = j; } }); it.to = best;
    it.all.forEach((a, j) => { if (j === it.from) return; const n = j > it.from && j <= best ? j - 1 : j < it.from && j >= best ? j + 1 : j; a.style.transform = n === j ? '' : `translate(${it.box[n].l - it.box[j].l}px,${it.box[n].t - it.box[j].t}px)`; });
    const r = row.getBoundingClientRect(); if (e.clientX < r.left + 40) row.scrollLeft -= 9; else if (e.clientX > r.right - 40) row.scrollLeft += 9;
  });
  row.addEventListener('pointerup', () => stop(true)); row.addEventListener('pointercancel', () => stop(false));
  row.addEventListener('touchmove', e => { if (it && it.on) e.preventDefault(); }, { passive: false });
  row.addEventListener('contextmenu', e => e.preventDefault());
})();

/* ---------- text ---------- */
for (const [v, t] of LANGS) { const o = el('option', '', t); o.value = v; $('lang').append(o); }
const guessLang = () => pref('lang') || ({ ms: 'msa', id: 'ind', fil: 'fil', tl: 'fil', ta: 'tam', hi: 'hin', ar: 'ara', ja: 'jpn', ko: 'kor', th: 'tha', vi: 'vie', es: 'spa', fr: 'fra', de: 'deu', it: 'ita', pt: 'por', nl: 'nld' })[navigator.language.slice(0, 2)] || 'eng';
const OCR_NOTE = $('ocrNote').textContent;
async function recognise(d, check = () => {}, say) {
  const lang = d.ocr || guessLang(), todo = d.pages.filter(p => p.out && !(p.ocr && p.ocr.lang === lang));
  for (const [i, p] of todo.entries()) {
    const text = todo.length > 1 ? `Reading scan ${i + 1} of ${todo.length}…` : 'Reading the text…'; $('ocrNote').textContent = text; say && say(text);
    const rev = p.rev, c = await decode(p.out, 2600), blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.92)); let got;
    try { got = await readText(blob, c.width, c.height, lang); } catch (e) { free(c); $('ocrNote').textContent = OCR_NOTE; e.ocr = true; throw e; }
    free(c); if (p.rev === rev) { p.ocr = got; if (d.pages && d.pages.includes(p)) await savePage(p); }
    check();
  }
  const n = d.pages.reduce((a, p) => a + (p.ocr ? p.ocr.words.length : 0), 0); $('ocrNote').textContent = d.ocr ? (n ? `${plural(n, 'word')} found` : 'No readable text found') : OCR_NOTE;
}
const ocrFailed = () => toast(navigator.onLine ? 'The text reader could not be loaded. Try again later' : 'The text reader needs a connection the first time', '', null, 6000);
$('ocrSwitch').onclick = () => {
  doc.ocr = doc.ocr ? '' : guessLang(); $('ocrSwitch').setAttribute('aria-checked', !!doc.ocr); $('langRow').hidden = !doc.ocr; $('lang').value = doc.ocr || 'eng'; if (!doc.ocr) $('ocrNote').textContent = OCR_NOTE;
  saveDoc(); watchOcr();
};
$('lang').onchange = () => { pref('lang', $('lang').value); doc.ocr = $('lang').value; saveDoc(); watchOcr(); };
function watchOcr() { const d = doc; buildSoon(0); pdfReady.catch(e => { if (e.ocr && d.ocr) { d.ocr = ''; saveDoc(d); ocrFailed(); if (doc === d && cur === 'review') drawReview(); } }); }
async function showText() {
  const d = doc;
  try { await busy('Reading the text…', async say => { await Promise.all(d.pages.map(p => p.ready)); await recognise(d, () => {}, say); }); } catch (e) { return ocrFailed(); }
  const t = d.pages.map(p => p.ocr ? p.ocr.text : '').filter(Boolean).join('\n\n'); if (!t) return toast('No readable text was found');
  $('textOut').value = t; $('textDlg').showModal(); $('textOut').scrollTop = 0;
}
$('textClose').onclick = () => $('textDlg').close();
$('textDlg').onclick = e => { if (e.target === $('textDlg')) $('textDlg').close(); };
$('textCopy').onclick = async () => { try { await navigator.clipboard.writeText($('textOut').value); } catch (e) { $('textOut').select(); document.execCommand('copy'); } $('textDlg').close(); toast('Text copied'); };

/* ---------- start ---------- */
let lastW = innerWidth, rz = 0;
addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { resizeEditor(); if (innerWidth !== lastW) { lastW = innerWidth; if (cur === 'review') drawSheets(); } }, 120); });
addEventListener('beforeunload', e => { if ((!store.keep || !stored) && library.some(d => d.pages && d.pages.length)) { e.preventDefault(); e.returnValue = ''; } });
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
(async () => {
  if (store.keep) try { library = [...library, ...await store.list()]; } catch (e) { stored = false; }
  drawHome();
  const m = new URLSearchParams(location.search).get('scan'); if (m) { history.replaceState({ s: 'home' }, '', location.pathname); if (m === 'id' || m === 'doc') begin(m); }
})();
