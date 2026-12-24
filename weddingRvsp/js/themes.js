// The card designs. Each cover is drawn with SVG and sized in container units,
// so the same markup works as a full screen and as a small thumbnail.
// Motifs are drawn for this app in the spirit of each tradition; they don't copy an existing textile.
import { esc, coupleNames, longDate, splitNames } from './model.js';
import { tr } from './i18n.js';
import { fxHTML } from './fx.js';

export const KINDS = { all: 'All', floral: 'Floral', heritage: 'Heritage', modern: 'Modern' };
export const THEMES = {
    melati: { name: 'Melati', kind: 'floral', note: 'Jasmine sprays on pale green' },
    foto: { name: 'Your photo', kind: 'modern', note: 'Your own picture, edge to edge', photo: true },
    songket: { name: 'Songket', kind: 'heritage', note: 'Gold weave on deep maroon' },
    raya: { name: 'Bunga raya', kind: 'floral', note: 'Big hibiscus on blush pink' },
    xi: { name: 'Double joy', kind: 'heritage', note: 'Red and cream with 囍' },
    pantai: { name: 'Pantai', kind: 'modern', note: 'Sunset over the sea' },
    marigold: { name: 'Marigold', kind: 'heritage', note: 'Garlands on magenta' },
    nyonya: { name: 'Nyonya', kind: 'heritage', note: 'Peranakan tiles in pastel' },
    rimba: { name: 'Rimba', kind: 'floral', note: 'Rainforest leaves on deep green' },
    borneo: { name: 'Borneo', kind: 'heritage', note: 'Rust and black woven panel' },
    klasik: { name: 'Klasik', kind: 'modern', note: 'White, fine lines and your initials' },
    batik: { name: 'Batik', kind: 'heritage', note: 'Hand-drawn blooms on indigo' },
    malam: { name: 'Malam', kind: 'heritage', note: 'Moonlit arch on navy' },
    kolam: { name: 'Kolam', kind: 'heritage', note: 'White line art on peacock teal' },
    lights: { name: 'Fairy lights', kind: 'floral', note: 'White roses by candlelight' },
    kota: { name: 'Kota', kind: 'modern', note: 'Big, bold and modern' },
};
export const themeKey = (ev) => (THEMES[ev.theme] ? ev.theme : 'melati');

// Motion hooks. The drawings are finished as they stand; css/motion.css moves these parts when
// a cover has the class "play". Each part turns around its own local 0,0, and --i staggers them.
//   bl opens like a flower, gr grows from its base, dr is drawn as a line, sw sways, tw twinkles
let step = 0;
const part = (cls, inner, i = step++) => `<g class="${cls}" style="--i:${i}">${inner}</g>`;
const scene = (draw) => { step = 0; return draw(); };

const range = (n) => Array.from({ length: n }, (_, i) => i);

