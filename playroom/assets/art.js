/* =========================================================
   Playroom - assets/art.js
   All illustrations are inline SVG generated here: wobbly
   hand-drawn shapes, diverse characters and the toy tiles.
   No external images.
   ========================================================= */
(function () {
  'use strict';
  const PR = window.PR = window.PR || {};

  // ---------- Palette (reads CSS variables) ----------
  const cache = {};
  PR.color = function (name) {
    if (cache[name]) return cache[name];
    let v = '';
    try { v = getComputedStyle(document.documentElement).getPropertyValue('--' + name).trim(); } catch (e) { /* ignore */ }
    return (cache[name] = v || '#ccc');
  };
  const C = PR.color;

  // ---------- Hand-drawn helpers ----------
  function rng(seed) {
    let s = (seed * 2654435761) >>> 0 || 1;
    return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  }

  // Smooth closed Catmull-Rom path through points
  function smooth(pts) {
    const n = pts.length;
    const f = v => Math.round(v * 10) / 10;
    let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
      const c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6;
      const c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
      d += `C${f(c1x)} ${f(c1y)} ${f(c2x)} ${f(c2y)} ${f(p2[0])} ${f(p2[1])}`;
    }
    return d + 'Z';
  }

  // Wobbly ellipse-ish blob
  function blob(cx, cy, rx, ry, seed, wob, n) {
    const r = rng(seed || 1);
    n = n || 9;
    wob = wob == null ? 0.07 : wob;
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const k = 1 + (r() - 0.5) * 2 * wob;
      pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
    }
    return smooth(pts);
  }

  // Wobbly rounded rectangle
  function wrect(x, y, w, h, rad, seed, wob) {
    const r = rng(seed || 1);
    rad = Math.min(rad == null ? 10 : rad, w / 2, h / 2);
    const j = (wob == null ? 0.012 : wob) * Math.max(8, Math.min(w, h)) * 2;
    const J = v => v + (r() - 0.5) * j;
    const k = rad * 0.29;
    const pts = [
      [x + rad, y], [x + w / 2, y], [x + w - rad, y],
      [x + w - k, y + k], [x + w, y + rad], [x + w, y + h / 2], [x + w, y + h - rad],
      [x + w - k, y + h - k], [x + w - rad, y + h], [x + w / 2, y + h], [x + rad, y + h],
      [x + k, y + h - k], [x, y + h - rad], [x, y + h / 2], [x, y + rad], [x + k, y + k]
    ].map(p => [J(p[0]), J(p[1])]);
    return smooth(pts);
  }

  const S = 'stroke-linecap="round" stroke-linejoin="round"';
  const ink = () => C('ink');

  // ---------- Characters ----------
  /**
   * opts: skin, hair, style ('short'|'long'|'bun'|'curly'|'bald'|'scarf'|'puffs'),
   *       top, bottom, build ('avg'|'round'|'slim'), chair, cane, glasses, seed
   * Returns an SVG <g> string with feet at (0,0), ~110 units tall.
   */
  function person(o) {
    o = Object.assign({ skin: 'skin-2', hair: 'hair-1', style: 'short', top: 'coral', bottom: 'sky', build: 'avg', seed: 3 }, o);
    const skin = C(o.skin), hair = C(o.hair), top = C(o.top), bottom = C(o.bottom), k = ink();
    const bw = o.build === 'round' ? 42 : o.build === 'slim' ? 26 : 32;
    const seated = !!o.chair;
    const hy = seated ? -104 : -92;           // head centre y
    const ty = seated ? -90 : -78;            // torso top
    const th = seated ? 44 : 48;              // torso height
    let g = '';

    if (seated) {
      // wheelchair (back wheel drawn behind)
      g += `<g ${S} stroke="${k}" stroke-width="4" fill="none">
        <circle cx="-4" cy="-24" r="23" fill="${C('paper')}"/>
        <path d="M-4 -47 V-1 M-27 -24 H19 M-20 -40 L12 -8 M-20 -8 L12 -40" stroke-width="2.5" opacity=".6"/>
        <circle cx="-4" cy="-24" r="5" fill="${k}"/>
        <path d="M-18 -48 H22 M-18 -48 V-86 M20 -48 L26 -10 M18 -6 h12"/>
        <circle cx="26" cy="-6" r="6" fill="${C('paper')}"/>
      </g>`;
      // legs: thigh + shin
      g += `<path d="M-6 -52 H22 V-14" fill="none" stroke="${bottom}" stroke-width="13" ${S}/>`;
      g += `<ellipse cx="26" cy="-11" rx="8" ry="4.5" fill="${k}"/>`;
    } else {
      // legs
      g += `<path d="${wrect(-11, -38, 9, 36, 4, o.seed)}" fill="${bottom}" stroke="${k}" stroke-width="2.5"/>`;
      g += `<path d="${wrect(2, -38, 9, 36, 4, o.seed + 1)}" fill="${bottom}" stroke="${k}" stroke-width="2.5"/>`;
      g += `<ellipse cx="-8" cy="-2" rx="8" ry="4.5" fill="${k}"/><ellipse cx="8" cy="-2" rx="8" ry="4.5" fill="${k}"/>`;
    }

    // long hair sits behind body
    if (o.style === 'long') g += `<path d="${wrect(-17, hy - 12, 34, 40, 14, o.seed + 9)}" fill="${hair}"/>`;
    if (o.style === 'scarf') g += `<path d="${blob(0, hy + 6, 21, 25, o.seed + 4, 0.04)}" fill="${hair}" stroke="${k}" stroke-width="2.5"/>`;

    // left arm (static)
    const sx = bw / 2 - 3;
    g += `<path d="M${-sx} ${ty + 8} Q${-sx - 8} ${ty + 24} ${-sx - 5} ${ty + 36}" fill="none" stroke="${top}" stroke-width="10" ${S}/>`;
    g += `<circle cx="${-sx - 5}" cy="${ty + 38}" r="5" fill="${skin}" stroke="${k}" stroke-width="2"/>`;
    // torso
    g += `<path d="${wrect(-bw / 2, ty, bw, th, o.build === 'round' ? 20 : 13, o.seed + 2)}" fill="${top}" stroke="${k}" stroke-width="2.5"/>`;
    // right arm (waves)
    g += `<g class="arm-r"><path d="M${sx} ${ty + 8} Q${sx + 8} ${ty + 24} ${sx + 5} ${ty + 36}" fill="none" stroke="${top}" stroke-width="10" ${S}/>`;
    g += `<circle cx="${sx + 5}" cy="${ty + 38}" r="5" fill="${skin}" stroke="${k}" stroke-width="2"/></g>`;
    if (o.cane) g += `<path d="M${sx + 6} ${ty + 36} L${sx + 12} 0 M${sx + 6} ${ty + 36} q-6 -6 -10 0" fill="none" stroke="${C('wood-d')}" stroke-width="4" ${S}/>`;

    // head
    g += `<circle cx="0" cy="${hy}" r="15" fill="${skin}" stroke="${k}" stroke-width="2.5"/>`;
    // hair
    switch (o.style) {
      case 'short':
      case 'long':
        g += `<path d="M-15 ${hy - 1} Q-15 ${hy - 18} 0 ${hy - 17} Q15 ${hy - 18} 15 ${hy - 1} Q8 ${hy - 10} -2 ${hy - 9} Q-10 ${hy - 9} -15 ${hy - 1}Z" fill="${hair}" stroke="${k}" stroke-width="2"/>`;
        break;
      case 'bun':
        g += `<circle cx="0" cy="${hy - 19}" r="8" fill="${hair}" stroke="${k}" stroke-width="2"/>`;
        g += `<path d="M-15 ${hy - 1} Q-15 ${hy - 17} 0 ${hy - 16} Q15 ${hy - 17} 15 ${hy - 1} Q0 ${hy - 12} -15 ${hy - 1}Z" fill="${hair}" stroke="${k}" stroke-width="2"/>`;
        break;
      case 'curly':
        for (let i = 0; i < 7; i++) {
          const a = Math.PI + (i / 6) * Math.PI;
          g += `<circle cx="${Math.cos(a) * 14}" cy="${hy + Math.sin(a) * 13 - 2}" r="7" fill="${hair}"/>`;
        }
        break;
      case 'puffs':
        g += `<circle cx="-15" cy="${hy - 12}" r="8" fill="${hair}" stroke="${k}" stroke-width="2"/><circle cx="15" cy="${hy - 12}" r="8" fill="${hair}" stroke="${k}" stroke-width="2"/>`;
        g += `<path d="M-14 ${hy - 3} Q0 ${hy - 22} 14 ${hy - 3} Q0 ${hy - 11} -14 ${hy - 3}Z" fill="${hair}"/>`;
        break;
      case 'bald':
        g += `<path d="M-15 ${hy + 1} q2 -7 5 -9 M15 ${hy + 1} q-2 -7 -5 -9" stroke="${hair}" stroke-width="5" fill="none" ${S}/>`;
        break;
      case 'scarf':
        g += `<path d="M-15 ${hy + 2} Q-16 ${hy - 19} 0 ${hy - 19} Q16 ${hy - 19} 15 ${hy + 2}" fill="none" stroke="${hair}" stroke-width="6" ${S}/>`;
        break;
    }
    // face
    g += `<circle cx="-5" cy="${hy}" r="1.9" fill="${k}"/><circle cx="5" cy="${hy}" r="1.9" fill="${k}"/>`;
    g += `<path d="M-5 ${hy + 6} Q0 ${hy + 10} 5 ${hy + 6}" fill="none" stroke="${k}" stroke-width="2" ${S}/>`;
    g += `<circle cx="-9" cy="${hy + 5}" r="2.6" fill="${C('pink')}" opacity=".8"/><circle cx="9" cy="${hy + 5}" r="2.6" fill="${C('pink')}" opacity=".8"/>`;
    if (o.glasses) g += `<g fill="none" stroke="${k}" stroke-width="1.8"><circle cx="-5" cy="${hy}" r="4.5"/><circle cx="5" cy="${hy}" r="4.5"/><path d="M-0.5 ${hy} h1"/></g>`;
    return `<g class="t-idle">${g}</g>`;
  }

  // Simple smiley face for SVG (blocks, blobs, tiles)
  function faceSvg(cx, cy, s, mood) {
    const k = ink();
    let eyes = `<circle cx="${cx - s * 0.35}" cy="${cy - s * 0.1}" r="${s * 0.11}" fill="${k}"/><circle cx="${cx + s * 0.35}" cy="${cy - s * 0.1}" r="${s * 0.11}" fill="${k}"/>`;
    if (mood === 'sleepy') eyes = `<path d="M${cx - s * 0.5} ${cy - s * 0.1} q${s * 0.15} ${s * 0.12} ${s * 0.3} 0 M${cx + s * 0.2} ${cy - s * 0.1} q${s * 0.15} ${s * 0.12} ${s * 0.3} 0" stroke="${k}" stroke-width="${s * 0.09}" fill="none" ${S}/>`;
    const mouth = mood === 'wow'
      ? `<ellipse cx="${cx}" cy="${cy + s * 0.28}" rx="${s * 0.13}" ry="${s * 0.17}" fill="${k}"/>`
      : `<path d="M${cx - s * 0.25} ${cy + s * 0.2} Q${cx} ${cy + s * 0.45} ${cx + s * 0.25} ${cy + s * 0.2}" stroke="${k}" stroke-width="${s * 0.09}" fill="none" ${S}/>`;
    const cheeks = `<circle cx="${cx - s * 0.55}" cy="${cy + s * 0.18}" r="${s * 0.12}" fill="${C('pink-d')}" opacity=".45"/><circle cx="${cx + s * 0.55}" cy="${cy + s * 0.18}" r="${s * 0.12}" fill="${C('pink-d')}" opacity=".45"/>`;
    return eyes + mouth + cheeks;
  }

  // ---------- Toy tile illustrations (viewBox 0 0 200 200) ----------
  function tile(bg, seed, inner) {
    return `<svg viewBox="0 0 200 200" aria-hidden="true"><path d="${blob(100, 100, 92, 88, seed, 0.06, 10)}" fill="${C(bg)}" stroke="${ink()}" stroke-width="5"/>${inner}</svg>`;
  }
  const st = () => `stroke="${ink()}" stroke-width="5" ${S}`;

  const tiles = {
    fish: () => tile('sky', 26,
      `<path d="M22 138 q26 -14 52 0 t52 0 t52 0 L160 172 Q100 198 40 172Z" fill="${C('wood')}" ${st()}/>
       <path d="M52 146 q-14 -22 0 -40 M64 148 q12 -16 2 -34" fill="none" stroke="${C('mint-d')}" stroke-width="8" ${S}/>
       <path d="M136 92 L172 66 Q164 92 172 118Z" fill="${C('coral')}" ${st()}/>
       <path d="${blob(104, 92, 44, 32, 5, 0.04)}" fill="${C('peach')}" ${st()}/>
       <path d="M118 66 q14 26 0 52" fill="none" stroke="${C('coral')}" stroke-width="8" ${S}/>
       <circle cx="82" cy="86" r="6" fill="${ink()}"/><path d="M68 102 q8 7 16 1" fill="none" stroke="${ink()}" stroke-width="4" ${S}/>
       <circle cx="54" cy="56" r="8" fill="${C('paper')}" stroke="${ink()}" stroke-width="4"/><circle cx="70" cy="36" r="5" fill="${C('paper')}" stroke="${ink()}" stroke-width="3"/>`),
    garden: () => {
      let petals = '';
      for (let i = 0; i < 9; i++) petals += `<ellipse cx="100" cy="42" rx="11" ry="19" fill="${C('butter-d')}" stroke="${ink()}" stroke-width="4" transform="rotate(${i * 40} 100 72)"/>`;
      return tile('mint', 27,
        `<path d="M100 90 V152" stroke="${C('sage-d')}" stroke-width="10" ${S}/>
         <path d="M100 136 q-30 -24 -40 0 q18 14 40 0Z M100 128 q28 -26 40 -4 q-14 16 -40 4Z" fill="${C('sage')}" stroke="${ink()}" stroke-width="4" ${S}/>
         <path d="M26 148 Q100 128 174 148 L160 174 Q100 196 40 174Z" fill="${C('wood-d')}" ${st()}/>
         ${petals}<circle cx="100" cy="72" r="22" fill="${C('wood')}" ${st()}/>${faceSvg(100, 72, 14)}`);
    },
    kitchen: () => tile('peach', 28,
      `<path d="M78 48 q-10 -12 0 -22 M104 44 q-10 -12 0 -22 M130 48 q-10 -12 0 -22" fill="none" stroke="${C('paper')}" stroke-width="7" ${S}/>
       <path d="M38 96 h-14 M162 96 h14" stroke="${ink()}" stroke-width="12" ${S}/>
       <path d="M42 78 H158 V130 Q156 162 124 162 H76 Q44 162 42 130Z" fill="${C('coral')}" ${st()}/>
       <ellipse cx="100" cy="78" rx="58" ry="18" fill="${C('butter')}" ${st()}/>
       <path d="M66 78 l18 -16 l8 14Z" fill="${C('peach-d')}" stroke="${ink()}" stroke-width="4" stroke-linejoin="round"/><circle cx="118" cy="74" r="10" fill="${C('mint-d')}" stroke="${ink()}" stroke-width="4"/>
       ${faceSvg(100, 122, 22)}`),
    monster: () => tile('lilac', 29,
      `<path d="M74 58 L62 26 L92 48Z M126 58 L138 26 L108 48Z" fill="${C('butter')}" ${st()}/>
       <path d="${blob(100, 108, 56, 60, 6, 0.05, 11)}" fill="${C('mint')}" ${st()}/>
       <circle cx="100" cy="88" r="24" fill="#fff" ${st()}/><circle cx="104" cy="90" r="10" fill="${ink()}"/>
       <path d="M70 126 Q100 158 130 126Z" fill="${C('coral-d')}" ${st()}/><path d="M82 127 l6 10 l6 -10Z M106 127 l6 10 l6 -10Z" fill="#fff" stroke="${ink()}" stroke-width="3" stroke-linejoin="round"/>`),
    shapes: () => tile('butter', 30,
      `<path d="${wrect(30, 48, 140, 108, 18, 5)}" fill="${C('wood')}" ${st()}/>
       <circle cx="72" cy="86" r="22" fill="${C('wood-d')}" stroke="${ink()}" stroke-width="4"/>
       <path d="M112 66 h36 v36 h-36Z" fill="${C('sky')}" ${st()}/>${faceSvg(130, 84, 12)}
       <path d="M70 118 l24 28 h-48Z" fill="${C('mint')}" stroke="${ink()}" stroke-width="4" stroke-linejoin="round"/>
       <g transform="rotate(12 134 138)"><path d="M134 112 l8 17 l18 2 l-13 13 l3 18 l-16 -9 l-16 9 l3 -18 l-13 -13 l18 -2Z" fill="${C('pink')}" ${st()}/></g>`),
    bubbles: () => tile('sky', 21,
      `<circle cx="78" cy="112" r="38" fill="${C('pink')}" opacity=".9" ${st()}/><circle cx="130" cy="78" r="28" fill="${C('butter')}" ${st()}/>
       <circle cx="138" cy="136" r="20" fill="${C('mint')}" ${st()}/><ellipse cx="64" cy="98" rx="9" ry="5" fill="#fff" transform="rotate(-40 64 98)"/>
       <ellipse cx="122" cy="70" rx="6" ry="3.5" fill="#fff" transform="rotate(-40 122 70)"/>${faceSvg(80, 116, 14)}`),
    animals: () => tile('butter', 22,
      `<ellipse cx="100" cy="106" rx="56" ry="52" fill="${C('pink')}" ${st()}/><path d="M58 70 L48 38 L82 56Z M142 70 L152 38 L118 56Z" fill="${C('pink-d')}" ${st()}/>
       <ellipse cx="100" cy="124" rx="24" ry="18" fill="${C('pink-d')}" ${st()}/><circle cx="92" cy="124" r="3.5" fill="${ink()}"/><circle cx="108" cy="124" r="3.5" fill="${ink()}"/>
       <circle cx="80" cy="94" r="6" fill="${ink()}"/><circle cx="120" cy="94" r="6" fill="${ink()}"/>`),
    twinkle: () => tile('night', 23,
      `<path d="M100 38 L113 78 L156 78 L121 102 L134 144 L100 119 L66 144 L79 102 L44 78 L87 78Z" fill="${C('butter')}" ${st()}/>
       <circle cx="48" cy="150" r="7" fill="${C('paper')}"/><circle cx="156" cy="46" r="6" fill="${C('paper')}"/><circle cx="160" cy="146" r="5" fill="${C('pink')}"/>${faceSvg(100, 92, 12, 'sleepy')}`),
    piano: () => tile('coral', 24,
      `<path d="${wrect(34, 70, 132, 80, 12, 4)}" fill="${C('paper')}" ${st()}/>
       <path d="M64 72 v76 M94 72 v76 M124 72 v76 M154 72 v76" stroke="${ink()}" stroke-width="4" fill="none"/>
       <rect x="54" y="72" width="20" height="44" rx="5" fill="${C('lilac-d')}" ${st()}/><rect x="84" y="72" width="20" height="44" rx="5" fill="${C('sky-d')}" ${st()}/><rect x="114" y="72" width="20" height="44" rx="5" fill="${C('mint-d')}" ${st()}/>
       <circle cx="150" cy="44" r="9" fill="${C('butter')}" ${st()}/>`),
    blocks: () => tile('pink', 11,
      `<path d="${wrect(38, 118, 124, 46, 12, 5)}" fill="${C('butter')}" ${st()}/>${faceSvg(100, 140, 16)}
       <g transform="rotate(-6 96 96)"><path d="${wrect(70, 70, 54, 50, 12, 7)}" fill="${C('mint')}" ${st()}/>${faceSvg(97, 95, 13, 'wow')}</g>
       <path d="M100 26 L134 70 Q100 76 66 70 Z" fill="${C('sky')}" ${st()}/>${faceSvg(100, 58, 8, 'sleepy')}`),
    doodle: () => tile('lilac', 12,
      `<g transform="rotate(-7 100 100)"><path d="${wrect(38, 44, 124, 112, 12, 3)}" fill="${C('paper')}" ${st()}/>
       <path d="M58 120 q14 -40 30 -6 t30 -10 t24 -14" fill="none" stroke="${C('coral-d')}" stroke-width="9" ${S}/>
       <path d="M60 80 q20 -18 34 4" fill="none" stroke="${C('sky-d')}" stroke-width="9" ${S}/>
       <circle cx="132" cy="74" r="12" fill="${C('butter-d')}"/></g>
       <g transform="rotate(38 150 140)"><path d="${wrect(140, 96, 22, 74, 6, 4)}" fill="${C('peach-d')}" ${st()}/><path d="M140 170 L151 190 L162 170Z" fill="${C('peach')}" ${st()}/></g>`),
    blobs: () => tile('mint', 13,
      `<path d="M30 140 Q100 116 170 140" fill="none" stroke="${C('mint-d')}" stroke-width="6" ${S}/>
       <path d="${blob(62, 104, 26, 24, 4, 0.08)}" fill="${C('pink')}" ${st()}/>${faceSvg(62, 104, 12)}
       <path d="${blob(102, 74, 24, 22, 8, 0.08)}" fill="${C('butter')}" ${st()}/>${faceSvg(102, 74, 11, 'wow')}
       <path d="${blob(142, 104, 26, 24, 2, 0.08)}" fill="${C('sky')}" ${st()}/>${faceSvg(142, 104, 12)}
       <circle cx="58" cy="52" r="7" fill="${ink()}"/><path d="M65 52 V28 l12 4" fill="none" ${st()}/>
       <circle cx="150" cy="46" r="7" fill="${ink()}"/><path d="M157 46 V22 l12 4" fill="none" ${st()}/>`),
    town: () => tile('sky', 14,
      `<circle cx="146" cy="58" r="20" fill="${C('butter')}" ${st()}/>
       <path d="M18 150 Q100 120 182 150 L170 170 Q100 196 30 170Z" fill="${C('grass')}" ${st()}/>
       <path d="${wrect(52, 92, 74, 64, 8, 9)}" fill="${C('peach')}" ${st()}/>
       <path d="M44 96 L89 56 L134 96Z" fill="${C('coral')}" ${st()}/>
       <path d="${wrect(78, 118, 22, 38, 8, 2)}" fill="${C('lilac')}" ${st()}/>
       <path d="${wrect(104, 106, 16, 16, 4, 3)}" fill="${C('butter')}" ${st()}/>
       <path d="${blob(152, 116, 18, 20, 5, 0.1)}" fill="${C('sage')}" ${st()}/><path d="M152 136 V156" ${st()}/>`),
    busy: () => tile('peach', 15,
      `<path d="${wrect(34, 46, 132, 108, 16, 6)}" fill="${C('wood')}" ${st()}/>
       <circle cx="72" cy="80" r="15" fill="${C('butter')}" ${st()}/>
       <path d="${wrect(60, 104, 24, 36, 7, 3)}" fill="${C('paper')}" ${st()}/><path d="${wrect(65, 106, 14, 16, 5, 4)}" fill="${C('coral')}" ${st()}/>
       <circle cx="128" cy="84" r="20" fill="${C('sky')}" ${st()}/><path d="M128 84 L128 68" ${st()}/>
       <circle cx="128" cy="130" r="13" fill="${C('pink')}" ${st()}/>`),
    wheel: () => {
      const cols = ['pink', 'mint', 'butter', 'sky', 'peach', 'lilac', 'teal', 'coral'];
      let w = '';
      cols.forEach((c, i) => {
        const a0 = (i / 8) * Math.PI * 2 - Math.PI / 2, a1 = a0 + Math.PI / 4;
        const x0 = 100 + 58 * Math.cos(a0), y0 = 108 + 58 * Math.sin(a0);
        const x1 = 100 + 58 * Math.cos(a1), y1 = 108 + 58 * Math.sin(a1);
        w += `<path d="M100 108 L${x0.toFixed(1)} ${y0.toFixed(1)} A58 58 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}Z" fill="${C(c)}" stroke="${ink()}" stroke-width="4" stroke-linejoin="round"/>`;
      });
      return tile('butter', 25,
        `<circle cx="100" cy="108" r="64" fill="${C('paper')}" ${st()}/>${w}
         <circle cx="100" cy="108" r="12" fill="${C('butter')}" ${st()}/>
         <path d="M88 34 Q100 24 112 34 L100 56Z" fill="${C('coral')}" ${st()}/>`);
    },
    marbles: () => tile('teal', 16,
      `<path d="${wrect(30, 62, 96, 14, 7, 2)}" transform="rotate(14 78 69)" fill="${C('wood')}" ${st()}/>
       <path d="${wrect(76, 112, 96, 14, 7, 3)}" transform="rotate(-14 124 119)" fill="${C('wood')}" ${st()}/>
       <circle cx="50" cy="46" r="13" fill="${C('coral')}" ${st()}/>
       <circle cx="150" cy="96" r="11" fill="${C('butter')}" ${st()}/>
       <circle cx="80" cy="160" r="13" fill="${C('lilac')}" ${st()}/>
       <path d="M150 138 q-14 0 -14 20 h28 q0 -20 -14 -20Z" fill="${C('butter-d')}" ${st()}/>`)
  };

  // ---------- Small icons ----------
  const icons = {
    home: () => `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M12 30 L32 12 L52 30" fill="none" stroke="${ink()}" stroke-width="6" ${S}/><path d="${wrect(18, 28, 28, 24, 6, 2)}" fill="${C('coral')}" stroke="${ink()}" stroke-width="5"/><path d="${wrect(28, 38, 9, 14, 4, 1)}" fill="${C('paper')}" stroke="${ink()}" stroke-width="3"/></svg>`,
    grown: () => `<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="20" fill="${C('cream-2')}"/><circle class="ring" cx="24" cy="24" r="20" fill="none" stroke="${C('ink')}" stroke-width="4" transform="rotate(-90 24 24)"/><circle cx="17" cy="24" r="3" fill="${C('ink-soft')}"/><circle cx="24" cy="24" r="3" fill="${C('ink-soft')}"/><circle cx="31" cy="24" r="3" fill="${C('ink-soft')}"/></svg>`
  };

  // ---------- Bedtime scene (play timer) ----------
  function sleepScene() {
    const r = rng(12);
    let s = '';
    for (let i = 0; i < 46; i++) {
      s += `<circle class="sleep-star" style="animation-delay:-${(r() * 4).toFixed(1)}s" cx="${(r() * 1600).toFixed(0)}" cy="${(r() * 900).toFixed(0)}" r="${(2 + r() * 4).toFixed(1)}" fill="${C('butter')}"/>`;
    }
    const cloud = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})" fill="${C('paper')}"><circle cx="-130" cy="8" r="52"/><circle cx="-52" cy="-26" r="76"/><circle cx="52" cy="-8" r="66"/><circle cx="134" cy="14" r="46"/><rect x="-170" y="6" width="340" height="54" rx="27"/></g>`;
    return `<svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${s}
      <g class="sleep-moon"><circle cx="800" cy="420" r="230" fill="${C('butter')}" opacity=".12"/>
        <path d="${blob(800, 420, 170, 168, 4, 0.02, 12)}" fill="${C('butter')}" stroke="${ink()}" stroke-width="9"/>
        <circle cx="700" cy="350" r="20" fill="${C('butter-d')}" opacity=".5"/><circle cx="890" cy="520" r="26" fill="${C('butter-d')}" opacity=".5"/><circle cx="880" cy="320" r="13" fill="${C('butter-d')}" opacity=".5"/>
        ${faceSvg(800, 420, 100, 'sleepy')}
        <path d="M660 330 Q720 170 900 210 Q990 236 1010 330 Q900 262 660 330Z" fill="${C('lilac')}" stroke="${ink()}" stroke-width="9" stroke-linejoin="round"/>
        <circle cx="1014" cy="344" r="26" fill="${C('paper')}" stroke="${ink()}" stroke-width="8"/></g>
      ${cloud(560, 700, 1)}${cloud(1010, 716, 1.2)}</svg>`;
  }

  // ---------- Floor decoration ----------
  function floor(w, h) {
    const r = rng(42);
    let g = `<path d="${blob(w * 0.5, h * 0.56, w * 0.42, h * 0.36, 7, 0.05, 12)}" fill="${C('cream-2')}"/>`;
    g += `<path d="${blob(w * 0.5, h * 0.56, w * 0.36, h * 0.29, 3, 0.05, 12)}" fill="none" stroke="${C('peach')}" stroke-width="6" stroke-dasharray="2 16" stroke-linecap="round" opacity=".7"/>`;
    const cols = ['pink', 'mint', 'sky', 'butter', 'lilac'];
    for (let i = 0; i < 26; i++) {
      g += `<circle cx="${r() * w}" cy="${r() * h}" r="${3 + r() * 5}" fill="${C(cols[i % 5])}" opacity=".5"/>`;
    }
    return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">${g}</svg>`;
  }

  PR.art = { rng, smooth, blob, wrect, person, faceSvg, tiles, icons, floor, sleepScene, S };
})();
