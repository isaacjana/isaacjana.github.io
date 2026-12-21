/* PDF Tools — tool definitions.
 * Each tool: { id, title, desc, cat, icon, accept, multiple, min, action, render(S), status(S), run(S, progress) } */
(function () {
  'use strict';
  const PT = window.PT;
  const { $, $$, esc, h, icon, clamp } = PT;
  const TOOLS = (PT.TOOLS = []);
  const def = (t) => TOOLS.push(Object.assign({ accept: 'pdf', multiple: false, min: 1, keywords: '' }, t));

  // ───────────── small UI builders ─────────────
  const seg = (key, opts, cur, cls = '') => `<div class="seg ${cls}" data-seg="${key}" role="radiogroup">${opts.map(([v, l]) => `<button type="button" role="radio" aria-checked="${String(v) === String(cur)}" data-v="${esc(v)}" class="${String(v) === String(cur) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  const field = (label, inner, hint) => `<div class="field"><span class="label">${label}</span>${inner}${hint ? `<p class="hint">${hint}</p>` : ''}</div>`;
  const check = (key, label, on, hint) => `<label class="check"><input type="checkbox" data-opt="${key}" ${on ? 'checked' : ''}><span>${label}${hint ? `<br><span class="hint">${hint}</span>` : ''}</span></label>`;
  const fontSelect = (key, cur) => `<select class="input" data-opt="${key}">${[['helvetica', 'Helvetica (sans)'], ['times', 'Times (serif)'], ['courier', 'Courier (mono)']].map(([v, l]) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  const range = (key, min, max, step, val, suffix = '') => `<div class="row"><input type="range" data-opt="${key}" min="${min}" max="${max}" step="${step}" value="${val}"><output class="none" style="min-width:44px;text-align:right;font-weight:600;font-size:13px" data-out="${key}" data-suffix="${suffix}">${val}${suffix}</output></div>`;
  PT.ui = { seg, field, check, fontSelect, range };

  const pdfName = (d, suffix, ext = 'pdf') => `${PT.baseName(d.name)}${suffix ? '-' + suffix : ''}.${ext}`;
  const out = (name, bytes, type) => ({ name, blob: bytes instanceof Blob ? bytes : PT.blob(bytes, type) });
  const totalPages = (S) => S.items.reduce((a, d) => a + (d.numPages || 0), 0);

  // Run fn over every input PDF, one output per file
  async function eachDoc(S, progress, fn) {
    const outs = [];
    for (let i = 0; i < S.items.length; i++) {
      const d = S.items[i];
      progress(i / S.items.length, S.items.length > 1 ? `${d.name} (${i + 1} of ${S.items.length})` : '');
      const r = await fn(d, (f) => progress((i + clamp(f, 0, 1)) / S.items.length));
      if (r) outs.push(r);
    }
    return outs;
  }

  // ───────────── images → pages ─────────────
  const PAGE_SIZES = { a4: [595.28, 841.89], letter: [612, 792], legal: [612, 1008] };

  // Draw an image (with rotation + optional scan filter) onto a canvas, capped at maxDim.
  function imageCanvas(im, { maxDim = 3000, filter = 'none' } = {}) {
    const r = ((im.rot || 0) % 360 + 360) % 360;
    const s = Math.min(1, maxDim / Math.max(im.width, im.height));
    const w = Math.max(1, Math.round(im.width * s)), hh = Math.max(1, Math.round(im.height * s));
    const c = document.createElement('canvas');
    c.width = r % 180 ? hh : w; c.height = r % 180 ? w : hh;
    const ctx = c.getContext('2d');
    if (!im.isPng || filter !== 'none') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); }
    ctx.translate(c.width / 2, c.height / 2);
    ctx.rotate((r * Math.PI) / 180);
    ctx.drawImage(im.bmp, -w / 2, -hh / 2, w, hh);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (filter !== 'none') applyScanFilter(c, filter);
    return c;
  }
  PT.imageCanvas = imageCanvas;

  function applyScanFilter(c, filter) {
    const ctx = c.getContext('2d');
    const id = ctx.getImageData(0, 0, c.width, c.height);
    const d = id.data, n = c.width * c.height;
    const lum = new Uint8ClampedArray(n);
    for (let i = 0; i < n; i++) lum[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
    // percentile stretch
    const hist = new Uint32Array(256);
    for (let i = 0; i < n; i++) hist[lum[i]]++;
    let lo = 0, hi = 255, acc = 0;
    for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc > n * 0.01) { lo = v; break; } }
    acc = 0;
    for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc > n * 0.08) { hi = v; break; } }
    if (hi - lo < 30) { lo = 0; hi = 255; }
    const stretch = (v) => clamp(((v - lo) * 255) / (hi - lo), 0, 255);
    if (filter === 'color') {
      for (let i = 0; i < n * 4; i += 4) { d[i] = stretch(d[i]); d[i + 1] = stretch(d[i + 1]); d[i + 2] = stretch(d[i + 2]); }
    } else if (filter === 'gray') {
      for (let i = 0; i < n; i++) { const v = stretch(lum[i]); d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; }
    } else if (filter === 'bw') {
      // adaptive threshold with an integral image (handles shadows / uneven light)
      const w = c.width, hh = c.height;
      const integ = new Float64Array((w + 1) * (hh + 1));
      for (let y = 0; y < hh; y++) {
        let row = 0;
        for (let x = 0; x < w; x++) { row += lum[y * w + x]; integ[(y + 1) * (w + 1) + x + 1] = integ[y * (w + 1) + x + 1] + row; }
      }
      const r = Math.max(8, Math.round(Math.max(w, hh) / 40));
      for (let y = 0; y < hh; y++) {
        const y0 = Math.max(0, y - r), y1 = Math.min(hh - 1, y + r);
        for (let x = 0; x < w; x++) {
          const x0 = Math.max(0, x - r), x1 = Math.min(w - 1, x + r);
          const cnt = (x1 - x0 + 1) * (y1 - y0 + 1);
          const sum = integ[(y1 + 1) * (w + 1) + x1 + 1] - integ[y0 * (w + 1) + x1 + 1] - integ[(y1 + 1) * (w + 1) + x0] + integ[y0 * (w + 1) + x0];
          const v = lum[y * w + x] < (sum / cnt) * 0.88 ? 0 : 255;
          d[(y * w + x) * 4] = d[(y * w + x) * 4 + 1] = d[(y * w + x) * 4 + 2] = v;
        }
      }
    }
    ctx.putImageData(id, 0, 0);
  }

  async function embedCanvas(pdfDoc, c, { png = false, q = 0.9 } = {}) {
    const blob = await PT.canvasBlob(c, png ? 'image/png' : 'image/jpeg', q);
    const bytes = await PT.blobBytes(blob);
    return png ? pdfDoc.embedPng(bytes) : pdfDoc.embedJpg(bytes);
  }

  // Add an image as a page. size: 'fit' | 'a4' | 'letter'; orient: 'auto'|'portrait'|'landscape'; margin in pt
  async function addImagePage(pdfDoc, im, { size = 'a4', orient = 'auto', margin = 0, filter = 'none', maxDim } = {}) {
    const c = imageCanvas(im, { maxDim: maxDim || (size === 'fit' ? 4000 : 3508), filter });
    const img = await embedCanvas(pdfDoc, c, { png: im.isPng && filter === 'none' && c.width * c.height < 4e6, q: filter === 'bw' ? 0.8 : 0.9 });
    let pw, ph;
    if (size === 'fit') {
      // keep the image's pixel size at 96 dpi, but never larger than A3-ish or smaller than A6-ish
      const s = clamp(0.75, 400 / Math.max(c.width, c.height), 1190 / Math.max(c.width, c.height));
      pw = c.width * s + margin * 2; ph = c.height * s + margin * 2;
    } else {
      [pw, ph] = PAGE_SIZES[size] || PAGE_SIZES.a4;
      const landscape = orient === 'landscape' || (orient === 'auto' && c.width > c.height);
      if (landscape) [pw, ph] = [ph, pw];
    }
    const page = pdfDoc.addPage([pw, ph]);
    const bw = pw - margin * 2, bh = ph - margin * 2;
    const s = Math.min(bw / c.width, bh / c.height);
    const w = c.width * s, hh = c.height * s;
    page.drawImage(img, { x: (pw - w) / 2, y: (ph - hh) / 2, width: w, height: hh });
    c.width = c.height = 0;
    return page;
  }

  // ───────────── outlines (bookmarks) ─────────────
  function addOutline(pdfDoc, entries) {
    if (!entries.length) return;
    const { PDFName, PDFHexString } = window.PDFLib;
    const ctx = pdfDoc.context;
    const root = ctx.nextRef();
    const refs = entries.map(() => ctx.nextRef());
    entries.forEach((e, i) => {
      const page = pdfDoc.getPage(e.pageIndex);
      const dict = ctx.obj({ Title: PDFHexString.fromText(e.title), Parent: root, Dest: [page.ref, 'Fit'] });
      if (i > 0) dict.set(PDFName.of('Prev'), refs[i - 1]);
      if (i < refs.length - 1) dict.set(PDFName.of('Next'), refs[i + 1]);
      ctx.assign(refs[i], dict);
    });
    ctx.assign(root, ctx.obj({ Type: 'Outlines', First: refs[0], Last: refs[refs.length - 1], Count: refs.length }));
    pdfDoc.catalog.set(PDFName.of('Outlines'), root);
  }

  // ───────────── garbage collection (drop unreferenced objects) ─────────────
  function gc(pdfDoc) {
    const { PDFRef, PDFDict, PDFArray, PDFStream } = window.PDFLib;
    const ctx = pdfDoc.context;
    const seen = new Set();
    const stack = [];
    const t = ctx.trailerInfo;
    [t.Root, t.Info].forEach((r) => r && stack.push(r));
    while (stack.length) {
      const o = stack.pop();
      if (o instanceof PDFRef) {
        if (seen.has(o.tag)) continue;
        seen.add(o.tag);
        const v = ctx.lookup(o);
        if (v) stack.push(v);
      } else if (o instanceof PDFDict) {
        o.values().forEach((v) => stack.push(v));
      } else if (o instanceof PDFArray) {
        o.asArray().forEach((v) => stack.push(v));
      } else if (o instanceof PDFStream) {
        stack.push(o.dict);
      }
    }
    let removed = 0;
    for (const [ref] of ctx.enumerateIndirectObjects()) {
      if (!seen.has(ref.tag)) { ctx.delete(ref); removed++; }
    }
    return removed;
  }
  PT.gc = gc;

  function clearMetadata(pdfDoc) {
    const { PDFName } = window.PDFLib;
    ['Title', 'Author', 'Subject', 'Keywords', 'Creator', 'Producer'].forEach((k) => { try { pdfDoc['set' + k](k === 'Keywords' ? [] : ''); } catch (e) { /* ignore */ } });
    const info = pdfDoc.getInfoDict();
    info.keys().forEach((k) => info.delete(k));
    pdfDoc.catalog.delete(PDFName.of('Metadata'));
  }

  // ───────────── image recompression (keeps text as vectors) ─────────────
  async function inflate(bytes) {
    const ds = new DecompressionStream('deflate');
    const stream = new Blob([bytes]).stream().pipeThrough(ds);
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  function pngUnfilter(data, cols, colors) {
    const bpp = colors, rowLen = cols * colors;
    const outArr = new Uint8Array(rowLen * Math.floor(data.length / (rowLen + 1)));
    let prev = new Uint8Array(rowLen);
    for (let r = 0, i = 0; i + rowLen < data.length + 1 && r * rowLen < outArr.length; r++) {
      const type = data[i++];
      const row = outArr.subarray(r * rowLen, (r + 1) * rowLen);
      for (let x = 0; x < rowLen; x++) {
        const raw = data[i++];
        const a = x >= bpp ? row[x - bpp] : 0, b = prev[x], c = x >= bpp ? prev[x - bpp] : 0;
        let v;
        switch (type) {
          case 1: v = raw + a; break;
          case 2: v = raw + b; break;
          case 3: v = raw + ((a + b) >> 1); break;
          case 4: { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v = raw + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c); break; }
          default: v = raw;
        }
        row[x] = v & 255;
      }
      prev = row;
    }
    return outArr;
  }
  function components(ctx, cs) {
    const { PDFName, PDFArray, PDFNumber } = window.PDFLib;
    cs = ctx.lookup(cs);
    if (cs instanceof PDFName) return { DeviceRGB: 3, DeviceGray: 1, CalRGB: 3, CalGray: 1 }[cs.decodeText ? cs.decodeText() : cs.asString().slice(1)] || 0;
    if (cs instanceof PDFArray) {
      const kind = cs.get(0);
      const name = kind && kind.asString ? kind.asString().slice(1) : '';
      if (name === 'CalRGB') return 3;
      if (name === 'CalGray') return 1;
      if (name === 'ICCBased') {
        const st = ctx.lookup(cs.get(1));
        const n = st && st.dict && st.dict.get(PDFName.of('N'));
        const v = n instanceof PDFNumber ? n.asNumber() : 0;
        return v === 3 || v === 1 ? v : 0;
      }
    }
    return 0;
  }
  async function recompressImages(pdfDoc, { maxDim, q }, progress) {
    const { PDFName, PDFRawStream, PDFNumber, PDFArray, PDFDict } = window.PDFLib;
    const ctx = pdfDoc.context;
    const N = (n) => PDFName.of(n);
    const images = [];
    for (const [ref, obj] of ctx.enumerateIndirectObjects()) {
      if (obj instanceof PDFRawStream && obj.dict.get(N('Subtype')) === N('Image')) images.push([ref, obj]);
    }
    let saved = 0, done = 0;
    for (const [ref, obj] of images) {
      done++;
      if (progress) progress(done / images.length);
      try {
        const dict = obj.dict;
        if (dict.get(N('ImageMask')) || dict.has(N('Mask')) || dict.has(N('Decode'))) continue;
        let filter = dict.get(N('Filter'));
        if (filter instanceof PDFArray) { if (filter.size() !== 1) continue; filter = filter.get(0); }
        const fname = filter ? filter.asString().slice(1) : '';
        const num = (k) => { const v = ctx.lookup(dict.get(N(k))); return v instanceof PDFNumber ? v.asNumber() : NaN; };
        const w = num('Width'), hh = num('Height');
        if (!(w > 0 && hh > 0)) continue;
        const bpcObj = ctx.lookup(dict.get(N('BitsPerComponent')));
        const bpc = bpcObj instanceof PDFNumber ? bpcObj.asNumber() : 8;
        const comps = components(ctx, dict.get(N('ColorSpace')));
        if (!comps || bpc !== 8 || w * hh < 90000) continue;
        const raw = obj.contents;
        let source;
        if (fname === 'DCTDecode') {
          const blob = new Blob([raw], { type: 'image/jpeg' });
          try { source = await createImageBitmap(blob, { imageOrientation: 'none' }); } catch (e) { source = await createImageBitmap(blob); }
        } else if (fname === 'FlateDecode') {
          let px = await inflate(raw);
          const parms = ctx.lookup(dict.get(N('DecodeParms')));
          if (parms instanceof PDFDict) {
            const pred = parms.get(N('Predictor'));
            const pv = pred instanceof PDFNumber ? pred.asNumber() : 1;
            if (pv >= 10) px = pngUnfilter(px, w, comps);
            else if (pv !== 1) continue;
          }
          if (px.length < w * hh * comps) continue;
          const rgba = new ImageData(w, hh);
          const dd = rgba.data;
          for (let i = 0, j = 0; i < w * hh; i++, j += comps) {
            dd[i * 4] = px[j]; dd[i * 4 + 1] = px[j + (comps === 3 ? 1 : 0)]; dd[i * 4 + 2] = px[j + (comps === 3 ? 2 : 0)]; dd[i * 4 + 3] = 255;
          }
          source = await createImageBitmap(rgba);
        } else continue;
        const s = Math.min(1, maxDim / Math.max(w, hh));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(w * s)); c.height = Math.max(1, Math.round(hh * s));
        const cx = c.getContext('2d');
        cx.fillStyle = '#fff'; cx.fillRect(0, 0, c.width, c.height);
        cx.drawImage(source, 0, 0, c.width, c.height);
        if (source.close) source.close();
        const nb = await PT.blobBytes(await PT.canvasBlob(c, 'image/jpeg', q));
        if (nb.length < raw.length * 0.9) {
          const nd = { Type: 'XObject', Subtype: 'Image', Width: c.width, Height: c.height, ColorSpace: 'DeviceRGB', BitsPerComponent: 8, Filter: 'DCTDecode' };
          const ns = ctx.stream(nb, nd);
          const smask = dict.get(N('SMask'));
          if (smask) ns.dict.set(N('SMask'), smask);
          const interp = dict.get(N('Interpolate'));
          if (interp) ns.dict.set(N('Interpolate'), interp);
          ctx.assign(ref, ns);
          saved += raw.length - nb.length;
        }
        c.width = c.height = 0;
      } catch (e) { console.warn('Skipped image', e); }
    }
    return { count: images.length, saved };
  }

  // Rasterise pages into a new PDF (used by "extreme" compression, repair fallback, redaction)
  async function rasterise(d, { scale = 1.5, q = 0.8, pages, paint, progress } = {}) {
    const { PDFDocument } = window.PDFLib;
    const outDoc = await PDFDocument.create();
    const list = pages || Array.from({ length: d.numPages }, (_, i) => i);
    for (let n = 0; n < list.length; n++) {
      const i = list[n];
      const { canvas, base } = await PT.renderPage(d, i, { scale });
      if (paint) paint(canvas, i);
      const img = await embedCanvas(outDoc, canvas, { q });
      const page = outDoc.addPage([base.width, base.height]);
      page.drawImage(img, { x: 0, y: 0, width: base.width, height: base.height });
      canvas.width = canvas.height = 0;
      if (progress) progress((n + 1) / list.length);
    }
    return outDoc;
  }

  // ───────────── text extraction ─────────────
  async function pageText(d, i) {
    const pdf = await d.js();
    const page = await pdf.getPage(i + 1);
    const tc = await page.getTextContent();
    let s = '', lastY = null;
    for (const it of tc.items) {
      if (!('str' in it)) continue;
      const y = it.transform[5];
      if (lastY !== null && Math.abs(y - lastY) > Math.max(2, Math.abs(it.transform[3]) * 0.5) && !s.endsWith('\n')) s += '\n';
      s += it.str;
      if (it.hasEOL) s += '\n';
      lastY = y;
    }
    page.cleanup();
    return s.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  }
  PT.pageText = pageText;

  // ───────────── docx writer (text only) ─────────────
  function xmlEsc(s) {
    return String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  }
  async function makeDocx(pages, title) {
    await PT.need('jszip');
    const paras = [];
    pages.forEach((text, i) => {
      const blocks = text.split(/\n\s*\n/);
      blocks.forEach((b, bi) => {
        const lines = b.split('\n');
        // Re-flow wrapped lines: join lines that don't end a sentence
        const runs = [];
        let cur = '';
        lines.forEach((l) => {
          const t = l.trim();
          if (!t) return;
          if (cur && /[.!?:;)\]"”]$/.test(cur) && /^[A-Z0-9•\-–(]/.test(t)) { runs.push(cur); cur = t; } else cur = cur ? (cur.endsWith('-') ? cur.slice(0, -1) + t : cur + ' ' + t) : t;
        });
        if (cur) runs.push(cur);
        const br = i > 0 && bi === 0 ? '<w:r><w:br w:type="page"/></w:r>' : '';
        if (!runs.length && br) paras.push(`<w:p>${br}</w:p>`);
        runs.forEach((r, ri) => paras.push(`<w:p>${ri === 0 ? br : ''}<w:r><w:t xml:space="preserve">${xmlEsc(r)}</w:t></w:r></w:p>`));
      });
      if (!blocks.join('').trim() && i > 0) paras.push('<w:p><w:r><w:br w:type="page"/></w:r></w:p>');
    });
    const z = new window.JSZip();
    z.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>');
    z.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>');
    z.file('word/_rels/document.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>');
    z.file('word/styles.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/><w:sz w:val="22"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults></w:styles>');
    z.file('docProps/core.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${xmlEsc(title)}</dc:title></cp:coreProperties>`);
    z.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paras.join('') || '<w:p/>'}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`);
    return z.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', compression: 'DEFLATE' });
  }

  // ═════════════════════════════ ORGANIZE ═════════════════════════════

  def({
    id: 'merge', cat: 'organize', icon: 'merge', title: 'Merge PDF', accept: 'both', multiple: true, min: 2,
    desc: 'Combine PDFs and images into one file. Drag to reorder, pick page ranges per file.',
    keywords: 'combine join append bind',
    action: 'Merge files',
    opts: { bookmarks: true, imgSize: 'a4' },
    render(S) {
      S.work.innerHTML = '';
      PT.fileGrid(S, S.work, { ranges: true, addLabel: 'Add PDFs or images' });
      const hasImg = S.items.some((d) => d.kind === 'image');
      S.panel.innerHTML = `<h3>Merge options</h3>
        <p class="note">Drag the files into the order you want. Type page ranges on a card (e.g. <b>1-3, 5</b>) to include only some pages.</p>
        ${check('bookmarks', 'Add a bookmark for each file', S.opt.bookmarks, 'Makes the merged PDF easy to navigate.')}
        ${hasImg ? field('Image pages', seg('imgSize', [['a4', 'A4'], ['letter', 'Letter'], ['fit', 'Image size']], S.opt.imgSize)) : ''}`;
    },
    status(S) {
      let n = 0;
      for (const d of S.items) {
        if (d.kind === 'pdf' && d.range && d.range.trim()) {
          const { groups, error } = PT.parseRanges(d.range, d.numPages);
          if (error) return { ok: false, meta: `${d.name}: ${error}` };
          n += groups.flat().length;
        } else n += d.numPages;
      }
      if (S.items.length < 2) return { ok: false, meta: 'Add at least 2 files to merge.' };
      return { ok: true, meta: `${PT.plural(S.items.length, 'file')} → ${PT.plural(n, 'page')}` };
    },
    async run(S, progress) {
      const { PDFDocument } = window.PDFLib;
      const outDoc = await PDFDocument.create();
      const marks = [];
      for (let i = 0; i < S.items.length; i++) {
        const d = S.items[i];
        progress(i / S.items.length, `Adding ${d.name}`);
        const start = outDoc.getPageCount();
        if (d.kind === 'image') {
          await addImagePage(outDoc, d, { size: S.opt.imgSize, orient: 'auto', margin: 0 });
        } else {
          const src = await d.lib();
          const idx = d.range && d.range.trim() ? PT.parseRanges(d.range, d.numPages).groups.flat() : src.getPageIndices();
          await PT.copyInto(outDoc, src, idx);
        }
        marks.push({ title: PT.baseName(d.name), pageIndex: start });
      }
      if (S.opt.bookmarks) addOutline(outDoc, marks);
      const bytes = await outDoc.save();
      return { outputs: [out('merged.pdf', bytes)], summary: `Merged ${PT.plural(S.items.length, 'file')} into one PDF with ${PT.plural(outDoc.getPageCount(), 'page')}.` };
    },
  });

  def({
    id: 'split', cat: 'organize', icon: 'split', title: 'Split PDF',
    desc: 'Break a PDF into several files: every page, every N pages, or custom ranges.',
    keywords: 'separate divide cut burst chunk',
    action: 'Split PDF',
    opts: { mode: 'ranges', every: 2, ranges: '', mergeRanges: false },
    groups(S) {
      const d = S.items[0], n = d.numPages;
      if (S.opt.mode === 'all') return { groups: Array.from({ length: n }, (_, i) => [i]) };
      if (S.opt.mode === 'every') {
        const k = Math.max(1, parseInt(S.opt.every, 10) || 1);
        const g = [];
        for (let i = 0; i < n; i += k) g.push(Array.from({ length: Math.min(k, n - i) }, (_, j) => i + j));
        return { groups: g };
      }
      if (!String(S.opt.ranges).trim()) return { groups: [], error: 'Type the ranges to split out, e.g. 1-3, 4-8, 9-' };
      const r = PT.parseRanges(S.opt.ranges, n);
      if (r.error) return r;
      return { groups: S.opt.mergeRanges ? [r.groups.flat()] : r.groups };
    },
    render(S) {
      const d = S.items[0];
      if (!S.opt.ranges) S.opt.ranges = d.numPages > 1 ? `1-${Math.ceil(d.numPages / 2)}, ${Math.ceil(d.numPages / 2) + 1}-` : '1';
      S.state.pages = PT.makePages([d]);
      const colors = ['#e0322b', '#2563eb', '#16a34a', '#9333ea', '#ea580c', '#0891b2', '#db2777', '#65a30d'];
      S.state.grid = PT.pageGrid(S, S.work, {
        pages: () => S.state.pages, mode: 'view',
        badge: (p) => { const gi = (S.state.groupOf || {})[p.idx]; return gi == null ? null : { text: `File ${gi + 1}`, color: colors[gi % colors.length] }; },
        gapAfter: (p) => (S.state.cuts || new Set()).has(p.idx),
      });
      S.panel.innerHTML = `<h3>Split into…</h3>
        ${field('Mode', seg('mode', [['ranges', 'Ranges'], ['every', 'Every N'], ['all', 'Each page']], S.opt.mode))}
        <div data-show="ranges">${field('Ranges', `<input class="input" data-opt="ranges" value="${esc(S.opt.ranges)}" placeholder="e.g. 1-3, 4-8, 9-">`, 'Each range becomes its own PDF. “9-” means page 9 to the end.')}
          ${check('mergeRanges', 'Put all ranges into one PDF instead', S.opt.mergeRanges)}</div>
        <div data-show="every">${field('Pages per file', `<input class="input" type="number" min="1" max="${d.numPages}" data-opt="every" value="${S.opt.every}">`)}</div>`;
      this.sync(S);
    },
    sync(S) {
      $$('[data-show]', S.panel).forEach((e) => { e.hidden = e.dataset.show !== S.opt.mode; });
      const { groups } = this.groups(S);
      const groupOf = {}, cuts = new Set();
      groups.forEach((g, gi) => { g.forEach((i) => { if (groupOf[i] == null) groupOf[i] = gi; }); if (groups.length > 1 && g.length) cuts.add(g[g.length - 1]); });
      S.state.groupOf = groupOf; S.state.cuts = cuts;
      if (S.state.grid) S.state.grid.render();
    },
    onOpt(S) { this.sync(S); },
    status(S) {
      const { groups, error } = this.groups(S);
      if (error) return { ok: false, meta: error };
      if (!groups.length) return { ok: false, meta: 'Nothing to split.' };
      return { ok: true, meta: groups.length === 1 ? `Creates 1 PDF with ${PT.plural(groups[0].length, 'page')}` : `Creates ${groups.length} PDFs` };
    },
    async run(S, progress) {
      const { PDFDocument } = window.PDFLib;
      const d = S.items[0];
      const src = await d.lib();
      const { groups } = this.groups(S);
      const outs = [];
      const pad = String(groups.length).length;
      for (let gi = 0; gi < groups.length; gi++) {
        progress(gi / groups.length, `Creating file ${gi + 1} of ${groups.length}`);
        const nd = await PDFDocument.create();
        await PT.copyInto(nd, src, groups[gi]);
        const label = S.opt.mode === 'all' ? `page-${String(gi + 1).padStart(pad, '0')}` : groups.length === 1 ? 'extract' : `part-${String(gi + 1).padStart(pad, '0')}_p${PT.toRanges(groups[gi]).replace(/, /g, '_')}`;
        outs.push(out(pdfName(d, label), await nd.save()));
      }
      return { outputs: outs, zipName: `${PT.baseName(d.name)}-split.zip`, summary: `Split ${d.name} into ${PT.plural(outs.length, 'file')}.` };
    },
  });

  def({
    id: 'organize', cat: 'organize', icon: 'organize', title: 'Organize pages',
    desc: 'Reorder, rotate, delete, duplicate and insert pages with drag-and-drop thumbnails.',
    keywords: 'reorder sort arrange move delete insert blank rearrange',
    action: 'Save PDF',
    render(S) {
      if (!S.state.pages || S.state.docCount !== S.items.length) {
        const known = new Set((S.state.pages || []).map((p) => p.doc && p.doc.id));
        const fresh = S.items.filter((d) => !known.has(d.id));
        S.state.pages = (S.state.pages || []).concat(PT.makePages(fresh));
        S.state.docCount = S.items.length;
      }
      S.state.hist = S.state.hist || [];
      const st = S.state;
      S.work.innerHTML = `<div class="work-bar">
          <button class="btn sm" data-a="all">${icon('selectAll')} Select all</button>
          <button class="btn sm" data-a="rotl" data-need-sel>${icon('rotateL')} Rotate</button>
          <button class="btn sm" data-a="rotr" data-need-sel>${icon('rotate')} Rotate</button>
          <button class="btn sm danger" data-a="del" data-need-sel>${icon('trash')} Delete</button>
          <button class="btn sm" data-a="blank">${icon('blank')} Blank page</button>
          <button class="btn sm" data-a="rev">${icon('reverse')} Reverse</button>
          <button class="btn sm" data-a="add">${icon('plus')} Add PDF</button>
          <span class="grow"></span>
          <button class="btn sm" data-a="undo" disabled>${icon('undo')} Undo</button>
        </div><div data-grid></div>`;
      const snapPages = () => { st.hist.push(st.pages.map((p) => Object.assign({}, p))); if (st.hist.length > 60) st.hist.shift(); };
      const sync = () => {
        const nSel = st.pages.filter((p) => p.sel).length;
        $$('[data-need-sel]', S.work).forEach((b) => { b.disabled = !nSel; });
        $('[data-a="all"]', S.work).innerHTML = `${icon('selectAll')} ${nSel === st.pages.length && nSel ? 'Select none' : 'Select all'}`;
        $('[data-a="undo"]', S.work).disabled = !st.hist.length;
        S.changed();
      };
      st.grid = PT.pageGrid(S, $('[data-grid]', S.work), {
        pages: () => st.pages, mode: 'organize', beforeChange: snapPages, onChange: sync,
        label: (p, i) => (p.blank ? `${i + 1} · blank` : (S.items.length > 1 ? `${i + 1} · ${PT.baseName(p.doc.name).slice(0, 10)} p${p.idx + 1}` : `${i + 1}`)),
      });
      $$('[data-a]', S.work).forEach((b) => b.addEventListener('click', () => {
        const a = b.dataset.a;
        const sel = st.pages.filter((p) => p.sel);
        if (a === 'undo') { const prev = st.hist.pop(); if (prev) st.pages = prev; }
        else if (a === 'all') { const v = sel.length !== st.pages.length; st.pages.forEach((p) => { p.sel = v; }); }
        else if (a === 'add') { S.pickFiles(); return; }
        else {
          snapPages();
          if (a === 'rotl' || a === 'rotr') sel.forEach((p) => { p.rot = (p.rot + (a === 'rotl' ? 270 : 90)) % 360; });
          if (a === 'del') { st.pages = st.pages.filter((p) => !p.sel); }
          if (a === 'rev') st.pages.reverse();
          if (a === 'blank') {
            const lastSel = st.pages.map((p) => p.sel).lastIndexOf(true);
            const at = lastSel >= 0 ? lastSel + 1 : st.pages.length;
            const ref = st.pages[Math.max(0, at - 1)];
            const add = (size) => { st.pages.splice(at, 0, { key: PT.uid(), blank: size, rot: 0, sel: false }); st.grid.render(); sync(); };
            if (ref && ref.doc) ref.doc.pageSize(ref.idx).then((s) => add(ref.rot % 180 ? { w: s.h, h: s.w } : { w: s.w, h: s.h })); else add({ w: 595.28, h: 841.89 });
            return;
          }
        }
        st.grid.render(); sync();
      }));
      S.panel.innerHTML = `<h3>Organize pages</h3>
        <p class="note">Drag thumbnails to reorder${matchMedia('(hover: none)').matches ? ' (use the ⋮⋮ handle)' : ''}. Click to select, Shift-click to select a range. Use the buttons on each page to rotate, duplicate or delete it.</p>
        <p class="hint">Keyboard: focus a page and press Alt+←/→ to move it.</p>`;
      sync();
    },
    status(S) {
      const p = S.state.pages || [];
      if (!p.length) return { ok: false, meta: 'No pages left. Undo or add a PDF.' };
      const orig = totalPages(S);
      const changed = p.length !== orig || p.some((x, i) => x.rot || x.blank || x.idx !== i);
      return { ok: true, meta: `${PT.plural(p.length, 'page')}${changed ? '' : ' · no changes yet'}` };
    },
    async run(S, progress) {
      const { PDFDocument, degrees } = window.PDFLib;
      const pages = S.state.pages;
      const outDoc = await PDFDocument.create();
      // copy pages from each source in one pass (keeps shared fonts/images de-duplicated)
      const byDoc = new Map();
      pages.forEach((p) => { if (p.doc) { if (!byDoc.has(p.doc)) byDoc.set(p.doc, []); byDoc.get(p.doc).push(p.idx); } });
      const copied = new Map(); // doc.id → Map(idx → [PDFPage...])
      let n = 0;
      for (const [d, idxs] of byDoc) {
        progress(n++ / (byDoc.size + 1), `Reading ${d.name}`);
        const src = await d.lib();
        const uniq = [...new Set(idxs)];
        const pgs = await outDoc.copyPages(src, uniq);
        const m = new Map(uniq.map((ix, k) => [ix, [pgs[k]]]));
        // duplicates need their own copies
        const counts = {};
        idxs.forEach((ix) => { counts[ix] = (counts[ix] || 0) + 1; });
        for (const ix of uniq) for (let c = 1; c < counts[ix]; c++) m.get(ix).push((await outDoc.copyPages(src, [ix]))[0]);
        copied.set(d.id, m);
      }
      pages.forEach((p) => {
        if (p.blank) {
          const pg = outDoc.addPage([p.blank.w, p.blank.h]);
          if (p.rot) pg.setRotation(degrees(p.rot));
          return;
        }
        const pg = copied.get(p.doc.id).get(p.idx).shift();
        outDoc.addPage(pg);
        if (p.rot) pg.setRotation(degrees((pg.getRotation().angle + p.rot) % 360));
      });
      const d = S.items[0];
      return { outputs: [out(pdfName(d, 'organized'), await outDoc.save())], summary: `Saved ${PT.plural(pages.length, 'page')} in your new order.` };
    },
  });

  def({
    id: 'rotate', cat: 'organize', icon: 'rotate', title: 'Rotate PDF', multiple: true,
    desc: 'Rotate every page or just the ones you click. Works on several PDFs at once.',
    keywords: 'turn orientation landscape portrait sideways upside',
    action: 'Save rotation',
    render(S) {
      const keep = new Map((S.state.pages || []).map((p) => [`${p.doc.id}:${p.idx}`, p.rot]));
      S.state.pages = PT.makePages(S.items);
      S.state.pages.forEach((p) => { p.rot = keep.get(`${p.doc.id}:${p.idx}`) || 0; });
      S.work.innerHTML = `<div class="work-bar">
        <button class="btn sm" data-r="270">${icon('rotateL')} Rotate all left</button>
        <button class="btn sm" data-r="90">${icon('rotate')} Rotate all right</button>
        <button class="btn sm" data-r="0">Reset</button>
        <span class="grow"></span><button class="btn sm" data-add>${icon('plus')} Add PDFs</button></div><div data-grid></div>`;
      const grid = PT.pageGrid(S, $('[data-grid]', S.work), { pages: () => S.state.pages, mode: 'rotate', groups: S.items.length > 1, onChange: () => S.changed(), label: (p) => `${p.idx + 1}${p.rot ? ` · ${p.rot}°` : ''}` });
      $$('[data-r]', S.work).forEach((b) => b.addEventListener('click', () => {
        const r = +b.dataset.r;
        S.state.pages.forEach((p) => { p.rot = r === 0 ? 0 : (p.rot + r) % 360; });
        grid.render(); S.changed();
      }));
      $('[data-add]', S.work).addEventListener('click', () => S.pickFiles());
      S.panel.innerHTML = `<h3>Rotate</h3><p class="note">Click a page to turn it 90° clockwise, or use the buttons to rotate every page at once.</p>`;
    },
    status(S) {
      const n = S.state.pages.filter((p) => p.rot).length;
      return { ok: n > 0, meta: n ? `${PT.plural(n, 'page')} will be rotated` : 'Click pages or “Rotate all” to rotate.' };
    },
    async run(S, progress) {
      const { degrees } = window.PDFLib;
      const outs = await eachDoc(S, progress, async (d) => {
        const doc = await d.lib();
        S.state.pages.filter((p) => p.doc === d && p.rot).forEach((p) => {
          const pg = doc.getPage(p.idx);
          pg.setRotation(degrees((pg.getRotation().angle + p.rot) % 360));
        });
        return out(pdfName(d, 'rotated'), await doc.save());
      });
      return { outputs: outs, zipName: 'rotated.zip', summary: `Rotated ${PT.plural(S.state.pages.filter((p) => p.rot).length, 'page')}.` };
    },
  });

  // Shared helper for page pick tools (remove / extract)
  function pickTool(S, { mode, label, hint }) {
    const d = S.items[0];
    if (!S.state.pages) S.state.pages = PT.makePages([d]);
    const flag = mode === 'delete' ? 'del' : 'sel';
    S.work.innerHTML = `<div class="work-bar"><button class="btn sm" data-all>${icon('selectAll')} All</button><button class="btn sm" data-none>None</button><button class="btn sm" data-inv>Invert</button><button class="btn sm" data-odd>Odd</button><button class="btn sm" data-even>Even</button></div><div data-grid></div>`;
    const input = () => $('[data-opt="pagesel"]', S.panel);
    const sync = (fromInput) => {
      if (!fromInput && input()) input().value = PT.toRanges(S.state.pages.filter((p) => p[flag]).map((p) => p.idx));
      S.changed();
    };
    const grid = PT.pageGrid(S, $('[data-grid]', S.work), { pages: () => S.state.pages, mode, onChange: () => sync(false) });
    const setAll = (fn) => { S.state.pages.forEach((p, i) => { p[flag] = fn(p, i); }); grid.render(); sync(false); };
    $('[data-all]', S.work).onclick = () => setAll(() => true);
    $('[data-none]', S.work).onclick = () => setAll(() => false);
    $('[data-inv]', S.work).onclick = () => setAll((p) => !p[flag]);
    $('[data-odd]', S.work).onclick = () => setAll((p) => p.idx % 2 === 0);
    $('[data-even]', S.work).onclick = () => setAll((p) => p.idx % 2 === 1);
    S.panel.innerHTML = `<h3>${label}</h3>${field('Pages', `<input class="input" data-opt="pagesel" placeholder="e.g. 2, 5-7" value="${esc(PT.toRanges(S.state.pages.filter((p) => p[flag]).map((p) => p.idx)))}">`, hint)}<div data-extra></div>`;
    S.state.onPagesel = () => {
      const v = S.opt.pagesel || '';
      const r = PT.parseRanges(v, d.numPages);
      if (r.error && v.trim()) return;
      const set = new Set(r.groups.flat());
      S.state.pages.forEach((p) => { p[flag] = set.has(p.idx); });
      grid.render(); sync(true);
    };
  }

  def({
    id: 'remove', cat: 'organize', icon: 'trash', title: 'Remove pages',
    desc: 'Delete pages you don’t need. Click thumbnails or type page numbers.',
    keywords: 'delete pages drop discard',
    action: 'Remove pages',
    render(S) { pickTool(S, { mode: 'delete', label: 'Pages to remove', hint: 'Click pages to mark them, or type numbers and ranges.' }); },
    onOpt(S, k) { if (k === 'pagesel') S.state.onPagesel(); },
    status(S) {
      const n = S.state.pages.filter((p) => p.del).length;
      if (!n) return { ok: false, meta: 'Click the pages you want to remove.' };
      if (n === S.state.pages.length) return { ok: false, meta: 'You can’t remove every page.' };
      return { ok: true, meta: `Removing ${n} of ${S.state.pages.length} pages` };
    },
    async run(S) {
      const d = S.items[0];
      const doc = await d.lib();
      const del = S.state.pages.filter((p) => p.del).map((p) => p.idx).sort((a, b) => b - a);
      del.forEach((i) => doc.removePage(i));
      return { outputs: [out(pdfName(d, 'pages-removed'), await doc.save())], summary: `Removed ${PT.plural(del.length, 'page')}; ${PT.plural(doc.getPageCount(), 'page')} left.` };
    },
  });

  def({
    id: 'extract', cat: 'organize', icon: 'extract', title: 'Extract pages',
    desc: 'Pull selected pages out into a new PDF — or one PDF per page.',
    keywords: 'select pages save subset pull copy',
    action: 'Extract pages',
    opts: { separate: 'one' },
    render(S) {
      pickTool(S, { mode: 'select', label: 'Pages to extract', hint: 'Click pages to select them, or type numbers and ranges.' });
      $('[data-extra]', S.panel).innerHTML = field('Output', seg('separate', [['one', 'One PDF'], ['each', 'PDF per page']], S.opt.separate));
    },
    onOpt(S, k) { if (k === 'pagesel') S.state.onPagesel(); },
    status(S) {
      const n = S.state.pages.filter((p) => p.sel).length;
      return n ? { ok: true, meta: `${PT.plural(n, 'page')} selected` } : { ok: false, meta: 'Click the pages you want to extract.' };
    },
    async run(S, progress) {
      const { PDFDocument } = window.PDFLib;
      const d = S.items[0];
      const src = await d.lib();
      const idx = S.state.pages.filter((p) => p.sel).map((p) => p.idx);
      if (S.opt.separate === 'each') {
        const outs = [];
        for (let i = 0; i < idx.length; i++) {
          progress(i / idx.length);
          const nd = await PDFDocument.create();
          await PT.copyInto(nd, src, [idx[i]]);
          outs.push(out(pdfName(d, `page-${idx[i] + 1}`), await nd.save()));
        }
        return { outputs: outs, zipName: `${PT.baseName(d.name)}-pages.zip`, summary: `Extracted ${PT.plural(idx.length, 'page')} as separate PDFs.` };
      }
      const nd = await PDFDocument.create();
      await PT.copyInto(nd, src, idx);
      return { outputs: [out(pdfName(d, 'extracted'), await nd.save())], summary: `Extracted ${PT.plural(idx.length, 'page')} (${PT.toRanges(idx)}).` };
    },
  });

  // ═════════════════════════════ OPTIMIZE ═════════════════════════════

  def({
    id: 'compress', cat: 'optimize', icon: 'compress', title: 'Compress PDF', multiple: true,
    desc: 'Shrink PDFs by re-compressing images while keeping text sharp and selectable.',
    keywords: 'reduce size smaller optimize shrink email',
    action: 'Compress',
    opts: { level: 'recommended', strip: true },
    render(S) {
      S.work.innerHTML = '';
      PT.fileGrid(S, S.work, { addLabel: 'Add PDFs' });
      const L = {
        basic: 'Lossless clean-up: removes unused data and packs objects. Nothing visible changes.',
        recommended: 'Re-compresses photos to good quality (max ~2000 px). Text and vectors stay crisp.',
        strong: 'Smaller photos (max ~1300 px, lower quality). Text and vectors stay crisp.',
        extreme: 'Turns every page into a compressed image. Smallest for scans, but text is no longer selectable.',
      };
      S.panel.innerHTML = `<h3>Compression level</h3>
        <div class="seg" data-seg="level" style="display:grid;grid-template-columns:1fr 1fr">${[['basic', 'Lossless'], ['recommended', 'Recommended'], ['strong', 'Strong'], ['extreme', 'Maximum']].map(([v, l]) => `<button type="button" data-v="${v}" class="${S.opt.level === v ? 'on' : ''}">${l}</button>`).join('')}</div>
        <p class="hint" data-desc style="margin:8px 0 16px">${L[S.opt.level]}</p>
        ${check('strip', 'Remove document metadata', S.opt.strip, 'Title, author, software and XMP data.')}
        <p class="note">If a file can’t be made smaller, the original is kept.</p>`;
      S.state.L = L;
    },
    onOpt(S, k) { if (k === 'level') $('[data-desc]', S.panel).textContent = S.state.L[S.opt.level]; },
    status(S) { return { ok: true, meta: `${PT.plural(S.items.length, 'file')} · ${PT.fmtSize(S.items.reduce((a, d) => a + d.size, 0))} total` }; },
    async run(S, progress) {
      let before = 0, after = 0;
      const notes = [];
      const outs = await eachDoc(S, progress, async (d, prog) => {
        const orig = d.bytes.length;
        before += orig;
        const extreme = S.opt.level === 'extreme';
        const sub = (a, b) => (f) => prog && prog(a + (b - a) * f);
        let bytes = null;
        if (!d.libBroken) {
          const doc = await d.lib();
          if (S.opt.level !== 'basic') await recompressImages(doc, S.opt.level === 'recommended' ? { maxDim: 2000, q: 0.76 } : { maxDim: 1300, q: 0.6 }, extreme ? sub(0, 0.3) : prog);
          if (S.opt.strip) clearMetadata(doc);
          gc(doc);
          bytes = await doc.save({ useObjectStreams: true });
        }
        if (extreme) {
          // Rasterising is usually smallest for scans; for born-digital files the image-only pass can win, and keeps text.
          const nd = await rasterise(d, { scale: 1.35, q: 0.6, progress: sub(0.3, 1) });
          if (!S.opt.strip) { try { const src = await d.lib(); nd.setTitle(src.getTitle() || ''); } catch (e) { /* ignore */ } }
          const r = await nd.save({ useObjectStreams: true });
          if (!bytes || r.length < bytes.length) bytes = r;
        }
        if (!bytes || bytes.length >= orig) { bytes = d.bytes; notes.push(d.name); }
        after += bytes.length;
        return out(pdfName(d, 'compressed'), bytes);
      });
      const pct = (1 - after / before) * 100;
      const pctTxt = pct >= 1 ? `${Math.round(pct)}% smaller` : `saved ${PT.fmtSize(before - after)}`;
      const summary = after < before
        ? `${PT.fmtSize(before)} → ${PT.fmtSize(after)} (${pctTxt}).${notes.length ? ` ${notes.length === S.items.length ? 'Already optimal.' : `${notes.length} file(s) were already optimal and kept as-is.`}` : ''}`
        : `${S.items.length > 1 ? 'These files are' : 'This file is'} already well optimized (${PT.fmtSize(before)}). Try a stronger level, or “Maximum” for scanned documents.`;
      return { outputs: outs, zipName: 'compressed.zip', summary };
    },
  });

  def({
    id: 'repair', cat: 'optimize', icon: 'repair', title: 'Repair PDF',
    desc: 'Rebuild a damaged or oddly-behaving PDF so it opens everywhere.',
    keywords: 'fix broken corrupt damaged recover',
    action: 'Repair PDF',
    render(S) {
      const d = S.items[0];
      S.work.innerHTML = '';
      S.work.appendChild(PT.fileSummary(d));
      S.panel.innerHTML = `<h3>Repair</h3>${d.libBroken ? '<p class="note warn">This file has structural damage. Pages will be rebuilt from how they render, so text may become images.</p>' : '<p class="note">The file structure will be rebuilt from scratch: broken cross-references, stray objects and bad streams are dropped.</p>'}`;
    },
    status(S) { return { ok: true, meta: PT.describe(S.items[0]) }; },
    async run(S, progress) {
      const { PDFDocument } = window.PDFLib;
      const d = S.items[0];
      let bytes, how;
      try {
        if (d.libBroken) throw new Error('broken');
        const src = await d.lib({ throwOnInvalidObject: false });
        const nd = await PDFDocument.create();
        await PT.copyInto(nd, src, src.getPageIndices());
        ['Title', 'Author', 'Subject'].forEach((k) => { try { const v = src['get' + k](); if (v) nd['set' + k](v); } catch (e) { /* ignore */ } });
        bytes = await nd.save();
        // verify it renders
        await window.pdfjsLib.getDocument({ data: bytes.slice(), isEvalSupported: false }).promise.then((p) => p.destroy());
        how = 'Rebuilt the document structure.';
      } catch (e) {
        const nd = await rasterise(d, { scale: 2, q: 0.85, progress });
        bytes = await nd.save();
        how = 'Rebuilt every page from its rendered image (text is no longer selectable).';
      }
      return { outputs: [out(pdfName(d, 'repaired'), bytes)], summary: `${how} ${PT.plural(d.numPages, 'page')} recovered.` };
    },
  });

  // ═════════════════════════════ CONVERT ═════════════════════════════

  def({
    id: 'pdf2img', cat: 'convert', icon: 'toImage', title: 'PDF to images',
    desc: 'Save pages as JPG or PNG at the resolution you choose.',
    keywords: 'jpg jpeg png picture export convert page image',
    action: 'Convert',
    opts: { fmt: 'jpg', dpi: 150, q: 88 },
    render(S) {
      const d = S.items[0];
      if (!S.state.pages) { S.state.pages = PT.makePages([d]); S.state.pages.forEach((p) => { p.sel = true; }); }
      S.work.innerHTML = '<div data-grid></div>';
      PT.pageGrid(S, $('[data-grid]', S.work), { pages: () => S.state.pages, mode: 'select', small: d.numPages > 20, onChange: () => S.changed() });
      S.panel.innerHTML = `<h3>Image options</h3>
        ${field('Format', seg('fmt', [['jpg', 'JPG'], ['png', 'PNG']], S.opt.fmt))}
        ${field('Resolution', seg('dpi', [[72, 'Screen 72'], [150, 'Standard 150'], [300, 'Print 300']], S.opt.dpi), 'Dots per inch. Higher means sharper and larger files.')}
        <div data-q>${field('JPG quality', range('q', 40, 100, 1, S.opt.q, '%'))}</div>
        <p class="hint">Click pages to include or skip them.</p>`;
      $('[data-q]', S.panel).hidden = S.opt.fmt !== 'jpg';
    },
    onOpt(S, k) { if (k === 'fmt') $('[data-q]', S.panel).hidden = S.opt.fmt !== 'jpg'; },
    status(S) {
      const n = S.state.pages.filter((p) => p.sel).length;
      return n ? { ok: true, meta: `${PT.plural(n, 'image')} at ${S.opt.dpi} dpi` } : { ok: false, meta: 'Select at least one page.' };
    },
    async run(S, progress) {
      const d = S.items[0];
      const sel = S.state.pages.filter((p) => p.sel).map((p) => p.idx);
      const type = S.opt.fmt === 'png' ? 'image/png' : 'image/jpeg';
      const outs = [];
      const pad = String(d.numPages).length;
      for (let n = 0; n < sel.length; n++) {
        progress(n / sel.length, `Page ${sel[n] + 1}`);
        const size = await d.pageSize(sel[n]);
        let scale = S.opt.dpi / 72;
        // stay within browser canvas limits
        scale = Math.min(scale, 12000 / Math.max(size.w, size.h), Math.sqrt(36e6 / (size.w * size.h)));
        const { canvas } = await PT.renderPage(d, sel[n], { scale });
        const blob = await PT.canvasBlob(canvas, type, S.opt.q / 100);
        canvas.width = canvas.height = 0;
        outs.push(out(pdfName(d, `page-${String(sel[n] + 1).padStart(pad, '0')}`, S.opt.fmt), blob));
      }
      return { outputs: outs, zipName: `${PT.baseName(d.name)}-images.zip`, summary: `Converted ${PT.plural(outs.length, 'page')} to ${S.opt.fmt.toUpperCase()} at ${S.opt.dpi} dpi.`, images: true };
    },
  });

  function imagesPanel(S, extra = '') {
    S.panel.innerHTML = `<h3>Page setup</h3>${extra}
      ${field('Page size', seg('size', [['a4', 'A4'], ['letter', 'Letter'], ['fit', 'Same as image']], S.opt.size))}
      <div data-orient>${field('Orientation', seg('orient', [['auto', 'Auto'], ['portrait', 'Portrait'], ['landscape', 'Landscape']], S.opt.orient))}</div>
      ${field('Margin', seg('margin', [[0, 'None'], [18, 'Small'], [40, 'Large']], S.opt.margin))}`;
    $('[data-orient]', S.panel).hidden = S.opt.size === 'fit';
  }
  function imageCardRotate(S) {
    return (card, d) => {
      const b = h(`<button class="chip-x" style="position:absolute;top:6px;right:38px" title="Rotate" aria-label="Rotate ${esc(d.name)}">${icon('rotate')}</button>`);
      b.addEventListener('click', () => { d.rot = ((d.rot || 0) + 90) % 360; const img = $('img', card); PT.fitRotated(img, d.rot, $('.thumb', card)); });
      card.appendChild(b);
      if (S.opt.filter && S.opt.filter !== 'none') {
        const img = $('img', card);
        img.removeAttribute('data-doc');
        const c = imageCanvas(Object.assign({}, d, { rot: 0 }), { maxDim: 360, filter: S.opt.filter });
        img.src = c.toDataURL('image/jpeg', 0.8);
        PT.fitRotated(img, d.rot || 0, $('.thumb', card));
      }
    };
  }
  async function imagesToPdf(S, progress, filter) {
    const { PDFDocument } = window.PDFLib;
    const nd = await PDFDocument.create();
    for (let i = 0; i < S.items.length; i++) {
      progress(i / S.items.length, `Adding ${S.items[i].name}`);
      await addImagePage(nd, S.items[i], { size: S.opt.size, orient: S.opt.orient, margin: +S.opt.margin, filter });
      await PT.frame();
    }
    return nd.save();
  }

  def({
    id: 'img2pdf', cat: 'convert', icon: 'image', title: 'Images to PDF', accept: 'image', multiple: true,
    desc: 'Turn JPG, PNG, WebP and other images into a PDF. Reorder, rotate, pick page size.',
    keywords: 'jpg jpeg png photo picture convert combine heic webp',
    action: 'Create PDF',
    opts: { size: 'a4', orient: 'auto', margin: 18 },
    render(S) {
      S.work.innerHTML = '';
      PT.fileGrid(S, S.work, { addLabel: 'Add images', decorate: imageCardRotate(S) });
      imagesPanel(S);
    },
    onOpt(S, k) { if (k === 'size') $('[data-orient]', S.panel).hidden = S.opt.size === 'fit'; },
    status(S) { return { ok: true, meta: `${PT.plural(S.items.length, 'image')} → ${PT.plural(S.items.length, 'page')}` }; },
    async run(S, progress) {
      const bytes = await imagesToPdf(S, progress, 'none');
      return { outputs: [out(S.items.length === 1 ? pdfName(S.items[0]) : 'images.pdf', bytes)], summary: `Created a PDF with ${PT.plural(S.items.length, 'page')}.` };
    },
  });

  def({
    id: 'scan', cat: 'convert', icon: 'camera', title: 'Scan to PDF', accept: 'image', multiple: true, camera: true,
    desc: 'Take photos of paper documents with your camera and clean them up into a crisp PDF.',
    keywords: 'camera photo scanner document receipt paper phone',
    action: 'Create PDF',
    opts: { size: 'a4', orient: 'portrait', margin: 0, filter: 'color' },
    render(S) {
      S.work.innerHTML = '';
      PT.fileGrid(S, S.work, { addLabel: 'Add page', decorate: imageCardRotate(S) });
      imagesPanel(S, field('Enhance', seg('filter', [['none', 'Original'], ['color', 'Auto color'], ['gray', 'Grayscale'], ['bw', 'B&W']], S.opt.filter), 'Cleans up shadows and boosts contrast. B&W is best for text documents.'));
    },
    onOpt(S, k) {
      if (k === 'size') $('[data-orient]', S.panel).hidden = S.opt.size === 'fit';
      if (k === 'filter') { this.render(S); S.bind(); }
    },
    status(S) { return { ok: true, meta: PT.plural(S.items.length, 'page') }; },
    async run(S, progress) {
      const bytes = await imagesToPdf(S, progress, S.opt.filter);
      return { outputs: [out(`scan-${new Date().toISOString().slice(0, 10)}.pdf`, bytes)], summary: `Created a scanned PDF with ${PT.plural(S.items.length, 'page')}.` };
    },
  });

  def({
    id: 'pdf2text', cat: 'convert', icon: 'text', title: 'PDF to text',
    desc: 'Pull all the text out of a PDF to copy, search or save as a .txt file.',
    keywords: 'extract text copy txt plain read',
    action: 'Extract text',
    opts: { markers: true },
    render(S) {
      S.work.innerHTML = '';
      S.work.appendChild(PT.fileSummary(S.items[0]));
      S.work.appendChild(h('<p class="note">Works for PDFs that contain real text. Scanned pages (photos of text) have no text to extract.</p>'));
      S.panel.innerHTML = `<h3>Text options</h3>${check('markers', 'Add “Page N” markers between pages', S.opt.markers)}`;
    },
    status(S) { return { ok: true, meta: PT.describe(S.items[0]) }; },
    async run(S, progress) {
      const d = S.items[0];
      const parts = [];
      let chars = 0;
      for (let i = 0; i < d.numPages; i++) {
        progress(i / d.numPages, `Page ${i + 1}`);
        const t = await pageText(d, i);
        chars += t.length;
        parts.push(S.opt.markers ? `──── Page ${i + 1} ────\n${t}` : t);
      }
      const text = parts.join('\n\n');
      return {
        outputs: [out(pdfName(d, '', 'txt'), new Blob([text], { type: 'text/plain;charset=utf-8' }))],
        text,
        summary: chars ? `Extracted ${chars.toLocaleString()} characters from ${PT.plural(d.numPages, 'page')}.` : 'No text found — this looks like a scanned PDF (pages are images).',
      };
    },
  });

  def({
    id: 'pdf2word', cat: 'convert', icon: 'word', title: 'PDF to Word',
    desc: 'Convert a PDF’s text into an editable Word (.docx) document.',
    keywords: 'docx doc microsoft office editable convert',
    action: 'Convert to Word',
    render(S) {
      S.work.innerHTML = '';
      S.work.appendChild(PT.fileSummary(S.items[0]));
      S.panel.innerHTML = `<h3>Convert to .docx</h3><p class="note">The text is converted into editable paragraphs, one Word page per PDF page. Images and exact layout aren’t carried over.</p>`;
    },
    status(S) { return { ok: true, meta: PT.describe(S.items[0]) }; },
    async run(S, progress) {
      const d = S.items[0];
      const pages = [];
      for (let i = 0; i < d.numPages; i++) { progress((i / d.numPages) * 0.9, `Reading page ${i + 1}`); pages.push(await pageText(d, i)); }
      if (!pages.join('').trim()) throw new Error('No text found — this looks like a scanned PDF, so there’s nothing to convert.');
      const blob = await makeDocx(pages, PT.baseName(d.name));
      return { outputs: [out(pdfName(d, '', 'docx'), blob)], summary: `Converted ${PT.plural(d.numPages, 'page')} into an editable Word document.` };
    },
  });

  // ═════════════════════════════ EDIT ═════════════════════════════

  function styleControls(S, V, { text = true, shape = true, hl = true } = {}) {
    const st = V.style;
    return `${text ? `<div class="field"><span class="label">Text</span>
        <div class="row">${fontSelect('family', st.family)}<input class="input none" style="width:72px" type="number" min="4" max="200" data-opt="size" value="${st.size}" aria-label="Font size"></div>
        <div class="row" style="margin-top:6px"><input type="color" data-opt="color" value="${st.color}" aria-label="Text colour">
          <div class="seg" style="flex:1"><button type="button" data-tog="bold" class="${st.bold ? 'on' : ''}"><b>B</b></button><button type="button" data-tog="italic" class="${st.italic ? 'on' : ''}"><i>I</i></button></div></div></div>` : ''}
      ${shape ? `<div class="field"><span class="label">Pen & box</span><div class="row"><input type="color" data-opt="stroke" value="${st.stroke}" aria-label="Pen colour">${range('strokeW', 1, 12, 1, st.strokeW, 'pt')}</div></div>` : ''}
      ${hl ? `<div class="field"><span class="label">Highlighter</span><div class="row"><input type="color" data-opt="hl" value="${st.hl}" aria-label="Highlight colour"><span class="hint">Drag over text to highlight it.</span></div></div>` : ''}`;
  }
  function bindStyle(S) {
    $$('[data-tog]', S.panel).forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.tog;
      b.classList.toggle('on');
      S.state.V.applyStyle({ [k]: b.classList.contains('on') });
    }));
  }
  function styleOpt(S, k) {
    if (['family', 'size', 'color', 'stroke', 'strokeW', 'hl'].includes(k)) S.state.V.applyStyle({ [k]: k === 'size' || k === 'strokeW' ? +S.opt[k] || S.state.V.style[k] : S.opt[k] });
  }
  function syncStyleFromItem(S, it) {
    if (!it || it.type !== 'text') return;
    const set = (k, v) => { const e = $(`[data-opt="${k}"]`, S.panel); if (e) e.value = v; };
    set('family', it.family); set('size', it.size); set('color', it.color);
    $$('[data-tog]', S.panel).forEach((b) => b.classList.toggle('on', !!it[b.dataset.tog]));
  }
  async function saveItems(S, suffix) {
    const d = S.items[0];
    const doc = await d.lib();
    await PT.applyItems(doc, S.state.V.items);
    return out(pdfName(d, suffix), await doc.save());
  }

  def({
    id: 'edit', cat: 'edit', icon: 'edit', title: 'Edit PDF',
    desc: 'Add text, images, shapes, highlights, freehand drawing and whiteout — right on the page.',
    keywords: 'annotate write type add text draw highlight whiteout shapes fill',
    action: 'Save PDF', solo: false,
    render(S) {
      const V = (S.state.V = PT.viewer(S, S.work, {
        doc: S.items[0], tools: ['select', 'text', 'image', 'draw', 'rect', 'whiteout', 'highlight'], initialTool: 'text',
        onChange: () => S.changed(), onSelect: (it) => syncStyleFromItem(S, it),
      }));
      S.panel.innerHTML = `<h3>Edit</h3><p class="note">Pick a tool above the page, then click or drag on the page. Double-click text to change it; drag items to move them.</p>${styleControls(S, V)}`;
      bindStyle(S);
    },
    onOpt: styleOpt,
    status(S) { const n = S.state.V ? S.state.V.items.length : 0; return { ok: n > 0, meta: n ? `${PT.plural(n, 'edit')}` : 'Nothing added yet.' }; },
    async run(S) { return { outputs: [await saveItems(S, 'edited')], summary: `Applied ${PT.plural(S.state.V.items.length, 'edit')}.` }; },
  });

  def({
    id: 'sign', cat: 'edit', icon: 'sign', title: 'Sign PDF',
    desc: 'Draw, type or upload your signature and place it anywhere. Add initials and dates too.',
    keywords: 'signature esign autograph initials date fill',
    action: 'Save signed PDF',
    render(S) {
      const V = (S.state.V = PT.viewer(S, S.work, {
        doc: S.items[0], tools: ['select', 'sign', 'initials', 'text', 'date', 'check'], initialTool: 'select',
        onChange: () => S.changed(), onSelect: (it) => syncStyleFromItem(S, it),
      }));
      S.panel.innerHTML = `<h3>Sign</h3>
        <button class="btn primary block" data-sig style="margin-bottom:14px">${icon('sign')} Add signature</button>
        <p class="note">Your signature appears on the page — drag to move it and pull a corner to resize. Use the toolbar for initials, text, today’s date or a tick.</p>
        <button class="btn block sm" data-all style="margin-bottom:16px" disabled>${icon('copy')} Copy selected item to every page</button>
        ${styleControls(S, V, { shape: false, hl: false })}
        <p class="hint">Note: this adds a visual signature, not a certificate-based digital signature.</p>`;
      bindStyle(S);
      $('[data-sig]', S.panel).addEventListener('click', () => V.setTool('sign'));
      $('[data-all]', S.panel).addEventListener('click', () => {
        const it = V.selected();
        if (!it) return;
        V.snap();
        for (let p = 0; p < S.items[0].numPages; p++) if (p !== it.page) V.items.push(Object.assign({}, it, { id: PT.uid(), page: p }));
        V.render(); V.changed();
        PT.toast(`Copied to all ${S.items[0].numPages} pages.`, 'success');
      });
      if (!PT.store.get('signedBefore', false)) { PT.store.set('signedBefore', true); setTimeout(() => V.setTool('sign'), 400); }
    },
    onOpt: styleOpt,
    onChange(S) { const b = $('[data-all]', S.panel); if (b) b.disabled = !S.state.V.selected() || S.items[0].numPages < 2; },
    status(S) { const n = S.state.V ? S.state.V.items.length : 0; return { ok: n > 0, meta: n ? `${PT.plural(n, 'item')} placed` : 'Add your signature to get started.' }; },
    async run(S) { return { outputs: [await saveItems(S, 'signed')], summary: 'Your signature was added.' }; },
  });

  // Watermark
  async function watermarkApply(S, pdfDoc, targets) {
    const o = S.opt;
    const fonts = PT.fontCache(pdfDoc);
    const font = await fonts(o.family, o.bold);
    let img = null;
    if (o.type === 'image') {
      if (!S.state.wmImg) return;
      img = /^data:image\/png/.test(S.state.wmImg.src) ? await pdfDoc.embedPng(PT.dataUrlBytes(S.state.wmImg.src)) : await pdfDoc.embedJpg(PT.dataUrlBytes(S.state.wmImg.src));
    }
    const { degrees } = window.PDFLib;
    const pageSet = o.pages && o.pages.trim() ? new Set(PT.parseRanges(o.pages, S.items[0].numPages).groups.flat()) : null;
    for (const { page, index } of targets) {
      if (pageSet && !pageSet.has(index)) continue;
      const g = PT.geo(page);
      const angle = +o.angle;
      const th = (angle * Math.PI) / 180;
      const size = o.type === 'text' ? Math.max(6, +o.size || 48) : 0;
      let iw = 0, ih = 0;
      if (img) { iw = g.W * (+o.scale / 100); ih = iw * img.height / img.width; }
      const tw = o.type === 'text' ? PT.textWidth(font, o.text, size) : iw;
      const th2 = o.type === 'text' ? size : ih;
      const centers = [];
      const m = 36;
      if (o.pos === 'tile') {
        const stepX = tw + Math.max(60, size * 2), stepY = th2 + Math.max(80, size * 3);
        const diag = Math.hypot(g.W, g.H);
        const nx = Math.ceil(diag / stepX) + 1, ny = Math.ceil(diag / stepY) + 1;
        for (let j = -ny; j <= ny; j++) for (let i = -nx; i <= nx; i++) {
          const off = j % 2 ? stepX / 2 : 0;
          const lx = i * stepX + off, ly = j * stepY;
          const x = g.W / 2 + lx * Math.cos(th) - ly * Math.sin(th), y = g.H / 2 + lx * Math.sin(th) + ly * Math.cos(th);
          if (x > -tw && x < g.W + tw && y > -tw && y < g.H + tw) centers.push([x, y]);
        }
      } else {
        const ext = Math.abs(tw * Math.sin(th)) / 2 + Math.abs(th2 * Math.cos(th)) / 2;
        const y = o.pos === 'top' ? g.H - m - ext : o.pos === 'bottom' ? m + ext : g.H / 2;
        centers.push([g.W / 2, y]);
      }
      for (const [cx, cy] of centers) {
        if (o.type === 'text') {
          await PT.drawTextD(page, g, o.text, { x: cx, y: cy, size, font, family: o.family, bold: o.bold, color: o.color, opacity: +o.opacity / 100, angle, pdfDoc, center: true });
        } else {
          const bx = cx - (iw / 2) * Math.cos(th) + (ih / 2) * Math.sin(th), by = cy - (iw / 2) * Math.sin(th) - (ih / 2) * Math.cos(th);
          const p = g.toUser(bx, by);
          page.drawImage(img, { x: p.x, y: p.y, width: iw, height: ih, opacity: +o.opacity / 100, rotate: degrees(g.R + angle) });
        }
      }
    }
  }

  def({
    id: 'watermark', cat: 'edit', icon: 'watermark', title: 'Add watermark', multiple: true,
    desc: 'Stamp text or a logo over your pages: pick font, colour, transparency, angle and layout.',
    keywords: 'stamp confidential draft logo overlay brand',
    action: 'Add watermark',
    opts: { type: 'text', text: 'CONFIDENTIAL', family: 'helvetica', bold: true, size: 60, color: '#e0322b', opacity: 25, angle: 45, pos: 'center', scale: 40, pages: '' },
    render(S) {
      S.work.innerHTML = '<div data-prev></div>';
      S.state.prev = PT.livePreview(S, $('[data-prev]', S.work), { doc: S.items[0], apply: (doc, targets) => watermarkApply(S, doc, targets) });
      const o = S.opt;
      S.panel.innerHTML = `<h3>Watermark</h3>
        ${field('Type', seg('type', [['text', 'Text'], ['image', 'Image / logo']], o.type))}
        <div data-t="text">
          ${field('Text', `<input class="input" data-opt="text" value="${esc(o.text)}">`)}
          <div class="field"><span class="label">Font</span><div class="row">${fontSelect('family', o.family)}<input class="input none" style="width:76px" type="number" data-opt="size" min="6" max="400" value="${o.size}" aria-label="Font size"></div>
          <div class="row" style="margin-top:6px"><input type="color" data-opt="color" value="${o.color}" aria-label="Colour"><label class="check" style="margin:0"><input type="checkbox" data-opt="bold" ${o.bold ? 'checked' : ''}> Bold</label></div></div>
        </div>
        <div data-t="image">
          ${field('Image', '<input type="file" accept="image/*" class="input" data-wmfile>', 'PNG with transparency works best.')}
          ${field('Width', range('scale', 5, 100, 1, o.scale, '%'))}
        </div>
        ${field('Layout', seg('pos', [['center', 'Center'], ['tile', 'Tiled'], ['top', 'Top'], ['bottom', 'Bottom']], o.pos))}
        ${field('Angle', range('angle', -90, 90, 5, o.angle, '°'))}
        ${field('Opacity', range('opacity', 5, 100, 1, o.opacity, '%'))}
        ${field('Pages', '<input class="input" data-opt="pages" placeholder="All pages" value="' + esc(o.pages) + '">', 'Leave empty for every page, or type e.g. 1-3, 8.')}`;
      const showType = () => $$('[data-t]', S.panel).forEach((e) => { e.hidden = e.dataset.t !== S.opt.type; });
      showType();
      S.state.showType = showType;
      $('[data-wmfile]', S.panel).addEventListener('change', async (e) => {
        const f = e.target.files[0];
        if (!f) return;
        try {
          const im = await PT.openImage(f);
          const c = imageCanvas(im, { maxDim: 1600 });
          S.state.wmImg = { src: im.isPng ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.92) };
          S.state.prev.update(); S.changed();
        } catch (err) { PT.toast(err.message, 'error'); }
      });
    },
    onOpt(S, k) { if (k === 'type') S.state.showType(); S.state.prev.update(); },
    status(S) {
      if (S.opt.type === 'text' && !S.opt.text.trim()) return { ok: false, meta: 'Type the watermark text.' };
      if (S.opt.type === 'image' && !S.state.wmImg) return { ok: false, meta: 'Choose an image.' };
      if (S.opt.pages.trim()) { const r = PT.parseRanges(S.opt.pages, S.items[0].numPages); if (r.error) return { ok: false, meta: r.error }; }
      return { ok: true, meta: PT.plural(S.items.length, 'file') };
    },
    async run(S, progress) {
      const outs = await eachDoc(S, progress, async (d) => {
        const doc = await d.lib();
        await watermarkApply(S, doc, doc.getPages().map((page, index) => ({ page, index })));
        return out(pdfName(d, 'watermarked'), await doc.save());
      });
      return { outputs: outs, zipName: 'watermarked.zip', summary: `Watermark added to ${PT.plural(S.items.length, 'file')}.` };
    },
  });

  // Page numbers
  const PN_FORMATS = [['{n}', '1'], ['Page {n}', 'Page 1'], ['Page {n} of {N}', 'Page 1 of 9'], ['{n} / {N}', '1 / 9'], ['- {n} -', '- 1 -']];
  async function numbersApply(S, pdfDoc, targets, total) {
    const o = S.opt;
    const font = await PT.fontCache(pdfDoc)(o.family, o.bold);
    const skip = o.skipFirst ? 1 : 0;
    const start = parseInt(o.start, 10) || 1;
    const N = start + (total - skip) - 1;
    const m = +o.margin;
    for (const { page, index } of targets) {
      if (index < skip) continue;
      const n = start + index - skip;
      const text = o.format.replace('{n}', n).replace('{N}', N);
      const g = PT.geo(page);
      const size = +o.size || 11;
      const tw = PT.textWidth(font, text, size);
      const [v, hz] = o.pos.split('-');
      // mirror left/right on even pages for books
      let horiz = hz;
      if (o.mirror && n % 2 === 0) horiz = hz === 'left' ? 'right' : hz === 'right' ? 'left' : hz;
      const x = horiz === 'left' ? m : horiz === 'right' ? g.W - m - tw : (g.W - tw) / 2;
      const y = v === 'top' ? g.H - m - size * 0.75 : m;
      await PT.drawTextD(page, g, text, { x, y, size, font, family: o.family, bold: o.bold, color: o.color, pdfDoc });
    }
  }

  def({
    id: 'numbers', cat: 'edit', icon: 'numbers', title: 'Page numbers', multiple: true,
    desc: 'Add page numbers in the style and position you want — “Page 1 of 9”, centred, mirrored…',
    keywords: 'paginate numbering footer header bates',
    action: 'Add page numbers',
    opts: { pos: 'bottom-center', format: '{n}', start: 1, skipFirst: false, size: 11, family: 'helvetica', bold: false, color: '#333333', margin: 28, mirror: false },
    render(S) {
      S.work.innerHTML = '<div data-prev></div>';
      S.state.prev = PT.livePreview(S, $('[data-prev]', S.work), { doc: S.items[0], apply: (doc, t, total) => numbersApply(S, doc, t, total) });
      const o = S.opt;
      S.panel.innerHTML = `<h3>Page numbers</h3>
        ${field('Position', seg('pos', [['top-left', '↖ Left'], ['top-center', '↑ Center'], ['top-right', '↗ Right'], ['bottom-left', '↙ Left'], ['bottom-center', '↓ Center'], ['bottom-right', '↘ Right']], o.pos, 'grid3'))}
        ${field('Format', `<select class="input" data-opt="format">${PN_FORMATS.map(([v, l]) => `<option value="${esc(v)}" ${v === o.format ? 'selected' : ''}>${l}</option>`).join('')}</select>`)}
        <div class="row">${field('Start at', `<input class="input" type="number" data-opt="start" min="0" value="${o.start}">`)}${field('Size', `<input class="input" type="number" data-opt="size" min="5" max="72" value="${o.size}">`)}${field('Margin', `<input class="input" type="number" data-opt="margin" min="0" max="200" value="${o.margin}" title="Distance from the edge, in points">`)}</div>
        <div class="field"><span class="label">Font</span><div class="row">${fontSelect('family', o.family)}<input type="color" data-opt="color" value="${o.color}" aria-label="Colour"></div></div>
        ${check('skipFirst', 'Don’t number the first page', o.skipFirst, 'For a cover page. Numbering starts on page 2.')}
        ${check('mirror', 'Mirror left/right on even pages', o.mirror, 'For printed, bound documents.')}
        ${check('bold', 'Bold', o.bold)}`;
    },
    onOpt(S) { S.state.prev.update(); },
    status(S) { return { ok: true, meta: PT.plural(S.items.length, 'file') }; },
    async run(S, progress) {
      const outs = await eachDoc(S, progress, async (d) => {
        const doc = await d.lib();
        await numbersApply(S, doc, doc.getPages().map((page, index) => ({ page, index })), doc.getPageCount());
        return out(pdfName(d, 'numbered'), await doc.save());
      });
      return { outputs: outs, zipName: 'numbered.zip', summary: `Numbered ${PT.plural(totalPages(S), 'page')}.` };
    },
  });

  def({
    id: 'crop', cat: 'edit', icon: 'crop', title: 'Crop PDF',
    desc: 'Trim margins visually or auto-detect the content area. Apply to one page or all.',
    keywords: 'trim margins cut resize whitespace',
    action: 'Crop PDF',
    opts: { scope: 'all' },
    render(S) {
      const d = S.items[0];
      const V = (S.state.V = PT.viewer(S, S.work, { doc: d, crop: true, onChange: () => S.changed(), onPage: () => S.changed() }));
      V.crop = { x: 0.06, y: 0.06, w: 0.88, h: 0.88 };
      S.panel.innerHTML = `<h3>Crop</h3>
        <p class="note">Drag the box or its corners to choose what to keep. Everything in the dark area is trimmed.</p>
        <div class="row" style="margin-bottom:14px"><button class="btn sm" data-auto>${icon('zap')} Auto-detect</button><button class="btn sm" data-reset>Reset</button></div>
        ${field('Apply to', seg('scope', [['all', 'All pages'], ['page', 'This page only']], S.opt.scope))}
        <p class="hint" data-dim></p>`;
      $('[data-reset]', S.panel).onclick = () => { V.snap(); V.setCrop({ x: 0, y: 0, w: 1, h: 1 }); };
      // Auto-detect finds the content area; for "All pages" it takes the union over every page so nothing is cut.
      const bounds = async (i) => {
        const { canvas } = await PT.renderPage(d, i, { maxSide: 500 });
        const { width: w, height: hh } = canvas;
        const px = canvas.getContext('2d').getImageData(0, 0, w, hh).data;
        let x0 = w, y0 = hh, x1 = -1, y1 = -1;
        for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) {
          const k = (y * w + x) * 4;
          if (px[k] < 235 || px[k + 1] < 235 || px[k + 2] < 235) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        }
        return x1 < 0 ? null : { x0: x0 / w, y0: y0 / hh, x1: (x1 + 1) / w, y1: (y1 + 1) / hh };
      };
      $('[data-auto]', S.panel).onclick = async (ev) => {
        const btn = ev.currentTarget;
        btn.disabled = true;
        try {
          const idx = S.opt.scope === 'all' ? [...Array(d.numPages).keys()] : [V.page];
          let u = null;
          for (const i of idx.slice(0, 200)) {
            const b = await bounds(i);
            if (b) u = u ? { x0: Math.min(u.x0, b.x0), y0: Math.min(u.y0, b.y0), x1: Math.max(u.x1, b.x1), y1: Math.max(u.y1, b.y1) } : b;
          }
          if (!u) { PT.toast(idx.length > 1 ? 'These pages look blank.' : 'This page looks blank.', 'info'); return; }
          const pad = 0.015;
          const x = Math.max(0, u.x0 - pad), y = Math.max(0, u.y0 - pad);
          V.snap();
          V.setCrop({ x, y, w: Math.min(1, u.x1 + pad) - x, h: Math.min(1, u.y1 + pad) - y });
          if (idx.length > 1) PT.toast(`Fitted to the content of ${PT.plural(idx.length, 'page')}.`, 'info');
        } finally { btn.disabled = false; }
      };
    },
    onOpt(S) { S.changed(); },
    status(S) {
      const V = S.state.V, c = V && V.crop;
      if (!c) return { ok: false, meta: '' };
      const sz = V.size(V.page);
      const full = c.x < 0.002 && c.y < 0.002 && c.w > 0.996 && c.h > 0.996;
      const dim = $('[data-dim]', S.panel);
      if (sz && dim) dim.textContent = `Result: ${Math.round(c.w * sz.w * 25.4 / 72)} × ${Math.round(c.h * sz.h * 25.4 / 72)} mm (was ${Math.round(sz.w * 25.4 / 72)} × ${Math.round(sz.h * 25.4 / 72)} mm)`;
      return full ? { ok: false, meta: 'Drag the box to choose what to keep.' } : { ok: true, meta: S.opt.scope === 'all' ? `Cropping ${PT.plural(S.items[0].numPages, 'page')}` : `Cropping page ${V.page + 1}` };
    },
    async run(S) {
      const d = S.items[0];
      const V = S.state.V, c = V.crop;
      const doc = await d.lib();
      const pages = S.opt.scope === 'all' ? doc.getPages() : [doc.getPage(V.page)];
      pages.forEach((page) => {
        const g = PT.geo(page);
        const a = g.toUser(c.x * g.W, g.H - c.y * g.H), b = g.toUser((c.x + c.w) * g.W, g.H - (c.y + c.h) * g.H);
        const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
        page.setCropBox(x, y, Math.abs(a.x - b.x), Math.abs(a.y - b.y));
        page.setTrimBox(x, y, Math.abs(a.x - b.x), Math.abs(a.y - b.y));
      });
      return { outputs: [out(pdfName(d, 'cropped'), await doc.save())], summary: `Cropped ${PT.plural(pages.length, 'page')}.` };
    },
  });

  def({
    id: 'form', cat: 'edit', icon: 'form', title: 'Fill PDF form',
    desc: 'Fill in a PDF’s form fields, then keep them editable or flatten them.',
    keywords: 'fillable fields acroform flatten checkbox application',
    action: 'Save filled form',
    opts: { flatten: false },
    async render(S) {
      const d = S.items[0];
      const doc = (S.state.doc = await d.lib());
      const { PDFTextField, PDFCheckBox, PDFDropdown, PDFRadioGroup, PDFOptionList } = window.PDFLib;
      let fields = [];
      try { fields = doc.getForm().getFields(); } catch (e) { fields = []; }
      S.state.fields = fields;
      S.work.innerHTML = '';
      S.work.appendChild(PT.fileSummary(d));
      const list = h('<div class="formlist"></div>');
      const kind = (f) => (f instanceof PDFTextField ? 'text' : f instanceof PDFCheckBox ? 'check' : f instanceof PDFDropdown ? 'dropdown' : f instanceof PDFRadioGroup ? 'radio' : f instanceof PDFOptionList ? 'list' : 'other');
      let usable = 0;
      fields.forEach((f, i) => {
        const k = kind(f);
        if (k === 'other') return;
        usable++;
        let name = f.getName();
        const short = name.split('.').pop().replace(/[_\[\]0-9]+$/, '').replace(/[_]+/g, ' ').trim() || name;
        let inner = '';
        try {
          if (k === 'text') {
            const v = f.getText() || '';
            inner = f.isMultiline() ? `<textarea class="input" data-f="${i}">${esc(v)}</textarea>` : `<input class="input" data-f="${i}" value="${esc(v)}"${f.getMaxLength() ? ` maxlength="${f.getMaxLength()}"` : ''}>`;
          } else if (k === 'check') inner = `<label class="check" style="margin:0"><input type="checkbox" data-f="${i}" ${f.isChecked() ? 'checked' : ''}> Checked</label>`;
          else if (k === 'dropdown' || k === 'list') {
            const sel = f.getSelected();
            inner = `<select class="input" data-f="${i}"><option value="">—</option>${f.getOptions().map((o) => `<option ${sel.includes(o) ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
          } else if (k === 'radio') {
            const sel = f.getSelected();
            inner = `<div class="row" style="flex-wrap:wrap">${f.getOptions().map((o) => `<label class="check none" style="margin:0 12px 0 0"><input type="radio" name="r${i}" data-f="${i}" value="${esc(o)}" ${sel === o ? 'checked' : ''}> ${esc(o)}</label>`).join('')}</div>`;
          }
        } catch (e) { inner = '<span class="hint">Can’t edit this field.</span>'; }
        const ro = f.isReadOnly && f.isReadOnly();
        list.appendChild(h(`<div class="field"><label>${esc(short)}<span class="ftype">${k}${ro ? ' · read-only' : ''}</span></label>${inner}</div>`));
      });
      if (!usable) {
        S.work.appendChild(h('<div class="note warn">This PDF has no fillable form fields. Use <a href="#/edit">Edit PDF</a> to type onto the page instead.</div>'));
      } else S.work.appendChild(list);
      list.addEventListener('input', () => { S.state.dirty = true; S.changed(); });
      list.addEventListener('change', () => { S.state.dirty = true; S.changed(); });
      S.state.usable = usable;
      S.panel.innerHTML = `<h3>Form</h3><p class="note">${usable ? `${PT.plural(usable, 'field')} found. Fill them in on the left.` : 'No fields found.'}</p>
        ${check('flatten', 'Flatten form', S.opt.flatten, 'Makes the answers part of the page so they can’t be changed.')}`;
      S.bind();
      S.changed();
    },
    status(S) { return S.state.usable ? { ok: true, meta: S.state.dirty ? 'Unsaved changes' : PT.plural(S.state.usable, 'field') } : { ok: false, meta: 'No fillable fields' }; },
    async run(S) {
      const d = S.items[0];
      const doc = await d.lib();
      const form = doc.getForm();
      const fields = form.getFields();
      const { PDFTextField, PDFCheckBox, PDFDropdown, PDFRadioGroup, PDFOptionList } = window.PDFLib;
      $$('[data-f]', S.work).forEach((el) => {
        const f = fields[+el.dataset.f];
        if (!f || (f.isReadOnly && f.isReadOnly())) return;
        try {
          if (f instanceof PDFTextField) f.setText(el.value);
          else if (f instanceof PDFCheckBox) { if (el.checked) f.check(); else f.uncheck(); }
          else if (f instanceof PDFDropdown || f instanceof PDFOptionList) { if (el.value) f.select(el.value); else f.clear(); }
          else if (f instanceof PDFRadioGroup) { if (el.checked) f.select(el.value); }
        } catch (e) { console.warn(e); }
      });
      let note = '';
      // Text the standard font can't draw (e.g. CJK, emoji) would come out as "?": let the viewer draw it instead.
      const helv = await doc.embedFont(window.PDFLib.StandardFonts.Helvetica);
      const values = $$('[data-f]', S.work).filter((el) => fields[+el.dataset.f] instanceof PDFTextField).map((el) => el.value);
      const latin = values.every((v) => PT.canEncode(helv, v.replace(/[\r\n]/g, '')));
      try {
        if (!latin) throw new Error('non-latin');
        if (S.opt.flatten) form.flatten({ updateFieldAppearances: true }); else form.updateFieldAppearances();
      } catch (e) {
        form.acroForm.dict.set(window.PDFLib.PDFName.of('NeedAppearances'), window.PDFLib.PDFBool.True);
        note = ' Some text uses characters the built-in fonts can’t draw, so the form was kept editable and your PDF viewer will draw them.';
      }
      return { outputs: [out(pdfName(d, S.opt.flatten ? 'filled-flat' : 'filled'), await doc.save())], summary: `Form saved${S.opt.flatten ? ' and flattened' : ''}.${note}` };
    },
  });

  // ═════════════════════════════ SECURITY ═════════════════════════════

  def({
    id: 'protect', cat: 'security', icon: 'lock', title: 'Protect PDF', multiple: true,
    desc: 'Lock PDFs with a password (AES-256) and control printing, copying and editing.',
    keywords: 'password encrypt secure lock restrict aes',
    action: 'Protect PDF',
    opts: { pw: '', pw2: '', print: true, copy: true, edit: false, algo: 'AES-256', show: false },
    render(S) {
      S.work.innerHTML = '';
      PT.fileGrid(S, S.work, { addLabel: 'Add PDFs' });
      const o = S.opt;
      S.panel.innerHTML = `<h3>Set a password</h3>
        ${field('Password', `<input class="input" type="password" data-opt="pw" autocomplete="new-password" value="${esc(o.pw)}">`)}
        ${field('Repeat password', `<input class="input" type="password" data-opt="pw2" autocomplete="new-password" value="${esc(o.pw2)}">`)}
        ${check('show', 'Show passwords', o.show)}
        <div class="field"><span class="label">Allow people who open it to…</span></div>
        ${check('print', 'Print', o.print)}${check('copy', 'Copy text and images', o.copy)}${check('edit', 'Edit, comment and fill forms', o.edit)}
        ${field('Encryption', seg('algo', [['AES-256', 'AES-256'], ['AES-128', 'AES-128 (older readers)']], o.algo))}
        <p class="hint">There’s no way to recover a forgotten password — keep it somewhere safe.</p>`;
    },
    onOpt(S, k) { if (k === 'show') $$('[data-opt^="pw"]', S.panel).forEach((e) => { e.type = S.opt.show ? 'text' : 'password'; }); },
    status(S) {
      const o = S.opt;
      if (!o.pw) return { ok: false, meta: 'Enter a password.' };
      if (o.pw !== o.pw2) return { ok: false, meta: o.pw2 ? 'Passwords don’t match.' : 'Repeat the password.' };
      return { ok: true, meta: `${o.pw.length < 6 ? 'Weak password · ' : ''}${PT.plural(S.items.length, 'file')}` };
    },
    async run(S, progress) {
      const o = S.opt;
      const owner = Array.from(crypto.getRandomValues(new Uint8Array(18)), (b) => b.toString(16).padStart(2, '0')).join('');
      const outs = await eachDoc(S, progress, async (d) => {
        const doc = await d.lib();
        doc.encrypt({
          userPassword: o.pw, ownerPassword: owner, algorithm: o.algo,
          permissions: { printing: o.print ? 'highResolution' : false, copying: o.copy, contentAccessibility: true, modifying: o.edit, annotating: o.edit, fillingForms: o.edit, documentAssembly: o.edit },
        });
        return out(pdfName(d, 'protected'), await doc.save());
      });
      return { outputs: outs, zipName: 'protected.zip', summary: `${PT.plural(outs.length, 'file')} locked with ${o.algo} encryption.` };
    },
  });

  def({
    id: 'unlock', cat: 'security', icon: 'unlock', title: 'Unlock PDF', multiple: true,
    desc: 'Remove a PDF’s password and printing/copying restrictions (you’ll need the password).',
    keywords: 'remove password decrypt unprotect restrictions',
    action: 'Unlock PDF',
    render(S) {
      S.work.innerHTML = '';
      PT.fileGrid(S, S.work, { addLabel: 'Add PDFs' });
      const locked = S.items.filter((d) => d.wasEncrypted);
      S.panel.innerHTML = `<h3>Unlock</h3>${locked.length
        ? `<p class="note ok">${PT.plural(locked.length, 'file')} unlocked with the password you entered. Save to get copies without any password or restrictions.</p>`
        : '<p class="note">None of these files have a password or restrictions.</p>'}
        <p class="hint">Only unlock files you own or have permission to change.</p>`;
    },
    status(S) {
      const n = S.items.filter((d) => d.wasEncrypted).length;
      return n ? { ok: true, meta: `${PT.plural(n, 'file')} to unlock` } : { ok: false, meta: 'Nothing to unlock.' };
    },
    async run(S) {
      const outs = S.items.filter((d) => d.wasEncrypted).map((d) => out(pdfName(d, 'unlocked'), d.bytes));
      return { outputs: outs, zipName: 'unlocked.zip', summary: `Removed the password from ${PT.plural(outs.length, 'file')}.` };
    },
  });

  // Text search over a page → normalised rectangles
  async function findOnPage(d, i, re) {
    const pdf = await d.js();
    const page = await pdf.getPage(i + 1);
    const vp = page.getViewport({ scale: 1 });
    const tc = await page.getTextContent();
    const items = tc.items.filter((it) => 'str' in it && it.str);
    let full = '';
    const spans = items.map((it) => { const s = full.length; full += it.str; const e = full.length; full += it.hasEOL ? '\n' : ''; return [s, e]; });
    const rects = [];
    const mctx = document.createElement('canvas').getContext('2d');
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(full))) {
      if (!m[0].length) { re.lastIndex++; continue; }
      const ms = m.index, me = m.index + m[0].length;
      items.forEach((it, k) => {
        const [s, e] = spans[k];
        if (e <= ms || s >= me || !(e - s)) return;
        // position inside the text run: measure proportional widths rather than counting characters
        const style = tc.styles[it.fontName] || {};
        mctx.font = `100px ${style.fontFamily || 'sans-serif'}`;
        const total = mctx.measureText(it.str).width || 1;
        const pad = 0.06 * (Math.hypot(it.transform[2], it.transform[3]) || 10) / (it.width || 1);
        const f0 = Math.max(0, mctx.measureText(it.str.slice(0, Math.max(ms, s) - s)).width / total - pad);
        const f1 = Math.min(1, mctx.measureText(it.str.slice(0, Math.min(me, e) - s)).width / total + pad);
        const [a, b, c, dd, x, y] = it.transform;
        const len = Math.hypot(a, b) || 1;
        const ux = a / len, uy = b / len;
        const fh = Math.hypot(c, dd) || it.height || 10;
        const vx = -uy, vy = ux;
        const w = it.width;
        const p = (t, hgt) => [x + ux * w * t + vx * hgt, y + uy * w * t + vy * hgt];
        const pts = [p(f0, -0.25 * fh), p(f1, -0.25 * fh), p(f1, 0.95 * fh), p(f0, 0.95 * fh)].map(([px, py]) => vp.convertToViewportPoint(px, py));
        const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
        rects.push({ page: i, x: Math.min(...xs) / vp.width, y: Math.min(...ys) / vp.height, w: (Math.max(...xs) - Math.min(...xs)) / vp.width, h: (Math.max(...ys) - Math.min(...ys)) / vp.height });
      });
    }
    page.cleanup();
    return rects;
  }

  def({
    id: 'redact', cat: 'security', icon: 'redact', title: 'Redact PDF',
    desc: 'Permanently black out text and areas. Search for words, emails or phone numbers to redact them all.',
    keywords: 'black out hide censor remove sensitive private gdpr',
    action: 'Redact & save',
    opts: { q: '', caseSens: false, strip: true },
    render(S) {
      const d = S.items[0];
      const V = (S.state.V = PT.viewer(S, S.work, { doc: d, tools: ['select', 'redact'], initialTool: 'redact', pendingRedact: true, onChange: () => S.changed() }));
      S.panel.innerHTML = `<h3>Redact</h3>
        <p class="note">Drag over anything you want to remove. Black boxes are burned into the page when you save.</p>
        <div class="field"><span class="label">Find text</span><div class="row"><input class="input" data-opt="q" placeholder="Name, number, word…" value="${esc(S.opt.q)}"><button class="btn none" data-find>${icon('search')}</button></div></div>
        ${check('caseSens', 'Match case', S.opt.caseSens)}
        <div class="row" style="flex-wrap:wrap;gap:6px;margin-bottom:12px"><button class="btn sm none" data-preset="email">Emails</button><button class="btn sm none" data-preset="phone">Phone numbers</button><button class="btn sm none" data-preset="num">Long numbers</button></div>
        <div data-found></div>
        ${check('strip', 'Also remove metadata', S.opt.strip)}
        <p class="hint">Redacted pages are saved as images so the hidden text is truly gone (it can’t be selected or copied). Other pages are left untouched.</p>`;
      const presets = {
        email: /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,
        phone: /(?:\+?\d[\d ()-]{7,}\d)/g,
        num: /\b\d[\d -]{6,}\d\b/g,
      };
      const search = async (re, label) => {
        const found = $('[data-found]', S.panel);
        found.innerHTML = '<div class="spinner sm"></div>';
        const hits = [];
        for (let i = 0; i < d.numPages; i++) hits.push(...await findOnPage(d, i, re));
        S.state.hits = hits;
        V.setHits(hits);
        const pages = [...new Set(hits.map((x) => x.page))];
        found.innerHTML = hits.length
          ? `<p class="note">${PT.plural(hits.length, 'match', 'matches')} for ${esc(label)} on ${PT.plural(pages.length, 'page')} (highlighted).</p><button class="btn block" data-redall style="margin-bottom:14px">${icon('redact')} Redact all ${hits.length}</button>`
          : `<p class="note warn">No matches for ${esc(label)}. Scanned pages can’t be searched — draw boxes instead.</p>`;
        if (pages.length && !pages.includes(V.page)) V.goto(pages[0]);
        const b = $('[data-redall]', found);
        if (b) b.onclick = () => {
          V.snap();
          hits.forEach((x) => V.items.push({ id: PT.uid(), type: 'redact', page: x.page, x: x.x - 0.002, y: x.y - 0.002, w: x.w + 0.004, h: x.h + 0.004 }));
          V.setHits([]); V.render(); V.changed();
          found.innerHTML = `<p class="note ok">Added ${PT.plural(hits.length, 'redaction')}.</p>`;
        };
      };
      const doFind = () => {
        const q = S.opt.q.trim();
        if (!q) return;
        search(new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s*'), S.opt.caseSens ? 'g' : 'gi'), `“${q}”`);
      };
      $('[data-find]', S.panel).onclick = doFind;
      $('[data-opt="q"]', S.panel).addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); doFind(); } });
      $$('[data-preset]', S.panel).forEach((b) => { b.onclick = () => search(presets[b.dataset.preset], b.textContent.toLowerCase()); });
    },
    status(S) {
      const items = S.state.V ? S.state.V.items : [];
      const pages = new Set(items.map((i) => i.page));
      return items.length ? { ok: true, meta: `${PT.plural(items.length, 'area')} on ${PT.plural(pages.size, 'page')}` } : { ok: false, meta: 'Draw boxes or search to add redactions.' };
    },
    async run(S, progress) {
      const { PDFDocument } = window.PDFLib;
      const d = S.items[0];
      const items = S.state.V.items;
      const byPage = new Map();
      items.forEach((it) => { if (!byPage.has(it.page)) byPage.set(it.page, []); byPage.get(it.page).push(it); });
      const src = await d.lib();
      const outDoc = await PDFDocument.create();
      const keep = src.getPageIndices().filter((i) => !byPage.has(i));
      const kept = keep.length ? await outDoc.copyPages(src, keep) : [];
      const keptMap = new Map(keep.map((i, k) => [i, kept[k]]));
      let n = 0;
      for (let i = 0; i < d.numPages; i++) {
        if (!byPage.has(i)) { outDoc.addPage(keptMap.get(i)); continue; }
        progress(n++ / byPage.size, `Redacting page ${i + 1}`);
        const { canvas, base } = await PT.renderPage(d, i, { scale: 2.5 });
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#000';
        byPage.get(i).forEach((r) => ctx.fillRect(Math.floor(r.x * canvas.width), Math.floor(r.y * canvas.height), Math.ceil(r.w * canvas.width) + 1, Math.ceil(r.h * canvas.height) + 1));
        const img = await embedCanvas(outDoc, canvas, { q: 0.88 });
        const page = outDoc.addPage([base.width, base.height]);
        page.drawImage(img, { x: 0, y: 0, width: base.width, height: base.height });
        canvas.width = canvas.height = 0;
      }
      if (!S.opt.strip) { try { outDoc.setTitle(src.getTitle() || ''); outDoc.setAuthor(src.getAuthor() || ''); } catch (e) { /* ignore */ } }
      else outDoc.setProducer('PDF Tools');
      return { outputs: [out(pdfName(d, 'redacted'), await outDoc.save())], summary: `Permanently redacted ${PT.plural(items.length, 'area')} on ${PT.plural(byPage.size, 'page')}.` };
    },
  });

  def({
    id: 'metadata', cat: 'security', icon: 'tag', title: 'Edit metadata',
    desc: 'View and change the title, author, subject and keywords — or strip them all.',
    keywords: 'properties info title author keywords privacy strip',
    action: 'Save metadata',
    async render(S) {
      const d = S.items[0];
      const doc = await d.lib();
      const f = S.state.meta || (S.state.meta = {
        title: doc.getTitle() || '', author: doc.getAuthor() || '', subject: doc.getSubject() || '', keywords: doc.getKeywords() || '',
        creator: doc.getCreator() || '', producer: doc.getProducer() || '',
      });
      const dates = [['Created', doc.getCreationDate()], ['Modified', doc.getModificationDate()]].filter((x) => x[1]).map(([k, v]) => `${k} ${v.toLocaleString()}`).join(' · ');
      S.work.innerHTML = '';
      S.work.appendChild(PT.fileSummary(d, dates ? `<div class="sub">${esc(dates)}</div>` : ''));
      const form = h(`<div class="formlist">${[['title', 'Title'], ['author', 'Author'], ['subject', 'Subject'], ['keywords', 'Keywords'], ['creator', 'Created with'], ['producer', 'PDF producer']].map(([k, l]) => `<div class="field"><label for="m-${k}">${l}</label><input id="m-${k}" class="input" data-m="${k}" value="${esc(f[k])}"></div>`).join('')}</div>`);
      form.addEventListener('input', (e) => { const k = e.target.dataset.m; if (k) { f[k] = e.target.value; S.changed(); } });
      S.work.appendChild(form);
      S.panel.innerHTML = `<h3>Metadata</h3><p class="note">Edit the fields on the left. Older embedded XMP metadata is removed so every app shows your values.</p>
        <button class="btn block" data-clear>${icon('trash')} Clear all fields</button>`;
      $('[data-clear]', S.panel).onclick = () => { $$('[data-m]', form).forEach((i) => { i.value = ''; f[i.dataset.m] = ''; }); S.changed(); };
      S.changed();
    },
    status(S) { return { ok: !!S.state.meta, meta: S.state.meta && Object.values(S.state.meta).every((v) => !v) ? 'All metadata will be removed' : '' }; },
    async run(S) {
      const d = S.items[0];
      const doc = await d.lib();
      const f = S.state.meta;
      clearMetadata(doc);
      if (f.title) doc.setTitle(f.title);
      if (f.author) doc.setAuthor(f.author);
      if (f.subject) doc.setSubject(f.subject);
      if (f.keywords) doc.setKeywords(f.keywords.split(/[,;]\s*/).filter(Boolean));
      if (f.creator) doc.setCreator(f.creator);
      if (f.producer) doc.setProducer(f.producer);
      return { outputs: [out(pdfName(d, ''), await doc.save())], summary: Object.values(f).some(Boolean) ? 'Metadata updated.' : 'All metadata removed.' };
    },
  });

  // ═════════════════════════════ REVIEW ═════════════════════════════

  function wordDiff(a, b) {
    const A = a.split(/(\s+)/).filter((x) => x !== ''), B = b.split(/(\s+)/).filter((x) => x !== '');
    let s = 0;
    while (s < A.length && s < B.length && A[s] === B[s]) s++;
    let ea = A.length, eb = B.length;
    while (ea > s && eb > s && A[ea - 1] === B[eb - 1]) { ea--; eb--; }
    const a2 = A.slice(s, ea), b2 = B.slice(s, eb);
    const n = a2.length, m = b2.length;
    const ops = [];
    if (n * m > 6e6) {
      if (n) ops.push(['-', a2.join('')]);
      if (m) ops.push(['+', b2.join('')]);
    } else {
      const dp = new Uint32Array((n + 1) * (m + 1));
      for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i * (m + 1) + j] = a2[i] === b2[j] ? dp[(i + 1) * (m + 1) + j + 1] + 1 : Math.max(dp[(i + 1) * (m + 1) + j], dp[i * (m + 1) + j + 1]);
      let i = 0, j = 0;
      while (i < n || j < m) {
        if (i < n && j < m && a2[i] === b2[j]) { ops.push(['=', a2[i]]); i++; j++; }
        else if (j < m && (i >= n || dp[i * (m + 1) + j + 1] >= dp[(i + 1) * (m + 1) + j])) { ops.push(['+', b2[j]]); j++; }
        else { ops.push(['-', a2[i]]); i++; }
      }
    }
    const merged = [];
    const pre = A.slice(0, s).join(''), post = A.slice(ea).join('');
    if (pre) merged.push(['=', pre]);
    ops.forEach(([t, v]) => { const last = merged[merged.length - 1]; if (last && last[0] === t) last[1] += v; else merged.push([t, v]); });
    if (post) merged.push(['=', post]);
    return merged;
  }

  function diffCanvas(ca, cb) {
    const w = Math.min(ca.width, cb.width), hh = Math.min(ca.height, cb.height);
    const out2 = document.createElement('canvas');
    out2.width = Math.max(ca.width, cb.width); out2.height = Math.max(ca.height, cb.height);
    const ctx = out2.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, out2.width, out2.height);
    const da = ca.getContext('2d').getImageData(0, 0, w, hh).data, db = cb.getContext('2d').getImageData(0, 0, w, hh).data;
    const od = ctx.getImageData(0, 0, w, hh);
    const o = od.data;
    let changed = 0;
    for (let i = 0; i < w * hh * 4; i += 4) {
      const la = 0.299 * da[i] + 0.587 * da[i + 1] + 0.114 * da[i + 2], lb = 0.299 * db[i] + 0.587 * db[i + 1] + 0.114 * db[i + 2];
      const diff = Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]);
      if (diff < 60) { const v = 255 - (255 - lb) * 0.3; o[i] = o[i + 1] = o[i + 2] = v; }
      else if (la < lb) { o[i] = 230; o[i + 1] = 40; o[i + 2] = 40; changed++; } // only in A → removed
      else { o[i] = 20; o[i + 1] = 160; o[i + 2] = 70; changed++; } // only in B → added
      o[i + 3] = 255;
    }
    ctx.putImageData(od, 0, 0);
    return { canvas: out2, changed: changed / (w * hh) };
  }

  def({
    id: 'compare', cat: 'review', icon: 'compare', title: 'Compare PDFs', multiple: true, min: 2, max: 2,
    desc: 'Spot every change between two versions: highlighted overlay plus a word-by-word text diff.',
    keywords: 'diff difference versions changes revision',
    action: 'Compare', inline: true,
    opts: { view: 'overlay' },
    render(S) {
      if (S.state.result) return this.show(S);
      S.work.innerHTML = '';
      PT.fileGrid(S, S.work, { addLabel: 'Add a PDF' });
      S.panel.innerHTML = `<h3>Compare</h3><p class="note">Add the <b>original</b> first and the <b>new version</b> second (drag to swap).</p>`;
    },
    status(S) {
      if (S.state.result) return { ok: true, meta: 'Compare again after changing files.' };
      if (S.items.length < 2) return { ok: false, meta: 'Add two PDFs to compare.' };
      if (S.items.length > 2) return { ok: false, meta: 'Remove extra files — compare works on two.' };
      return { ok: true, meta: `${S.items[0].name} ↔ ${S.items[1].name}` };
    },
    async run(S, progress) {
      const [A, B] = S.items;
      const n = Math.max(A.numPages, B.numPages);
      const pages = [];
      for (let i = 0; i < n; i++) {
        progress(i / n, `Comparing page ${i + 1} of ${n}`);
        const ta = i < A.numPages ? await pageText(A, i) : null;
        const tb = i < B.numPages ? await pageText(B, i) : null;
        let visual = 0;
        if (ta !== null && tb !== null) {
          const ra = await PT.renderPage(A, i, { width: 220 }), rb = await PT.renderPage(B, i, { width: 220 });
          visual = diffCanvas(ra.canvas, rb.canvas).changed;
        }
        const textSame = ta === tb;
        pages.push({ ta, tb, same: ta !== null && tb !== null && textSame && visual < 0.0015 });
      }
      S.state.result = { pages, cur: Math.max(0, pages.findIndex((p) => !p.same)) };
      return null;
    },
    show(S) {
      const [A, B] = S.items;
      const R = S.state.result;
      const nDiff = R.pages.filter((p) => !p.same).length;
      S.work.innerHTML = `<div class="cmp-summary">
          <span class="note ${nDiff ? 'warn' : 'ok'}" style="margin:0">${nDiff ? `${PT.plural(nDiff, 'page')} of ${R.pages.length} changed` : 'No differences found'}</span>
          ${A.numPages !== B.numPages ? `<span class="note" style="margin:0">Page count: ${A.numPages} → ${B.numPages}</span>` : ''}
        </div>
        <div class="cmp-pages">${R.pages.map((p, i) => `<button class="${p.same ? 'same' : 'diff'} ${i === R.cur ? 'on' : ''}" data-p="${i}" title="${p.same ? 'Same' : 'Changed'}">${i + 1}</button>`).join('')}</div>
        <div class="work-bar">${seg('view', [['overlay', 'Overlay'], ['side', 'Side by side']], S.opt.view)}<span class="grow"></span>
          <span class="legend"><span><i style="background:#e62828"></i>Removed</span><span><i style="background:#14a046"></i>Added</span></span></div>
        <div data-view></div><div class="difftext" data-text></div>`;
      $$('[data-p]', S.work).forEach((b) => b.addEventListener('click', () => { R.cur = +b.dataset.p; this.show(S); }));
      S.bind(S.work);
      this.paint(S);
      S.panel.innerHTML = `<h3>Results</h3><p class="note">Red marks content only in the original, green marks content only in the new version.</p>
        <button class="btn block" data-again>${icon('back')} Change files</button>`;
      $('[data-again]', S.panel).onclick = () => { S.state.result = null; S.rerender(); };
    },
    onOpt(S, k) { if (k === 'view' && S.state.result) this.paint(S); },
    async paint(S) {
      const [A, B] = S.items;
      const R = S.state.result, i = R.cur, p = R.pages[i];
      const view = $('[data-view]', S.work), txt = $('[data-text]', S.work);
      const w = Math.min(S.opt.view === 'overlay' ? 760 : 520, view.clientWidth || 700);
      const dpr = Math.min(2, devicePixelRatio || 1);
      view.innerHTML = '<div class="cmp-view"><div class="spinner"></div></div>';
      const ra = i < A.numPages ? await PT.renderPage(A, i, { width: w * dpr }) : null;
      const rb = i < B.numPages ? await PT.renderPage(B, i, { width: w * dpr }) : null;
      const fig = (title, c) => `<figure><figcaption>${esc(title)}</figcaption>${c ? '' : '<div class="missing">No page here</div>'}</figure>`;
      if (S.opt.view === 'overlay' && ra && rb) {
        const { canvas } = diffCanvas(ra.canvas, rb.canvas);
        view.innerHTML = `<div class="cmp-view one">${fig(`Page ${i + 1} · changes highlighted`, true)}</div>`;
        canvas.style.width = w + 'px';
        $('figure', view).appendChild(canvas);
      } else {
        view.innerHTML = `<div class="cmp-view">${fig(`Original · ${A.name}`, ra)}${fig(`New · ${B.name}`, rb)}</div>`;
        const figs = $$('figure', view);
        if (ra) { ra.canvas.style.width = '100%'; figs[0].appendChild(ra.canvas); }
        if (rb) { rb.canvas.style.width = '100%'; figs[1].appendChild(rb.canvas); }
      }
      if (p.ta === null || p.tb === null) txt.innerHTML = `<span class="muted">Page ${i + 1} only exists in the ${p.ta === null ? 'new' : 'original'} file.</span>`;
      else if (p.ta === p.tb) txt.innerHTML = p.ta ? '<span class="muted">The text on this page is identical.</span>' : '<span class="muted">No text on this page (it may be scanned).</span>';
      else txt.innerHTML = wordDiff(p.ta, p.tb).map(([t, v]) => (t === '=' ? esc(v) : t === '+' ? `<ins>${esc(v)}</ins>` : `<del>${esc(v)}</del>`)).join('');
    },
  });

  PT.CATS = [
    ['all', 'All tools'], ['organize', 'Organize'], ['edit', 'Edit & sign'], ['convert', 'Convert'], ['optimize', 'Optimize'], ['security', 'Security'], ['review', 'Review'],
  ];
  // What to suggest after a tool finishes (result PDF piped into the next tool)
  PT.NEXT = {
    merge: ['compress', 'organize', 'numbers', 'protect', 'sign'],
    split: ['compress', 'merge'],
    organize: ['compress', 'numbers', 'sign', 'protect'],
    rotate: ['organize', 'compress', 'merge'],
    remove: ['compress', 'numbers', 'merge'],
    extract: ['compress', 'merge', 'sign'],
    compress: ['protect', 'merge', 'sign'],
    repair: ['compress', 'organize'],
    img2pdf: ['compress', 'merge', 'numbers'],
    scan: ['compress', 'merge', 'sign'],
    edit: ['sign', 'compress', 'protect'],
    sign: ['protect', 'compress', 'merge'],
    watermark: ['protect', 'compress'],
    numbers: ['watermark', 'compress', 'protect'],
    crop: ['compress', 'organize'],
    form: ['sign', 'protect', 'compress'],
    unlock: ['edit', 'compress', 'organize'],
    redact: ['protect', 'compress'],
    metadata: ['compress', 'protect'],
    protect: [],
  };
})();