// ---- Melati ----
const jasmine = (x, y, s, r = 0) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})">${part('bl', `${range(6).map((i) => `<path d="M0 0C-9-8-8-25 0-31 8-25 9-8 0 0Z" transform="rotate(${i * 60})" fill="#fff" stroke="#c9d8bf" stroke-width="1.1"/>`).join('')}<circle r="4.6" fill="#e9c65b"/><circle r="2" fill="#b98f28"/>`)}</g>`;
const leaf = (x, y, s, r, c) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})">${part('gr', `<path d="M0 0C16-16 18-44 0-64-18-44-16-16 0 0Z" fill="${c}"/><path d="M0-4V-54" stroke="#fff" stroke-opacity=".35" stroke-width="1.4"/>`)}</g>`;
const bud = (x, y, r) => `<g transform="translate(${x} ${y}) rotate(${r})">${part('gr', `<path d="M0 0V-16" stroke="#6f8f5f" stroke-width="2"/><path d="M0-12C-6-18-5-30 0-35 5-30 6-18 0-12Z" fill="#fff" stroke="#c9d8bf"/>`)}</g>`;
const spray = scene(() => `<svg viewBox="0 0 260 260" aria-hidden="true"><path class="dr" pathLength="1" d="M0 0C60 40 110 60 196 46M0 0C30 70 46 120 34 206" fill="none" stroke="#7d9a6b" stroke-width="3"/>
${leaf(60, 42, 1.1, 60, '#4c7048')}${leaf(110, 62, 1, 112, '#6d8f5c')}${leaf(150, 58, .9, 62, '#8aa874')}${leaf(184, 48, .8, 106, '#4c7048')}${leaf(36, 70, 1.1, 210, '#6d8f5c')}${leaf(44, 112, 1, 150, '#4c7048')}${leaf(42, 150, .9, 205, '#8aa874')}${leaf(36, 196, .8, 164, '#6d8f5c')}${leaf(20, 20, 1.3, 135, '#8aa874')}
${bud(196, 46, 78)}${bud(214, 70, 120)}${bud(34, 206, 172)}${bud(60, 190, 140)}
${jasmine(44, 40, 1.35, 10)}${jasmine(104, 34, 1, 25)}${jasmine(34, 104, 1.05, -8)}${jasmine(92, 92, .85, 14)}${jasmine(152, 62, .72, 0)}${jasmine(56, 158, .7, 20)}</svg>`);

// ---- Songket ----
const songketBand = `<svg viewBox="0 0 400 120" preserveAspectRatio="xMidYMin slice" aria-hidden="true"><defs>
<pattern id="sk-a" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M20 2 38 20 20 38 2 20Z" fill="none" stroke="#e3b85c" stroke-width="2.4"/><path d="M20 10 30 20 20 30 10 20Z" fill="#e3b85c"/><path d="M20 15 25 20 20 25 15 20Z" fill="#5b0e22"/><path d="M0 0l5 5M40 0l-5 5M0 40l5-5M40 40l-5-5" stroke="#e3b85c" stroke-width="2.4"/></pattern>
<pattern id="sk-b" y="50" width="40" height="70" patternUnits="userSpaceOnUse"><path d="M0 0H40L20 62Z" fill="none" stroke="#e3b85c" stroke-width="2"/><path d="M8 5H32L20 44Z" fill="#e3b85c"/><path d="M14 10H26L20 30Z" fill="#5b0e22"/><circle cx="20" cy="66" r="1.8" fill="#e3b85c"/></pattern></defs>
<rect width="400" height="40" fill="url(#sk-a)"/><path d="M0 43.500H400M0 47H400" stroke="#e3b85c" stroke-width="1.6"/><rect y="50" width="400" height="70" fill="url(#sk-b)"/></svg>`;

// ---- Double joy ----
const half = (x) => `<g class="${x ? 'hr' : 'hl'}"><g transform="translate(${x} 0)"><path d="M21 0h6v18h-6zM8 15h32v6H8zM13 46h6l2 7h-6zM29 46h6l-2 7h-6z"/><path d="M9 27h30v17H9zm6 5.500v6h18v-6zM6 63h36v31H6zm6 6v19h24V69z" fill-rule="evenodd"/></g></g>`;
export const doubleXi = `<svg viewBox="0 0 100 96" fill="currentColor" aria-hidden="true">${half(0)}${half(52)}<path class="tie" d="M0 5h100v6H0zM0 52.500h100v6H0z"/></svg>`;
const cloud = `<svg viewBox="0 0 400 130" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><g fill="none" stroke="#f0c987" stroke-width="2">${range(3).map((row) => part('cl', range(9).map((i) => { const x = i * 72 - 88 + (row % 2) * 36, y = 60 + row * 32; return [32, 24, 16, 8].map((r) => `<path d="M${x - r} ${y}a${r} ${r} 0 0 1 ${2 * r} 0" ${r === 32 ? 'fill="#a5101c"' : ''}/>`).join(''); }).join(''), row)).join('')}</g></svg>`;

