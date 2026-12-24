// The home page: type two names and every card changes with them.
import { PLANS, CURRENCY } from './config.js';
import { esc } from './model.js';
import { THEMES, coverHTML } from './themes.js';
import { SAMPLES } from './sample.js';
import { icon } from './icons.js';
import { watchCovers, REDUCED } from './fx.js';

const strip = document.getElementById('strip'), form = document.getElementById('names');
const typed = () => ({ a: form.a.value.trim(), b: form.b.value.trim() });
const save = (theme) => { try { localStorage.setItem('wedding-draft', JSON.stringify({ ...typed(), theme })); } catch { /* private mode */ } };
const mine = (ev) => { const { a, b } = typed(); return a || b ? { ...ev, a: a || ev.a, b: b || ev.b } : ev; };

strip.innerHTML = Object.keys(THEMES).map((k) => `<a href="invite.html?sample=${k}" data-k="${k}"><span class="thumb"></span>${esc(THEMES[k].name)}</a>`).join('');
// Each card plays its entrance the first time it comes into view, and rests when it leaves.
const seen = new Set();
let eye;
const draw = () => {
    eye?.disconnect();
    strip.querySelectorAll('a').forEach((a) => { a.firstChild.innerHTML = coverHTML(mine(SAMPLES[a.dataset.k]), { tag: 'p', motion: REDUCED ? '' : seen.has(a.dataset.k) ? 'play settled rest' : 'ready' }); });
    eye = watchCovers(strip, (c) => { const k = c.closest('a').dataset.k; if (seen.has(k) || REDUCED) return; seen.add(k); c.classList.add('play'); });
};
draw();
form.addEventListener('input', draw);
form.addEventListener('submit', (e) => { e.preventDefault(); save('melati'); location.href = 'studio.html#/new'; });

document.getElementById('plans').innerHTML = Object.entries(PLANS).map(([k, p]) => `<div class="plan"><h3>${esc(p.name)}</h3><p class="cost">${p.price ? CURRENCY + p.price : 'Free'}</p><p>${esc(p.pitch)}</p><ul class="ticks">${p.features.map((f) => `<li>${icon.check}${esc(f)}</li>`).join('')}</ul><a class="btn ${k === 'free' ? '' : 'quiet'}" href="studio.html#/new">${k === 'free' ? 'Start free' : 'Start free, upgrade later'}</a></div>`).join('');
