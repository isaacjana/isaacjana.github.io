// Page layout and PDF writing. The same sheets drive the on-screen preview and the file, so they always match.
import { SHAPES } from './vision.js';

export const PW = 595.28, PH = 841.89;               // A4 in points
const MM = 72 / 25.4, CARD_RADIUS = 3.18 * MM;

const isCard = p => p.shape === 'card' || p.shape === 'passport';

// Places page image p inside a box, centred. Returns the image's rectangle in PDF points (origin bottom left).
function fit(p, x, y, w, h, scale) {
  const k = Math.min(scale || Infinity, w / p.w, h / p.h), iw = p.w * k, ih = p.h * k;
  return { page: p, x: x + (w - iw) / 2, y: y + (h - ih) / 2, w: iw, h: ih, r: p.shape === 'card' ? CARD_RADIUS * iw / (Math.max(iw, ih) === iw ? SHAPES.card.long * MM : SHAPES.card.short * MM) : 0 };
}

// doc.layout: 'actual' | 'large' for ID cards, 'full' | 'two' | 'four' for documents
export function computeSheets(doc) {
  const sheets = [], pages = doc.pages.filter(p => p.out);
  if (doc.layout === 'actual' || doc.layout === 'large') {
    for (let i = 0; i < pages.length; i += 2) {
      const items = pages.slice(i, i + 2).map((p, j) => {
        const cy = PH * (j ? 0.27 : 0.73), W = PW * 0.86, H = PH / 2 * 0.86;
        const real = isCard(p) ? SHAPES[p.shape].long * MM / Math.max(p.w, p.h) : 0;       // points per pixel at true size
        return fit(p, (PW - W) / 2, cy - H / 2, W, H, doc.layout === 'actual' ? real : 0);
      });
      sheets.push({ w: PW, h: PH, items });
    }
  } else if (doc.layout === 'two' || doc.layout === 'four') {
    const n = doc.layout === 'two' ? 2 : 4;
    for (let i = 0; i < pages.length; i += n) {
      const g = pages.slice(i, i + n), wide = g.filter(p => p.w > p.h).length > g.length / 2;
      // two upright pages sit side by side on a landscape sheet, two wide ones above each other on an upright sheet
      const land = n === 2 ? !wide : wide, w = land ? PH : PW, h = land ? PW : PH, cols = n === 4 || land ? 2 : 1, rows = n / cols, cw = w / cols, ch = h / rows, m = 9;
      sheets.push({ w, h, items: g.map((p, j) => fit(p, (j % cols) * cw + m, h - ((j / cols | 0) + 1) * ch + m, cw - 2 * m, ch - 2 * m)) });
    }
  } else for (const p of pages) {
    const land = p.w > p.h, w = land ? PH : PW, h = land ? PW : PH, m = p.shape === 'a4' || p.shape === 'letter' ? 0 : 28;
    sheets.push({ w, h, items: [p.shape === 'a4' ? { page: p, x: 0, y: 0, w, h, r: 0 } : fit(p, m, m, w - 2 * m, h - 2 * m, isCard(p) ? 1.6 * SHAPES[p.shape].long * MM / Math.max(p.w, p.h) : 0)] });
  }
  return sheets;
}

/* ---------- PDF file ---------- */
// An empty font for the invisible text layer: every character maps to one blank glyph, half an em wide.
const FONT = 'eNpjYGRgYGBncGBgYjBIzk0sYOBhKGZgAAkymKTnVKYxgAGjDYjISE1M0T3y5QmQXQPEZhlAAeZXjF+B7C1ArJKRW1LB+AWs4QcQs+XkJydC9ZuA+LmJFQUMzECbGBhuALEC2Bogzok5Pj+e3+YrAzPzC5Dq5+FRTMg0FEB0MkD0ML/4/x/I+IIQQQGMYBGEbiYGdAVfUOSYgVgESDKCaRag2xiAJAuYrwCyCUT+f4hhDwMA1z8pqw==';
const GIDS = 'eNrtwgEJAAAAAqD6fzpoh2gaAA' + 'A'.repeat(166) + 'gBsA/wAQ';
const bin = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const hex16 = s => { let o = ''; for (let i = 0; i < s.length; i++) o += s.charCodeAt(i).toString(16).padStart(4, '0'); return o; };
const n2 = v => (Math.round(v * 100) / 100).toString();

export async function deflate(bytes) {
  const s = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}
export const canDeflate = typeof CompressionStream === 'function';

// 1 bit per pixel, each row stored as the difference from the row above, then deflated
export async function packBits(rgba, w, h) {
  const rb = (w + 7) >> 3, out = new Uint8Array((rb + 1) * h); let prev = new Uint8Array(rb);
  for (let y = 0; y < h; y++) {
    const row = new Uint8Array(rb); for (let x = 0, p = y * w * 4 + 1; x < w; x++, p += 4) if (rgba[p] > 127) row[x >> 3] |= 128 >> (x & 7);
    const o = y * (rb + 1); out[o] = 2; for (let i = 0; i < rb; i++) out[o + 1 + i] = row[i] - prev[i];
    prev = row;
  }
  return deflate(out);
}