// ---- Marigold ----
const bloom = (x, y, r, c) => `<g transform="translate(${x} ${y})"><circle r="${r}" fill="${c[0]}"/>${range(9).map((i) => `<circle cx="${(Math.cos(i * 0.698) * r * .72).toFixed(1)}" cy="${(Math.sin(i * 0.698) * r * .72).toFixed(1)}" r="${(r * .36).toFixed(1)}" fill="${c[1]}"/>`).join('')}<circle r="${(r * .5).toFixed(1)}" fill="${c[0]}"/><circle r="${(r * .24).toFixed(1)}" fill="${c[2]}"/></g>`;
const OR = ['#f07b12', '#ff9b2f', '#c95600'], YE = ['#f6b40e', '#ffcf45', '#d88b00'];
const swag = (x0, x1, drop, r) => { const n = Math.round((x1 - x0) / (r * 1.45)); return range(n + 1).map((i) => { const t = i / n; return bloom(x0 + (x1 - x0) * t, 14 + 4 * drop * t * (1 - t), r, i % 2 ? YE : OR); }).join(''); };
const strand = (x, len) => `<g transform="translate(${x} 0)">${part('sw', `${range(len).map((i) => bloom(0, 16 + i * 17, 10.5, i % 2 ? YE : OR)).join('')}<path d="M0 ${10 + len * 17}c-9 10-8 24 0 34 8-10 9-24 0-34Z" fill="#3f8f4a"/>`)}</g>`;
const garland = scene(() => `<svg viewBox="0 0 400 250" preserveAspectRatio="xMidYMin slice" aria-hidden="true">${range(13).map((i) => `<path d="M${i * 33 + 2} 0c-11 14-10 34 0 48 10-14 11-34 0-48Z" fill="${i % 2 ? '#2f7a3d' : '#4b9a50'}"/>`).join('')}
${part('drop', swag(20, 200, 62, 11))}${part('drop', swag(200, 380, 62, 11))}${strand(14, 11)}${strand(42, 7)}${strand(386, 11)}${strand(358, 7)}${strand(200, 4)}</svg>`);

// ---- Borneo ----
const weave = `<svg viewBox="0 0 120 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><pattern id="bn" width="120" height="160" patternUnits="userSpaceOnUse"><rect width="120" height="160" fill="#7d2417"/>
<g fill="none" stroke="#ecdcc0" stroke-width="3.500" stroke-linejoin="miter"><path d="M60 6 108 80 60 154 12 80Z"/><path d="M60 28 94 80 60 132 26 80Z" stroke="#17100d" stroke-width="7"/><path d="M60 46 82 80 60 114 38 80Z"/><path d="M0 20 14 40 0 60M120 20 106 40 120 60M0 100 14 120 0 140M120 100 106 120 120 140"/><path d="M12 80H-6M108 80h18" /><path d="M30 24H14V6M90 24h16V6M30 136H14v18M90 136h16v18"/></g><path d="M60 64 71 80 60 96 49 80Z" fill="#ecdcc0"/><path d="M60 72 65 80 60 88 55 80Z" fill="#7d2417"/></pattern></defs><rect width="120" height="800" fill="url(#bn)"/><path d="M3 0V800M117 0V800" stroke="#17100d" stroke-width="6"/><path d="M9 0V800M111 0V800" stroke="#ecdcc0" stroke-width="2" stroke-dasharray="7 5"/></svg>`;

