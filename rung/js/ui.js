// Small shared pieces: icons, sheets, toasts, escaping.
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const $ = (s, el = document) => el.querySelector(s);

const PATHS = {
  today: '<path d="M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5h-5v5H5a1 1 0 0 1-1-1z"/>',
  plan: '<rect x="4" y="5.5" width="16" height="14.5" rx="2.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
  moves: '<path d="M7.5 3v18M16.5 3v18M7.5 7h9M7.5 12h9M7.5 17h9"/>',
  food: '<path d="M4 12h16a8 8 0 0 1-16 0z"/><path d="M9 8.5c0-2 1.5-1.8 1.5-4M13.5 8.500c0-2 1.5-1.8 1.5-4"/>',
  progress: '<path d="M4 20V4M4 20h16M8 16l4-5 3 2.500L20 7"/>',
  gear: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  play: '<path d="M8 5.200v13.600L19 12z" fill="currentColor"/>',
  pause: '<path d="M8.5 5.500v13M15.5 5.500v13" stroke-width="3.4"/>',
  next: '<path d="M6 5.500v13L15 12z" fill="currentColor"/><path d="M18 5.500v13"/>',
  prev: '<path d="M18 5.500v13L9 12z" fill="currentColor"/><path d="M6 5.500v13"/>',
  check: '<path d="m5 12.5 4.5 4.500L19 7.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  right: '<path d="m9 5.5 6.5 6.500L9 18.5"/>',
  left: '<path d="M15 5.5 8.5 12l6.5 6.5"/>',
  up: '<path d="M12 19V5.500M6 11l6-6 6 6"/>',
  swap: '<path d="M4 8h14l-3.5-3.500M20 16H6l3.5 3.5"/>',
  sound: '<path d="M4 9.500v5h3.500L12 18.500v-13L7.5 9.500z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/>',
  bell: '<path d="M4 9.500v5h3.500L12 18.500v-13L7.5 9.500z"/><path d="M15.5 10v4"/>',
  mute: '<path d="M4 9.500v5h3.500L12 18.500v-13L7.5 9.500zM16 9.500l5 5M21 9.500l-5 5"/>',
  water: '<path d="M12 3.500s6 6.3 6 10.500a6 6 0 0 1-12 0c0-4.2 6-10.5 6-10.500z"/>',
  walk: '<circle cx="13" cy="4.8" r="1.8"/><path d="m9 21 2.5-6-2-3 1-5 3.5 1 1.5 3 2.5 1M11.5 15l3 2 1 4M10.5 7 7 9.500V13"/>',
  scale: '<rect x="4" y="4" width="16" height="16" rx="3.5"/><path d="M8 10.500a5.5 5.5 0 0 1 8 0zM12 10.500l1.5-2"/>',
  trash: '<path d="M5 7h14M10 7V4.500h4V7M7 7l1 13h8l1-13"/>',
};
export const icon = (name) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${PATHS[name]}</svg>`;

let toastTimer;
export function toast(text) {
  const t = $('#toast');
  t.textContent = text;
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), 2600);
}

// A bottom sheet built on <dialog>, which gives us focus handling and Escape for free.
export function sheet(title, html, { onClose } = {}) {
  const d = document.createElement('dialog');
  d.className = 'sheet';
  d.setAttribute('aria-label', title);
  d.innerHTML = `<div class="sheet-in"><header><h2>${esc(title)}</h2><button class="round" data-close aria-label="Close">${icon('close')}</button></header><div class="sheet-body">${html}</div></div>`;
  document.body.append(d);
  d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('[data-close]')) d.close(); });
  d.addEventListener('close', () => { d.remove(); onClose?.(); });
  d.showModal();
  return d;
}
export const closeSheets = () => document.querySelectorAll('dialog.sheet[open]').forEach((d) => d.close());

export const choices = (name, opts, value, { multi = false, cls = '' } = {}) =>
  `<div class="choices ${cls}" role="group">${opts.map(([v, label, note]) => {
    const on = multi ? value.includes(v) : value === v;
    return `<button type="button" class="choice" data-pick="${name}" data-v="${esc(v)}" aria-pressed="${on}"><b>${esc(label)}</b>${note ? `<span>${esc(note)}</span>` : ''}</button>`;
  }).join('')}</div>`;
export const stepper = (name, value, unit = '') =>
  `<div class="stepper"><button type="button" data-step="${name}" data-d="-1" aria-label="Less">${icon('minus')}</button><output id="st-${name}">${esc(value)}${unit ? `<small>${esc(unit)}</small>` : ''}</output><button type="button" data-step="${name}" data-d="1" aria-label="More">${icon('plus')}</button></div>`;

// Move names in the middle of a sentence, keeping L-sit, V-up and proper names as they are.
export const low = (name) => (/^([A-Z]-|Nordic|Bulgarian)/.test(name) ? name : name[0].toLowerCase() + name.slice(1));
