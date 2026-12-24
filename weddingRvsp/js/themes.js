// The card designs. Each cover is drawn with SVG and sized in container units,
// so the same markup works as a full screen and as a small thumbnail.
import { esc, coupleNames, longDate, splitNames } from './model.js';
import { tr } from './i18n.js';

export const THEMES = {
    melati: { name: 'Melati', note: 'Jasmine sprays on pale green' },
    songket: { name: 'Songket', note: 'Gold weave on deep maroon' },
    xi: { name: 'Double joy', note: 'Red and cream with 囍' },
    marigold: { name: 'Marigold', note: 'Garlands on magenta' },
    borneo: { name: 'Borneo', note: 'Rust and black woven panel' },
    malam: { name: 'Malam', note: 'Moonlit arch on navy' },
    lights: { name: 'Fairy lights', note: 'White roses by candlelight' },
    kota: { name: 'Kota', note: 'Big, bold and modern' },
};
export const themeKey = (ev) => (THEMES[ev.theme] ? ev.theme : 'melati');

const range = (n) => Array.from({ length: n }, (_, i) => i);

// ---- Melati ----
const jasmine = (x, y, s, r = 0) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})">${range(6).map((i) => `<path d="M0 0C-9-8-8-25 0-31 8-25 9-8 0 0Z" transform="rotate(${i * 60})" fill="#fff" stroke="#c9d8bf" stroke-width="1.1"/>`).join('')}<circle r="4.6" fill="#e9c65b"/><circle r="2" fill="#b98f28"/></g>`;
const leaf = (x, y, s, r, c) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})"><path d="M0 0C16-16 18-44 0-64-18-44-16-16 0 0Z" fill="${c}"/><path d="M0-4V-54" stroke="#fff" stroke-opacity=".35" stroke-width="1.4"/></g>`;
const bud = (x, y, r) => `<g transform="translate(${x} ${y}) rotate(${r})"><path d="M0 0V-16" stroke="#6f8f5f" stroke-width="2"/><path d="M0-12C-6-18-5-30 0-35 5-30 6-18 0-12Z" fill="#fff" stroke="#c9d8bf"/></g>`;
const spray = `<svg viewBox="0 0 260 260" aria-hidden="true"><path d="M0 0C60 40 110 60 196 46M0 0C30 70 46 120 34 206" fill="none" stroke="#7d9a6b" stroke-width="3"/>
${leaf(60, 42, 1.1, 60, '#4c7048')}${leaf(110, 62, 1, 112, '#6d8f5c')}${leaf(150, 58, .9, 62, '#8aa874')}${leaf(184, 48, .8, 106, '#4c7048')}${leaf(36, 70, 1.1, 210, '#6d8f5c')}${leaf(44, 112, 1, 150, '#4c7048')}${leaf(42, 150, .9, 205, '#8aa874')}${leaf(36, 196, .8, 164, '#6d8f5c')}${leaf(20, 20, 1.3, 135, '#8aa874')}
${bud(196, 46, 78)}${bud(214, 70, 120)}${bud(34, 206, 172)}${bud(60, 190, 140)}
${jasmine(44, 40, 1.35, 10)}${jasmine(104, 34, 1, 25)}${jasmine(34, 104, 1.05, -8)}${jasmine(92, 92, .85, 14)}${jasmine(152, 62, .72, 0)}${jasmine(56, 158, .7, 20)}</svg>`;

// ---- Songket ----
const songketBand = `<svg viewBox="0 0 400 120" preserveAspectRatio="xMidYMin slice" aria-hidden="true"><defs>
<pattern id="sk-a" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M20 2 38 20 20 38 2 20Z" fill="none" stroke="#e3b85c" stroke-width="2.4"/><path d="M20 10 30 20 20 30 10 20Z" fill="#e3b85c"/><path d="M20 15 25 20 20 25 15 20Z" fill="#5b0e22"/><path d="M0 0l5 5M40 0l-5 5M0 40l5-5M40 40l-5-5" stroke="#e3b85c" stroke-width="2.4"/></pattern>
<pattern id="sk-b" y="50" width="40" height="70" patternUnits="userSpaceOnUse"><path d="M0 0H40L20 62Z" fill="none" stroke="#e3b85c" stroke-width="2"/><path d="M8 5H32L20 44Z" fill="#e3b85c"/><path d="M14 10H26L20 30Z" fill="#5b0e22"/><circle cx="20" cy="66" r="1.8" fill="#e3b85c"/></pattern></defs>
<rect width="400" height="40" fill="url(#sk-a)"/><path d="M0 43.500H400M0 47H400" stroke="#e3b85c" stroke-width="1.6"/><rect y="50" width="400" height="70" fill="url(#sk-b)"/></svg>`;