// ---- Malam ----
const star = (x, y, r) => `<g transform="translate(${x} ${y}) scale(${r})">${part('tw', '<path d="M0-10 2-2 10 0 2 2 0 10-2 2-10 0-2-2Z" fill="#f1d79a"/>')}</g>`;
const lantern = (x, y, s) => `<g transform="translate(${x} -10)">${part('sw', `<g transform="translate(0 ${y + 10}) scale(${s})" stroke="#e5c57f" stroke-width="1.8" fill="none"><path d="M0-${Math.round(y / s) + 10}V0" stroke-width="1.2"/><path d="M-9 8 0 0 9 8Z" fill="#e5c57f"/><path d="M-9 8H9L14 24 8 44H-8L-14 24Z" fill="#f7d98f" fill-opacity=".28"/><path d="M0 8V44M-14 24H14M-7 48H7M0 48v10"/></g>`)}</g>`;
const arch = scene(() => `<svg viewBox="0 0 390 780" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><g fill="none" stroke="#e5c57f"><path class="dr" pathLength="1" d="M34 770V300C34 170 128 128 195 44 262 128 356 170 356 300V770Z" fill="#17264d" stroke-width="2.600"/><path class="dr" pathLength="1" style="--i:4" d="M46 758V304C46 182 134 138 195 62 256 138 344 182 344 304V758Z" stroke-width="1"/></g>
<path class="moonrise" d="M205 104a30 30 0 1 0 17 46 24 24 0 1 1-17-46Z" fill="#f1d79a"/>${star(236, 128, .8)}${star(60, 70, .9)}${star(110, 32, .5)}${star(322, 46, .8)}${star(290, 96, .45)}${star(28, 190, .5)}${star(364, 170, .6)}${star(92, 120, .4)}${lantern(84, 214, .9)}${lantern(306, 214, .9)}</svg>`);

// ---- Bunga raya ----
const petal = 'M0 0C-20-12-52-46-44-84-38-106-14-104-2-96 12-108 40-102 44-80 50-46 20-12 0 0Z';
const hibiscus = (x, y, s, r, a, b, c) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})">${part('bl', `${range(5).map((i) => `<g transform="rotate(${i * 72})"><path d="${petal}" fill="${i % 2 ? a : b}"/><path d="M0-8C-4-34-14-60-26-80M0-8C0-36 0-62-1-88M0-8C5-34 14-58 27-78" fill="none" stroke="${c}" stroke-opacity=".45" stroke-width="2"/></g>`).join('')}<circle r="17" fill="${c}"/><path d="M0 0C10-20 24-40 50-58" fill="none" stroke="#ffd66b" stroke-width="6" stroke-linecap="round"/>${[[34, -50], [44, -46], [46, -60], [54, -52], [56, -66], [38, -58], [62, -60]].map(([u, v]) => `<circle cx="${u}" cy="${v}" r="4" fill="#ffb52e"/>`).join('')}`)}</g>`;
const bigLeaf = (x, y, s, r, c, v = '#ffffff') => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})">${part('gr', `<path d="M0 0C34-20 46-74 0-134-46-74-34-20 0 0Z" fill="${c}"/><path d="M0-4V-124M0-30 22-52M0-30-22-52M0-58 24-80M0-58-24-80M0-86 16-102M0-86-16-102" fill="none" stroke="${v}" stroke-opacity=".28" stroke-width="2.500"/>`)}</g>`;
const rayaCorner = scene(() => `<svg viewBox="0 0 300 300" aria-hidden="true">${bigLeaf(150, 90, 1.1, 118, '#1f5b45')}${bigLeaf(96, 150, 1.1, 176, '#2f7a5a')}${bigLeaf(190, 60, .9, 96, '#2f7a5a')}${bigLeaf(50, 180, .9, 196, '#1f5b45')}${hibiscus(84, 78, 1.18, 20, '#e0264f', '#ec4567', '#8c0f33')}${hibiscus(214, 62, .56, 50, '#f58a8f', '#f9a5a4', '#c2284d')}${hibiscus(62, 222, .5, -14, '#f58a8f', '#f9a5a4', '#c2284d')}</svg>`);

