// Small interface helpers shared by every screen.
export const $ = id => document.getElementById(id);
export const icon = name => `<svg class="ico" aria-hidden="true"><use href="#i-${name}"/></svg>`;
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
export const plural = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
export const fileSize = b => b < 1e6 ? Math.max(1, Math.round(b / 1e3)) + ' KB' : (b / 1e6).toFixed(1) + ' MB';

let toastTimer = 0;
export function toast(text, action, fn, ms) {
  const t = $('toast'), b = t.lastElementChild; hideToast();
  t.firstElementChild.textContent = text; b.hidden = !action; b.textContent = action || '';
  b.onclick = () => { hideToast(); fn && fn(); };
  if (t.showPopover) t.showPopover(); else t.classList.add('show');               // popover: sits above open dialogs
  toastTimer = setTimeout(hideToast, ms || 4500);
}
export function hideToast() { const t = $('toast'); clearTimeout(toastTimer); if (t.hidePopover) { if (t.matches(':popover-open')) t.hidePopover(); } else t.classList.remove('show'); }

let depth = 0;
export async function busy(label, fn) {
  depth++; $('busyLbl').textContent = label; $('busy').hidden = false;
  try { return await fn(t => { $('busyLbl').textContent = t; }); } finally { if (!--depth) $('busy').hidden = true; }
}

// Bottom sheet with a list of choices. items: {id, icon, label, note, danger}. Resolves with the chosen id, or null.
export function menu(title, items, cancel = 'Cancel') {
  const d = $('menu'), box = $('menuItems'); if (d.open) d.close();
  $('menuTitle').textContent = title; box.textContent = '';
  return new Promise(ok => {
    let picked = null; const done = id => { picked = id; d.close(); };
    for (const it of items) {
      const b = el('button', it.danger ? 'del' : ''); b.type = 'button'; b.innerHTML = it.icon ? icon(it.icon) : '';
      const s = el('span', '', it.label); if (it.note) s.append(el('span', '', it.note)); b.append(s); b.onclick = () => done(it.id); box.append(b);
    }
    const c = el('button', 'cancel', cancel); c.type = 'button'; c.onclick = () => done(null); box.append(c);
    d.onclick = e => { if (e.target === d) done(null); };
    d.onclose = () => ok(picked);
    d.showModal();
  });
}
export const confirmDanger = async (title, label) => (await menu(title, [{ id: 'yes', icon: 'trash', label, danger: true }])) === 'yes';
