/* PDF Tools — interactive page editor used by Edit, Sign, Redact and Crop.
 * Items are stored in normalised page coordinates (0..1, top-left origin, as displayed),
 * so they survive zoom/resizes and map exactly onto the PDF on export. */
(function () {
  'use strict';
  const PT = window.PT;
  const { $, $$, esc, h, icon, clamp } = PT;

  const TOOL_DEFS = {
    select: { icon: 'cursor', label: 'Select' },
    text: { icon: 'text', label: 'Text' },
    sign: { icon: 'sign', label: 'Signature', action: true },
    initials: { icon: 'sign', label: 'Initials', action: true },
    date: { icon: 'calendar', label: 'Date', action: true },
    check: { icon: 'check', label: 'Tick', action: true },
    image: { icon: 'image', label: 'Image', action: true },
    draw: { icon: 'pen', label: 'Draw' },
    rect: { icon: 'square', label: 'Box' },
    whiteout: { icon: 'whiteout', label: 'Whiteout' },
    highlight: { icon: 'highlight', label: 'Highlight' },
    redact: { icon: 'redact', label: 'Redact area' },
  };
  const DEFAULT_SIZE = { rect: [0.25, 0.08], whiteout: [0.25, 0.04], highlight: [0.3, 0.025], redact: [0.3, 0.03] };

  PT.viewer = function (S, el, cfg) {
    // cfg: { doc, tools: [...], crop: bool, onChange(), initialTool, style }
    const doc = cfg.doc;
    const V = {
      page: 0,
      items: [],
      tool: cfg.initialTool || (cfg.tools ? cfg.tools[0] : 'select'),
      sel: null,
      editing: null,
      style: Object.assign({ family: 'helvetica', size: 14, color: '#111111', bold: false, italic: false, stroke: '#e0322b', strokeW: 2, hl: '#ffe14d' }, cfg.style || {}),
      crop: null, // {x,y,w,h} normalised (crop mode)
      sizes: {}, // page → {w,h} in points (display orientation)
    };
    const history = [];
    let cssW = 0, cssH = 0, k = 1, renderToken = 0;

    const toolBtns = (cfg.tools || []).map((t) => `<button type="button" class="vtool" data-tool="${t}" title="${TOOL_DEFS[t].label}">${icon(TOOL_DEFS[t].icon)}<span>${TOOL_DEFS[t].label}</span></button>`).join('');
    el.innerHTML = `<div class="viewer">
      ${cfg.crop ? '' : `<div class="vbar">${toolBtns}<span class="grow"></span>
        <button type="button" class="vtool" data-undo title="Undo (Ctrl+Z)" disabled>${icon('undo')}<span>Undo</span></button>
        <button type="button" class="vtool" data-del title="Delete selected (Del)" disabled>${icon('trash')}<span>Delete</span></button></div>`}
      <div class="vstage"><div class="vpage"><div class="vlayer"></div></div></div>
      <div class="vnav">
        <button type="button" class="btn sm icon" data-nav="-1" aria-label="Previous page">${icon('left')}</button>
        <span>Page <input class="input" type="number" min="1" max="${doc.numPages}" value="1" aria-label="Page number"> of ${doc.numPages}</span>
        <button type="button" class="btn sm icon" data-nav="1" aria-label="Next page">${icon('right')}</button>
      </div></div>`;
    const stage = $('.vstage', el), vpage = $('.vpage', el), layer = $('.vlayer', el);
    const pageIn = $('.vnav input', el);
    const svgNS = 'http://www.w3.org/2000/svg';

    // ── history ──
    const snapshot = () => ({ items: V.items.map((i) => Object.assign({}, i, i.points ? { points: i.points.map((p) => p.slice()) } : {})), crop: V.crop && Object.assign({}, V.crop) });
    function snap() {
      history.push(snapshot());
      if (history.length > 60) history.shift();
      syncBar();
    }
    function undo() {
      const s = history.pop();
      if (!s) return;
      V.items = s.items; V.crop = s.crop; V.sel = null; V.editing = null;
      renderItems(); changed();
    }
    function changed() { syncBar(); if (cfg.onChange) cfg.onChange(V); }
    function syncBar() {
      const u = $('[data-undo]', el), d = $('[data-del]', el);
      if (u) u.disabled = !history.length;
      if (d) d.disabled = !V.sel;
      $$('[data-tool]', el).forEach((b) => b.classList.toggle('on', b.dataset.tool === V.tool));
      layer.className = 'vlayer mode-' + V.tool;
    }

    // ── page rendering ──
    async function renderPage() {
      const my = ++renderToken;
      const avail = Math.max(240, stage.clientWidth - (innerWidth < 640 ? 20 : 40));
      const size = V.sizes[V.page] || (V.sizes[V.page] = await doc.pageSize(V.page));
      let w = Math.min(avail, 1000);
      // keep tall pages from being huge on wide screens
      const maxH = Math.max(500, innerHeight - 200);
      if (w * size.h / size.w > maxH && innerWidth > 920) w = Math.max(360, maxH * size.w / size.h);
      const dpr = Math.min(2.5, devicePixelRatio || 1);
      const { canvas } = await PT.renderPage(doc, V.page, { width: w * dpr });
      if (my !== renderToken) return;
      cssW = w; cssH = w * size.h / size.w; k = w / size.w;
      canvas.style.width = cssW + 'px'; canvas.style.height = cssH + 'px';
      const old = $('canvas', vpage);
      if (old) { old.replaceWith(canvas); old.width = old.height = 0; } else vpage.prepend(canvas);
      vpage.style.width = cssW + 'px'; vpage.style.height = cssH + 'px';
      renderItems();
    }
    function goto(p) {
      p = clamp(p, 0, doc.numPages - 1);
      if (V.editing) commitEdit();
      V.page = p; V.sel = null; pageIn.value = p + 1;
      renderPage();
      syncBar();
      if (cfg.onPage) cfg.onPage(p);
    }
    $$('[data-nav]', el).forEach((b) => b.addEventListener('click', () => goto(V.page + +b.dataset.nav)));
    pageIn.addEventListener('change', () => goto((parseInt(pageIn.value, 10) || 1) - 1));

    // ── items rendering ──
    const pct = (v) => (v * 100).toFixed(4) + '%';
    function itemEl(it) {
      let e;
      if (it.type === 'text') {
        e = h(`<div class="it text" spellcheck="false"></div>`);
        e.textContent = it.text;
        Object.assign(e.style, {
          left: pct(it.x), top: pct(it.y), fontSize: it.size * k + 'px', color: it.color,
          fontFamily: PT.cssFont(it.family), fontWeight: it.bold ? 700 : 400, fontStyle: it.italic ? 'italic' : 'normal',
        });
      } else if (it.type === 'image') {
        e = h(`<div class="it image"><img alt="" src="${it.src}"></div>`);
        Object.assign(e.style, { left: pct(it.x), top: pct(it.y), width: pct(it.w), height: pct(it.h) });
      } else if (it.type === 'path') {
        const xs = it.points.map((p) => p[0]), ys = it.points.map((p) => p[1]);
        const pad = (it.width * k + 6) / cssW;
        const bx = Math.min(...xs) - pad, by = Math.min(...ys) - pad * cssW / cssH;
        const bw = Math.max(...xs) - Math.min(...xs) + 2 * pad, bh = Math.max(...ys) - Math.min(...ys) + 2 * pad * cssW / cssH;
        e = h(`<div class="it pathbox"></div>`);
        Object.assign(e.style, { left: pct(bx), top: pct(by), width: pct(bw), height: pct(bh) });
        const svg = document.createElementNS(svgNS, 'svg');
        svg.setAttribute('class', 'path');
        svg.setAttribute('viewBox', `${bx} ${by} ${bw} ${bh}`);
        svg.setAttribute('preserveAspectRatio', 'none');
        svg.setAttribute('width', '100%'); svg.setAttribute('height', '100%');
        const path = document.createElementNS(svgNS, 'polyline');
        path.setAttribute('points', it.points.map((p) => p.join(',')).join(' '));
        path.setAttribute('fill', 'none');
        path.setAttribute('stroke', it.color);
        path.setAttribute('stroke-width', it.width * k);
        path.setAttribute('stroke-linecap', 'round');
        path.setAttribute('stroke-linejoin', 'round');
        path.setAttribute('vector-effect', 'non-scaling-stroke');
        svg.appendChild(path);
        e.appendChild(svg);
      } else {
        e = h(`<div class="it ${it.type}"></div>`);
        Object.assign(e.style, { left: pct(it.x), top: pct(it.y), width: pct(it.w), height: pct(it.h) });
        if (it.type === 'rect') Object.assign(e.style, { border: `${Math.max(1, it.width * k)}px solid ${it.color}`, background: it.fill || 'transparent' });
        if (it.type === 'whiteout') e.style.background = it.color || '#ffffff';
        if (it.type === 'highlight') e.style.background = it.color;
        if (it.type === 'redact' && cfg.pendingRedact) e.classList.add('pending');
      }
      e.dataset.id = it.id;
      if (V.sel === it.id) {
        e.classList.add('sel');
        if (it.type !== 'text' && it.type !== 'path') ['nw', 'ne', 'sw', 'se'].forEach((c) => e.appendChild(h(`<span class="h ${c}" data-h="${c}"></span>`)));
      }
      return e;
    }
    function cropEl() {
      const c = V.crop;
      const e = h(`<div class="crop-box"><span class="h nw" data-h="nw"></span><span class="h ne" data-h="ne"></span><span class="h sw" data-h="sw"></span><span class="h se" data-h="se"></span></div>`);
      Object.assign(e.style, { left: pct(c.x), top: pct(c.y), width: pct(c.w), height: pct(c.h) });
      return e;
    }
    function renderItems() {
      layer.innerHTML = '';
      if (cfg.crop) { if (V.crop) layer.appendChild(cropEl()); return; }
      V.items.filter((i) => i.page === V.page).forEach((it) => {
        const e = itemEl(it);
        layer.appendChild(e);
        if (it.type === 'text') measure(it, e);
      });
      (V.hits || []).filter((x) => x.page === V.page).forEach((x) => {
        const e = h('<div class="hit"></div>');
        Object.assign(e.style, { left: pct(x.x), top: pct(x.y), width: pct(x.w), height: pct(x.h) });
        layer.appendChild(e);
      });
      if (V.editing) {
        const e = $(`[data-id="${V.editing}"]`, layer);
        if (e) startEditing(e);
      }
    }
    function measure(it, e) {
      if (!cssW) return;
      it.w = e.offsetWidth / cssW;
      it.h = e.offsetHeight / cssH;
    }
    const find = (id) => V.items.find((i) => i.id === id);

    // ── text editing ──
    function startEditing(e) {
      const it = find(e.dataset.id | 0) || find(+e.dataset.id);
      if (!it) return;
      e.contentEditable = 'true';
      e.focus({ preventScroll: true });
      const range = document.createRange();
      range.selectNodeContents(e);
      const sel = getSelection(); sel.removeAllRanges(); sel.addRange(range);
      e.addEventListener('input', () => { it.text = e.innerText.replace(/\n$/, ''); measure(it, e); changed(); });
      e.addEventListener('paste', (ev) => {
        ev.preventDefault();
        const t = (ev.clipboardData || window.clipboardData).getData('text/plain');
        document.execCommand('insertText', false, t);
      });
      e.addEventListener('keydown', (ev) => {
        ev.stopPropagation();
        if (ev.key === 'Escape') { ev.preventDefault(); e.blur(); }
      });
      e.addEventListener('blur', () => { if (e.isConnected && V.editing === it.id) commitEdit(); }, { once: true });
    }
    function commitEdit() {
      const it = find(V.editing);
      V.editing = null;
      if (it && !String(it.text || '').trim()) { V.items = V.items.filter((i) => i !== it); V.sel = null; }
      renderItems(); changed();
    }
    function editText(it) {
      V.editing = it.id; V.sel = it.id;
      renderItems(); syncBar();
    }

    // ── pointer interactions ──
    function norm(e) {
      const r = layer.getBoundingClientRect();
      return { x: clamp((e.clientX - r.left) / r.width, 0, 1), y: clamp((e.clientY - r.top) / r.height, 0, 1) };
    }
    function select(id) { V.sel = id; renderItems(); syncBar(); if (cfg.onSelect) cfg.onSelect(id ? find(id) : null); }

    function dragLoop(e, onMove, onUp) {
      e.preventDefault();
      const pid = e.pointerId;
      try { layer.setPointerCapture(pid); } catch (er) { /* ignore */ }
      const mv = (ev) => { if (ev.pointerId === pid) onMove(ev); };
      const up = (ev) => {
        if (ev.pointerId !== pid) return;
        layer.removeEventListener('pointermove', mv);
        layer.removeEventListener('pointerup', up);
        layer.removeEventListener('pointercancel', up);
        onUp(ev);
      };
      layer.addEventListener('pointermove', mv);
      layer.addEventListener('pointerup', up);
      layer.addEventListener('pointercancel', up);
    }

    function resizeBox(box, corner, p0, start, minW = 0.01, minH = 0.008, aspect = 0) {
      return (p) => {
        const dx = p.x - p0.x, dy = p.y - p0.y;
        let { x, y, w, h: hh } = start;
        if (corner.includes('e')) w = start.w + dx;
        if (corner.includes('s')) hh = start.h + dy;
        if (corner.includes('w')) { w = start.w - dx; x = start.x + dx; }
        if (corner.includes('n')) { hh = start.h - dy; y = start.y + dy; }
        if (aspect) {
          // keep aspect (in screen space): derive h from w
          const hFromW = w * cssW / aspect / cssH;
          if (corner.includes('n')) y = start.y + start.h - hFromW;
          hh = hFromW;
        }
        if (w < minW) { if (corner.includes('w')) x = start.x + start.w - minW; w = minW; }
        if (hh < minH) { if (corner.includes('n')) y = start.y + start.h - minH; hh = minH; }
        box.x = x; box.y = y; box.w = w; box.h = hh;
      };
    }

    layer.addEventListener('pointerdown', (e) => {
      if (e.button > 0) return;
      const p0 = norm(e);
      // crop mode
      if (cfg.crop) {
        const hd = e.target.closest('[data-h]');
        const onBox = e.target.closest('.crop-box');
        snap();
        const start = Object.assign({}, V.crop);
        let fn;
        if (hd) fn = resizeBox(V.crop, hd.dataset.h, p0, start, 0.03, 0.03);
        else if (onBox) fn = (p) => { V.crop.x = clamp(start.x + p.x - p0.x, 0, 1 - start.w); V.crop.y = clamp(start.y + p.y - p0.y, 0, 1 - start.h); };
        else { V.crop = { x: p0.x, y: p0.y, w: 0.03, h: 0.03 }; const s2 = Object.assign({}, V.crop); fn = resizeBox(V.crop, 'se', p0, s2, 0.03, 0.03); }
        dragLoop(e, (ev) => {
          fn(norm(ev));
          const c = V.crop;
          c.x = clamp(c.x, 0, 1); c.y = clamp(c.y, 0, 1); c.w = Math.min(c.w, 1 - c.x); c.h = Math.min(c.h, 1 - c.y);
          renderItems(); if (cfg.onChange) cfg.onChange(V);
        }, () => changed());
        return;
      }

      const itEl = e.target.closest('.it');
      const hd = e.target.closest('[data-h]');
      if (V.editing && itEl && +itEl.dataset.id === V.editing) return; // typing inside the box
      if (V.editing) { $(`[data-id="${V.editing}"]`, layer)?.blur(); }

      if (hd && V.sel) {
        const it = find(V.sel);
        snap();
        const start = { x: it.x, y: it.y, w: it.w, h: it.h };
        const aspect = it.type === 'image' ? (it.w * cssW) / (it.h * cssH) : 0;
        const fn = resizeBox(it, hd.dataset.h, p0, start, 0.01, 0.006, e.shiftKey ? 0 : aspect);
        dragLoop(e, (ev) => { fn(norm(ev)); renderItems(); }, () => changed());
        return;
      }
      if (itEl) {
        const it = find(+itEl.dataset.id);
        if (!it) return;
        if (V.tool === 'text' && it.type === 'text' && V.sel === it.id) { e.preventDefault(); editText(it); return; }
        if (V.sel !== it.id) select(it.id);
        let moved = false;
        const start = it.type === 'path' ? it.points.map((q) => q.slice()) : { x: it.x, y: it.y };
        dragLoop(e, (ev) => {
          const p = norm(ev);
          const dx = p.x - p0.x, dy = p.y - p0.y;
          if (!moved && Math.hypot(dx * cssW, dy * cssH) < 3) return;
          if (!moved) { moved = true; snap(); }
          if (it.type === 'path') it.points = start.map((q) => [q[0] + dx, q[1] + dy]);
          else { it.x = clamp(start.x + dx, -it.w * 0.8, 1 - it.w * 0.2); it.y = clamp(start.y + dy, -it.h * 0.8, 1 - it.h * 0.2); }
          const el2 = $(`[data-id="${it.id}"]`, layer);
          if (el2 && it.type !== 'path') { el2.style.left = pct(it.x); el2.style.top = pct(it.y); } else renderItems();
        }, () => {
          if (moved) changed();
          else if (it.type === 'text' && (V.tool === 'text' || e.detail > 1)) editText(it);
        });
        return;
      }

      // empty space
      const t = V.tool;
      if (t === 'select') { select(null); return; }
      if (t === 'text') {
        e.preventDefault(); // keep focus in the new text box (mousedown would blur it)
        snap();
        const it = { id: PT.uid(), page: V.page, type: 'text', x: p0.x, y: p0.y - (V.style.size * 0.6 * k) / cssH, w: 0, h: 0, text: '', family: V.style.family, size: V.style.size, color: V.style.color, bold: V.style.bold, italic: V.style.italic };
        it.y = Math.max(0, it.y);
        V.items.push(it);
        editText(it);
        return;
      }
      if (t === 'draw') {
        snap();
        const it = { id: PT.uid(), page: V.page, type: 'path', points: [[p0.x, p0.y]], color: V.style.stroke, width: V.style.strokeW };
        V.items.push(it);
        dragLoop(e, (ev) => {
          const evs = ev.getCoalescedEvents ? ev.getCoalescedEvents() : [ev];
          evs.forEach((x) => { const p = norm(x); it.points.push([p.x, p.y]); });
          renderItems();
        }, () => {
          if (it.points.length < 2) it.points.push([p0.x + 0.002, p0.y]);
          // light simplification
          it.points = it.points.filter((q, i, a) => i === 0 || i === a.length - 1 || Math.hypot((q[0] - a[i - 1][0]) * cssW, (q[1] - a[i - 1][1]) * cssH) > 1.2);
          renderItems(); changed();
        });
        return;
      }
      if (DEFAULT_SIZE[t]) {
        snap();
        const it = { id: PT.uid(), page: V.page, type: t, x: p0.x, y: p0.y, w: 0, h: 0 };
        if (t === 'rect') Object.assign(it, { color: V.style.stroke, width: V.style.strokeW });
        if (t === 'highlight') it.color = V.style.hl;
        if (t === 'whiteout') it.color = '#ffffff';
        V.items.push(it);
        V.sel = it.id;
        dragLoop(e, (ev) => {
          const p = norm(ev);
          it.x = Math.min(p0.x, p.x); it.y = Math.min(p0.y, p.y);
          it.w = Math.abs(p.x - p0.x); it.h = Math.abs(p.y - p0.y);
          renderItems();
        }, () => {
          if (it.w * cssW < 6 && it.h * cssH < 6) {
            const [dw, dh] = DEFAULT_SIZE[t];
            it.w = dw; it.h = dh;
            it.x = clamp(p0.x - dw / 2, 0, 1 - dw); it.y = clamp(p0.y - dh / 2, 0, 1 - dh);
          }
          renderItems(); changed();
        });
      }
    });
    layer.addEventListener('dblclick', (e) => {
      const itEl = e.target.closest('.it.text');
      if (itEl) { const it = find(+itEl.dataset.id); if (it) editText(it); }
    });

    // ── toolbar ──
    $$('[data-tool]', el).forEach((b) => b.addEventListener('click', () => V.setTool(b.dataset.tool)));
    const undoBtn = $('[data-undo]', el);
    if (undoBtn) undoBtn.addEventListener('click', undo);
    const delBtn = $('[data-del]', el);
    if (delBtn) delBtn.addEventListener('click', () => V.removeSelected());

    function onKey(e) {
      if (!el.isConnected) { document.removeEventListener('keydown', onKey); return; }
      if (e.target.closest('input, textarea, select, [contenteditable="true"]') || document.querySelector('dialog[open]')) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return; }
      if ((e.key === 'Delete' || e.key === 'Backspace') && V.sel) { e.preventDefault(); V.removeSelected(); return; }
      if (e.key === 'Escape') { select(null); return; }
      if (V.sel && e.key.startsWith('Arrow')) {
        const it = find(V.sel);
        if (!it) return;
        e.preventDefault();
        const step = (e.shiftKey ? 10 : 1);
        const dx = (e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0) / cssW;
        const dy = (e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0) / cssH;
        if (it.type === 'path') it.points = it.points.map((q) => [q[0] + dx, q[1] + dy]);
        else { it.x += dx; it.y += dy; }
        renderItems(); changed();
        return;
      }
      if (e.key === 'PageDown' || (e.key === 'ArrowRight' && !V.sel)) goto(V.page + 1);
      if (e.key === 'PageUp' || (e.key === 'ArrowLeft' && !V.sel)) goto(V.page - 1);
    }
    document.addEventListener('keydown', onKey);
    const ro = new ResizeObserver(PT.debounce(() => { if (el.isConnected && Math.abs(stage.clientWidth - 40 - cssW) > 30) renderPage(); }, 200));
    ro.observe(stage);

    // ── public API ──
    V.setTool = async (t) => {
      const def = TOOL_DEFS[t];
      if (def && def.action) {
        if (t === 'sign' || t === 'initials') {
          const sig = await PT.signatureDialog({ title: t === 'initials' ? 'Add initials' : 'Add your signature', initials: t === 'initials' });
          if (sig) V.addImage(sig.dataUrl, sig.w, sig.h, t === 'initials' ? 0.1 : 0.24, { y: 0.78 });
        } else if (t === 'date') {
          const d = new Date();
          V.addText(d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }));
        } else if (t === 'check') {
          V.addText('✓', { size: Math.max(14, V.style.size * 1.4) });
        } else if (t === 'image') {
          const inp = h('<input type="file" accept="image/*" hidden>');
          document.body.appendChild(inp);
          inp.addEventListener('change', async () => {
            const f = inp.files[0];
            inp.remove();
            if (!f) return;
            try {
              const im = await PT.openImage(f);
              const s = Math.min(1, 2000 / Math.max(im.width, im.height));
              const c = document.createElement('canvas');
              c.width = Math.round(im.width * s); c.height = Math.round(im.height * s);
              c.getContext('2d').drawImage(im.bmp, 0, 0, c.width, c.height);
              const url = im.isPng ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.92);
              V.addImage(url, c.width, c.height, 0.35);
            } catch (err) { PT.toast(err.message, 'error'); }
          });
          inp.click();
        }
        return;
      }
      if (V.editing) commitEdit();
      V.tool = t;
      if (t !== 'select') V.sel = null;
      renderItems(); syncBar();
      if (cfg.onTool) cfg.onTool(t);
    };
    V.addImage = (src, w, hh, widthFrac = 0.3, at = {}) => {
      snap();
      const size = V.sizes[V.page] || { w: 612, h: 792 };
      const nw = widthFrac;
      const nh = (nw * size.w * hh / w) / size.h;
      const it = { id: PT.uid(), page: V.page, type: 'image', src, pw: w, ph: hh, x: at.x != null ? at.x : (1 - nw) / 2, y: at.y != null ? Math.min(at.y, 1 - nh - 0.02) : (1 - nh) / 2, w: nw, h: nh };
      V.items.push(it);
      V.tool = 'select';
      select(it.id); changed();
      return it;
    };
    V.addText = (text, over = {}) => {
      snap();
      const it = Object.assign({ id: PT.uid(), page: V.page, type: 'text', x: 0.4, y: 0.45, w: 0, h: 0, text, family: V.style.family, size: V.style.size, color: V.style.color, bold: V.style.bold, italic: V.style.italic }, over);
      V.items.push(it);
      V.tool = 'select';
      select(it.id); changed();
      return it;
    };
    V.removeSelected = () => {
      if (!V.sel) return;
      snap();
      V.items = V.items.filter((i) => i.id !== V.sel);
      V.sel = null; renderItems(); changed();
    };
    V.applyStyle = (patch) => {
      Object.assign(V.style, patch);
      const it = V.sel && find(V.sel);
      if (!it) return;
      snap();
      if (it.type === 'text') ['family', 'size', 'color', 'bold', 'italic'].forEach((key) => { if (key in patch) it[key] = patch[key]; });
      if (it.type === 'rect') { if ('stroke' in patch) it.color = patch.stroke; if ('strokeW' in patch) it.width = patch.strokeW; }
      if (it.type === 'path') { if ('stroke' in patch) it.color = patch.stroke; if ('strokeW' in patch) it.width = patch.strokeW; }
      if (it.type === 'highlight' && 'hl' in patch) it.color = patch.hl;
      renderItems(); changed();
    };
    V.selected = () => V.sel && find(V.sel);
    V.goto = goto;
    V.render = renderItems;
    V.snap = snap;
    V.changed = changed;
    V.setCrop = (c) => { V.crop = c; renderItems(); changed(); };
    V.setHits = (hits) => { V.hits = hits; renderItems(); };
    V.size = (p) => V.sizes[p];

    syncBar();
    renderPage();
    return V;
  };

  // Draw viewer items onto a loaded pdf-lib document (pages = original indices).
  PT.applyItems = async function (pdfDoc, items) {
    const { degrees, LineCapStyle, BlendMode } = window.PDFLib;
    const fonts = PT.fontCache(pdfDoc);
    const images = new Map();
    for (const it of items) {
      const page = pdfDoc.getPage(it.page);
      const g = PT.geo(page);
      const rot = degrees(g.R);
      const tl = PT.fromNorm(g, it.x, it.y);
      if (it.type === 'text') {
        const font = await fonts(it.family, it.bold, it.italic);
        const lines = String(it.text).split('\n');
        const lh = it.size * 1.2;
        for (let i = 0; i < lines.length; i++) {
          if (!lines[i]) continue;
          await PT.drawTextD(page, g, lines[i], {
            x: tl.x, y: tl.y - it.size * PT.baselineRatio(it.family) - i * lh,
            size: it.size, font, family: it.family, bold: it.bold, italic: it.italic, color: it.color, pdfDoc,
          });
        }
      } else if (it.type === 'image') {
        let img = images.get(it.src);
        if (!img) {
          const bytes = PT.dataUrlBytes(it.src);
          img = /^data:image\/png/.test(it.src) ? await pdfDoc.embedPng(bytes) : await pdfDoc.embedJpg(bytes);
          images.set(it.src, img);
        }
        const bl = PT.fromNorm(g, it.x, it.y + it.h);
        const p = g.toUser(bl.x, bl.y);
        page.drawImage(img, { x: p.x, y: p.y, width: it.w * g.W, height: it.h * g.H, rotate: rot });
      } else if (it.type === 'path') {
        const pts = it.points.map((q) => { const d = PT.fromNorm(g, q[0], q[1]); return g.toUser(d.x, d.y); });
        const path = pts.map((q, i) => `${i ? 'L' : 'M'}${q.x.toFixed(2)} ${(-q.y).toFixed(2)}`).join(' ');
        page.drawSvgPath(path, { x: 0, y: 0, borderColor: PT.hexToRgb(it.color), borderWidth: it.width, borderLineCap: LineCapStyle.Round });
      } else {
        const bl = PT.fromNorm(g, it.x, it.y + it.h);
        const p = g.toUser(bl.x, bl.y);
        const base = { x: p.x, y: p.y, width: it.w * g.W, height: it.h * g.H, rotate: rot };
        if (it.type === 'rect') page.drawRectangle(Object.assign(base, { borderColor: PT.hexToRgb(it.color), borderWidth: it.width }));
        if (it.type === 'whiteout') page.drawRectangle(Object.assign(base, { color: PT.hexToRgb(it.color || '#ffffff') }));
        if (it.type === 'highlight') page.drawRectangle(Object.assign(base, { color: PT.hexToRgb(it.color), opacity: 0.4, blendMode: BlendMode.Multiply }));
        if (it.type === 'redact') page.drawRectangle(Object.assign(base, { color: PT.hexToRgb('#000000') }));
      }
    }
  };
})();