// ---- Pantai ----
const frond = (r, l) => `<path transform="rotate(${r})" d="M0 0C${l * .3}-${l * .34} ${l * .75}-${l * .3} ${l} ${l * .1}C${l * .7}-${l * .06} ${l * .35}-${l * .06} 0 0Z"/>`;
const palm = (x, y, s, flip = 1) => `<g transform="translate(${x} ${y}) scale(${s * flip} ${s})" fill="#3a1d3f"><path d="M-5 0C-2-60 10-120 34-168L42-164C20-116 10-60 8 0Z"/><g transform="translate(38 -168)">${part('sw', [[-8, 84], [28, 78], [-50, 74], [62, 60], [180, 0], [148, 78], [188, 84], [226, 72], [112, 60]].map(([r, l]) => (l ? frond(r, l) : '')).join(''))}</g></g>`;
const beach = scene(() => `<svg viewBox="0 0 390 420" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><circle class="sunrise" cx="195" cy="196" r="84" fill="#fff1c4"/><rect y="196" width="390" height="224" fill="#d9576a"/>
<g fill="#ffd9a0">${[[92, 206, 206], [112, 220, 166], [84, 236, 222], [132, 252, 126], [106, 270, 178]].map(([x, y, w], i) => `<rect class="glint" style="--i:${i}" x="${x}" y="${y}" width="${w}" height="4" rx="2" opacity=".8"/>`).join('')}</g>
<path class="wave" style="--i:0" d="M0 290C60 274 110 302 176 290S310 274 390 294V420H0Z" fill="#a13a66"/><path class="wave" style="--i:1" d="M0 330C70 312 130 344 210 328S330 316 390 334V420H0Z" fill="#6c2a5a"/><path d="M0 372C80 352 160 388 240 370S350 360 390 372V420H0Z" fill="#3a1d3f"/>${palm(16, 384, 1.25)}${palm(376, 392, 1.02, -1)}</svg>`);

// ---- Nyonya ----
const tiles = `<svg viewBox="0 0 390 780" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><pattern id="ny" width="78" height="78" patternUnits="userSpaceOnUse"><rect width="78" height="78" fill="#fdf6e6"/><path d="M0 0h20A20 20 0 0 1 0 20ZM78 0v20A20 20 0 0 1 58 0ZM0 78V58A20 20 0 0 1 20 78ZM78 78H58A20 20 0 0 1 78 58Z" fill="#2f9c95"/><path d="M0 0h9A9 9 0 0 1 0 9ZM78 0v9A9 9 0 0 1 69 0ZM0 78v-9A9 9 0 0 1 9 78ZM78 78h-9A9 9 0 0 1 78 69Z" fill="#f6c453"/>
<g transform="translate(39 39)">${range(4).map((i) => `<path transform="rotate(${i * 90})" d="M0-37 6-28 0-20-6-28Z" fill="#2f9c95"/>`).join('')}${range(8).map((i) => `<path transform="rotate(${i * 45})" d="M0-4C-8-10-8-22 0-26 8-22 8-10 0-4Z" fill="${i % 2 ? '#f3a1b1' : '#e4637f'}"/>`).join('')}<circle r="6" fill="#f6c453"/></g><path d="M0 0H78V78H0Z" fill="none" stroke="#d8c9a8" stroke-width="1.5"/></pattern></defs><rect width="390" height="780" fill="url(#ny)"/>
<g class="plaque"><path d="M195 96C214 126 246 132 272 126 276 154 300 172 330 172 326 204 334 226 350 246V534C334 554 326 576 330 608 300 608 276 626 272 654 246 648 214 654 195 684 176 654 144 648 118 654 114 626 90 608 60 608 64 576 56 554 40 534V246C56 226 64 204 60 172 90 172 114 154 118 126 144 132 176 126 195 96Z" fill="#fffaf0" stroke="#2f9c95" stroke-width="5"/><path d="M195 114C212 138 238 144 260 140 266 164 288 182 314 184 312 210 320 232 336 250V530C320 548 312 570 314 596 288 598 266 616 260 640 238 636 212 642 195 666 178 642 152 636 130 640 124 616 102 598 76 596 78 570 70 548 54 530V250C70 232 78 210 76 184 102 182 124 164 130 140 152 144 178 138 195 114Z" fill="none" stroke="#e4637f" stroke-width="1.6"/></g></svg>`;

