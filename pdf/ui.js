/* PDF Tools — reusable workspace components */
(function () {
  'use strict';
  const PT = window.PT;
  const { $, $$, esc, h, icon, clamp } = PT;

  // ───────────────────────── file summary line ─────────────────────────
  PT.describe = (d) => (d.kind === 'image'
    ? `Image · ${d.width}×${d.height} · ${PT.fmtSize(d.size)}`
    : `${PT.plural(d.numPages, 'page')} · ${PT.fmtSize(d.size)}${d.wasEncrypted ? ' · unlocked' : ''}`);

  PT.fileSummary = function (d, extra = '') {
    const el = h(`<div class="fsum">
      <div class="thumb"><img data-doc="${d.id}" data-page="0" data-size="120" alt=""></div>
      <div class="info"><div class="name">${esc(d.name)}</div><div class="sub">${esc(PT.describe(d))}</div>${extra}</div>
    </div>`);
    PT.registerDoc(d);
    PT.observeThumbs(el);
    return el;
  };

  // ───────────────────────── file grid (merge, images → PDF, batch tools) ─────────────────────────
  PT.fileGrid = function (S, el, { ranges = false, addLabel = 'Add files', decorate } = {}) {
    function render() {
      el.innerHTML = '';
      const grid = h('<div class="files"></div>');
      S.items.forEach((d, i) => {
        PT.registerDoc(d);
        const card = h(`<div class="fcard sortable" data-i="${i}">
          <span class="num">${i + 1}</span>
          <button class="chip-x x" title="Remove" aria-label="Remove ${esc(d.name)}">${icon('x')}</button>
          <div class="thumb"><img data-doc="${d.id}" data-page="0" data-size="260" alt=""></div>
          <div class="name" title="${esc(d.name)}">${esc(d.name)}</div>
          <div class="sub">${esc(PT.describe(d))}</div>
          ${ranges && d.kind === 'pdf' && d.numPages > 1 ? `<input class="input range" placeholder="All pages" value="${esc(d.range || '')}" aria-label="Pages to include from ${esc(d.name)}" title="Pages to include, e.g. 1-3, 5">` : ''}
          <span class="grip" aria-hidden="true">${icon('grip')}</span>
        </div>`);
        if (decorate) decorate(card, d, i);
        const img = $('img', card);
        if (d.kind === 'image' && d.rot) PT.fitRotated(img, d.rot, $('.thumb', card));
        $('.x', card).addEventListener('click', () => { S.removeItem(d); });
        const r = $('.range', card);
        if (r) {
          r.addEventListener('input', () => { d.range = r.value; S.changed(); });
          r.addEventListener('change', () => {
            const { error } = PT.parseRanges(r.value, d.numPages);
            r.style.borderColor = error && r.value.trim() ? 'var(--accent)' : '';
            if (error && r.value.trim()) PT.toast(`${d.name}: ${error}`, 'error');
          });
        }
        grid.appendChild(card);
      });
      const add = h(`<button class="fcard add" type="button">${icon('plus')}<span>${esc(addLabel)}</span></button>`);
      add.addEventListener('click', () => S.pickFiles());
      grid.appendChild(add);
      el.appendChild(grid);
      PT.observeThumbs(grid);
      PT.sortable(grid, {
        item: '.fcard.sortable',
        onMove(from, to) { PT.moveItem(S.items, from, to); render(); S.changed(); },
      });
    }
    render();
    return { render };
  };

  // ───────────────────────── page grid ─────────────────────────
  // pages: [{ key, doc, idx, rot, sel, del, blank:{w,h} }]
  PT.makePages = (docs) => docs.flatMap((d) => Array.from({ length: d.numPages }, (_, i) => ({ key: PT.uid(), doc: d, idx: i, rot: 0, sel: false, del: false })));

  PT.pageGrid = function (S, el, cfg) {
    // cfg: { pages: () => array, mode: 'select'|'delete'|'rotate'|'organize'|'view', groups, small, badge(p,i), gapAfter(p,i), onChange }
    let lastClicked = -1;
    const grid = h(`<div class="pages${cfg.small ? ' small' : ''}"></div>`);
    el.innerHTML = '';
    el.appendChild(grid);

    function figHtml(p, i) {
      const b = cfg.badge && cfg.badge(p, i);
      const tools = cfg.mode === 'organize'
        ? `<div class="tools">
             <button data-act="rotl" title="Rotate left" aria-label="Rotate page left">${icon('rotateL')}</button>
             <button data-act="rotr" title="Rotate right" aria-label="Rotate page right">${icon('rotate')}</button>
             <button data-act="dup" title="Duplicate" aria-label="Duplicate page">${icon('duplicate')}</button>
             <button data-act="del" title="Delete" aria-label="Delete page">${icon('trash')}</button>
           </div>` : '';
      const label = cfg.label ? cfg.label(p, i) : (p.blank ? 'Blank' : `${p.idx + 1}`);
      const media = p.blank
        ? `<div class="blank" style="width:${p.blank.w > p.blank.h ? 84 : Math.round(84 * p.blank.w / p.blank.h)}%;aspect-ratio:${p.blank.w}/${p.blank.h}"></div>`
        : `<img data-doc="${p.doc.id}" data-page="${p.idx}" data-size="220" alt="Page ${p.idx + 1}">`;
      const rotBadge = p.rot % 360 && cfg.mode !== 'rotate' ? `<span class="rot">${((p.rot % 360) + 360) % 360}°</span>` : '';
      return `<figure class="pg ${cfg.mode !== 'view' ? 'clickable' : ''} ${cfg.mode === 'organize' ? 'sortable' : ''} ${p.sel ? 'sel' : ''} ${p.del ? 'del' : ''} ${cfg.gapAfter && cfg.gapAfter(p, i) ? 'gap-after' : ''}" data-i="${i}" tabindex="0" role="button" aria-pressed="${!!(p.sel || p.del)}">
          <div class="box">${media}${(cfg.mode === 'select' || cfg.mode === 'organize') ? `<span class="tick">${icon('check')}</span>` : ''}${b ? `<span class="badge" style="background:${b.color}">${esc(b.text)}</span>` : rotBadge}</div>
          ${tools}
          <figcaption class="lbl">${esc(label)}</figcaption>
          ${cfg.mode === 'organize' ? `<span class="grip" aria-hidden="true">${icon('grip')}</span>` : ''}
        </figure>`;
    }

    function fit(fig, p) {
      const img = $('img', fig);
      if (img) PT.fitRotated(img, p.rot, $('.box', fig));
    }

    function render() {
      const pages = cfg.pages();
      let html = '';
      let lastDoc = null;
      pages.forEach((p, i) => {
        if (cfg.groups && p.doc !== lastDoc) {
          lastDoc = p.doc;
          html += `<div class="group-head">${icon('blank', 'width="16" height="16"')} ${esc(p.doc.name)} <span class="muted">· ${PT.plural(p.doc.numPages, 'page')}</span></div>`;
        }
        html += figHtml(p, i);
      });
      grid.innerHTML = html;
      pages.forEach((p) => p.doc && PT.registerDoc(p.doc));
      $$('figure.pg', grid).forEach((fig) => fit(fig, pages[+fig.dataset.i]));
      PT.observeThumbs(grid);
    }

    function updateOne(i) {
      const pages = cfg.pages();
      const old = $(`figure.pg[data-i="${i}"]`, grid);
      if (!old) return render();
      const fig = h(figHtml(pages[i], i));
      old.replaceWith(fig);
      fit(fig, pages[i]);
      PT.observeThumbs(fig);
      // keep cached image instantly
    }

    function activate(i, e) {
      const pages = cfg.pages();
      const p = pages[i];
      if (!p) return;
      switch (cfg.mode) {
        case 'select':
        case 'organize':
          if (e && e.shiftKey && lastClicked >= 0) {
            const [a, b] = [Math.min(lastClicked, i), Math.max(lastClicked, i)];
            const v = !p.sel;
            for (let k = a; k <= b; k++) pages[k].sel = v;
            render();
          } else { p.sel = !p.sel; updateOne(i); }
          break;
        case 'delete': p.del = !p.del; updateOne(i); break;
        case 'rotate': p.rot = (p.rot + 90) % 360; updateOne(i); break;
        default: return;
      }
      lastClicked = i;
      if (cfg.onChange) cfg.onChange();
    }

    grid.addEventListener('click', (e) => {
      const fig = e.target.closest('figure.pg');
      if (!fig) return;
      const i = +fig.dataset.i;
      const act = e.target.closest('[data-act]');
      if (act) {
        const pages = cfg.pages();
        const p = pages[i];
        if (act.dataset.act === 'rotl') p.rot = (p.rot + 270) % 360;
        if (act.dataset.act === 'rotr') p.rot = (p.rot + 90) % 360;
        if (cfg.beforeChange) cfg.beforeChange();
        if (act.dataset.act === 'dup') { pages.splice(i + 1, 0, Object.assign({}, p, { key: PT.uid(), sel: false })); render(); }
        else if (act.dataset.act === 'del') { pages.splice(i, 1); render(); }
        else updateOne(i);
        if (cfg.onChange) cfg.onChange();
        return;
      }
      activate(i, e);
    });
    grid.addEventListener('keydown', (e) => {
      const fig = e.target.closest('figure.pg');
      if (!fig) return;
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activate(+fig.dataset.i, e); }
      if (cfg.mode === 'organize' && e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        e.preventDefault();
        const i = +fig.dataset.i, pages = cfg.pages();
        const j = i + (e.key === 'ArrowLeft' ? -1 : 1);
        if (j < 0 || j >= pages.length) return;
        if (cfg.beforeChange) cfg.beforeChange();
        PT.moveItem(pages, i, j);
        render();
        const f = $(`figure.pg[data-i="${j}"]`, grid);
        if (f) f.focus();
        if (cfg.onChange) cfg.onChange();
      }
    });
    if (cfg.mode === 'organize') {
      PT.sortable(grid, {
        item: 'figure.pg',
        onMove(from, to) {
          if (cfg.beforeChange) cfg.beforeChange();
          PT.moveItem(cfg.pages(), from, to); render(); if (cfg.onChange) cfg.onChange();
        },
      });
    }
    window.addEventListener('resize', PT.debounce(() => $$('figure.pg img', grid).forEach((img) => img._fit && img._fit()), 150));
    render();
    return { render, updateOne };
  };

  // ───────────────────────── live preview (watermark, page numbers) ─────────────────────────
  PT.livePreview = function (S, el, { doc, apply }) {
    let page = 0, token = 0, src = null, task = null;
    el.innerHTML = `<div class="preview"><div class="busy"><div class="spinner sm"></div></div><canvas></canvas></div>
      <div class="vnav" style="border:0;background:transparent">
        <button class="btn sm icon" data-nav="-1" aria-label="Previous page">${icon('left')}</button>
        <span>Preview · page <b class="pn">1</b> of ${doc.numPages}</span>
        <button class="btn sm icon" data-nav="1" aria-label="Next page">${icon('right')}</button>
      </div>`;
    const canvas = $('canvas', el), busy = $('.busy', el);
    $$('[data-nav]', el).forEach((b) => b.addEventListener('click', () => {
      page = clamp(page + +b.dataset.nav, 0, doc.numPages - 1);
      $('.pn', el).textContent = page + 1;
      run();
    }));
    async function run() {
      const my = ++token;
      busy.hidden = false;
      try {
        await PT.need('pdflib', 'pdfjs');
        if (!src) src = await doc.lib();
        const { PDFDocument } = window.PDFLib;
        const tmp = await PDFDocument.create();
        const [pg] = await tmp.copyPages(src, [page]);
        tmp.addPage(pg);
        await apply(tmp, [{ page: pg, index: page }], doc.numPages);
        const bytes = await tmp.save();
        if (my !== token) return;
        if (task) task.destroy();
        task = window.pdfjsLib.getDocument({ data: bytes, isEvalSupported: false });
        const pdf = await task.promise;
        const p = await pdf.getPage(1);
        const base = p.getViewport({ scale: 1 });
        const cssW = Math.min(el.clientWidth - 40, 760, 900 * base.width / base.height);
        const dpr = Math.min(2, devicePixelRatio || 1);
        const vp = p.getViewport({ scale: (cssW * dpr) / base.width });
        const off = document.createElement('canvas');
        off.width = Math.round(vp.width); off.height = Math.round(vp.height);
        const ctx = off.getContext('2d');
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, off.width, off.height);
        await p.render({ canvasContext: ctx, viewport: vp }).promise;
        if (my !== token) return;
        canvas.width = off.width; canvas.height = off.height;
        canvas.style.width = cssW + 'px';
        canvas.getContext('2d').drawImage(off, 0, 0);
      } catch (e) {
        if (my === token) { console.error(e); PT.toast(e.message || 'Preview failed', 'error'); }
      } finally {
        if (my === token) busy.hidden = true;
      }
    }
    const update = PT.debounce(run, 220);
    run();
    return { update, get page() { return page; } };
  };

  // ───────────────────────── signature dialog ─────────────────────────
  const SIG_FONTS = ['Caveat', 'Dancing Script', 'Great Vibes', 'Homemade Apple'];

  function trimCanvas(c) {
    const ctx = c.getContext('2d');
    const { width: w, height: hh } = c;
    const d = ctx.getImageData(0, 0, w, hh).data;
    let x0 = w, y0 = hh, x1 = -1, y1 = -1;
    for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) {
      if (d[(y * w + x) * 4 + 3] > 10) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    if (x1 < 0) return null;
    const pad = 4;
    x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(hh - 1, y1 + pad);
    const out = document.createElement('canvas');
    out.width = x1 - x0 + 1; out.height = y1 - y0 + 1;
    out.getContext('2d').drawImage(c, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
    return out;
  }
  PT.trimCanvas = trimCanvas;

  PT.signatureDialog = function ({ title = 'Create signature', initials = false } = {}) {
    const saved = PT.store.get('sigs', []);
    let tab = 'draw', color = '#111111', typed = '', font = SIG_FONTS[0], uploaded = null;
    const body = h(`<div>
      ${saved.length ? `<div class="field"><span class="label">Saved signatures — click to use</span><div class="saved-sigs">${saved.map((s, i) => `<div class="s" data-i="${i}" role="button" tabindex="0"><img src="${s}" alt="Saved signature ${i + 1}"><button type="button" class="chip-x" data-del="${i}" aria-label="Delete saved signature">${icon('x')}</button></div>`).join('')}</div></div>` : ''}
      <div class="seg" style="margin-bottom:12px"><button type="button" data-tab="draw" class="on">Draw</button><button type="button" data-tab="type">Type</button><button type="button" data-tab="upload">Upload</button></div>
      <div data-pane="draw">
        <canvas class="sigpad" aria-label="Signature pad"></canvas>
        <div class="row" style="margin-top:10px">
          <div class="seg none" data-colors style="flex:none">
            <button type="button" class="on" data-c="#111111" style="color:#111">● Black</button>
            <button type="button" data-c="#1d3fbb" style="color:#1d3fbb">● Blue</button>
            <button type="button" data-c="#b91c1c" style="color:#b91c1c">● Red</button>
          </div>
          <span></span>
          <button type="button" class="btn sm none" data-clear>Clear</button>
        </div>
      </div>
      <div data-pane="type" hidden>
        <input class="input" data-typed placeholder="${initials ? 'Your initials' : 'Your name'}" aria-label="Type your ${initials ? 'initials' : 'name'}" style="margin-bottom:10px">
        <div class="sigtype">${SIG_FONTS.map((f, i) => `<button type="button" data-font="${f}" class="${i ? '' : 'on'}" style="font-family:'${f}',cursive">${initials ? 'AB' : 'Your Name'}</button>`).join('')}</div>
      </div>
      <div data-pane="upload" hidden>
        <p class="hint" style="margin:0 0 10px">Upload a photo or scan of your signature. A white background is made transparent automatically.</p>
        <input type="file" accept="image/*" data-up class="input">
        <div data-upprev style="margin-top:10px;text-align:center"></div>
      </div>
      <label class="check" style="margin-top:14px"><input type="checkbox" data-save checked> Remember this signature on this device</label>
    </div>`);

    // draw pad
    const pad = $('.sigpad', body);
    let strokes = [], cur = null;
    function sizePad() {
      const r = pad.getBoundingClientRect();
      const dpr = Math.min(3, devicePixelRatio || 1);
      pad.width = Math.max(1, Math.round(r.width * dpr)); pad.height = Math.max(1, Math.round(r.height * dpr));
      redraw();
    }
    function redraw() {
      const ctx = pad.getContext('2d');
      const r = pad.width / (pad.clientWidth || 1);
      ctx.clearRect(0, 0, pad.width, pad.height);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      strokes.forEach((s) => {
        ctx.strokeStyle = s.c; ctx.lineWidth = 2.6 * r;
        ctx.beginPath();
        const pts = s.p;
        ctx.moveTo(pts[0][0] * r, pts[0][1] * r);
        if (pts.length === 1) ctx.lineTo(pts[0][0] * r + 0.1, pts[0][1] * r);
        for (let i = 1; i < pts.length - 1; i++) {
          const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2;
          ctx.quadraticCurveTo(pts[i][0] * r, pts[i][1] * r, mx * r, my * r);
        }
        if (pts.length > 1) ctx.lineTo(pts[pts.length - 1][0] * r, pts[pts.length - 1][1] * r);
        ctx.stroke();
      });
    }
    const pos = (e) => { const r = pad.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    pad.addEventListener('pointerdown', (e) => { pad.setPointerCapture(e.pointerId); cur = { c: color, p: [pos(e)] }; strokes.push(cur); redraw(); });
    pad.addEventListener('pointermove', (e) => { if (!cur) return; const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e]; evs.forEach((ev) => cur.p.push(pos(ev))); redraw(); });
    const end = () => { cur = null; };
    pad.addEventListener('pointerup', end); pad.addEventListener('pointercancel', end);
    $('[data-clear]', body).addEventListener('click', () => { strokes = []; redraw(); });
    $$('[data-colors] button', body).forEach((b) => b.addEventListener('click', () => {
      color = b.dataset.c;
      $$('[data-colors] button', body).forEach((x) => x.classList.toggle('on', x === b));
      strokes.forEach((s) => { s.c = color; }); redraw();
      $$('.sigtype button', body).forEach((x) => { x.style.color = color; });
    }));

    // tabs
    $$('[data-tab]', body).forEach((b) => b.addEventListener('click', () => {
      tab = b.dataset.tab;
      $$('[data-tab]', body).forEach((x) => x.classList.toggle('on', x === b));
      $$('[data-pane]', body).forEach((p) => { p.hidden = p.dataset.pane !== tab; });
      if (tab === 'draw') sizePad();
      if (tab === 'type') $('[data-typed]', body).focus();
    }));
    // typed
    const typedIn = $('[data-typed]', body);
    typedIn.addEventListener('input', () => { typed = typedIn.value; $$('.sigtype button', body).forEach((b) => { b.textContent = typed || (initials ? 'AB' : 'Your Name'); }); });
    $$('.sigtype button', body).forEach((b) => b.addEventListener('click', () => { font = b.dataset.font; $$('.sigtype button', body).forEach((x) => x.classList.toggle('on', x === b)); }));
    // upload
    $('[data-up]', body).addEventListener('change', async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try {
        const im = await PT.openImage(f);
        const s = Math.min(1, 1400 / Math.max(im.width, im.height));
        const c = document.createElement('canvas');
        c.width = Math.round(im.width * s); c.height = Math.round(im.height * s);
        const ctx = c.getContext('2d');
        ctx.drawImage(im.bmp, 0, 0, c.width, c.height);
        const id = ctx.getImageData(0, 0, c.width, c.height);
        const d = id.data;
        for (let i = 0; i < d.length; i += 4) {
          const l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          if (l > 215) d[i + 3] = 0; else if (l > 160) d[i + 3] = Math.round(d[i + 3] * (215 - l) / 55);
        }
        ctx.putImageData(id, 0, 0);
        uploaded = trimCanvas(c);
        const prev = $('[data-upprev]', body);
        prev.innerHTML = '';
        if (uploaded) { const img = new Image(); img.src = uploaded.toDataURL(); img.style.maxWidth = '100%'; img.style.maxHeight = '140px'; prev.appendChild(img); }
      } catch (err) { PT.toast(err.message, 'error'); }
    });

    async function build() {
      let c = null;
      if (tab === 'draw') {
        if (!strokes.length) return null;
        c = trimCanvas(pad);
      } else if (tab === 'type') {
        if (!typed.trim()) return null;
        try { await document.fonts.load(`80px "${font}"`); } catch (e) { /* offline: fall back to cursive */ }
        const t = document.createElement('canvas');
        const ctx = t.getContext('2d');
        const f = `80px "${font}", cursive`;
        ctx.font = f;
        const w = ctx.measureText(typed).width;
        t.width = Math.ceil(w + 60); t.height = 180;
        ctx.font = f; ctx.fillStyle = color; ctx.textBaseline = 'middle';
        ctx.fillText(typed, 30, 95);
        c = trimCanvas(t);
      } else {
        c = uploaded;
      }
      if (!c) return null;
      return { dataUrl: c.toDataURL('image/png'), w: c.width, h: c.height };
    }

    let picked = null;
    return PT.dialog({
      title,
      body,
      wide: true,
      onOpen(dlg) {
        sizePad();
        $$('.saved-sigs .s', dlg).forEach((s) => s.addEventListener('click', async (e) => {
          const del = e.target.closest('[data-del]');
          const list = PT.store.get('sigs', []);
          if (del) {
            e.stopPropagation();
            list.splice(+del.dataset.del, 1);
            PT.store.set('sigs', list);
            s.remove();
            return;
          }
          const url = list[+s.dataset.i];
          const img = new Image();
          img.src = url;
          await img.decode().catch(() => {});
          picked = { dataUrl: url, w: img.naturalWidth || 300, h: img.naturalHeight || 100 };
          dlg.close();
        }));
      },
      buttons: [
        { label: 'Cancel', value: null },
        { label: 'Use signature', primary: true, value: () => 'build' },
      ],
    }).then(async (v) => {
      if (picked) return picked;
      if (v !== 'build') return null;
      const sig = await build();
      if (!sig) { PT.toast(tab === 'type' ? 'Type your name first.' : tab === 'upload' ? 'Choose an image first.' : 'Draw your signature first.', 'error'); return PT.signatureDialog({ title, initials }); }
      if ($('[data-save]', body).checked) {
        const list = PT.store.get('sigs', []).filter((u) => u !== sig.dataUrl);
        list.unshift(sig.dataUrl);
        PT.store.set('sigs', list.slice(0, 4));
      }
      return sig;
    });
  };
})();
