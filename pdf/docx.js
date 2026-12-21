/* PDF → Word (.docx).
   Reads each page with PDF.js (text runs with fonts and positions, images, links), rebuilds the
   layout (lines → paragraphs, headings, lists, tables, two-column text) and writes WordprocessingML.
   Everything runs in the browser. */
(function () {
  'use strict';
  const PT = window.PT;
  const EMU = 12700; // EMU per point
  const TW = 20; // twips per point

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const median = (a) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };
  const xmlEsc = (s) => String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const tw = (pt) => Math.round(pt * TW);
  const BULLET = /^\s*([•◦▪▫●○■□►▶‣⁃∙·\-–—*]|\(?\d{1,3}[.)]|\(?[a-z][.)]|\(?[A-Z]\)|\(?[ivxIVX]{1,4}[.)])\s+/;

  // ───────────── fonts ─────────────
  const FAMILY_MAP = [
    [/times|tinos|liberation ?serif|nimbus ?rom|tex ?gyre ?termes/i, 'Times New Roman'],
    [/arial|helvetica|arimo|liberation ?sans|nimbus ?sans|tex ?gyre ?heros/i, 'Arial'],
    [/courier|cousine|liberation ?mono|nimbus ?mono/i, 'Courier New'],
    [/calibri|carlito/i, 'Calibri'],
    [/cambria|caladea/i, 'Cambria'],
    [/georgia/i, 'Georgia'], [/verdana/i, 'Verdana'], [/tahoma/i, 'Tahoma'], [/trebuchet/i, 'Trebuchet MS'],
    [/garamond/i, 'Garamond'], [/palatino|book ?antiqua|pala/i, 'Palatino Linotype'], [/century ?gothic/i, 'Century Gothic'],
    [/segoe ?ui/i, 'Segoe UI'], [/consolas/i, 'Consolas'], [/menlo|monaco|dejavu ?sans ?mono/i, 'Consolas'],
    [/^cmr|^cmbx|^cmti|^sfrm|computer ?modern|lmroman|latin ?modern/i, 'Cambria'],
    [/^cmtt|lmmono/i, 'Courier New'],
  ];
  function familyOf(raw, generic) {
    const name = String(raw || '').replace(/^[A-Z]{6}\+/, '');
    for (const [re, fam] of FAMILY_MAP) if (re.test(name)) return fam;
    const base = name.split(/[-,]/)[0]
      .replace(/(PSMT|PS|MT|Std|Pro|LT|BoldItalic|BoldOblique|Bold|Italic|Oblique|Regular|Roman|Medium|Light|Semibold|SemiBold|Black|Heavy|Book)+$/, '')
      .replace(/([a-z])([A-Z])/g, '$1 $2').trim();
    if (/^[A-Za-z][A-Za-z ]{2,30}$/.test(base) && !/^(F|T|R|C|TT)\d/i.test(base) && !/^(serif|sans-serif|monospace)$/i.test(base)) return base;
    if (generic === 'monospace') return 'Courier New';
    if (generic === 'serif') return 'Times New Roman';
    return 'Calibri';
  }

  // ───────────── 1. read a page ─────────────
  async function readPage(d, i, opt) {
    const pdf = await d.js();
    const { Util, OPS } = window.pdfjsLib;
    const page = await pdf.getPage(i + 1);
    let ops = null;
    try { ops = await page.getOperatorList(); } catch (e) { /* fonts fall back to generic info */ }
    const tc = await page.getTextContent();
    // If most text runs sideways (e.g. a landscape table on a portrait page), turn the page so it reads normally.
    const dirs = [0, 0, 0, 0];
    const base = page.getViewport({ scale: 1 });
    for (const it of tc.items) {
      if (!it.str || !it.str.trim()) continue;
      const m = Util.transform(base.transform, it.transform);
      const q = ((Math.round(Math.atan2(m[1], m[0]) / (Math.PI / 2)) % 4) + 4) % 4;
      dirs[q] += it.str.length;
    }
    const q = dirs.indexOf(Math.max(...dirs));
    const rotation = (((page.rotate - q * 90) % 360) + 360) % 360;
    const vp = page.getViewport({ scale: 1, rotation });
    const W = vp.width, H = vp.height;
    const fontCache = {};
    const fontOf = (id) => {
      if (id in fontCache) return fontCache[id];
      let f = null;
      try { if (page.commonObjs.has(id)) f = page.commonObjs.get(id); } catch (e) { /* not loaded */ }
      const st = tc.styles[id] || {};
      const name = (f && f.name) || '';
      return (fontCache[id] = {
        family: familyOf(name, st.fontFamily),
        bold: !!(f && (f.bold || f.black)) || /bold|black|heavy|semibold|demi/i.test(name),
        italic: !!(f && f.italic) || /italic|oblique|-it$|ital/i.test(name),
      });
    };

    const items = [];
    for (const it of tc.items) {
      if (!('str' in it) || !it.str || !it.str.trim()) continue;
      const m = Util.transform(vp.transform, it.transform);
      const size = Math.hypot(m[2], m[3]);
      if (size < 1) continue;
      const horiz = Math.abs(m[1]) < 0.05 * Math.abs(m[0]) && m[0] > 0;
      const f = fontOf(it.fontName);
      items.push({ str: it.str.replace(/\s+/g, ' '), x: m[4], y: m[5], w: it.width, size, horiz, family: f.family, bold: f.bold, italic: f.italic });
    }

    splitWords(items);

    // images: walk the operator list, tracking the transformation matrix
    let imgs = [];
    const markers = [];
    if (ops) {
      let ctm = [1, 0, 0, 1, 0, 0];
      const stack = [];
      for (let k = 0; k < ops.fnArray.length; k++) {
        const fn = ops.fnArray[k], args = ops.argsArray[k];
        if (fn === OPS.save) stack.push(ctm);
        else if (fn === OPS.restore) ctm = stack.pop() || ctm;
        else if (fn === OPS.transform) ctm = Util.transform(ctm, args);
        else if (fn === OPS.paintFormXObjectBegin) { stack.push(ctm); if (Array.isArray(args[0]) && args[0].length === 6) ctm = Util.transform(ctm, args[0]); }
        else if (fn === OPS.paintFormXObjectEnd) ctm = stack.pop() || ctm;
        else if (fn === OPS.constructPath) {
          // small filled shapes are often list bullets drawn as graphics
          const nf = ops.fnArray[k + 1];
          if (nf === OPS.fill || nf === OPS.eoFill || nf === OPS.fillStroke || nf === OPS.eoFillStroke) {
            const b = pathBox(args[0], args[1], OPS);
            if (b) {
              const m = Util.transform(vp.transform, ctm);
              const pts = [[b[0], b[1]], [b[2], b[1]], [b[0], b[3]], [b[2], b[3]]].map(([u, v]) => [m[0] * u + m[2] * v + m[4], m[1] * u + m[3] * v + m[5]]);
              const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
              const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
              if (w >= 1.5 && w <= 9 && h >= 1.5 && h <= 9 && w / h > 0.6 && w / h < 1.7) markers.push({ x0: Math.min(...xs), x1: Math.max(...xs), cy: (Math.min(...ys) + Math.max(...ys)) / 2 });
            }
          }
        }
        else if (opt.images && (fn === OPS.paintImageXObject || fn === OPS.paintInlineImageXObject || fn === OPS.paintJpegXObject)) {
          const m = Util.transform(vp.transform, ctm);
          const pts = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([u, v]) => [m[0] * u + m[2] * v + m[4], m[1] * u + m[3] * v + m[5]]);
          const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
          const r = { x0: clamp(Math.min(...xs), 0, W), y0: clamp(Math.min(...ys), 0, H), x1: clamp(Math.max(...xs), 0, W), y1: clamp(Math.max(...ys), 0, H) };
          if (r.x1 - r.x0 >= 14 && r.y1 - r.y0 >= 14) imgs.push(r);
        }
      }
      // merge overlapping pieces (images drawn in strips or tiles)
      let merged = true;
      while (merged) {
        merged = false;
        for (let a = 0; a < imgs.length && !merged; a++) for (let b = a + 1; b < imgs.length; b++) {
          const p = imgs[a], q = imgs[b];
          if (p.x0 <= q.x1 + 1 && q.x0 <= p.x1 + 1 && p.y0 <= q.y1 + 1 && q.y0 <= p.y1 + 1) {
            imgs[a] = { x0: Math.min(p.x0, q.x0), y0: Math.min(p.y0, q.y0), x1: Math.max(p.x1, q.x1), y1: Math.max(p.y1, q.y1) };
            imgs.splice(b, 1); merged = true; break;
          }
        }
      }
    }

    for (const mk of markers) {
      const it = items.find((t) => t.horiz && t.x > mk.x1 && t.x - mk.x1 < 24 && Math.abs(t.y - t.size * 0.32 - mk.cy) < t.size * 0.45);
      if (it && !items.some((t) => t.horiz && t.x < mk.x0 && t.x + t.w > mk.x0 - 2 && Math.abs(t.y - it.y) < it.size * 0.4)) {
        items.push({ str: '• ', x: mk.x0, y: it.y, w: mk.x1 - mk.x0, size: it.size, horiz: true, family: it.family, bold: false, italic: false, marker: true });
      }
    }

    // links
    const links = [];
    try {
      for (const a of await page.getAnnotations()) {
        if (a.subtype !== 'Link' || !a.url || !/^(https?:|mailto:)/i.test(a.url)) continue;
        const [x0, y0, x1, y1] = vp.convertToViewportRectangle(a.rect);
        links.push({ x0: Math.min(x0, x1), y0: Math.min(y0, y1), x1: Math.max(x0, x1), y1: Math.max(y0, y1), url: a.url });
      }
    } catch (e) { /* no annotations */ }

    const chars = items.reduce((a, it) => a + it.str.length, 0);
    const scanned = chars < 8;
    const big = (r) => (r.x1 - r.x0) * (r.y1 - r.y0) > 0.85 * W * H;
    if (!scanned) imgs = imgs.filter((r) => !big(r)); // full-page backgrounds behind real text

    // Render once: crops for images, colours for text, or the whole page for scans.
    let canvas = null, sc = 1;
    if (scanned || imgs.length || opt.colors) {
      sc = Math.min(scanned || imgs.length ? 2 : 1.25, 3000 / Math.max(W, H));
      const rvp = page.getViewport({ scale: sc, rotation });
      canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(rvp.width)); canvas.height = Math.max(1, Math.round(rvp.height));
      const c2 = canvas.getContext('2d', { willReadFrequently: true });
      c2.fillStyle = '#fff'; c2.fillRect(0, 0, canvas.width, canvas.height);
      try { await page.render({ canvasContext: c2, viewport: rvp }).promise; } catch (e) { canvas = null; }
    }
    if (canvas && opt.colors && !scanned) sampleColors(canvas, sc, items);
    for (const it of items) {
      const cx = it.x + it.w / 2, cy = it.y - it.size * 0.35;
      const l = links.find((L) => cx >= L.x0 - 1 && cx <= L.x1 + 1 && cy >= L.y0 - 2 && cy <= L.y1 + 2);
      if (l) it.link = l.url;
    }
    const pics = [];
    if (scanned && canvas) pics.push({ x0: 0, y0: 0, x1: W, y1: H, full: true, data: await cropImage(canvas, sc, { x0: 0, y0: 0, x1: W, y1: H }, true) });
    else for (const r of imgs) pics.push({ ...r, data: await cropImage(canvas, sc, r) });
    if (canvas) { canvas.width = canvas.height = 0; }
    page.cleanup();
    return { W, H, items, pics, scanned };
  }

  // Text colour from the rendered page: among the pixels in a word's box, take those farthest from the background.
  function sampleColors(canvas, sc, items) {
    const cw = canvas.width, ch = canvas.height;
    const px = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, cw, ch).data;
    for (const it of items) {
      if (!it.horiz || it.marker) continue;
      const x0 = clamp(Math.floor(it.x * sc), 0, cw - 1), x1 = clamp(Math.ceil((it.x + it.w) * sc), 0, cw);
      const y0 = clamp(Math.floor((it.y - it.size * 0.75) * sc), 0, ch - 1), y1 = clamp(Math.ceil((it.y + it.size * 0.05) * sc), 0, ch);
      if (x1 - x0 < 1 || y1 - y0 < 1) continue;
      const step = Math.max(1, Math.floor(Math.sqrt(((x1 - x0) * (y1 - y0)) / 4000)));
      const hist = new Map();
      for (let y = y0; y < y1; y += step) for (let x = x0; x < x1; x += step) {
        const k = (y * cw + x) * 4;
        const key = ((px[k] >> 4) << 8) | ((px[k + 1] >> 4) << 4) | (px[k + 2] >> 4);
        hist.set(key, (hist.get(key) || 0) + 1);
      }
      let bgKey = 0, bgN = -1;
      for (const [key, n] of hist) if (n > bgN) { bgN = n; bgKey = key; }
      const bg = [((bgKey >> 8) & 15) * 16 + 8, ((bgKey >> 4) & 15) * 16 + 8, (bgKey & 15) * 16 + 8];
      const dist = (r, g, b) => Math.abs(r - bg[0]) + Math.abs(g - bg[1]) + Math.abs(b - bg[2]);
      let maxD = 0;
      for (let y = y0; y < y1; y += step) for (let x = x0; x < x1; x += step) { const k = (y * cw + x) * 4; const dd = dist(px[k], px[k + 1], px[k + 2]); if (dd > maxD) maxD = dd; }
      if (maxD < 120) continue;
      let r = 0, g = 0, b = 0, n = 0;
      for (let y = y0; y < y1; y += step) for (let x = x0; x < x1; x += step) {
        const k = (y * cw + x) * 4;
        if (dist(px[k], px[k + 1], px[k + 2]) >= maxD * 0.8) { r += px[k]; g += px[k + 1]; b += px[k + 2]; n++; }
      }
      const c = [r / n, g / n, b / n].map(Math.round);
      if (Math.max(...c) < 80 && Math.max(...c) - Math.min(...c) < 40) continue; // black-ish: leave as automatic
      it.color = c.map((v) => Math.min(255, v).toString(16).padStart(2, '0')).join('').toUpperCase();
    }
  }

  // Path bounding box from pdf.js constructPath arguments.
  function pathBox(fns, args, OPS) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, j = 0;
    const add = (x, y) => { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; };
    for (const f of fns) {
      if (f === OPS.moveTo || f === OPS.lineTo) { add(args[j], args[j + 1]); j += 2; }
      else if (f === OPS.curveTo) { add(args[j], args[j + 1]); add(args[j + 2], args[j + 3]); add(args[j + 4], args[j + 5]); j += 6; }
      else if (f === OPS.curveTo2 || f === OPS.curveTo3) { add(args[j], args[j + 1]); add(args[j + 2], args[j + 3]); j += 4; }
      else if (f === OPS.rectangle) { add(args[j], args[j + 1]); add(args[j] + args[j + 2], args[j + 1] + args[j + 3]); j += 4; }
    }
    return x0 <= x1 ? [x0, y0, x1, y1] : null;
  }

  // Split text runs into words (proportional widths), so colours and links can change mid-run.
  const measureCtx = document.createElement('canvas').getContext('2d');
  function splitWords(items) {
    const out = [];
    for (const it of items) {
      const parts = it.horiz ? it.str.match(/\S+\s*/g) : null;
      if (!parts || parts.length < 2) { out.push(it); continue; }
      measureCtx.font = `${it.italic ? 'italic ' : ''}${it.bold ? 'bold ' : ''}40px "${it.family}", sans-serif`;
      const total = measureCtx.measureText(it.str).width || 1;
      let acc = it.str.match(/^\s*/)[0];
      for (const p of parts) {
        const a = measureCtx.measureText(acc).width / total, w = measureCtx.measureText(p.trimEnd()).width / total;
        out.push({ ...it, str: p, x: it.x + it.w * a, w: it.w * w });
        acc += p;
      }
    }
    items.length = 0;
    items.push(...out);
  }

  async function cropImage(canvas, sc, r, photo) {
    const w = Math.max(1, Math.round((r.x1 - r.x0) * sc)), h = Math.max(1, Math.round((r.y1 - r.y0) * sc));
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
    ctx.drawImage(canvas, Math.round(r.x0 * sc), Math.round(r.y0 * sc), w, h, 0, 0, w, h);
    const png = !photo && w * h < 300000;
    const blob = await PT.canvasBlob(c, png ? 'image/png' : 'image/jpeg', 0.86);
    c.width = c.height = 0;
    return { bytes: new Uint8Array(await blob.arrayBuffer()), ext: png ? 'png' : 'jpeg' };
  }

  // ───────────── 2. layout ─────────────
  // Items → lines (same baseline), split into segments at wide gaps (tabs / table cells).
  function buildLines(items) {
    const sorted = [...items].sort((a, b) => a.y - b.y || a.x - b.x);
    const lines = [];
    for (const it of sorted) {
      let best = null;
      for (let k = lines.length - 1; k >= Math.max(0, lines.length - 4); k--) {
        const L = lines[k];
        const tol = 0.45 * Math.max(Math.min(it.size, L.size), 2);
        const dy = it.y - L.y;
        const near = Math.abs(dy) <= tol
          || (it.size < 0.85 * L.size && dy >= -0.6 * L.size && dy <= 0.25 * L.size) // superscript / subscript
          || (L.size < 0.85 * it.size && dy >= 0 && dy <= 0.6 * it.size); // the line so far is a superscript
        if (near && !L.items.some((o) => it.x < o.x + o.w - 0.3 * it.size && o.x < it.x + it.w - 0.3 * it.size)) { best = L; break; }
      }
      if (best) {
        best.items.push(it);
        if (it.size > best.size) { best.size = it.size; best.y = it.y; }
      } else lines.push({ y: it.y, size: it.size, items: [it] });
    }
    for (const L of lines) {
      L.items.sort((a, b) => a.x - b.x);
      L.size = median(L.items.flatMap((it) => Array(Math.min(it.str.length, 50)).fill(it.size)));
      L.x0 = L.items[0].x;
      L.x1 = Math.max(...L.items.map((it) => it.x + it.w));
      L.top = L.y - L.size * 0.85;
      L.bottom = L.y + L.size * 0.25;
      L.segs = [];
      let seg = null;
      for (const it of L.items) {
        const markerOnly = seg && seg.items.length === 1 && (seg.items[0].marker || /^\(?([•◦▪●■\-–*]|\d{1,3}[.)]|[a-z][.)])$/.test(seg.items[0].str.trim()));
        if (seg && !markerOnly && it.x - seg.x1 > Math.max(1.1 * L.size, 7)) seg = null;
        if (!seg) { seg = { x0: it.x, x1: it.x + it.w, items: [] }; L.segs.push(seg); }
        seg.items.push(it);
        it.seg = L.segs.length - 1;
        seg.x1 = Math.max(seg.x1, it.x + it.w);
      }
      L.text = L.items.map((it) => it.str).join(' ').trim();
      L.bold = L.items.every((it) => it.bold);
    }
    return lines.sort((a, b) => a.y - b.y);
  }

  // Look for a vertical gutter that splits the page into two text columns.
  function findGutter(items, W) {
    if (items.length < 10) return null;
    const totalW = items.reduce((a, it) => a + it.w, 0);
    items = items.filter((it) => it.w < W * 0.55); // full-width titles/abstracts may cross the gutter
    const cov = new Float32Array(Math.ceil(W) + 1);
    for (const it of items) for (let x = Math.max(0, Math.floor(it.x)); x < Math.min(W, Math.ceil(it.x + it.w)); x++) cov[x]++;
    let best = null;
    const lo = Math.floor(W * 0.28), hi = Math.ceil(W * 0.72);
    const limit = Math.max(2, items.length * 0.06);
    for (let x = lo; x < hi; x++) {
      if (cov[x] > limit) continue;
      let e = x;
      while (e + 1 < W && cov[e + 1] <= limit) e++;
      let s = x;
      while (s - 1 > 0 && cov[s - 1] <= limit) s--;
      if (e - s >= 8 && (!best || e - s > best.x1 - best.x0)) best = { x0: s, x1: e + 1 };
      x = e;
    }
    if (!best) return null;
    const L = items.filter((it) => it.x + it.w <= best.x0 + 0.5), R = items.filter((it) => it.x >= best.x1 - 0.5);
    if (L.length < 5 || R.length < 5) return null;
    // most of the page's text must sit in the two columns
    if (L.reduce((a, it) => a + it.w, 0) + R.reduce((a, it) => a + it.w, 0) < totalW * 0.5) return null;
    const ext = (a) => [Math.min(...a.map((it) => it.x)), Math.max(...a.map((it) => it.x + it.w)), Math.min(...a.map((it) => it.y)), Math.max(...a.map((it) => it.y))];
    const [lx0, lx1, ly0, ly1] = ext(L), [rx0, rx1, ry0, ry1] = ext(R);
    if (lx1 - lx0 < W * 0.25 || rx1 - rx0 < W * 0.25) return null;
    const overlap = Math.min(ly1, ry1) - Math.max(ly0, ry0);
    if (overlap < 0.3 * Math.min(ly1 - ly0, ry1 - ry0)) return null;
    // each side must look like running text (several lines), not a two-column table
    const lineCount = (a) => new Set(a.map((it) => Math.round(it.y / 3))).size;
    if (lineCount(L) < 5 || lineCount(R) < 5) return null;
    return best;
  }

  // Turn the lines (and pictures) of one column region into blocks: paragraphs, tables and pictures.
  function flow(lines, pics, region, ctx, startBottom = null) {
    const entries = [...lines.map((l) => ({ kind: 'line', top: l.top, l })), ...pics.map((p) => ({ kind: 'pic', top: p.y0, p }))].sort((a, b) => a.top - b.top);
    const blocks = [];
    let prevBottom = startBottom;
    const gapBefore = (top) => (prevBottom === null ? 0 : clamp(top - prevBottom, 0, 72));
    let i = 0;
    while (i < entries.length) {
      const e = entries[i];
      if (e.kind === 'pic') {
        blocks.push({ t: 'pic', p: e.p, before: gapBefore(e.p.y0), indent: clamp(e.p.x0 - region.x0, 0, region.x1 - region.x0), center: Math.abs((e.p.x0 + e.p.x1) / 2 - (region.x0 + region.x1) / 2) < (region.x1 - region.x0) * 0.05 && e.p.x0 - region.x0 > 20 });
        prevBottom = e.p.y1; i++; continue;
      }
      // table: a run of consecutive multi-segment lines
      if (e.l.segs.length >= 2) {
        let j = i;
        const run = [];
        while (j < entries.length && entries[j].kind === 'line' && entries[j].l.segs.length >= 2 && (!run.length || entries[j].l.top - run[run.length - 1].bottom < 2.2 * entries[j].l.size)) { run.push(entries[j].l); j++; }
        const tbl = run.length >= 2 ? makeTable(run) : null;
        if (tbl) {
          blocks.push({ t: 'tbl', ...tbl, before: gapBefore(run[0].top), indent: clamp(tbl.x0 - region.x0, 0, 400) });
          prevBottom = run[run.length - 1].bottom; i = j; continue;
        }
      }
      // paragraph: gather following lines that continue it
      const para = [e.l];
      let j = i + 1;
      while (j < entries.length && entries[j].kind === 'line' && continues(para, entries[j].l, region)) { para.push(entries[j].l); j++; }
      blocks.push(makePara(para, region, gapBefore(para[0].top), ctx));
      prevBottom = para[para.length - 1].bottom;
      i = j;
    }
    blocks.bottom = prevBottom;
    return blocks;
  }

  function continues(para, next, region) {
    const last = para[para.length - 1];
    if (next.segs.length > 1 || last.segs.length > 1) return false;
    if (Math.abs(next.size - last.size) > 0.12 * last.size) return false;
    const lead = next.y - last.y;
    const ref = para.length >= 2 ? (last.y - para[0].y) / (para.length - 1) : last.size * 1.3;
    if (lead <= 0 || lead > Math.max(ref * 1.25, last.size * 1.15) || lead > last.size * 2.2) return false;
    if (BULLET.test(next.text)) return false;
    if (last.bold !== next.bold && (last.bold || next.bold) && last.text.length < 120) return false;
    const allItalic = (l) => l.items.every((it) => it.italic);
    if (allItalic(last) !== allItalic(next) && Math.min(last.text.length, next.text.length) < 80) return false;
    const width = region.x1 - region.x0;
    const short = last.x1 < region.x1 - Math.max(0.12 * width, 4 * last.size);
    const centered = (l) => Math.abs((l.x0 + l.x1) / 2 - (region.x0 + region.x1) / 2) < 0.04 * width && l.x0 - region.x0 > 3 * l.size;
    if (centered(last) && centered(next)) return true;
    if (short && !centered(last)) return false;
    // left edge: lines after the first share the paragraph's left edge (first line may be indented)
    const left = para.length >= 2 ? para[1].x0 : null;
    if (left !== null && Math.abs(next.x0 - left) > 1.2 * next.size) return false;
    if (left === null && next.x0 - last.x0 > 1.2 * next.size && !BULLET.test(last.text)) return false;
    return true;
  }

  function makePara(lines, region, before, ctx) {
    const width = region.x1 - region.x0;
    const size = median(lines.map((l) => l.size));
    const first = lines[0];
    const left = lines.length >= 2 ? Math.min(...lines.slice(1).map((l) => l.x0)) : first.x0;
    let indent = left - region.x0, firstLine = first.x0 - left;
    let runs = [];
    // list items: bullet/number, then a tab to a hanging indent
    const m = first.text.match(BULLET);
    let list = false;
    if (m && first.items.length) {
      list = true;
      if (lines.length === 1) {
        // text starts after the marker: find the first item that isn't part of it
        const after = first.items.find((it, k) => k > 0 && it.x > first.x0 + 2) || null;
        if (after) { indent = after.x - region.x0; firstLine = first.x0 - after.x; }
      } else firstLine = first.x0 - left;
    }
    // alignment
    const centerOf = (l) => (l.x0 + l.x1) / 2;
    const mid = (region.x0 + region.x1) / 2;
    let jc = null;
    if (lines.every((l) => Math.abs(centerOf(l) - mid) < 0.04 * width) && first.x0 - region.x0 > 3 * size) { jc = 'center'; indent = 0; firstLine = 0; }
    else if (lines.every((l) => Math.abs(l.x1 - region.x1) < size) && first.x0 - region.x0 > width * 0.35) { jc = 'right'; indent = 0; firstLine = 0; }
    else if (lines.length >= 3 && lines.slice(0, -1).every((l) => Math.abs(l.x1 - region.x1) < 0.8 * size)) jc = 'both';
    // runs
    lines.forEach((l, li) => {
      if (li > 0) {
        const prev = runs[runs.length - 1];
        if (prev && /[A-Za-z]-$/.test(prev.text) && /^[a-z]/.test(l.items[0].str)) prev.text = prev.text.slice(0, -1);
        else if (prev && !/\s$/.test(prev.text)) prev.text += ' ';
      }
      let lastIt = null;
      for (const it of l.items) {
        let text = it.str;
        if (lastIt && lines.length === 1 && l.segs.length > 1 && it.seg !== lastIt.seg) {
          const prevRun = runs[runs.length - 1];
          if (prevRun) prevRun.text = prevRun.text.replace(/\s+$/, '');
          text = '\t' + text.replace(/^\s+/, '');
        } else if (lastIt) {
          const gap = it.x - (lastIt.x + lastIt.w);
          const prevRun = runs[runs.length - 1];
          if (gap > 0.15 * it.size && prevRun && !/\s$/.test(prevRun.text) && !/^\s/.test(text)) text = ' ' + text;
        }
        const sup = it.size < l.size * 0.85 && it.y < l.y - l.size * 0.15;
        const run = { text, bold: it.bold, italic: it.italic, size: sup ? l.size : it.size, family: it.family, color: it.color || null, link: it.link || null, sup };
        const prev = runs[runs.length - 1];
        if (prev && prev.bold === run.bold && prev.italic === run.italic && Math.abs(prev.size - run.size) < 0.3 && prev.family === run.family && prev.color === run.color && prev.link === run.link && prev.sup === run.sup) prev.text += text;
        else runs.push(run);
        lastIt = it;
      }
    });
    if (list) {
      const r0 = runs[0];
      const mm = r0.text.match(BULLET);
      if (mm) {
        const marker = mm[1];
        r0.text = r0.text.slice(mm[0].length);
        runs.unshift({ ...r0, text: marker + '\t', link: null });
        if (!r0.text) runs.splice(1, 1);
        if (firstLine >= 0) { // put the text at a hanging indent
          const hang = Math.max(size * 1.2, 12);
          indent = Math.max(0, first.x0 - region.x0) + hang; firstLine = -hang;
        }
      }
    }
    runs = runs.filter((r) => r.text);
    let lead = lines.length >= 2 ? (lines[lines.length - 1].y - lines[0].y) / (lines.length - 1) : size * 1.2;
    lead = clamp(lead, size * 0.9, size * 3);
    const chars = runs.reduce((a, r) => a + r.text.length, 0);
    ctx.sizes.push([size, chars]);
    // tab stops for a single line made of separate pieces (label … value, left … right)
    let tabs = null;
    if (lines.length === 1 && first.segs.length > 1 && !list) {
      tabs = first.segs.slice(1).map((sg) => (Math.abs(sg.x1 - region.x1) < size && sg.x0 - region.x0 > width * 0.5 ? { val: 'right', pos: sg.x1 - region.x0 } : { val: 'left', pos: sg.x0 - region.x0 }));
      if (jc) { jc = null; indent = first.x0 - region.x0; firstLine = 0; }
    }
    return { t: 'p', runs, size, before, indent: clamp(indent, 0, width), firstLine: clamp(firstLine, -width, width), jc, lead, lines: lines.length, tabs };
  }

  function makeTable(run) {
    // column bands = union of overlapping segment extents across all rows
    let bands = [];
    for (const l of run) for (const s of l.segs) bands.push([s.x0, s.x1]);
    bands.sort((a, b) => a[0] - b[0]);
    const cols = [];
    for (const b of bands) {
      const c = cols[cols.length - 1];
      if (c && b[0] <= c[1] + 2) c[1] = Math.max(c[1], b[1]); else cols.push([...b]);
    }
    if (cols.length < 2 || cols.length > 12) return null;
    const rows = [];
    for (const l of run) {
      const cells = cols.map(() => []);
      for (const s of l.segs) {
        const k = cols.findIndex((c) => s.x0 >= c[0] - 2 && s.x1 <= c[1] + 2);
        if (k < 0) return null;
        cells[k].push(s);
      }
      const prev = rows[rows.length - 1];
      // a line with an empty first cell continues the row above (wrapped cell text)
      if (prev && !cells[0].length && l.top - prev.bottom < 0.9 * l.size) {
        cells.forEach((c, k) => { if (c.length) prev.cells[k].push(...c); });
        prev.bottom = l.bottom;
      } else rows.push({ cells, bottom: l.bottom, size: l.size });
    }
    if (rows.length < 2) return null;
    const x0 = cols[0][0], x1 = cols[cols.length - 1][1];
    // column widths: from each column's start to the next column's start
    const pad = 8 + run[0].size * 0.6;
    const widths = cols.map((c, k) => (k < cols.length - 1 ? Math.max(cols[k + 1][0] - c[0], c[1] - c[0] + pad) : c[1] - c[0] + pad));
    return {
      x0, widths,
      rows: rows.map((r) => r.cells.map((segs) => segs.map((s) => s.items))),
    };
  }

  // Page → sections (single column, or two columns split at a gutter).
  function layoutPage(P, ctx) {
    const { W, H } = P;
    const items = P.items.filter((it) => it.horiz);
    const rotated = P.items.filter((it) => !it.horiz);
    const all = [...items.map((it) => [it.x, it.y - it.size, it.x + it.w, it.y + it.size * 0.3]), ...P.pics.map((p) => [p.x0, p.y0, p.x1, p.y1])];
    let mL = 72, mR = 72, mT = 72, mB = 72;
    if (P.scanned) { mL = mR = mT = mB = 18; }
    else if (all.length) {
      mL = clamp(Math.min(...all.map((b) => b[0])), 18, 144);
      mR = clamp(W - Math.max(...all.map((b) => b[2])), 18, 144);
      mT = clamp(Math.min(...all.map((b) => b[1])), 14, 144);
      mB = clamp(H - Math.max(...all.map((b) => b[3])), 14, 144);
      if (W - mL - mR < W * 0.3) { mL = mR = Math.min(mL, mR, 72); }
    }
    const page = { W, H, mL, mR, mT, mB, sections: [] };
    const region = { x0: mL, x1: W - mR };
    if (P.scanned) {
      const p = P.pics[0];
      page.sections.push({ cols: null, blocks: p ? [{ t: 'pic', p, before: 0, indent: 0, center: true, fit: [W - mL - mR, H - mT - mB - 4] }] : [] });
      return page;
    }
    const allLines = buildLines(items);
    const phrases = allLines.flatMap((l) => l.segs.map((sg) => ({ x: sg.x0, w: sg.x1 - sg.x0, y: l.y, size: l.size })));
    const gut = findGutter(phrases, W);
    let lastBottom = null;
    const single = (lines, pics) => { const b = flow(lines, pics, region, ctx, lastBottom); if (b.bottom !== null) lastBottom = b.bottom; return b; };
    if (!gut) {
      page.sections.push({ cols: null, blocks: single(buildLines(items), P.pics) });
    } else {
      // full-width lines/pictures (crossing the gutter) separate bands of two-column text
      const crosses = (x0, x1) => x0 < gut.x0 - 1 && x1 > gut.x1 + 1;
      const full = [], colItems = [];
      for (const l of allLines) {
        if (l.segs.some((sg) => crosses(sg.x0, sg.x1))) full.push(l);
        else colItems.push(...l.items);
      }
      const fullPics = P.pics.filter((p) => crosses(p.x0, p.x1));
      const colPics = P.pics.filter((p) => !crosses(p.x0, p.x1));
      const breaks = [...full.map((l) => ({ top: l.top, bottom: l.bottom, l })), ...fullPics.map((p) => ({ top: p.y0, bottom: p.y1, p }))].sort((a, b) => a.top - b.top);
      let cursor = -Infinity;
      const pushCols = (from, to) => {
        let its = colItems.filter((it) => it.y > from && it.y <= to);
        let pics = colPics.filter((p) => p.y0 >= from && p.y0 < to);
        if (!its.length && !pics.length) return;
        const onLeft = (x1) => x1 <= gut.x0 + 1;
        const topOf = (left) => Math.min(...its.filter((it) => onLeft(it.x + it.w) === left).map((it) => it.y - it.size * 0.85), ...pics.filter((p) => onLeft(p.x1) === left).map((p) => p.y0));
        const start = Math.max(topOf(true), topOf(false));
        if (Number.isFinite(start)) {
          const pre = its.filter((it) => it.y < start - 1), prePics = pics.filter((p) => p.y1 < start);
          if (pre.length || prePics.length) {
            page.sections.push({ cols: null, blocks: single(buildLines(pre), prePics) });
            its = its.filter((it) => !pre.includes(it)); pics = pics.filter((p) => !prePics.includes(p));
          }
        }
        const left = { x0: region.x0, x1: gut.x0 }, right = { x0: gut.x1, x1: region.x1 };
        const L = flow(buildLines(its.filter((it) => it.x + it.w <= gut.x0 + 1)), pics.filter((p) => p.x1 <= gut.x0 + 1), left, ctx, lastBottom);
        const R = flow(buildLines(its.filter((it) => it.x + it.w > gut.x0 + 1)), pics.filter((p) => p.x1 > gut.x0 + 1), right, ctx, lastBottom);
        lastBottom = Math.max(L.bottom ?? -Infinity, R.bottom ?? -Infinity);
        if (!Number.isFinite(lastBottom)) lastBottom = null;
        page.sections.push({ cols: [gut.x0 - region.x0, gut.x1 - gut.x0, region.x1 - gut.x1], blocks: L, blocks2: R });
      };
      let pending = [];
      const flushFull = () => { if (pending.length) { page.sections.push({ cols: null, blocks: single(pending.filter((b) => b.l).map((b) => b.l), pending.filter((b) => b.p).map((b) => b.p)) }); pending = []; } };
      for (const b of breaks) {
        const hasCols = colItems.some((it) => it.y > cursor && it.y < b.top) || colPics.some((p) => p.y0 >= cursor && p.y0 < b.top);
        if (hasCols) { flushFull(); pushCols(cursor, b.top); }
        pending.push(b);
        cursor = b.bottom;
      }
      const tail = colItems.some((it) => it.y > cursor) || colPics.some((p) => p.y0 >= cursor);
      if (tail) { flushFull(); pushCols(cursor, Infinity); }
      flushFull();
    }
    if (rotated.length) {
      const text = rotated.map((it) => it.str).join(' ').replace(/\s+/g, ' ').trim();
      if (text) page.sections[page.sections.length - 1].blocks.push({ t: 'p', runs: [{ text, size: median(rotated.map((it) => it.size)), family: rotated[0].family }], size: 10, before: 6, indent: 0, firstLine: 0, jc: null, lead: 12, lines: 1 });
    }
    if (!page.sections.length) page.sections.push({ cols: null, blocks: [] });
    return page;
  }

  // ───────────── 3. write WordprocessingML ─────────────
  function writer(ctx) {
    const rels = [];
    const media = [];
    let picId = 0;
    const rel = (type, target, external) => {
      const id = 'rId' + (rels.length + 10);
      rels.push(`<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${xmlEsc(target)}"${external ? ' TargetMode="External"' : ''}/>`);
      return id;
    };
    const linkIds = new Map();
    const runXml = (r) => {
      const pr = [];
      if (r.family) pr.push(`<w:rFonts w:ascii="${xmlEsc(r.family)}" w:hAnsi="${xmlEsc(r.family)}" w:cs="${xmlEsc(r.family)}"/>`);
      if (r.bold) pr.push('<w:b/><w:bCs/>');
      if (r.italic) pr.push('<w:i/><w:iCs/>');
      if (r.color) pr.push(`<w:color w:val="${r.color}"/>`);
      else if (r.link) pr.push('<w:color w:val="0563C1"/>');
      if (r.size) pr.push(`<w:sz w:val="${Math.max(2, Math.round(r.size * 2))}"/><w:szCs w:val="${Math.max(2, Math.round(r.size * 2))}"/>`);
      if (r.link) pr.push('<w:u w:val="single"/>');
      if (r.sup) pr.push('<w:vertAlign w:val="superscript"/>');
      const parts = String(r.text).split('\t');
      const body = parts.map((t, k) => (k ? '<w:tab/>' : '') + (t ? `<w:t xml:space="preserve">${xmlEsc(t)}</w:t>` : '')).join('');
      return `<w:r>${pr.length ? `<w:rPr>${pr.join('')}</w:rPr>` : ''}${body}</w:r>`;
    };
    const r2 = (r) => ({ ...r, text: r.text.replace(/^\s+/, '') });
    const runsXml = (runs) => {
      runs = [...runs];
      let out = '';
      for (let k = 0; k < runs.length; k++) {
        const r = runs[k];
        if (r.link && /^\s/.test(r.text)) { out += runXml({ ...r, link: null, text: ' ', color: null }); runs[k] = r2(r); }
        if (runs[k].link) {
          let id = linkIds.get(runs[k].link);
          if (!id) { id = rel('hyperlink', runs[k].link, true); linkIds.set(runs[k].link, id); }
          let inner = '';
          const url = runs[k].link;
          const group = [];
          while (k < runs.length && runs[k].link === url) group.push({ ...runs[k++] });
          k--;
          const lastR = group[group.length - 1];
          const trail = /\s$/.test(lastR.text);
          lastR.text = lastR.text.replace(/\s+$/, '');
          inner = group.filter((g) => g.text).map(runXml).join('');
          out += `<w:hyperlink r:id="${id}" w:history="1">${inner}</w:hyperlink>${trail ? runXml({ ...lastR, link: null, color: null, text: ' ' }) : ''}`;
        } else out += runXml(r);
      }
      return out;
    };
    const pPr = ({ style, before = 0, after = 0, lead, size, indent = 0, firstLine = 0, jc, keepNext, tabs, sectPr = '' }) => {
      const p = [];
      if (style) p.push(`<w:pStyle w:val="${style}"/>`);
      if (keepNext) p.push('<w:keepNext/>');
      if (tabs && tabs.length) p.push(`<w:tabs>${tabs.map((t) => `<w:tab w:val="${t.val}" w:pos="${tw(t.pos)}"/>`).join('')}</w:tabs>`);
      const line = lead && size ? clamp(Math.round((240 * lead) / (size * 1.17)), 200, 720) : 240;
      p.push(`<w:spacing w:before="${tw(before)}" w:after="${tw(after)}" w:line="${line}" w:lineRule="auto"/>`);
      if (indent || firstLine) p.push(`<w:ind w:left="${tw(Math.max(0, indent))}"${firstLine > 0 ? ` w:firstLine="${tw(firstLine)}"` : firstLine < 0 ? ` w:hanging="${tw(Math.min(-firstLine, Math.max(0, indent)))}"` : ''}/>`);
      if (jc) p.push(`<w:jc w:val="${jc}"/>`);
      return `<w:pPr>${p.join('')}${sectPr}</w:pPr>`;
    };
    const picXml = (p, maxW, fit) => {
      const ext = p.data.ext;
      const name = `image${media.length + 1}.${ext}`;
      media.push({ name, bytes: p.data.bytes });
      const id = rel('image', 'media/' + name);
      let w = p.x1 - p.x0, h = p.y1 - p.y0;
      const lim = fit || [maxW, 2000];
      const s = Math.min(1, lim[0] / w, lim[1] / h);
      w *= s; h *= s;
      const n = ++picId;
      const cx = Math.round(w * EMU), cy = Math.round(h * EMU);
      return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:docPr id="${n}" name="Picture ${n}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${n}" name="${name}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
    };
    const cellPara = (segItems) => {
      const runs = [];
      segItems.forEach((items, si) => {
        items.forEach((it, k) => {
          const prev = runs[runs.length - 1];
          const sep = prev && !/\s$/.test(prev.text) ? ' ' : '';
          const r = { text: sep + it.str, bold: it.bold, italic: it.italic, size: it.size, family: it.family, color: it.color || null, link: it.link || null };
          if (prev && prev.bold === r.bold && prev.italic === r.italic && Math.abs(prev.size - r.size) < 0.3 && prev.family === r.family && prev.color === r.color && prev.link === r.link) prev.text += r.text;
          else runs.push(r);
        });
      });
      const size = runs.length ? runs[0].size : 10;
      return `<w:p>${pPr({ size, lead: size * 1.2 })}${runsXml(runs)}</w:p>`;
    };
    // block → XML; extra goes into the paragraph properties (section break / column break)
    const blockXml = (b, region, sectPr = '', colBreak = false) => {
      const width = region;
      const br = colBreak ? '<w:r><w:br w:type="column"/></w:r>' : '';
      if (b.t === 'p') {
        const style = ctx.headingFor(b);
        return `<w:p>${pPr({ style, before: b.before, lead: b.lead, size: b.size, indent: b.indent, firstLine: b.firstLine, jc: b.jc, keepNext: !!style, tabs: b.tabs, sectPr })}${br}${runsXml(b.runs)}</w:p>`;
      }
      if (b.t === 'pic') {
        return `<w:p>${pPr({ before: b.before, indent: b.center ? 0 : b.indent, jc: b.center ? 'center' : null, sectPr })}${br}${picXml(b.p, Math.max(36, width - (b.center ? 0 : b.indent)), b.fit)}</w:p>`;
      }
      if (b.t === 'tbl') {
        const total = b.widths.reduce((a, v) => a + v, 0);
        const scale = total > width - b.indent ? (width - b.indent) / total : 1;
        const ws = b.widths.map((v) => Math.max(tw(18), tw(v * scale)));
        const border = '<w:top w:val="single" w:sz="4" w:space="0" w:color="BFBFBF"/><w:left w:val="single" w:sz="4" w:space="0" w:color="BFBFBF"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="BFBFBF"/><w:right w:val="single" w:sz="4" w:space="0" w:color="BFBFBF"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="BFBFBF"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="BFBFBF"/>';
        const rows = b.rows.map((cells) => `<w:tr>${cells.map((c, k) => `<w:tc><w:tcPr><w:tcW w:w="${ws[k]}" w:type="dxa"/></w:tcPr>${cellPara(c)}</w:tc>`).join('')}</w:tr>`).join('');
        const lead = colBreak ? `<w:p>${pPr({})}${br}</w:p>` : '';
        const spacer = b.before > 4 ? `<w:p>${pPr({ before: 0, lead: b.before, size: b.before / 1.17 })}<w:r><w:rPr><w:sz w:val="2"/></w:rPr></w:r></w:p>` : '';
        const tail = sectPr ? `<w:p>${pPr({ sectPr })}</w:p>` : '';
        return `${lead}${spacer}<w:tbl><w:tblPr><w:tblW w:w="${ws.reduce((a, v) => a + v, 0)}" w:type="dxa"/><w:tblInd w:w="${tw(b.indent)}" w:type="dxa"/><w:tblBorders>${border}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="29" w:type="dxa"/><w:left w:w="72" w:type="dxa"/><w:bottom w:w="29" w:type="dxa"/><w:right w:w="72" w:type="dxa"/></w:tblCellMar><w:tblLook w:val="0000" w:firstRow="0" w:lastRow="0" w:firstColumn="0" w:lastColumn="0" w:noHBand="1" w:noVBand="1"/></w:tblPr><w:tblGrid>${ws.map((v) => `<w:gridCol w:w="${v}"/>`).join('')}</w:tblGrid>${rows}</w:tbl>${tail}`;
      }
      return '';
    };
    const sectXml = (pg, sec, type) => {
      const W = tw(pg.W), H = tw(pg.H);
      const cols = sec.cols
        ? `<w:cols w:num="2" w:space="${tw(sec.cols[1])}" w:equalWidth="0"><w:col w:w="${tw(sec.cols[0])}" w:space="${tw(sec.cols[1])}"/><w:col w:w="${tw(sec.cols[2])}"/></w:cols>`
        : '<w:cols w:space="708"/>';
      return `<w:sectPr><w:type w:val="${type}"/><w:pgSz w:w="${W}" w:h="${H}"${pg.W > pg.H ? ' w:orient="landscape"' : ''}/><w:pgMar w:top="${tw(pg.mT)}" w:right="${tw(pg.mR)}" w:bottom="${tw(pg.mB)}" w:left="${tw(pg.mL)}" w:header="${tw(Math.min(pg.mT / 2, 36))}" w:footer="${tw(Math.min(pg.mB / 2, 36))}" w:gutter="0"/>${cols}</w:sectPr>`;
    };
    // a list of blocks, with the section's properties attached to its last paragraph
    const sectionXml = (pg, sec, type, isLast) => {
      const sp = isLast ? '' : sectXml(pg, sec, type);
      const textW = pg.W - pg.mL - pg.mR;
      const parts = [];
      const add = (blocks, width, colBreakFirst) => blocks.forEach((b, k) => parts.push({ b, width, colBreak: colBreakFirst && k === 0 }));
      if (sec.cols) {
        add(sec.blocks, sec.cols[0], false);
        if (sec.blocks2.length) add(sec.blocks2, sec.cols[2], true);
        else parts.push({ b: { t: 'p', runs: [], before: 0 }, width: sec.cols[2], colBreak: true });
      } else add(sec.blocks, textW, false);
      if (!parts.length) parts.push({ b: { t: 'p', runs: [], before: 0 }, width: textW });
      return parts.map((p, k) => blockXml(p.b, p.width, k === parts.length - 1 ? sp : '', p.colBreak)).join('');
    };
    return { sectionXml, sectXml, rels, media, rel };
  }

  // ───────────── public: convert ─────────────
  PT.pdfToDocx = async function (d, opt, progress = () => {}) {
    await PT.need('pdfjs', 'jszip');
    const ctx = { sizes: [] };
    const pages = [];
    let scanned = 0, pics = 0;
    for (let i = 0; i < d.numPages; i++) {
      progress((i / d.numPages) * 0.9, `Reading page ${i + 1} of ${d.numPages}`);
      const P = await readPage(d, i, opt);
      if (P.scanned) scanned++;
      pics += P.pics.length;
      pages.push(layoutPage(P, ctx));
    }
    progress(0.92, 'Writing Word document');
    // body text size = the size with the most characters; clearly larger paragraphs become headings
    const bySize = new Map();
    for (const [s, n] of ctx.sizes) { const k = Math.round(s * 2) / 2; bySize.set(k, (bySize.get(k) || 0) + n); }
    const body = [...bySize.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || 11;
    const headSizes = [...bySize.keys()].filter((s) => s >= body * 1.18).sort((a, b) => b - a).slice(0, 3);
    ctx.headingFor = (b) => {
      if (!b.runs || !b.runs.length || b.lines > 3) return null;
      const k = Math.round(b.size * 2) / 2;
      const lvl = headSizes.findIndex((s) => Math.abs(s - k) < 0.6);
      if (lvl >= 0) return 'Heading' + (lvl + 1);
      return null;
    };
    let tables = 0, paras = 0;
    for (const pg of pages) for (const s of pg.sections) for (const b of [...s.blocks, ...(s.blocks2 || [])]) { if (b.t === 'tbl') tables++; else if (b.t === 'p') paras++; }

    const Wr = writer(ctx);
    let bodyXml = '';
    const flat = [];
    pages.forEach((pg, pi) => pg.sections.forEach((sec, si) => flat.push({ pg, sec, type: si === 0 && pi > 0 && opt.pageBreaks !== false ? 'nextPage' : 'continuous' })));
    flat[0].type = 'nextPage';
    flat.forEach((f, k) => {
      const isLast = k === flat.length - 1;
      bodyXml += Wr.sectionXml(f.pg, f.sec, f.type, isLast);
      if (isLast) bodyXml += Wr.sectXml(f.pg, f.sec, f.type);
    });

    const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
    const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:document ${NS}><w:body>${bodyXml}</w:body></w:document>`;
    const font = familyOfBody(pages) || 'Calibri';
    const headingStyle = (n, outline) => `<w:style w:type="paragraph" w:styleId="Heading${n}"><w:name w:val="heading ${n}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:uiPriority w:val="9"/><w:qFormat/><w:pPr><w:keepNext/><w:keepLines/><w:outlineLvl w:val="${outline}"/></w:pPr></w:style>`;
    const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${xmlEsc(font)}" w:hAnsi="${xmlEsc(font)}" w:eastAsia="${xmlEsc(font)}" w:cs="${xmlEsc(font)}"/><w:sz w:val="${Math.round(body * 2)}"/><w:szCs w:val="${Math.round(body * 2)}"/><w:lang w:val="en-US"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>${headingStyle(1, 0)}${headingStyle(2, 1)}${headingStyle(3, 2)}<w:style w:type="character" w:default="1" w:styleId="DefaultParagraphFont"><w:name w:val="Default Paragraph Font"/><w:uiPriority w:val="1"/><w:semiHidden/></w:style><w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:semiHidden/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style></w:styles>`;
    const settings = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:defaultTabStop w:val="720"/><w:characterSpacingControl w:val="doNotCompress"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`;
    const docRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/>${Wr.rels.join('')}</Relationships>`;
    const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    const core = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xmlEsc(opt.title || '')}</dc:title><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`;
    const app = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>PDF Tools</Application></Properties>`;
    const types = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`;
    const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>`;

    const z = new window.JSZip();
    z.file('[Content_Types].xml', types);
    z.file('_rels/.rels', rootRels);
    z.file('docProps/core.xml', core);
    z.file('docProps/app.xml', app);
    z.file('word/document.xml', doc);
    z.file('word/styles.xml', styles);
    z.file('word/settings.xml', settings);
    z.file('word/_rels/document.xml.rels', docRels);
    for (const m of Wr.media) z.file('word/media/' + m.name, m.bytes);
    const blob = await z.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', compression: 'DEFLATE' });
    progress(1);
    return { blob, stats: { pages: d.numPages, scanned, pics, tables, paras } };
  };

  function familyOfBody(pages) {
    const count = new Map();
    for (const pg of pages) for (const s of pg.sections) for (const b of [...s.blocks, ...(s.blocks2 || [])]) {
      if (b.t !== 'p') continue;
      for (const r of b.runs) if (r.family) count.set(r.family, (count.get(r.family) || 0) + r.text.length);
    }
    return [...count.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  }
})();