// ---- Rimba ----
const banana = (x, y, s, r, c) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})">${part('gr', part('sw', `<path d="M0 0C40-40 54-130 0-216-54-130-40-40 0 0Z" fill="${c}"/><path d="M0 0V-206" stroke="#d9e8b4" stroke-opacity=".5" stroke-width="3"/><path d="${range(8).map((i) => `M0-${20 + i * 22}C14-${26 + i * 22} 28-${36 + i * 22} 38-${50 + i * 22}M0-${20 + i * 22}C-14-${26 + i * 22}-28-${36 + i * 22}-38-${50 + i * 22}`).join('')}" fill="none" stroke="#0d3626" stroke-opacity=".35" stroke-width="1.8"/>`, step))}</g>`;
const fern = (x, y, s, r, c) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})" fill="${c}">${part('gr', part('sw', `<path d="M-2 0C0-70 4-130 0-190L3-190C8-130 6-70 3 0Z"/>${range(13).map((i) => { const l = 56 - i * 3.4, q = -14 * i - 14; return `<path d="M0 ${q}C${l * .4} ${q - 18} ${l * .8} ${q - 22} ${l} ${q - 18} ${l * .7} ${q - 6} ${l * .3} ${q} 0 ${q + 3}Z"/><path d="M0 ${q}C-${l * .4} ${q - 18}-${l * .8} ${q - 22}-${l} ${q - 18}-${l * .7} ${q - 6}-${l * .3} ${q} 0 ${q + 3}Z"/>`; }).join('')}`, step))}</g>`;
const jungle = scene(() => `<svg viewBox="0 0 390 300" preserveAspectRatio="xMidYMin slice" aria-hidden="true">${banana(-14, -10, 1.1, 150, '#1c5a3c')}${banana(404, -14, 1.2, 212, '#1c5a3c')}${fern(120, -40, .95, 172, '#2f7d4d')}${fern(292, -44, .9, 190, '#3f9258')}${banana(200, -76, .8, 178, '#2b6f47')}${banana(56, -30, .9, 164, '#4b9a5b')}${banana(340, -34, .86, 194, '#57a565')}${fern(-6, 40, .95, 128, '#7fb96a')}${fern(396, 34, .95, 232, '#7fb96a')}${hibiscus(26, 34, .36, 30, '#ff8a5c', '#ffa06f', '#c04a24')}${hibiscus(366, 46, .42, -20, '#ff8a5c', '#ffa06f', '#c04a24')}</svg>`);

// ---- Klasik ----
const frameLines = `<svg viewBox="0 0 390 780" preserveAspectRatio="none" aria-hidden="true"><g fill="none" stroke="#1d1d1f"><path class="dr" pathLength="1" d="M44 20H346A24 24 0 0 0 370 44V736A24 24 0 0 0 346 760H44A24 24 0 0 0 20 736V44A24 24 0 0 0 44 20Z" stroke-width="1.8"/><path class="dr" pathLength="1" style="--i:3" d="M52 29H338A26 26 0 0 0 361 52V728A26 26 0 0 0 338 751H52A26 26 0 0 0 29 728V52A26 26 0 0 0 52 29Z" stroke-width=".8"/></g></svg>`;
const wreath = `<svg viewBox="0 0 200 200" aria-hidden="true"><g fill="none" stroke="#1d1d1f" stroke-width="1.4"><circle class="dr" pathLength="1" cx="100" cy="100" r="68"/><g transform="translate(100 100)"><g class="spin-slow">${range(28).map((i) => `<g transform="rotate(${i * 12.857}) translate(0 -68)">${part('gr', `<path d="M0 0C-6-8-6-18 1-24 7-18 7-8 0 0Z" ${i % 2 ? 'fill="#1d1d1f"' : ''}/>`, i)}</g>`).join('')}</g></g></g></svg>`;

