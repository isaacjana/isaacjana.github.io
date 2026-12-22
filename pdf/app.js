/* PDF Tools — app shell: routing, home, tool workspace, progress and results */
(function () {
  'use strict';
  const PT = window.PT;
  const { $, $$, esc, h, icon } = PT;
  const app = $('#app');
  let S = null; // current tool session
  let pending = []; // files carried to the next tool (from home drop or a previous result)
  let homeState = { cat: 'all', q: '' };

  const ACCEPT = { pdf: '.pdf,application/pdf', image: 'image/*', both: '.pdf,application/pdf,image/*' };
  const ACCEPT_LABEL = { pdf: 'PDF files', image: 'JPG, PNG, WebP, HEIC and other images', both: 'PDFs and images' };
  const accepts = (tool, f) => (tool.accept === 'pdf' ? PT.isPdf(f) : tool.accept === 'image' ? PT.isImage(f) : PT.isPdf(f) || PT.isImage(f));
  const toolById = (id) => PT.TOOLS.find((t) => t.id === id);
  const tico = (t, extra = '') => `<div class="tico c-${t.cat}" ${extra}>${icon(t.icon)}</div>`;

  // ───────────────────────── theme ─────────────────────────
  PT.applyTheme(PT.store.get('theme', 'auto'));
  const themeBtn = $('#theme-btn');
  const setThemeIcon = () => { themeBtn.innerHTML = icon(document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon'); };
  setThemeIcon();
  themeBtn.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    PT.store.set('theme', next); PT.applyTheme(next); setThemeIcon();
  });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (PT.store.get('theme', 'auto') === 'auto') { PT.applyTheme('auto'); setThemeIcon(); } });

  // ───────────────────────── hidden file input ─────────────────────────
  const fileInput = h('<input type="file" multiple hidden>');
  document.body.appendChild(fileInput);
  let fileCb = null;
  fileInput.addEventListener('change', () => { const f = Array.from(fileInput.files); fileInput.value = ''; if (fileCb && f.length) fileCb(f); });
  function pick({ accept, multiple = true, capture = false }, cb) {
    fileInput.accept = accept;
    fileInput.multiple = multiple;
    if (capture) fileInput.setAttribute('capture', 'environment'); else fileInput.removeAttribute('capture');
    fileCb = cb;
    fileInput.click();
  }

  // ───────────────────────── home ─────────────────────────
  function renderHome() {
    document.title = 'PDF Tools — edit, merge, sign & convert PDFs privately';
    const recent = PT.store.get('recent', []).map(toolById).filter(Boolean).slice(0, 4);
    app.innerHTML = `<div class="wrap">
      <section class="hero">
        <h1>Every PDF tool you need, <span>right in your browser</span></h1>
        <p>Merge, split, edit, sign, compress, convert and protect PDFs. Files are processed on your device and never uploaded.</p>
        <div class="home-drop" tabindex="0" role="button" aria-label="Choose files">
          <div class="ic">${icon('upload')}</div>
          <div><b>Drop PDFs or images here</b><span>…then pick what to do with them</span></div>
          <button class="btn primary" type="button">Choose files</button>
        </div>
        <div data-pending></div>
      </section>
      <div class="toolbar-home">
        <div class="search">${icon('search')}<input class="input" type="search" placeholder="Find a tool… (merge, sign, compress)" aria-label="Search tools" value="${esc(homeState.q)}"><kbd>/</kbd></div>
        <div class="cats" role="tablist">${PT.CATS.map(([v, l]) => `<button type="button" role="tab" data-cat="${v}" class="${homeState.cat === v ? 'on' : ''}" aria-selected="${homeState.cat === v}">${l}</button>`).join('')}</div>
      </div>
      <div data-recent></div>
      <div class="grid" data-grid></div>
      <div class="features">
        <div class="feature">${icon('shield', 'width="22" height="22" style="color:var(--ok)"')}<b>Private by design</b><p>Your files are opened and edited inside this tab. Nothing is sent to a server.</p></div>
        <div class="feature">${icon('zap', 'width="22" height="22" style="color:var(--accent)"')}<b>Fast, no waiting</b><p>No uploads or queues. Large files are processed at the speed of your device.</p></div>
        <div class="feature">${icon('wifiOff', 'width="22" height="22" style="color:var(--info)"')}<b>Works offline</b><p>After your first visit the tools keep working without a connection. Install it as an app.</p></div>
        <div class="feature">${icon('merge', 'width="22" height="22" style="color:#9333ea"')}<b>Chain tools together</b><p>Merge, then compress, then protect — each result flows straight into the next tool.</p></div>
      </div>
    </div>`;
    const drop = $('.home-drop', app);
    const choose = () => pick({ accept: ACCEPT.both }, setPending);
    drop.addEventListener('click', choose);
    drop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(); } });
    const search = $('.search input', app);
    search.addEventListener('input', () => { homeState.q = search.value; renderGrid(); });
    search.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { const first = $('[data-grid] .card', app); if (first) first.click(); }
      if (e.key === 'Escape') { search.value = ''; homeState.q = ''; renderGrid(); }
    });
    $$('[data-cat]', app).forEach((b) => b.addEventListener('click', () => {
      homeState.cat = b.dataset.cat;
      $$('[data-cat]', app).forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-selected', x === b); });
      renderGrid();
    }));
    $('[data-recent]', app).innerHTML = recent.length ? `<div class="section-title">Recently used</div><div class="grid">${recent.map(card).join('')}</div><div class="section-title">All tools</div>` : '';
    renderPending();
    renderGrid();
  }
  function card(t) {
    return `<a class="card" href="#/${t.id}" data-tool="${t.id}">${tico(t)}<span class="t">${esc(t.title)}</span><span class="d">${esc(t.desc)}</span></a>`;
  }
  function suits(t) {
    if (!pending.length) return true;
    return pending.every((f) => accepts(t, f)) && (t.multiple || pending.length === 1 || t.id === 'merge');
  }
  function renderGrid() {
    const grid = $('[data-grid]', app);
    if (!grid) return;
    const q = homeState.q.trim().toLowerCase();
    const recentBox = $('[data-recent]', app);
    if (recentBox) recentBox.hidden = !!q || homeState.cat !== 'all' || pending.length > 0;
    let list = PT.TOOLS.filter((t) => (homeState.cat === 'all' || t.cat === homeState.cat) && (!q || `${t.title} ${t.desc} ${t.keywords} ${t.cat}`.toLowerCase().includes(q)));
    if (pending.length) list = list.filter(suits);
    grid.innerHTML = list.length ? list.map(card).join('') : `<p class="empty">No tools match “${esc(homeState.q)}”.</p>`;
  }
  function renderPending() {
    const box = $('[data-pending]', app);
    if (!box) return;
    if (!pending.length) { box.innerHTML = ''; return; }
    box.innerHTML = `<div class="pending-bar">${icon('blank', 'width="26" height="26" style="color:var(--accent);flex:none"')}
      <div class="files"><b>${esc(pending.length === 1 ? pending[0].name : PT.plural(pending.length, 'file'))}</b><span class="muted small">Ready — choose a tool below</span></div>
      <button class="btn sm ghost" data-clear>${icon('x')} Clear</button></div>`;
    $('[data-clear]', box).addEventListener('click', () => { pending = []; renderPending(); renderGrid(); });
  }
  function setPending(files) {
    pending = files.filter((f) => PT.isPdf(f) || PT.isImage(f));
    if (pending.length < files.length) PT.toast('Some files were skipped — only PDFs and images are supported.', 'error');
    renderPending(); renderGrid();
    const g = $('[data-grid]', app);
    if (g && pending.length) g.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // ───────────────────────── tool session ─────────────────────────
  function closeSession() {
    if (!S) return;
    S.closed = true;
    S.items.forEach((d) => { if (d.destroy) d.destroy(); if (d.kind === 'pdf') PT.forgetThumbs(d); if (d.bmp && d.bmp.close) d.bmp.close(); });
    S = null;
  }

  function openTool(tool) {
    document.title = `${tool.title} — PDF Tools`;
    const session = {
      tool, items: [], opt: JSON.parse(JSON.stringify(tool.opts || {})), state: {}, busy: false,
    };
    S = session;
    app.innerHTML = `<div class="wrap">
      <div class="tool-head"><a href="#/" class="btn ghost icon" aria-label="All tools" title="All tools">${icon('back')}</a>${tico(tool)}
        <div><h1>${esc(tool.title)}</h1><p>${esc(tool.desc)}</p></div></div>
      <div data-stage></div></div>`;
    const stage = $('[data-stage]', app);

    session.pickFiles = () => pick({ accept: ACCEPT[tool.accept], multiple: tool.multiple || tool.id === 'organize' }, (f) => session.addFiles(f));
    session.addFiles = (files) => addFiles(session, files);
    session.removeItem = (d) => {
      session.items = session.items.filter((x) => x !== d);
      if (d.destroy) d.destroy();
      if (!session.items.length) { session.state = {}; showDrop(session); } else rerender(session);
    };
    session.changed = () => {
      if (session.closed || !session.layout) return;
      if (tool.onChange) tool.onChange(session);
      const st = (tool.status && tool.status(session)) || { ok: true };
      $('[data-run]', session.layout).disabled = !st.ok || session.busy;
      $('[data-meta]', session.layout).textContent = st.meta || '';
    };
    session.bind = (root) => bind(session, root || session.panel);
    session.rerender = () => rerender(session);
    session.stage = stage;

    if (pending.length) {
      const files = pending.filter((f) => accepts(tool, f));
      pending = [];
      if (files.length) { addFiles(session, files); return; }
    }
    showDrop(session);
  }

  function showDrop(s) {
    const t = s.tool;
    s.layout = null;
    s.stage.innerHTML = `<div class="drop" tabindex="0" role="button" aria-label="Choose files">
      <div><div class="ic">${icon(t.camera ? 'camera' : 'upload')}</div>
        <h2>${t.camera ? 'Scan or add photos of your pages' : `Drop ${t.multiple ? (t.accept === 'image' ? 'images' : 'files') : (t.accept === 'image' ? 'an image' : 'a PDF')} here`}</h2>
        <p>${ACCEPT_LABEL[t.accept]}${t.min > 1 ? ` · at least ${t.min}` : ''} · stays on your device</p>
        <div class="row">${t.camera ? `<button class="btn primary big" data-cam type="button">${icon('camera')} Take photo</button><button class="btn big" data-pick type="button">${icon('image')} Choose images</button>` : `<button class="btn primary big" data-pick type="button">${icon('upload')} Choose ${t.multiple ? 'files' : 'file'}</button>`}</div>
      </div></div>`;
    const drop = $('.drop', s.stage);
    drop.addEventListener('click', (e) => {
      if (e.target.closest('[data-cam]')) { pick({ accept: 'image/*', multiple: false, capture: true }, (f) => s.addFiles(f)); return; }
      s.pickFiles();
    });
    drop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); s.pickFiles(); } });
  }

  async function addFiles(s, files) {
    const t = s.tool;
    let ok = files.filter((f) => accepts(t, f));
    if (ok.length < files.length) PT.toast(`Skipped ${PT.plural(files.length - ok.length, 'file')} — ${t.title} takes ${ACCEPT_LABEL[t.accept]}.`, 'error');
    if (!ok.length) return;
    const multi = t.multiple || t.id === 'organize';
    if (!multi && ok.length > 1) { PT.toast('This tool works on one file at a time — using the first.', 'info'); ok = ok.slice(0, 1); }
    if (t.max && s.items.length + ok.length > t.max && multi) {
      ok = ok.slice(0, Math.max(0, t.max - s.items.length));
      if (!ok.length) { PT.toast(`${t.title} works on ${t.max} files.`, 'error'); return; }
    }
    const firstLoad = !s.items.length || !multi;
    if (firstLoad) s.stage.innerHTML = '<div class="progress"><div class="spinner"></div><h2>Opening…</h2><p></p></div>';
    const opened = [];
    for (const f of ok) {
      if (firstLoad) { const p = $('.progress p', s.stage); if (p) p.textContent = f.name; }
      try {
        const d = PT.isPdf(f) ? await PT.openPdf(f) : await PT.openImage(f);
        if (d) { PT.registerDoc(d); opened.push(d); }
      } catch (e) {
        console.error(e);
        PT.toast(e.message || `Couldn’t open ${f.name}.`, 'error');
      }
      if (s.closed) { opened.forEach((d) => d.destroy && d.destroy()); return; }
    }
    if (!multi && opened.length) {
      s.items.forEach((d) => d.destroy && d.destroy());
      s.items = []; s.state = {};
    }
    s.items.push(...opened);
    if (!s.items.length) { showDrop(s); return; }
    const broken = opened.find((d) => d.libBroken);
    if (broken && t.id !== 'repair' && t.id !== 'pdf2img' && t.id !== 'pdf2text' && t.id !== 'compare') PT.toast(`“${broken.name}” is damaged. If something fails, run Repair PDF first.`, 'info', 7000);
    await rerender(s);
  }

  function ensureLayout(s) {
    if (s.layout && s.layout.isConnected) return;
    s.stage.innerHTML = `<div class="tool-layout">
      <div class="work"></div>
      <aside class="panel" aria-label="Options"><div class="panel-body"></div>
        <div class="panel-foot"><div class="meta" data-meta></div><button class="btn primary big block" data-run>${esc(s.tool.action || 'Process')}</button></div></aside></div>`;
    s.layout = $('.tool-layout', s.stage);
    s.work = $('.work', s.layout);
    s.panel = $('.panel-body', s.layout);
    $('[data-run]', s.layout).addEventListener('click', () => run(s));
  }

  async function rerender(s) {
    ensureLayout(s);
    try {
      await s.tool.render(s);
    } catch (e) {
      console.error(e);
      s.work.innerHTML = `<div class="note warn">${esc(e.message || 'Something went wrong opening this file.')}</div>`;
      s.panel.innerHTML = '';
    }
    if (s.closed) return;
    bind(s, s.panel);
    s.changed();
  }

  // Bind [data-opt] inputs and [data-seg] segmented controls to s.opt
  function bind(s, root) {
    if (!root) return;
    $$('[data-seg]', root).forEach((segEl) => {
      const key = segEl.dataset.seg;
      $$('button', segEl).forEach((b) => {
        b.onclick = () => {
          $$('button', segEl).forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', x === b); });
          const raw = b.dataset.v;
          s.opt[key] = typeof s.opt[key] === 'number' ? +raw : raw;
          if (s.tool.onOpt) s.tool.onOpt(s, key);
          s.changed();
        };
      });
    });
    $$('[data-opt]', root).forEach((inp) => {
      if (inp._bound) return;
      inp._bound = true;
      const key = inp.dataset.opt;
      const ev = inp.type === 'checkbox' || inp.tagName === 'SELECT' || inp.type === 'color' ? 'change' : 'input';
      const handler = () => {
        const v = inp.type === 'checkbox' ? inp.checked : (inp.type === 'number' || inp.type === 'range') ? (inp.value === '' ? '' : +inp.value) : inp.value;
        s.opt[key] = v;
        const o = $(`[data-out="${key}"]`, root);
        if (o) o.textContent = v + (o.dataset.suffix || '');
        if (s.tool.onOpt) s.tool.onOpt(s, key);
        s.changed();
      };
      inp.addEventListener(ev, handler);
      if (inp.type === 'color') inp.addEventListener('input', () => { const o = $(`[data-out="${key}"]`, root); if (o) o.textContent = inp.value; });
    });
  }

  // ───────────────────────── run + progress ─────────────────────────
  async function run(s) {
    const t = s.tool;
    const st = (t.status && t.status(s)) || { ok: true };
    if (!st.ok) { if (st.meta) PT.toast(st.meta, 'error'); return; }
    if (s.busy) return;
    s.busy = true;
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    const prog = h(`<div class="progress" role="status" aria-live="polite"><div class="spinner"></div><h2>${esc(t.action || 'Working')}…</h2><p></p><div class="bar"><div></div></div></div>`);
    s.layout.hidden = true;
    s.stage.appendChild(prog);
    const bar = $('.bar > div', prog), msg = $('p', prog);
    const progress = (f, m) => { bar.style.width = Math.round(Math.max(0, Math.min(1, f)) * 100) + '%'; if (m != null) msg.textContent = m; };
    try {
      await PT.need('pdflib', 'pdfjs');
      const res = await t.run(s, progress);
      progress(1);
      if (s.closed) return;
      const recent = PT.store.get('recent', []).filter((x) => x !== t.id);
      recent.unshift(t.id);
      PT.store.set('recent', recent.slice(0, 6));
      prog.remove();
      if (t.inline || !res) {
        s.layout.hidden = false;
        await rerender(s);
      } else {
        showResult(s, res);
      }
    } catch (e) {
      console.error(e);
      prog.remove();
      s.layout.hidden = false;
      let m = (e && e.message) || 'Something went wrong.';
      if (/encrypt/i.test(m)) m = 'This PDF is password-protected. Open it again and enter its password.';
      else if (/Failed to fetch|NetworkError|load/i.test(m) && /engine|script/i.test(m)) m = 'Couldn’t load the PDF engine. Check your connection.';
      PT.toast(m, 'error', 7000);
    } finally {
      s.busy = false;
      if (!s.closed) s.changed();
    }
  }

  // ───────────────────────── results ─────────────────────────
  function showResult(s, res) {
    const t = s.tool;
    const outs = res.outputs || [];
    const total = outs.reduce((a, o) => a + o.blob.size, 0);
    const single = outs.length === 1;
    const view = h(`<div class="result">
      <div class="okic">${icon('check')}</div>
      <h2>${single ? 'Your file is ready' : `${outs.length} files are ready`}</h2>
      <p class="sum">${esc(res.summary || '')}</p>
      <div class="result-preview" data-prev></div>
      <div class="actions">
        <button class="btn primary big" data-dl>${icon('download')} ${single ? `Download <span class="small" style="opacity:.8;font-weight:500">${PT.fmtSize(total)}</span>` : `Download all (ZIP) <span class="small" style="opacity:.8;font-weight:500">${PT.fmtSize(total)}</span>`}</button>
        ${single && /pdf$/i.test(outs[0].name) ? `<button class="btn big" data-open>${icon('eye')} Open</button>` : ''}
        <button class="btn big" data-share hidden>${icon('share')} Share</button>
      </div>
      ${single ? `<p class="small muted" style="margin-top:-6px">${esc(outs[0].name)}</p>` : `<div class="outlist">${outs.map((o, i) => `<div class="o"><span class="n" title="${esc(o.name)}">${esc(o.name)}</span><span class="s">${PT.fmtSize(o.blob.size)}</span><button class="btn sm" data-one="${i}" aria-label="Download ${esc(o.name)}">${icon('download')}</button></div>`).join('')}</div>`}
      ${res.text != null ? `<div style="text-align:left;margin:10px 0 0"><div class="row" style="margin-bottom:8px"><b class="none">Text</b><span></span><button class="btn sm none" data-copy>${icon('copy')} Copy all</button></div><textarea class="input textout" readonly></textarea></div>` : ''}
      <div class="actions" style="margin-top:18px">
        <button class="btn" data-back>${icon('back')} Back to ${esc(t.title)}</button>
        <button class="btn" data-new>${icon('plus')} Start over</button>
        <a class="btn ghost" href="#/">All tools</a>
      </div>
      <div data-next></div>
    </div>`);
    s.layout.hidden = true;
    s.stage.appendChild(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });

    const zipName = res.zipName || `${PT.baseName(s.items[0] ? s.items[0].name : 'files')}.zip`;
    $('[data-dl]', view).addEventListener('click', async () => {
      if (single) { PT.download(outs[0].blob, outs[0].name); return; }
      const b = $('[data-dl]', view);
      b.disabled = true;
      try { PT.download(await PT.zip(outs), zipName); } catch (e) { PT.toast(e.message, 'error'); }
      b.disabled = false;
    });
    $$('[data-one]', view).forEach((b) => b.addEventListener('click', () => { const o = outs[+b.dataset.one]; PT.download(o.blob, o.name); }));
    const openBtn = $('[data-open]', view);
    if (openBtn) openBtn.addEventListener('click', () => {
      const url = URL.createObjectURL(outs[0].blob);
      const w = window.open(url, '_blank', 'noopener');
      if (!w) PT.download(outs[0].blob, outs[0].name);
      setTimeout(() => URL.revokeObjectURL(url), 120000);
    });
    // Web Share (mobile)
    try {
      const files = outs.slice(0, 10).map((o) => new File([o.blob], o.name, { type: o.blob.type }));
      if (navigator.canShare && navigator.canShare({ files })) {
        const sb = $('[data-share]', view);
        sb.hidden = false;
        sb.addEventListener('click', () => navigator.share({ files, title: outs[0].name }).catch(() => {}));
      }
    } catch (e) { /* ignore */ }
    if (res.text != null) {
      const ta = $('textarea', view);
      ta.value = res.text;
      $('[data-copy]', view).addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(res.text); PT.toast('Copied to clipboard.', 'success'); } catch (e) { ta.select(); document.execCommand('copy'); PT.toast('Copied.', 'success'); }
      });
    }
    $('[data-back]', view).addEventListener('click', () => { view.remove(); s.layout.hidden = false; s.changed(); });
    $('[data-new]', view).addEventListener('click', () => {
      s.items.forEach((d) => d.destroy && d.destroy());
      s.items = []; s.state = {}; s.opt = JSON.parse(JSON.stringify(t.opts || {}));
      showDrop(s);
    });

    // previews
    const prev = $('[data-prev]', view);
    (async () => {
      try {
        if (res.images) {
          outs.slice(0, 4).forEach((o) => { const img = new Image(); img.src = URL.createObjectURL(o.blob); img.alt = o.name; prev.appendChild(img); });
          return;
        }
        const pdfOut = outs.find((o) => /pdf$/i.test(o.name));
        if (!pdfOut) return;
        await PT.need('pdfjs');
        const bytes = await PT.blobBytes(pdfOut.blob);
        let pdf;
        try { pdf = await window.pdfjsLib.getDocument({ data: bytes, isEvalSupported: false }).promise; } catch (e) { return; } // encrypted output
        const n = Math.min(single ? 3 : 1, pdf.numPages);
        for (let i = 1; i <= n; i++) {
          const p = await pdf.getPage(i);
          const base = p.getViewport({ scale: 1 });
          const vp = p.getViewport({ scale: 340 / Math.max(base.width, base.height) });
          const c = document.createElement('canvas');
          c.width = vp.width; c.height = vp.height;
          const ctx = c.getContext('2d');
          ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
          await p.render({ canvasContext: ctx, viewport: vp }).promise;
          const img = new Image();
          img.src = c.toDataURL('image/jpeg', 0.85);
          img.alt = `Page ${i}`;
          prev.appendChild(img);
        }
        pdf.destroy();
      } catch (e) { console.warn(e); }
    })();

    // next steps
    const nextIds = (PT.NEXT[t.id] || []).filter((id) => id !== t.id);
    const pdfOuts = outs.filter((o) => /pdf$/i.test(o.name));
    if (nextIds.length && pdfOuts.length === outs.length && pdfOuts.length) {
      const nb = $('[data-next]', view);
      nb.innerHTML = `<div class="next"><h3>Continue with ${single ? 'this file' : 'these files'}</h3><div class="chips">${nextIds.map(toolById).filter((x) => x && (single || x.multiple)).map((x) => `<button data-go="${x.id}">${tico(x)}${esc(x.title)}</button>`).join('')}</div></div>`;
      $$('[data-go]', nb).forEach((b) => b.addEventListener('click', () => {
        pending = outs.map((o) => new File([o.blob], o.name, { type: 'application/pdf' }));
        location.hash = '#/' + b.dataset.go;
      }));
    }
  }

  // ───────────────────────── routing ─────────────────────────
  function route() {
    const id = location.hash.replace(/^#\/?/, '').split('?')[0];
    const tool = toolById(id);
    const carry = pending;
    closeSession();
    pending = carry;
    if (tool) openTool(tool); else renderHome();
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', route);

  // ───────────────────────── global drag & drop ─────────────────────────
  let dragDepth = 0;
  const hasFiles = (e) => e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files');
  window.addEventListener('dragenter', (e) => { if (!hasFiles(e)) return; e.preventDefault(); dragDepth++; document.body.classList.add('dragging-file'); });
  window.addEventListener('dragover', (e) => { if (!hasFiles(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
  window.addEventListener('dragleave', () => { dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) document.body.classList.remove('dragging-file'); });
  window.addEventListener('drop', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepth = 0;
    document.body.classList.remove('dragging-file');
    const files = Array.from(e.dataTransfer.files || []);
    if (!files.length) return;
    if (S && !S.busy) S.addFiles(files);
    else if (!S) setPending(files);
  });

  // paste a PDF/image from the clipboard
  window.addEventListener('paste', (e) => {
    if (e.target.closest && e.target.closest('input, textarea, [contenteditable="true"]')) return;
    const files = Array.from((e.clipboardData && e.clipboardData.files) || []);
    if (!files.length) return;
    if (S && !S.busy) S.addFiles(files); else if (!S) setPending(files);
  });

  // keyboard: "/" focuses search on home
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && !S && !e.target.closest('input, textarea, [contenteditable="true"]')) {
      const s = $('.search input');
      if (s) { e.preventDefault(); s.focus(); }
    }
  });

  window.addEventListener('beforeunload', (e) => {
    if (S && S.state && S.state.V && S.state.V.items && S.state.V.items.length) { e.preventDefault(); e.returnValue = ''; }
  });

  route();
  PT.booted = true;

  // Warm up the PDF engine in the background so tools open instantly.
  const warm = () => PT.need('pdflib', 'pdfjs').catch(() => {});
  if ('requestIdleCallback' in window) requestIdleCallback(warm, { timeout: 3000 }); else setTimeout(warm, 1500);

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
