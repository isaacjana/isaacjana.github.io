/* PDF Tools — core helpers shared by every tool.
 * Everything runs in the browser: files are read with FileReader/Blob APIs,
 * edited with pdf-lib and rendered with pdf.js. Nothing is uploaded. */
(function () {
  'use strict';
  const PT = (window.PT = window.PT || {});

  // ───────────────────────── DOM helpers ─────────────────────────
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function h(html) {
    const t = document.createElement('template');
    t.innerHTML = html.trim();
    return t.content.firstElementChild;
  }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  function debounce(fn, ms) {
    let t;
    return function (...a) { clearTimeout(t); t = setTimeout(() => fn.apply(this, a), ms); };
  }
  Object.assign(PT, { $, $$, esc, h, sleep, frame, clamp, debounce });

  // ───────────────────────── icons ─────────────────────────
  // Small stroke icon set (24×24, currentColor).
  const P = {
    merge: '<path d="M8 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3"/><path d="M16 3h3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-3"/><path d="M12 8v8M8 12h8"/>',
    split: '<path d="M4 4h6v16H4zM14 4h6v16h-6z"/><path d="M12 2v20" stroke-dasharray="2 2"/>',
    organize: '<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="9" rx="1"/><rect x="3" y="15" width="7" height="6" rx="1"/><rect x="14" y="15" width="7" height="6" rx="1"/>',
    rotate: '<path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 4v5h-5"/>',
    rotateL: '<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>',
    extract: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M12 18v-6M9 15l3 3 3-3"/>',
    compress: '<path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"/>',
    repair: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.2L3 17.8V21h3.2l6.3-6.3a4 4 0 0 0 5.2-5.4l-2.6 2.6-2.8-.4-.4-2.8z"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="M21 15l-5-5L5 21"/>',
    toImage: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><circle cx="9.5" cy="12.5" r="1.5"/><path d="M20 17l-3.5-3.5L8 22"/>',
    camera: '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>',
    text: '<path d="M4 7V4h16v3M9 20h6M12 4v16"/>',
    word: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13l1.5 5 2.5-4 2.5 4 1.5-5"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    sign: '<path d="M3 17c3-1 4-6 6-6s1 5 3 5 2-3 4-3 2 2 5 2"/><path d="M3 21h18"/>',
    watermark: '<path d="M12 2.7l5.7 5.7a8 8 0 1 1-11.3 0z"/>',
    numbers: '<path d="M4 9h16M4 15h16M10 3 8 21M16 3l-2 18"/>',
    crop: '<path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M18 22V8a2 2 0 0 0-2-2H2"/>',
    form: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M7 8h10M7 12h10M7 16h6"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    unlock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.8-1.2"/>',
    redact: '<rect x="3" y="5" width="18" height="4" rx="1" fill="currentColor"/><path d="M3 13h10M3 17h14"/><rect x="15" y="12" width="6" height="7" rx="1" fill="currentColor"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
    compare: '<path d="M10 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h5M14 3h5a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-5M12 1v22"/>',
    flatten: '<path d="M12 3 2 8l10 5 10-5z"/><path d="M2 16l10 5 10-5"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    back: '<path d="M19 12H5M12 19l-7-7 7-7"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    grip: '<circle cx="9" cy="6" r="1.2"/><circle cx="15" cy="6" r="1.2"/><circle cx="9" cy="12" r="1.2"/><circle cx="15" cy="12" r="1.2"/><circle cx="9" cy="18" r="1.2"/><circle cx="15" cy="18" r="1.2"/>',
    undo: '<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-15-6.7L3 13"/>',
    cursor: '<path d="m4 4 7 17 2.5-7.5L21 11z"/>',
    pen: '<path d="M3 21c3-6 6-9 9-12l3 3c-3 3-6 6-12 9z"/><path d="m15 6 3 3M17 4l3 3"/>',
    square: '<rect x="4" y="5" width="16" height="14" rx="1"/>',
    whiteout: '<rect x="4" y="5" width="16" height="14" rx="1" fill="currentColor" fill-opacity=".15"/><path d="M8 12h8"/>',
    highlight: '<path d="m9 11-6 6v3h9l3-3"/><path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
    zap: '<path d="M13 2 3 14h9l-1 8 10-12h-9z"/>',
    wifiOff: '<path d="M2 2l20 20M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 5.2-2.8M19 13a10 10 0 0 0-2.3-1.6M12 20h.01"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
    share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>',
    eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
    reverse: '<path d="M7 4v16M7 20l-4-4M7 20l4-4M17 20V4M17 4l-4 4M17 4l4 4"/>',
    blank: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/>',
    duplicate: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M4 16V5a2 2 0 0 1 2-2h11"/>',
    selectAll: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="m8 12 3 3 5-6"/>',
    tag: '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L2 12V2h10l8.6 8.6a2 2 0 0 1 0 2.8z"/><circle cx="7" cy="7" r="1.5"/>',
    left: '<path d="m15 18-6-6 6-6"/>',
    right: '<path d="m9 18 6-6-6-6"/>',
  };
  const icon = (name, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${P[name] || P.blank}</svg>`;
  PT.icon = icon;

  // ───────────────────────── libraries (lazy) ─────────────────────────
  const LIBS = {
    pdflib: {
      // @cantoo/pdf-lib is a maintained pdf-lib fork with real encryption/decryption.
      urls: ['https://cdn.jsdelivr.net/npm/@cantoo/pdf-lib@2.11.1/dist/pdf-lib.min.js', 'https://unpkg.com/@cantoo/pdf-lib@2.11.1/dist/pdf-lib.min.js'],
      ok: () => window.PDFLib && window.PDFLib.PDFDocument,
    },
    pdfjs: {
      urls: ['https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js', 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js'],
      ok: () => window.pdfjsLib,
      init(url) { window.pdfjsLib.GlobalWorkerOptions.workerSrc = url.replace(/pdf\.min\.js$/, 'pdf.worker.min.js'); },
    },
    jszip: {
      urls: ['https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js', 'https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js'],
      ok: () => window.JSZip,
    },
  };
  const loading = {};
  function loadScript(url) {
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = url; s.async = true; s.crossOrigin = 'anonymous';
      s.onload = () => res(); s.onerror = () => { s.remove(); rej(new Error('Failed to load ' + url)); };
      document.head.appendChild(s);
    });
  }
  function need(...names) {
    return Promise.all(names.map((n) => {
      const lib = LIBS[n];
      if (lib.ok()) return Promise.resolve();
      if (!loading[n]) {
        loading[n] = (async () => {
          let lastErr;
          for (const url of lib.urls) {
            try {
              await loadScript(url);
              if (lib.ok()) { if (lib.init) lib.init(url); return; }
            } catch (e) { lastErr = e; }
          }
          delete loading[n];
          console.warn(lastErr);
          throw new Error('Could not load the PDF engine. Check your connection and try again.');
        })();
      }
      return loading[n];
    }));
  }
  PT.need = need;

  // ───────────────────────── formatting ─────────────────────────
  PT.fmtSize = (b) => (b < 1024 ? b + ' B' : b < 1048576 ? (b / 1024).toFixed(b < 10240 ? 1 : 0) + ' KB' : (b / 1048576).toFixed(b < 10485760 ? 2 : 1) + ' MB');
  PT.plural = (n, w, pl) => `${n} ${n === 1 ? w : pl || w + 's'}`;
  PT.baseName = (name) => (String(name || 'document').replace(/\.[^.]+$/, '').replace(/[\\/:*?"<>|]+/g, '_').trim() || 'document');
  PT.isPdf = (f) => /pdf$/i.test(f.type) || /\.pdf$/i.test(f.name);
  PT.isImage = (f) => /^image\//i.test(f.type) || /\.(jpe?g|png|webp|gif|bmp|heic|heif|avif)$/i.test(f.name);

  // Parse "1-3, 5, 8-" style ranges. Returns { groups: [[0,1,2],[4],[7,8,9]], error }
  PT.parseRanges = function (str, total) {
    const groups = [];
    const parts = String(str || '').split(/[,;]+/).map((s) => s.trim()).filter(Boolean);
    for (const p of parts) {
      const m = p.match(/^(\d*)\s*(?:-|–|to)\s*(\d*)$/i);
      let a, b;
      if (m) {
        a = m[1] ? parseInt(m[1], 10) : 1;
        b = m[2] ? parseInt(m[2], 10) : total;
      } else if (/^\d+$/.test(p)) {
        a = b = parseInt(p, 10);
      } else if (/^(last|end)$/i.test(p)) {
        a = b = total;
      } else {
        return { groups: [], error: `“${p}” isn't a page or range.` };
      }
      if (a < 1 || b < 1 || a > total || b > total) return { groups: [], error: `Pages must be between 1 and ${total}.` };
      const g = [];
      if (a <= b) for (let i = a; i <= b; i++) g.push(i - 1);
      else for (let i = a; i >= b; i--) g.push(i - 1);
      groups.push(g);
    }
    return { groups, error: null };
  };
  // Turn a sorted list of 0-based indices back into "1-3, 5"
  PT.toRanges = function (idx) {
    const s = [...new Set(idx)].sort((a, b) => a - b);
    const out = [];
    for (let i = 0; i < s.length; i++) {
      let j = i;
      while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++;
      out.push(i === j ? `${s[i] + 1}` : `${s[i] + 1}-${s[j] + 1}`);
      i = j;
    }
    return out.join(', ');
  };

  // ───────────────────────── toasts ─────────────────────────
  PT.toast = function (msg, type = 'info', ms = 4200) {
    const box = $('#toasts');
    const el = h(`<div class="toast ${type === 'error' ? 'err' : type === 'success' ? 'ok' : ''}" role="status"><span>${esc(msg)}</span></div>`);
    box.appendChild(el);
    setTimeout(() => { el.style.transition = 'opacity .3s'; el.style.opacity = '0'; setTimeout(() => el.remove(), 320); }, ms);
  };

  // ───────────────────────── dialog ─────────────────────────
  // PT.dialog({ title, body (html|Element), buttons: [{label, value, primary}], onOpen(dlg) }) → Promise<value|null>
  PT.dialog = function ({ title, body, buttons = [{ label: 'OK', value: true, primary: true }], onOpen, wide }) {
    return new Promise((resolve) => {
      const dlg = h(`<dialog class="dlg"${wide ? ' style="width:min(720px,calc(100vw - 24px))"' : ''}>
        <form method="dialog">
          <div class="dlg-head"><h2>${esc(title)}</h2><button type="button" class="btn ghost icon" data-close aria-label="Close">${icon('x')}</button></div>
          <div class="dlg-body"></div>
          <div class="dlg-foot"></div>
        </form></dialog>`);
      const bodyEl = $('.dlg-body', dlg);
      if (typeof body === 'string') bodyEl.innerHTML = body; else if (body) bodyEl.appendChild(body);
      const foot = $('.dlg-foot', dlg);
      let result = null;
      buttons.forEach((b) => {
        const btn = h(`<button type="${b.primary ? 'submit' : 'button'}" class="btn ${b.primary ? 'primary' : ''}">${esc(b.label)}</button>`);
        btn.addEventListener('click', (e) => {
          // validate() is synchronous: return false to keep the dialog open
          if (b.validate && !b.validate(dlg)) { e.preventDefault(); return; }
          result = typeof b.value === 'function' ? b.value(dlg) : b.value;
          if (!b.primary) dlg.close();
        });
        foot.appendChild(btn);
      });
      $('[data-close]', dlg).addEventListener('click', () => { result = null; dlg.close(); });
      dlg.addEventListener('close', () => { dlg.remove(); resolve(result); });
      document.body.appendChild(dlg);
      dlg.showModal();
      if (onOpen) onOpen(dlg);
      const first = $('input, select, textarea', bodyEl);
      if (first) setTimeout(() => first.focus(), 30);
    });
  };

  PT.askPassword = function (name, wrong) {
    return PT.dialog({
      title: 'Password required',
      body: `<p>${wrong ? '<b style="color:var(--accent)">That password didn’t work.</b> ' : ''}“${esc(name)}” is password-protected. Enter its password to open it. The password never leaves your device.</p>
             <input class="input" type="password" name="pw" autocomplete="off" placeholder="Password" aria-label="Password">`,
      buttons: [{ label: 'Skip file', value: null }, { label: 'Open', primary: true, value: (d) => $('input', d).value }],
    });
  };

  // ───────────────────────── document model ─────────────────────────
  let uid = 0;
  PT.uid = () => ++uid;

  class PdfDoc {
    constructor(file, bytes) {
      this.id = PT.uid();
      this.kind = 'pdf';
      this.file = file;
      this.name = file.name;
      this.size = file.size;
      this.bytes = bytes; // Uint8Array, always decrypted
      this.numPages = 0;
      this.wasEncrypted = false;
      this.libBroken = false; // pdf-lib couldn't parse it (pdf.js may still render it)
      this._js = null;
    }
    js() {
      if (!this._js) {
        this._js = need('pdfjs').then(() => window.pdfjsLib.getDocument({ data: this.bytes.slice(), isEvalSupported: false, disableFontFace: false }).promise);
        this._js.catch(() => { this._js = null; });
      }
      return this._js;
    }
    async lib(opts) {
      await need('pdflib');
      if (this.libBroken) throw new Error(`“${this.name}” is damaged and can’t be edited. Try the Repair PDF tool first.`);
      return window.PDFLib.PDFDocument.load(this.bytes, Object.assign({ updateMetadata: false }, opts));
    }
    async pageSize(i) {
      const pdf = await this.js();
      const pg = await pdf.getPage(i + 1);
      const vp = pg.getViewport({ scale: 1 });
      return { w: vp.width, h: vp.height, rotate: pg.rotate };
    }
    destroy() {
      if (this._js) this._js.then((d) => d.destroy()).catch(() => {});
      this._js = null;
    }
  }
  PT.PdfDoc = PdfDoc;

  // Remove the leftovers of a decrypted file's security handler so it saves unencrypted.
  function stripEncryption(doc) {
    const { PDFName, PDFDict, PDFRawStream } = window.PDFLib;
    for (const [ref, obj] of doc.context.enumerateIndirectObjects()) {
      const dict = obj instanceof PDFDict ? obj : obj instanceof PDFRawStream ? obj.dict : null;
      if (!dict) continue;
      const isSec = dict.get(PDFName.of('Filter')) === PDFName.of('Standard') && dict.has(PDFName.of('O')) && dict.has(PDFName.of('U'));
      const isXref = dict.get(PDFName.of('Type')) === PDFName.of('XRef');
      if (isSec || isXref) doc.context.delete(ref);
    }
    delete doc.context.trailerInfo.Encrypt;
  }
  PT.stripEncryption = stripEncryption;

  const isEncErr = (e) => e && (e.name === 'EncryptedPDFError' || /encrypt/i.test(e.message || ''));
  const isPwErr = (e) => e && /password/i.test(e.message || '');

  // Open a PDF File → PdfDoc (prompts for a password when needed). Returns null if the user skips.
  PT.openPdf = async function (file, { askPassword = true } = {}) {
    await need('pdflib');
    const { PDFDocument } = window.PDFLib;
    let bytes = new Uint8Array(await file.arrayBuffer());
    const doc = new PdfDoc(file, bytes);
    try {
      const d = await PDFDocument.load(bytes, { updateMetadata: false });
      doc.numPages = d.getPageCount();
    } catch (e) {
      if (isEncErr(e)) {
        // Owner-password-only files open with an empty user password.
        let d = null, pw = '', wrong = false;
        try { d = await PDFDocument.load(bytes, { password: '', updateMetadata: false }); } catch (e2) { if (!isPwErr(e2) && !isEncErr(e2)) throw e2; }
        while (!d) {
          if (!askPassword) throw new Error(`“${file.name}” is password-protected.`);
          pw = await PT.askPassword(file.name, wrong);
          if (pw == null) return null;
          try { d = await PDFDocument.load(bytes, { password: pw, updateMetadata: false }); } catch (e3) { wrong = true; }
        }
        stripEncryption(d);
        doc.bytes = bytes = await d.save();
        doc.numPages = d.getPageCount();
        doc.wasEncrypted = true;
        doc.password = pw;
      } else {
        // pdf-lib can't parse it. pdf.js is more forgiving: keep it for viewing/repair.
        try {
          const pdf = await doc.js();
          doc.numPages = pdf.numPages;
          doc.libBroken = true;
        } catch (e4) {
          throw new Error(`“${file.name}” isn’t a valid PDF or is badly damaged.`);
        }
      }
    }
    if (!doc.numPages) throw new Error(`“${file.name}” has no pages.`);
    return doc;
  };

  // Images: decode once (EXIF orientation applied by the browser).
  PT.openImage = async function (file) {
    let bmp;
    try {
      bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch (e) {
      // Some browsers can only decode via <img> (or not at all, e.g. HEIC outside Safari)
      bmp = await new Promise((res, rej) => {
        const img = new Image();
        const url = URL.createObjectURL(file);
        img.onload = () => { res(img); };
        img.onerror = () => { URL.revokeObjectURL(url); rej(new Error(`Can’t read “${file.name}”. Try a JPG or PNG.`)); };
        img.src = url;
      });
    }
    const w = bmp.width || bmp.naturalWidth, hgt = bmp.height || bmp.naturalHeight;
    return { kind: 'image', id: PT.uid(), file, name: file.name, size: file.size, bmp, width: w, height: hgt, numPages: 1, rot: 0, isPng: /png/i.test(file.type) || /\.png$/i.test(file.name) };
  };

  // ───────────────────────── rendering ─────────────────────────
  // Render page (0-based) to a canvas. Either scale or width (CSS px) may be given.
  PT.renderPage = async function (doc, idx, { scale, width, maxSide, canvas, background = '#fff' } = {}) {
    const pdf = await doc.js();
    const page = await pdf.getPage(idx + 1);
    const base = page.getViewport({ scale: 1 });
    let s = scale || 1;
    if (width) s = width / base.width;
    if (maxSide) s = Math.min(s, maxSide / Math.max(base.width, base.height));
    const vp = page.getViewport({ scale: s });
    canvas = canvas || document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(vp.width));
    canvas.height = Math.max(1, Math.round(vp.height));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    page.cleanup();
    return { canvas, viewport: vp, base, page };
  };

  // Thumbnail cache + queue (object URLs of small JPEGs).
  const thumbCache = new Map();
  let active = 0;
  const queue = [];
  function pump() {
    while (active < 2 && queue.length) {
      const job = queue.shift();
      active++;
      job().finally(() => { active--; pump(); });
    }
  }
  PT.thumb = function (doc, idx, size = 220) {
    const key = `${doc.id}:${idx}:${size}`;
    if (thumbCache.has(key)) return thumbCache.get(key);
    const p = new Promise((resolve, reject) => {
      queue.push(async () => {
        try {
          const dpr = Math.min(2, window.devicePixelRatio || 1);
          if (doc.kind === 'image') {
            const c = document.createElement('canvas');
            const s = Math.min(1, (size * dpr) / Math.max(doc.width, doc.height));
            c.width = Math.max(1, Math.round(doc.width * s)); c.height = Math.max(1, Math.round(doc.height * s));
            const ctx = c.getContext('2d');
            ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
            ctx.drawImage(doc.bmp, 0, 0, c.width, c.height);
            const b = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85));
            resolve({ url: URL.createObjectURL(b), w: c.width, h: c.height });
            return;
          }
          const { canvas } = await PT.renderPage(doc, idx, { maxSide: size * dpr });
          const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.82));
          resolve({ url: URL.createObjectURL(blob), w: canvas.width, h: canvas.height });
          canvas.width = canvas.height = 0;
        } catch (e) { thumbCache.delete(key); reject(e); }
      });
      pump();
    });
    thumbCache.set(key, p);
    return p;
  };
  PT.forgetThumbs = function (doc) {
    for (const [k, p] of thumbCache) {
      if (k.startsWith(doc.id + ':')) { p.then((t) => URL.revokeObjectURL(t.url)).catch(() => {}); thumbCache.delete(k); }
    }
  };

  // Lazy-load thumbnails into <img data-doc data-page> elements when they scroll into view.
  const docsById = new Map();
  PT.registerDoc = (d) => docsById.set(d.id, d);
  const io = 'IntersectionObserver' in window ? new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (!en.isIntersecting) return;
      io.unobserve(en.target);
      loadThumb(en.target);
    });
  }, { rootMargin: '300px' }) : null;
  function loadThumb(img) {
    const d = docsById.get(+img.dataset.doc);
    if (!d) return;
    PT.thumb(d, +img.dataset.page || 0, +img.dataset.size || 220).then((t) => {
      img.onload = () => { img.classList.add('loaded'); if (img._fit) img._fit(); };
      img.src = t.url;
    }).catch(() => { img.alt = 'Preview unavailable'; });
  }
  PT.observeThumbs = function (root) {
    $$('img[data-doc]', root).forEach((img) => { if (img.src) return; if (io) io.observe(img); else loadThumb(img); });
  };

  // Fit a (possibly rotated) image inside its box.
  PT.fitRotated = function (img, rot, box) {
    const fit = () => {
      const bw = box.clientWidth * 0.86, bh = box.clientHeight * 0.88;
      const iw = img.naturalWidth || 3, ih = img.naturalHeight || 4;
      const r = ((rot % 360) + 360) % 360;
      const ew = r % 180 ? ih : iw, eh = r % 180 ? iw : ih;
      const s = Math.min(bw / ew, bh / eh);
      img.style.width = iw * s + 'px';
      img.style.height = ih * s + 'px';
      img.style.transform = `rotate(${r}deg)`;
    };
    img._fit = fit;
    if (img.complete && img.naturalWidth) fit();
  };

  // ───────────────────────── sortable (mouse + touch handle) ─────────────────────────
  PT.sortable = function (container, { item = '.sortable', onMove }) {
    // native image/link dragging would cancel our pointer stream
    container.addEventListener('dragstart', (e) => { if (e.target.closest(item)) e.preventDefault(); });
    container.addEventListener('pointerdown', (e) => {
      const el = e.target.closest(item);
      if (!el || !container.contains(el) || e.button > 0) return;
      if (e.target.closest('button:not(.grip), input, select, textarea, a, [contenteditable="true"]')) return;
      const onHandle = !!e.target.closest('.grip');
      if (e.pointerType !== 'mouse' && !onHandle) return;
      const sx = e.clientX, sy = e.clientY;
      let dragging = false, ghost = null, ox = 0, oy = 0, from = -1, raf = 0, lastEv = null;
      const siblings = () => $$(item, container);
      const start = () => {
        dragging = true;
        from = siblings().indexOf(el);
        const r = el.getBoundingClientRect();
        ox = sx - r.left; oy = sy - r.top;
        ghost = el.cloneNode(true);
        ghost.classList.add('drag-ghost');
        ghost.style.width = r.width + 'px';
        ghost.style.height = r.height + 'px';
        document.body.appendChild(ghost);
        el.classList.add('dragging');
        document.body.style.userSelect = 'none';
      };
      const tick = () => {
        raf = 0;
        if (!lastEv) return;
        const ev = lastEv;
        ghost.style.transform = `translate(${ev.clientX - ox}px, ${ev.clientY - oy}px)`;
        const under = document.elementFromPoint(ev.clientX, ev.clientY);
        const target = under && under.closest(item);
        if (target && target !== el && container.contains(target)) {
          const r = target.getBoundingClientRect();
          const sameRow = Math.abs(r.top - el.getBoundingClientRect().top) < r.height / 2;
          const after = sameRow ? ev.clientX > r.left + r.width / 2 : ev.clientY > r.top + r.height / 2;
          if (after) target.after(el); else target.before(el);
        }
        // auto-scroll
        const edge = 70;
        if (ev.clientY < edge) window.scrollBy(0, -12);
        else if (ev.clientY > innerHeight - edge) window.scrollBy(0, 12);
      };
      const move = (ev) => {
        if (!dragging) {
          if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return;
          start();
        }
        ev.preventDefault();
        lastEv = ev;
        if (!raf) raf = requestAnimationFrame(tick);
      };
      const up = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
        if (!dragging) return;
        if (raf) cancelAnimationFrame(raf);
        ghost.remove();
        el.classList.remove('dragging');
        document.body.style.userSelect = '';
        const to = siblings().indexOf(el);
        // swallow the click that follows a drag
        const stop = (ce) => { ce.stopPropagation(); ce.preventDefault(); };
        window.addEventListener('click', stop, { capture: true, once: true });
        setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 50);
        if (from !== to && to >= 0) onMove(from, to);
      };
      window.addEventListener('pointermove', move, { passive: false });
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
    });
  };
  PT.moveItem = (arr, from, to) => { const [x] = arr.splice(from, 1); arr.splice(to, 0, x); return arr; };

  // ───────────────────────── output helpers ─────────────────────────
  PT.blob = (bytes, type = 'application/pdf') => new Blob([bytes], { type });
  PT.download = function (blob, name) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  };
  PT.zip = async function (files) {
    await need('jszip');
    const z = new window.JSZip();
    const used = new Set();
    files.forEach((f) => {
      let n = f.name, i = 2;
      while (used.has(n.toLowerCase())) n = f.name.replace(/(\.[^.]+)?$/, ` (${i++})$1`);
      used.add(n.toLowerCase());
      z.file(n, f.blob);
    });
    return z.generateAsync({ type: 'blob', compression: 'STORE' });
  };
  PT.canvasBlob = (c, type = 'image/jpeg', q = 0.9) => new Promise((r) => c.toBlob(r, type, q));
  PT.blobBytes = async (b) => new Uint8Array(await b.arrayBuffer());
  PT.dataUrlBytes = (u) => {
    const bin = atob(u.split(',')[1]);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  };

  // ───────────────────────── PDF geometry ─────────────────────────
  // "Display" coordinates: the page as a viewer shows it (after /Rotate), origin bottom-left, y up.
  // geo(page).toUser(x, y) maps them to the page's user space; .rot is the angle to draw upright content.
  PT.geo = function (page) {
    const box = page.getCropBox();
    const x0 = box.x, y0 = box.y, x1 = box.x + box.width, y1 = box.y + box.height;
    const R = (((page.getRotation().angle || 0) % 360) + 360) % 360;
    const W = R % 180 ? box.height : box.width;
    const H = R % 180 ? box.width : box.height;
    const toUser = (x, y) => {
      switch (R) {
        case 90: return { x: x0 + H - y, y: y0 + x };
        case 180: return { x: x1 - x, y: y1 - y };
        case 270: return { x: x0 + y, y: y1 - x };
        default: return { x: x0 + x, y: y0 + y };
      }
    };
    return { W, H, R, toUser, x0, y0, x1, y1 };
  };
  // normalised (0..1, top-left origin) → display coords
  PT.fromNorm = (g, nx, ny) => ({ x: nx * g.W, y: g.H - ny * g.H });

  PT.hexToRgb = function (hex) {
    const m = String(hex || '#000').replace('#', '');
    const n = parseInt(m.length === 3 ? m.split('').map((c) => c + c).join('') : m, 16) || 0;
    return window.PDFLib.rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
  };

  // Standard font helpers; text that the 14 standard fonts can't encode (e.g. CJK, emoji)
  // is drawn as a high-resolution image instead so nothing is lost.
  const FONT_MAP = {
    helvetica: ['Helvetica', 'HelveticaBold', 'HelveticaOblique', 'HelveticaBoldOblique', 'Helvetica, Arial, sans-serif'],
    times: ['TimesRoman', 'TimesRomanBold', 'TimesRomanItalic', 'TimesRomanBoldItalic', '"Times New Roman", Times, serif'],
    courier: ['Courier', 'CourierBold', 'CourierOblique', 'CourierBoldOblique', '"Courier New", Courier, monospace'],
  };
  PT.FONTS = FONT_MAP;
  PT.cssFont = (fam) => (FONT_MAP[fam] || FONT_MAP.helvetica)[4];
  PT.fontCache = function (pdfDoc) {
    const cache = new Map();
    return async (fam = 'helvetica', bold = false, italic = false) => {
      const names = FONT_MAP[fam] || FONT_MAP.helvetica;
      const key = names[(bold ? 1 : 0) + (italic ? 2 : 0)];
      if (!cache.has(key)) cache.set(key, pdfDoc.embedFont(window.PDFLib.StandardFonts[key]));
      return cache.get(key);
    };
  };
  // Some pdf-lib builds silently replace unknown glyphs with "?" instead of throwing, so check code points.
  PT.canEncode = function (font, text) {
    const enc = font.embedder && font.embedder.encoding;
    if (enc && typeof enc.canEncodeUnicodeCodePoint === 'function') {
      for (const ch of text) if (!enc.canEncodeUnicodeCodePoint(ch.codePointAt(0))) return false;
      return true;
    }
    try { font.encodeText(text); return true; } catch (e) { return false; }
  };
  // Baseline offset (fraction of font size) for line-height 1.2 boxes, matching the CSS used in the editor.
  PT.baselineRatio = (fam) => (fam === 'courier' ? 0.87 : fam === 'times' ? 0.94 : 0.95);

  // Render text to a PNG (used when standard fonts can't encode the text).
  PT.textToPng = async function (text, { family = 'helvetica', size = 24, color = '#000', bold, italic }) {
    const scale = 4;
    const c = document.createElement('canvas');
    const ctx = c.getContext('2d');
    const font = `${italic ? 'italic ' : ''}${bold ? '700 ' : '400 '}${size * scale}px ${PT.cssFont(family)}`;
    ctx.font = font;
    const lines = String(text).split('\n');
    const lh = size * 1.2 * scale;
    const w = Math.max(1, ...lines.map((l) => ctx.measureText(l).width));
    c.width = Math.ceil(w + 2); c.height = Math.ceil(lh * lines.length);
    ctx.font = font; ctx.fillStyle = color; ctx.textBaseline = 'alphabetic';
    lines.forEach((l, i) => ctx.fillText(l, 0, i * lh + size * scale * PT.baselineRatio(family)));
    const blob = await PT.canvasBlob(c, 'image/png');
    return { bytes: await PT.blobBytes(blob), w: c.width / scale, h: c.height / scale };
  };

  // Draw text in display coords: (x, y) is the baseline start; angle is CCW degrees as seen.
  PT.drawTextD = async function (page, g, text, { x, y, size, font, family, bold, italic, color = '#000', opacity = 1, angle = 0, pdfDoc, center }) {
    const { degrees } = window.PDFLib;
    const th = (angle * Math.PI) / 180;
    if (PT.canEncode(font, text)) {
      let sx = x, sy = y;
      const tw = font.widthOfTextAtSize(text, size);
      if (center) {
        const hh = size * 0.36;
        sx = x - (tw / 2) * Math.cos(th) + hh * Math.sin(th);
        sy = y - (tw / 2) * Math.sin(th) - hh * Math.cos(th);
      }
      const p = g.toUser(sx, sy);
      page.drawText(text, { x: p.x, y: p.y, size, font, color: PT.hexToRgb(color), opacity, rotate: degrees(g.R + angle) });
      return tw;
    }
    // Fallback: rasterised text
    const png = await PT.textToPng(text, { family, size, color, bold, italic });
    const img = await pdfDoc.embedPng(png.bytes);
    let bx, by;
    if (center) {
      bx = x - (png.w / 2) * Math.cos(th) + (png.h / 2) * Math.sin(th);
      by = y - (png.w / 2) * Math.sin(th) - (png.h / 2) * Math.cos(th);
    } else {
      // baseline start → image bottom-left
      const down = png.h - size * PT.baselineRatio(family);
      bx = x + down * Math.sin(th);
      by = y - down * Math.cos(th);
    }
    const p = g.toUser(bx, by);
    page.drawImage(img, { x: p.x, y: p.y, width: png.w, height: png.h, opacity, rotate: degrees(g.R + angle) });
    return png.w;
  };
  PT.textWidth = (font, text, size) => (PT.canEncode(font, text) ? font.widthOfTextAtSize(text, size) : text.length * size * 0.6);

  // Copy pages [idx…] of a loaded pdf-lib document into a fresh document.
  PT.copyInto = async function (dst, src, indices) {
    const pages = await dst.copyPages(src, indices);
    pages.forEach((p) => dst.addPage(p));
    return pages;
  };

  // Theme
  PT.applyTheme = function (t) {
    if (t === 'dark' || (t !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches)) document.documentElement.dataset.theme = 'dark';
    else delete document.documentElement.dataset.theme;
  };
  PT.store = {
    get(k, d) { try { const v = localStorage.getItem('pdftools:' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('pdftools:' + k, JSON.stringify(v)); } catch (e) { /* quota */ } },
  };
})();
