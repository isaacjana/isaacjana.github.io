// Small helpers shared by the screens.
export const $ = (s, el = document) => el.querySelector(s);
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const plural = (n, one, many = one + 's') => `${n.toLocaleString('en')} ${n === 1 ? one : many}`;

const dayFormat = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
export const dayName = day => dayFormat.format(day * 864e5).replace(',', '');
export const inDays = n => (n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`);
export function minutes(ms) { const m = Math.max(1, Math.round(ms / 60000)); return m < 60 ? plural(m, 'minute') : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`; }

export const LEVELS = [['solid', 'Solid'], ['shaky', 'Shaky'], ['weak', 'Weak'], ['fresh', 'Not started']];
export const STATUS = { solid: 'Strong', shaky: 'Getting there', weak: 'Weak', fresh: 'Not started', empty: 'No cards yet' };
export const mix = s => (s.total ? `<div class="mix" aria-hidden="true">${LEVELS.map(([k]) => (s[k] ? `<i class="${k}" style="flex:${s[k]}"></i>` : '')).join('')}</div>` : '');
export const mixKey = s => `<p class="key">${LEVELS.filter(([k]) => s[k]).map(([k, name]) => `<span class="${k}"><i></i>${s[k]} ${name.toLowerCase()}</span>`).join('')}</p>`;

let timer;
export function hideToast() { clearTimeout(timer); $('#toast').hidden = true; }
export function toast(text, action, run) {
  const el = $('#toast');
  clearTimeout(timer);
  el.innerHTML = `<span>${esc(text)}</span>${action ? `<button type="button">${esc(action)}</button>` : ''}`;
  el.hidden = false;
  if (action) $('button', el).onclick = () => { hideToast(); run(); };
  timer = setTimeout(hideToast, action ? 9000 : 5000);
}

// Opens the one dialog. onSubmit(form data) may return a message to show instead of closing. Resolves with the pressed button's value.
export function openDialog(html, onSubmit) {
  const d = $('#dialog'), before = document.activeElement;
  if (d.open) d.close();
  d.innerHTML = html;
  const title = $('h2', d);
  if (title) { title.id = 'dialog-title'; d.setAttribute('aria-labelledby', 'dialog-title'); }
  d.showModal();
  return new Promise(resolve => {
    let result = '';
    const form = $('form', d);
    if (form) form.onsubmit = e => {
      e.preventDefault();
      const value = e.submitter?.value || 'ok';
      const problem = value === 'ok' && onSubmit ? onSubmit(new FormData(form)) : '';
      if (problem) {
        let p = $('.error', form);
        if (!p) { p = document.createElement('p'); p.className = 'error'; p.setAttribute('role', 'alert'); form.lastElementChild.before(p); }
        p.textContent = problem;
        return;
      }
      result = value;
      d.close();
    };
    d.onclick = e => { const b = e.target.closest('[data-close]'); if (b) { result = b.dataset.close; d.close(); } };
    d.onclose = () => { d.onclose = d.onclick = null; d.replaceChildren(); if (before?.isConnected) before.focus({ preventScroll: true }); resolve(result); };
  });
}