function roundRect({ x, y, w, h, r }) {
  if (!r) return `${n2(x)} ${n2(y)} ${n2(w)} ${n2(h)} re W n`;
  const k = r * 0.4477, X = x + w, Y = y + h, f = (...a) => a.map(n2).join(' ');
  return `${f(x + r, y)} m ${f(X - r, y)} l ${f(X - k, y, X, y + k, X, y + r)} c ${f(X, Y - r)} l ${f(X, Y - k, X - k, Y, X - r, Y)} c ${f(x + r, Y)} l ${f(x + k, Y, x, Y - k, x, Y - r)} c ${f(x, y + r)} l ${f(x, y + k, x + k, y, x + r, y)} c h W n`;
}
// words: [text, x0, y0, x1, y1, lastInLine] with positions as fractions of the page image
function textLayer(it) {
  const out = ['BT 3 Tr'];
  for (const [t, x0, y0, x1, y1, end] of it.page.ocr.words) {
    const size = Math.max(1, (y1 - y0) * it.h), width = Math.max(0.5, (x1 - x0) * it.w);
    out.push(`/F0 ${n2(size)} Tf ${n2(width / (t.length * 0.5 * size) * 100)} Tz 1 0 0 1 ${n2(it.x + x0 * it.w)} ${n2(it.y + (1 - y1) * it.h + size * 0.2)} Tm <${hex16(end ? t : t + ' ')}> Tj`);
  }
  out.push('ET');
  return out.join('\n');
}

// images: Map(page -> {bytes, w, h, bits: 1 | 8})
export function buildPdf(sheets, images, title, searchable) {
  const words = p => searchable && p.ocr && p.ocr.words.length;
  const enc = new TextEncoder(), parts = [], offs = []; let len = 0;
  const put = x => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; };
  const obj = (n, body, data) => { offs[n] = len; put(`${n} 0 obj\n${body}\n`); if (data) { put('stream\n'); put(data); put('\nendstream\n'); } put('endobj\n'); };
  put('%PDF-1.5\n'); put(new Uint8Array([37, 226, 227, 207, 211, 10]));
  let n = 4, font = 0; const kids = [], no = new Map();
  for (const [page, im] of images) {
    no.set(page, n);
    obj(n++, `<< /Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace ${im.bits === 1 ? '/DeviceGray' : '/DeviceRGB'} /BitsPerComponent ${im.bits} ` +
      (im.bits === 1 ? `/Filter /FlateDecode /DecodeParms << /Predictor 15 /Colors 1 /BitsPerComponent 1 /Columns ${im.w} >>` : '/Filter /DCTDecode') + ` /Length ${im.bytes.length} >>`, im.bytes);
  }
  if (sheets.some(s => s.items.some(it => words(it.page)))) {
    font = n; n += 6; const file = bin(FONT), gids = bin(GIDS);
    obj(font, `<< /Type /Font /Subtype /Type0 /BaseFont /Blank /Encoding /Identity-H /DescendantFonts [${font + 1} 0 R] /ToUnicode ${font + 2} 0 R >>`);
    obj(font + 1, `<< /Type /Font /Subtype /CIDFontType2 /BaseFont /Blank /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /DW 500 /FontDescriptor ${font + 3} 0 R /CIDToGIDMap ${font + 4} 0 R >>`);
    const cmap = enc.encode('/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n1 beginbfrange\n<0000> <FFFF> <0000>\nendbfrange\nendcmap\nCMapName currentdict /CMap defineresource pop\nend\nend');
    obj(font + 2, `<< /Length ${cmap.length} >>`, cmap);
    obj(font + 3, `<< /Type /FontDescriptor /FontName /Blank /Flags 4 /FontBBox [0 0 500 1000] /ItalicAngle 0 /Ascent 1000 /Descent 0 /CapHeight 1000 /StemV 80 /FontFile2 ${font + 5} 0 R >>`);
    obj(font + 4, `<< /Filter /FlateDecode /Length ${gids.length} >>`, gids);
    obj(font + 5, `<< /Filter /FlateDecode /Length ${file.length} /Length1 320 >>`, file);
  }
  for (const s of sheets) {
    const body = enc.encode(s.items.map((it, j) => `q ${roundRect(it)} ${n2(it.w)} 0 0 ${n2(it.h)} ${n2(it.x)} ${n2(it.y)} cm /Im${j} Do Q` + (words(it.page) ? '\n' + textLayer(it) : '')).join('\n'));
    obj(n, `<< /Length ${body.length} >>`, body);
    obj(n + 1, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n2(s.w)} ${n2(s.h)}] /Resources << /XObject << ${s.items.map((it, j) => `/Im${j} ${no.get(it.page)} 0 R`).join(' ')} >>${font ? ` /Font << /F0 ${font} 0 R >>` : ''} >> /Contents ${n} 0 R >>`);
    kids.push(n + 1); n += 2;
  }
  const d = new Date(), z = v => String(v).padStart(2, '0');
  obj(1, '<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None /DisplayDocTitle true >> >>');      // print at 100 %, so cards stay true to size
  obj(2, `<< /Type /Pages /Count ${kids.length} /Kids [${kids.map(k => k + ' 0 R').join(' ')}] >>`);
  obj(3, `<< /Title <feff${hex16(title)}> /Producer (A4 Scanner) /CreationDate (D:${d.getUTCFullYear()}${z(d.getUTCMonth() + 1)}${z(d.getUTCDate())}${z(d.getUTCHours())}${z(d.getUTCMinutes())}${z(d.getUTCSeconds())}Z) >>`);
  const xref = len; put(`xref\n0 ${n}\n0000000000 65535 f \n`);
  for (let i = 1; i < n; i++) put(String(offs[i]).padStart(10, '0') + ' 00000 n \n');
  put(`trailer\n<< /Size ${n} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}