// ---- Double joy ----
const half = (x) => `<g transform="translate(${x} 0)"><path d="M21 0h6v18h-6zM8 15h32v6H8zM13 46h6l2 7h-6zM29 46h6l-2 7h-6z"/><path d="M9 27h30v17H9zm6 5.500v6h18v-6zM6 63h36v31H6zm6 6v19h24V69z" fill-rule="evenodd"/></g>`;
export const doubleXi = `<svg viewBox="0 0 100 96" fill="currentColor" aria-hidden="true">${half(0)}${half(52)}<path d="M0 5h100v6H0zM0 52.500h100v6H0z"/></svg>`;
const cloud = `<svg viewBox="0 0 400 130" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><g fill="none" stroke="#f0c987" stroke-width="2">${range(3).map((row) => range(7).map((i) => { const x = i * 72 - 16 + (row % 2) * 36, y = 60 + row * 32; return [32, 24, 16, 8].map((r) => `<path d="M${x - r} ${y}a${r} ${r} 0 0 1 ${2 * r} 0" ${r === 32 ? 'fill="#a5101c"' : ''}/>`).join(''); }).join('')).join('')}</g></svg>`;

// ---- Marigold ----
const bloom = (x, y, r, c) => `<g transform="translate(${x} ${y})"><circle r="${r}" fill="${c[0]}"/>${range(9).map((i) => `<circle cx="${(Math.cos(i * 0.698) * r * .72).toFixed(1)}" cy="${(Math.sin(i * 0.698) * r * .72).toFixed(1)}" r="${(r * .36).toFixed(1)}" fill="${c[1]}"/>`).join('')}<circle r="${(r * .5).toFixed(1)}" fill="${c[0]}"/><circle r="${(r * .24).toFixed(1)}" fill="${c[2]}"/></g>`;
const OR = ['#f07b12', '#ff9b2f', '#c95600'], YE = ['#f6b40e', '#ffcf45', '#d88b00'];
const swag = (x0, x1, drop, r) => { const n = Math.round((x1 - x0) / (r * 1.45)); return range(n + 1).map((i) => { const t = i / n; return bloom(x0 + (x1 - x0) * t, 14 + 4 * drop * t * (1 - t), r, i % 2 ? YE : OR); }).join(''); };
const strand = (x, len) => `${range(len).map((i) => bloom(x, 16 + i * 17, 10.5, i % 2 ? YE : OR)).join('')}<path d="M${x} ${10 + len * 17}c-9 10-8 24 0 34 8-10 9-24 0-34Z" fill="#3f8f4a"/>`;
const garland = `<svg viewBox="0 0 400 250" preserveAspectRatio="xMidYMin slice" aria-hidden="true">${range(13).map((i) => `<path d="M${i * 33 + 2} 0c-11 14-10 34 0 48 10-14 11-34 0-48Z" fill="${i % 2 ? '#2f7a3d' : '#4b9a50'}"/>`).join('')}
${swag(20, 200, 62, 11)}${swag(200, 380, 62, 11)}${strand(14, 11)}${strand(42, 7)}${strand(386, 11)}${strand(358, 7)}${strand(200, 4)}</svg>`;