// ---- Batik ----
const batikBloom = (x, y, s, r, a, b) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})" stroke="#f3ead6" stroke-width="2.400" stroke-linejoin="round">${part('bl', part('sw', `${range(8).map((i) => `<path transform="rotate(${i * 45})" d="M0-10C-20-24-22-52 0-70 22-52 20-24 0-10Z" fill="${a}"/>`).join('')}${range(8).map((i) => `<path transform="rotate(${i * 45 + 22.5})" d="M0-8C-9-18-9-32 0-42 9-32 9-18 0-8Z" fill="${b}"/>`).join('')}<circle r="11" fill="#e8a33d"/>${range(8).map((i) => `<circle transform="rotate(${i * 45})" cy="-56" r="1.6" fill="#f3ead6" stroke="none"/>`).join('')}`, step))}</g>`;
const batikLeaf = (x, y, s, r, c) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})" stroke="#f3ead6" stroke-width="2.400" fill="${c}">${part('gr', `<path d="M0 0C30-14 40-52 6-92-30-60-28-18 0 0Z"/><path d="M0 0C4-30 6-58 6-88M4-26 20-40M4-26-14-38M6-50 18-62M6-50-10-60" fill="none" stroke-width="1.6"/>`)}</g>`;
const batikField = scene(() => `<svg viewBox="0 0 390 360" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><path d="M0 120C50 70 90 100 130 74S220 20 270 62 350 60 390 30V360H0Z" fill="#0e2350" stroke="#f3ead6" stroke-width="2.400"/><path d="M0 134C50 84 92 114 134 88S220 36 268 76 350 76 390 46" fill="none" stroke="#f3ead6" stroke-width="1.4" stroke-dasharray="1 7" stroke-linecap="round"/>
${batikLeaf(60, 190, 1, -40, '#1f7a86')}${batikLeaf(150, 160, 1, 10, '#1f7a86')}${batikLeaf(330, 170, 1.1, 34, '#1f7a86')}${batikLeaf(214, 210, 1, 40, '#2d5fa8')}${batikLeaf(196, 330, 1.1, -14, '#1f7a86')}${batikLeaf(20, 330, 1, 20, '#2d5fa8')}${batikLeaf(386, 330, 1, -30, '#2d5fa8')}
${batikBloom(96, 236, 1.05, 0, '#2d5fa8', '#7fb3d9')}${batikBloom(282, 164, .95, 12, '#b8455d', '#f0a3a1')}${batikBloom(292, 318, 1.05, 6, '#2d5fa8', '#7fb3d9')}${batikBloom(14, 150, .5, 0, '#b8455d', '#f0a3a1')}${batikBloom(186, 262, .5, 20, '#b8455d', '#f0a3a1')}${batikBloom(140, 352, .62, 8, '#b8455d', '#f0a3a1')}</svg>`);

// ---- Kolam ----
const kolamArt = `<svg viewBox="-200 -200 400 400" aria-hidden="true"><g class="spin-slow"><g fill="none" stroke="#fdf8ea" stroke-width="3.200" stroke-linecap="round">${range(8).map((i) => `<g transform="rotate(${i * 45})"><path class="dr" pathLength="1" style="--i:${i}" d="M0 0C-34-34-34-74 0-98 34-74 34-34 0 0Z"/><path class="dr" pathLength="1" style="--i:${i}" d="M0-98C-26-112-26-138 0-152 26-138 26-112 0-98Z"/></g><g transform="rotate(${i * 45 + 22.5})"><path class="dr" pathLength="1" style="--i:${i}" d="M0-64C-46-92-52-138 0-186 52-138 46-92 0-64Z"/><path class="dr" pathLength="1" style="--i:${i}" d="M0-104C-14-116-14-136 0-148 14-136 14-116 0-104Z" stroke="#ffc94d"/></g>`).join('')}</g>${range(8).map((i) => `<g transform="rotate(${i * 45})" fill="#ffc94d"><g class="dot" style="--i:${i}"><circle cy="-50" r="5"/><circle cy="-125" r="5"/><circle cy="-172" r="5"/></g></g>`).join('')}${range(16).map((i) => `<circle transform="rotate(${i * 22.5 + 11.25})" cy="-188" r="3.600" fill="#fdf8ea"/>`).join('')}<circle r="10" fill="#ff7d5e"/></g></svg>`;