// ---- Borneo ----
const weave = `<svg viewBox="0 0 120 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><pattern id="bn" width="120" height="160" patternUnits="userSpaceOnUse"><rect width="120" height="160" fill="#7d2417"/>
<g fill="none" stroke="#ecdcc0" stroke-width="3.500" stroke-linejoin="miter"><path d="M60 6 108 80 60 154 12 80Z"/><path d="M60 28 94 80 60 132 26 80Z" stroke="#17100d" stroke-width="7"/><path d="M60 46 82 80 60 114 38 80Z"/><path d="M0 20 14 40 0 60M120 20 106 40 120 60M0 100 14 120 0 140M120 100 106 120 120 140"/><path d="M12 80H-6M108 80h18" /><path d="M30 24H14V6M90 24h16V6M30 136H14v18M90 136h16v18"/></g><path d="M60 64 71 80 60 96 49 80Z" fill="#ecdcc0"/><path d="M60 72 65 80 60 88 55 80Z" fill="#7d2417"/></pattern></defs><rect width="120" height="800" fill="url(#bn)"/><path d="M3 0V800M117 0V800" stroke="#17100d" stroke-width="6"/><path d="M9 0V800M111 0V800" stroke="#ecdcc0" stroke-width="2" stroke-dasharray="7 5"/></svg>`;

// ---- Malam ----
const star = (x, y, r) => `<path transform="translate(${x} ${y}) scale(${r})" d="M0-10 2-2 10 0 2 2 0 10-2 2-10 0-2-2Z" fill="#f1d79a"/>`;
const lantern = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})" stroke="#e5c57f" stroke-width="1.8" fill="none"><path d="M0-${Math.round(y / s) + 10}V0" stroke-width="1.2"/><path d="M-9 8 0 0 9 8Z" fill="#e5c57f"/><path d="M-9 8H9L14 24 8 44H-8L-14 24Z" fill="#f7d98f" fill-opacity=".28"/><path d="M0 8V44M-14 24H14M-7 48H7M0 48v10"/></g>`;
const arch = `<svg viewBox="0 0 390 780" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><g fill="none" stroke="#e5c57f"><path d="M34 770V300C34 170 128 128 195 44 262 128 356 170 356 300V770Z" fill="#17264d" stroke-width="2.600"/><path d="M46 758V304C46 182 134 138 195 62 256 138 344 182 344 304V758Z" stroke-width="1"/></g>
<path d="M205 104a30 30 0 1 0 17 46 24 24 0 1 1-17-46Z" fill="#f1d79a"/>${star(236, 128, .8)}${star(60, 70, .9)}${star(110, 32, .5)}${star(322, 46, .8)}${star(290, 96, .45)}${star(28, 190, .5)}${star(364, 170, .6)}${star(92, 120, .4)}${lantern(84, 214, .9)}${lantern(306, 214, .9)}</svg>`;

const ART = {
    melati: `<div class="spray a">${spray}</div><div class="spray b">${spray}</div>`,
    songket: `<div class="band a">${songketBand}</div><div class="band b">${songketBand}</div>`,
    xi: `<div class="moon">${doubleXi}</div><div class="clouds">${cloud}</div>`,
    marigold: `<div class="garland">${garland}</div>`,
    borneo: `<div class="cloth">${weave}</div>`,
    malam: `<div class="arch">${arch}</div>`,
    lights: '<div class="photo"></div>',
    kota: '<div class="sun"></div>',
};

// SVG ids must stay unique when several covers share a page.
let serial = 0;
const unique = (html) => { const n = ++serial; return html.replace(/(id="|url\(#)(sk-a|sk-b|bn)/g, `$1$2${n}`); };

export function coverHTML(ev, { lang = ev.lang || 'en', dear = '', foot = '', tag = 'h1' } = {}) {
    const t = tr(lang);
    const key = themeKey(ev);
    const { a, b } = ev.a || ev.b ? ev : splitNames(coupleNames(ev));
    const longest = Math.max((a || '').length, (b || '').length, 4);
    const size = longest > 16 ? 'xs' : longest > 11 ? 's' : longest > 7 ? 'm' : 'l';
    return `<div class="cover t-${key}"><div class="art">${unique(ART[key])}</div><div class="face">
        ${dear ? `<p class="dear">${esc(dear)}</p>` : ''}
        <p class="kicker">${esc(t('weddingOf'))}</p>
        <${tag} class="names ${size}"><span>${esc(a || 'Your name')}</span> <i>&amp;</i> <span>${esc(b || 'Partner')}</span></${tag}>
        <p class="when">${esc(longDate(ev.isoDate, lang) || ev.date || '')}</p>
        <p class="where">${esc(ev.sessions?.[0]?.venue || '')}</p>
        ${foot}
    </div></div>`;
}