const ART = {
    melati: `<div class="spray a">${spray}</div><div class="spray b">${spray}</div>`,
    songket: `<div class="band a">${songketBand}</div><div class="band b">${songketBand}</div>`,
    xi: `<div class="moon">${doubleXi}</div><div class="clouds">${cloud}</div>`,
    marigold: `<div class="garland">${garland}</div>`,
    borneo: `<div class="cloth">${weave}</div>`,
    malam: `<div class="arch">${arch}</div>`,
    lights: '<div class="photo"></div>',
    kota: '<div class="sun"></div>',
    foto: '<div class="pic"></div>',
    raya: `<div class="bloom a">${rayaCorner}</div><div class="bloom b">${rayaCorner}</div>`,
    pantai: `<div class="beach">${beach}</div>`,
    nyonya: `<div class="tiles">${tiles}</div>`,
    rimba: `<div class="canopy a">${jungle}</div><div class="canopy b">${jungle}</div>`,
    klasik: `<div class="lines">${frameLines}</div>`,
    batik: `<div class="field-b">${batikField}</div>`,
    kolam: `<div class="mandala">${kolamArt}</div>`,
};

// SVG ids must stay unique when several covers share a page.
let serial = 0;
const unique = (html) => { const n = ++serial; return html.replace(/(id="|url\(#)(sk-a|sk-b|bn|ny)/g, `$1$2${n}`); };

export const initials = (ev) => { const { a, b } = ev.a || ev.b ? ev : splitNames(coupleNames(ev)); return [a, b].map((n) => esc([...(n || '')][0] || '')).filter(Boolean).join('&amp;'); };
export function coverHTML(ev, { lang = ev.lang || 'en', dear = '', foot = '', tag = 'h1', photo = '', motion = '' } = {}) {
    const t = tr(lang);
    const key = themeKey(ev);
    const { a, b } = ev.a || ev.b ? ev : splitNames(coupleNames(ev));
    const longest = Math.max((a || '').length, (b || '').length, 4);
    const size = longest > 16 ? 'xs' : longest > 11 ? 's' : longest > 7 ? 'm' : 'l';
    const initial = (n) => esc([...(n || '')][0] || '');
    const art = key === 'foto' && photo ? `<img class="pic" src="${esc(photo)}" alt="">` : unique(ART[key]);
    return `<div class="cover t-${key} ${motion}"><div class="art">${art}</div>${motion ? fxHTML(key) : ''}<div class="face">
        ${key === 'klasik' ? `<div class="seal" aria-hidden="true">${wreath}<b>${initial(a) || 'A'}<i>&amp;</i>${initial(b) || 'B'}</b></div>` : ''}
        ${dear ? `<p class="dear">${esc(dear)}</p>` : ''}
        <p class="kicker">${esc(t('weddingOf'))}</p>
        <${tag} class="names ${size}"><span>${esc(a || 'Your name')}</span> <i>&amp;</i> <span>${esc(b || 'Partner')}</span></${tag}>
        <p class="when">${esc(longDate(ev.isoDate, lang) || ev.date || '')}</p>
        <p class="where">${esc(ev.sessions?.[0]?.venue || '')}</p>
        ${foot}
    </div></div>`;
}
