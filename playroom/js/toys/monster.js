/* =========================================================
   Toy 15 - Monster Maker
   Tap any part of the monster, or a button at the side, to swap
   it for another. The dice makes a surprise, the note makes it
   dance and the frame keeps its picture.
   ========================================================= */
(function () {
  'use strict';
  const PR = window.PR = window.PR || {};
  PR.toys = PR.toys || {};

  const KEY = 'monster';
  const C = n => PR.color(n);
  const COLORS = ['mint', 'pink', 'sky', 'butter', 'lilac', 'peach', 'coral', 'teal'];
  const st = w => `stroke="${C('ink')}" stroke-width="${w || 7}" stroke-linecap="round" stroke-linejoin="round"`;

  // Bodies: path, where the eyes/mouth sit, top of the head, arm height, foot spread
  const BODIES = [
    { d: () => PR.art.blob(200, 230, 118, 116, 6, 0.04, 11), eye: 190, mouth: 262, top: 120, w: 112, foot: 46 },
    { d: () => 'M96 340 V210 Q96 104 200 104 Q304 104 304 210 V340 Q280 356 260 336 Q230 358 200 338 Q170 358 140 336 Q120 356 96 340Z', eye: 192, mouth: 262, top: 106, w: 104, foot: 52 },
    { d: () => 'M200 104 Q250 104 262 176 Q338 236 312 306 Q290 348 200 348 Q110 348 88 306 Q62 236 138 176 Q150 104 200 104Z', eye: 186, mouth: 268, top: 106, w: 120, foot: 58 },
    { d: () => PR.art.wrect(84, 118, 232, 224, 44, 4, 0.01), eye: 194, mouth: 266, top: 120, w: 116, foot: 60 },
    { d: () => {
      const pts = [];
      for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, r = i % 2 ? 128 : 108; pts.push([200 + Math.cos(a) * r, 230 + Math.sin(a) * r]); }
      return PR.art.smooth(pts);
    }, eye: 190, mouth: 262, top: 112, w: 116, foot: 46 }
  ];

  const ball = (x, y, r, p) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" ${st(6)}/><circle class="m-pupil" cx="${x + 2}" cy="${y + 2}" r="${p || r * 0.45}" fill="${C('ink')}"/><circle cx="${x + r * 0.22}" cy="${y - r * 0.18}" r="${r * 0.14}" fill="#fff"/>`;
  const EYES = [
    y => ball(162, y, 26) + ball(238, y, 26),
    y => ball(200, y, 42, 18),
    y => ball(146, y + 8, 21) + ball(200, y - 14, 24) + ball(254, y + 8, 21),
    y => `<path d="M136 ${y} q24 24 48 0 M216 ${y} q24 24 48 0" fill="none" ${st(8)}/><path d="M140 ${y + 10} l-8 8 M160 ${y + 14} v11 M240 ${y + 14} v11 M260 ${y + 10} l8 8" fill="none" ${st(5)}/>`,
    y => [160, 240].map(x => `<path d="M${x} ${y - 28} l8 18 l20 2 l-15 13 l5 20 l-18 -11 l-18 11 l5 -20 l-15 -13 l20 -2Z" fill="${C('butter')}" ${st(6)}/><circle cx="${x}" cy="${y - 1}" r="6" fill="${C('ink')}"/>`).join(''),
    y => `<path d="M170 ${y + 10} L150 ${y - 64} M230 ${y + 10} L250 ${y - 64}" fill="none" ${st(9)}/>` + ball(148, y - 74, 24) + ball(252, y - 74, 24),
    y => ball(166, y, 32) + ball(246, y + 6, 18),
    y => `<g fill="${C('sky')}" fill-opacity=".45" ${st(7)}><circle cx="160" cy="${y}" r="32"/><circle cx="240" cy="${y}" r="32"/><path d="M192 ${y - 4} q8 -8 16 0" fill="none"/></g><circle cx="162" cy="${y + 2}" r="9" fill="${C('ink')}"/><circle cx="242" cy="${y + 2}" r="9" fill="${C('ink')}"/>`
  ];
  const MOUTHS = [
    y => `<path d="M160 ${y} Q200 ${y + 42} 240 ${y}" fill="none" ${st(8)}/>`,
    y => `<path d="M148 ${y - 6} H252 Q246 ${y + 52} 200 ${y + 52} Q154 ${y + 52} 148 ${y - 6}Z" fill="${C('coral-d')}" ${st()}/><path d="M166 ${y - 5} l9 17 l9 -17Z M216 ${y - 5} l9 17 l9 -17Z" fill="#fff" ${st(5)}/><ellipse cx="200" cy="${y + 40}" rx="24" ry="9" fill="${C('pink')}"/>`,
    y => `<path d="M158 ${y} Q200 ${y + 30} 242 ${y}" fill="none" ${st(8)}/><path d="M196 ${y + 14} q0 36 18 34 q18 -2 12 -40Z" fill="${C('pink-d')}" ${st(6)}/>`,
    y => `<ellipse cx="200" cy="${y + 14}" rx="19" ry="23" fill="${C('coral-d')}" ${st()}/>`,
    y => `<path d="M144 ${y + 6} l19 15 l19 -15 l18 15 l18 -15 l19 15 l19 -15" fill="none" ${st(8)}/>`,
    y => `<path d="M150 ${y - 2} Q200 ${y - 14} 250 ${y - 2} Q256 ${y + 38} 200 ${y + 38} Q144 ${y + 38} 150 ${y - 2}Z" fill="#fff" ${st()}/><path d="M176 ${y - 6} V${y + 36} M200 ${y - 8} V${y + 38} M224 ${y - 6} V${y + 36} M148 ${y + 15} H252" ${st(4)}/>`,
    y => `<path d="M200 ${y + 4} q-22 28 -42 4 M200 ${y + 4} q22 28 42 4" fill="none" ${st(8)}/><path d="M186 ${y - 12} h28 l-14 16Z" fill="${C('pink-d')}" ${st(5)}/>`
  ];
  // y = top of the head
  const TOPS = [
    y => `<path d="M146 ${y + 16} Q118 ${y - 14} 124 ${y - 54} Q160 ${y - 34} 176 ${y + 2}Z M254 ${y + 16} Q282 ${y - 14} 276 ${y - 54} Q240 ${y - 34} 224 ${y + 2}Z" fill="${C('butter')}" ${st()}/>`,
    y => `<path d="M176 ${y + 4} Q168 ${y - 40} 142 ${y - 48} M224 ${y + 4} Q232 ${y - 40} 258 ${y - 48}" fill="none" ${st(8)}/><circle cx="140" cy="${y - 52}" r="15" fill="${C('coral')}" ${st(6)}/><circle cx="260" cy="${y - 52}" r="15" fill="${C('coral')}" ${st(6)}/>`,
    y => `<path d="M160 ${y + 8} L200 ${y - 82} L240 ${y + 8} Q200 ${y + 22} 160 ${y + 8}Z" fill="${C('pink')}" ${st()}/><circle cx="188" cy="${y - 12}" r="7" fill="${C('butter')}"/><circle cx="212" cy="${y - 26}" r="6" fill="${C('sky-d')}"/><circle cx="214" cy="${y}" r="6" fill="${C('mint-d')}"/><circle cx="200" cy="${y - 84}" r="13" fill="${C('butter')}" ${st(6)}/>`,
    y => `<path d="M148 ${y + 10} L142 ${y - 46} L172 ${y - 20} L200 ${y - 60} L228 ${y - 20} L258 ${y - 46} L252 ${y + 10} Q200 ${y + 24} 148 ${y + 10}Z" fill="${C('butter-d')}" ${st()}/><circle cx="200" cy="${y - 10}" r="8" fill="${C('coral-d')}"/><circle cx="170" cy="${y - 4}" r="6" fill="${C('sky-d')}"/><circle cx="230" cy="${y - 4}" r="6" fill="${C('sky-d')}"/>`,
    y => `<path d="M140 ${y + 24} Q130 ${y - 30} 160 ${y - 18} Q158 ${y - 62} 188 ${y - 36} Q200 ${y - 78} 216 ${y - 36} Q246 ${y - 60} 242 ${y - 16} Q272 ${y - 26} 260 ${y + 24} Q200 ${y - 14} 140 ${y + 24}Z" fill="${C('lilac-d')}" ${st()}/>`,
    y => `<path d="M200 ${y - 4} Q148 ${y - 54} 142 ${y - 8} Q140 ${y + 34} 200 ${y - 4} Q252 ${y - 54} 258 ${y - 8} Q260 ${y + 34} 200 ${y - 4}Z" fill="${C('coral')}" ${st()}/><circle cx="200" cy="${y - 4}" r="14" fill="${C('coral-d')}" ${st(6)}/>`,
    y => `<path d="M200 ${y + 6} V${y - 34}" stroke="${C('sage-d')}" stroke-width="9" stroke-linecap="round"/>${[0, 1, 2, 3, 4].map(i => { const a = i * Math.PI * 0.4 - Math.PI / 2; return `<circle cx="${200 + Math.cos(a) * 19}" cy="${y - 52 + Math.sin(a) * 19}" r="15" fill="${C('pink')}" ${st(5)}/>`; }).join('')}<circle cx="200" cy="${y - 52}" r="12" fill="${C('butter')}" ${st(5)}/>`,
    y => `<path d="M128 ${y + 34} Q92 ${y - 60} 142 ${y - 72} Q176 ${y - 60} 172 ${y + 6}Z M272 ${y + 34} Q308 ${y - 60} 258 ${y - 72} Q224 ${y - 60} 228 ${y + 6}Z" fill="${C('paper')}" ${st()}/><path d="M138 ${y - 2} Q128 ${y - 46} 146 ${y - 50} M262 ${y - 2} Q272 ${y - 46} 254 ${y - 50}" fill="none" stroke="${C('pink')}" stroke-width="13" stroke-linecap="round"/>`
  ];
  const SKINS = [
    () => '',
    c => [[118, 200, 13], [282, 180, 15], [124, 292, 16], [286, 296, 12], [150, 330, 10], [200, 134, 11], [252, 332, 13]].map(q => `<circle cx="${q[0]}" cy="${q[1]}" r="${q[2]}" fill="${c}"/>`).join(''),
    c => [136, 190, 244, 298, 352].map(y => `<path d="M50 ${y} q38 -20 75 0 t75 0 t75 0 t75 0" fill="none" stroke="${c}" stroke-width="15"/>`).join(''),
    () => `<ellipse cx="200" cy="318" rx="78" ry="82" fill="${C('paper')}" opacity=".8"/>`,
    c => [[116, 214], [284, 208], [140, 306], [262, 312], [200, 142]].map(q => `<path transform="translate(${q[0]} ${q[1]})" d="M0 14 C-26 -4 -14 -22 0 -8 C14 -22 26 -4 0 14Z" fill="${c}"/>`).join('')
  ];

  const PARTS = {
    color: COLORS.length, body: BODIES.length, skin: SKINS.length,
    top: TOPS.length, eyes: EYES.length, mouth: MOUTHS.length
  };
  // A little dance tune: [pentatonic step, beat]
  const TUNE = [0, 2, 4, 2, 5, 4, 2, 4, 0, 2, 4, 2, 3, 2, 1, 0];

  let root, wrap, stageEl, m, dancing = 0;
  const btns = {};
  const timers = [];
  const L = PR.util.listeners();
  let saveDeb = null;

  function monsterSvg(o) {
    const b = BODIES[o.body], col = COLORS[o.color], c = C(col), dark = C(col + '-d');
    const arm = (d, cls) => `<g class="${cls}"><path d="M${200 + d * (b.w - 14)} 252 Q${200 + d * (b.w + 36)} 262 ${200 + d * (b.w + 46)} 216" fill="none" stroke="${C('ink')}" stroke-width="34" stroke-linecap="round"/><path d="M${200 + d * (b.w - 14)} 252 Q${200 + d * (b.w + 36)} 262 ${200 + d * (b.w + 46)} 216" fill="none" stroke="${c}" stroke-width="21" stroke-linecap="round"/></g>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" aria-hidden="true">
      <ellipse cx="200" cy="378" rx="112" ry="13" fill="${C('ink')}" opacity=".14"/>
      <g class="m-all">
        ${arm(-1, 'm-arm l')}${arm(1, 'm-arm r')}
        <g data-part="body"><ellipse cx="${200 - b.foot}" cy="362" rx="34" ry="19" fill="${dark}" ${st()}/><ellipse cx="${200 + b.foot}" cy="362" rx="34" ry="19" fill="${dark}" ${st()}/></g>
        <g data-part="top">${o.top === 0 || o.top === 7 ? TOPS[o.top](b.top) : ''}</g>
        <g data-part="color"><path d="${b.d()}" fill="${c}" ${st()}/>
          <clipPath id="m-clip"><path d="${b.d()}"/></clipPath><g clip-path="url(#m-clip)">${SKINS[o.skin](dark)}</g>
          <path d="${b.d()}" fill="none" ${st()}/></g>
        <g data-part="top">${o.top === 0 || o.top === 7 ? '' : TOPS[o.top](b.top)}</g>
        <circle cx="128" cy="${b.eye + 46}" r="15" fill="${C('pink')}" opacity=".85"/><circle cx="272" cy="${b.eye + 46}" r="15" fill="${C('pink')}" opacity=".85"/>
        <g data-part="mouth"><rect x="135" y="${b.mouth - 14}" width="130" height="74" fill="transparent"/>${MOUTHS[o.mouth](b.mouth)}</g>
        <g data-part="eyes" class="m-eyes"><rect x="122" y="${b.eye - 40}" width="156" height="76" fill="transparent"/>${EYES[o.eyes](b.eye)}</g>
      </g></svg>`;
  }

  // Button faces preview the part as it is now
  function iconFor(part) {
    const y = 200;
    const box = (vb, inner) => `<svg viewBox="${vb}" aria-hidden="true">${inner}</svg>`;
    const col = COLORS[m.color];
    switch (part) {
      case 'color': return box('0 0 100 100', `<path d="M50 12 Q84 52 84 66 A34 30 0 0 1 16 66 Q16 52 50 12Z" fill="${C(col)}" ${st(7)}/><ellipse cx="36" cy="66" rx="7" ry="12" fill="#fff" opacity=".6"/>`);
      case 'body': return box('50 74 300 300', `<path d="${BODIES[m.body].d()}" fill="${C('paper')}" ${st(16)}/>`);
      case 'skin': return box('70 100 260 260', `<clipPath id="m-ic"><circle cx="200" cy="230" r="112"/></clipPath><circle cx="200" cy="230" r="112" fill="${C(col)}"/><g clip-path="url(#m-ic)">${SKINS[m.skin](C(col + '-d'))}</g><circle cx="200" cy="230" r="112" fill="none" ${st(16)}/>`);
      case 'top': return box('96 104 208 150', TOPS[m.top](y));
      case 'eyes': return box(m.eyes === 5 ? '110 96 180 130' : '110 146 180 108', EYES[m.eyes](y));
      case 'mouth': return box('130 172 140 100', MOUTHS[m.mouth](y));
      case 'dice': return box('0 0 100 100', `<g transform="rotate(-10 50 50)"><rect x="16" y="16" width="68" height="68" rx="16" fill="${C('paper')}" ${st(7)}/><circle cx="34" cy="34" r="6.5" fill="${C('coral-d')}"/><circle cx="66" cy="34" r="6.5" fill="${C('coral-d')}"/><circle cx="50" cy="50" r="6.5" fill="${C('coral-d')}"/><circle cx="34" cy="66" r="6.5" fill="${C('coral-d')}"/><circle cx="66" cy="66" r="6.5" fill="${C('coral-d')}"/></g>`);
      case 'dance': return box('0 0 100 100', `<path d="M38 72 V24 L78 16 V62" fill="none" ${st(8)}/><ellipse cx="28" cy="74" rx="13" ry="10" fill="${C('lilac-d')}" ${st(6)}/><ellipse cx="68" cy="64" rx="13" ry="10" fill="${C('lilac-d')}" ${st(6)}/>`);
      default: return box('0 0 100 100', `<rect x="12" y="18" width="76" height="64" rx="9" fill="${C('wood')}" ${st(7)}/><rect x="25" y="30" width="50" height="40" rx="4" fill="${C('paper')}" ${st(5)}/><circle cx="42" cy="46" r="4" fill="${C('ink')}"/><circle cx="58" cy="46" r="4" fill="${C('ink')}"/><path d="M40 56 q10 9 20 0" fill="none" ${st(5)}/>`);
    }
  }

  function render(jump) {
    stageEl.innerHTML = monsterSvg(m);
    Object.keys(btns).forEach(k => { btns[k].innerHTML = iconFor(k); });
    if (jump) {
      stageEl.classList.remove('jump');
      void stageEl.offsetWidth;
      stageEl.classList.add('jump');
    }
  }

  function next(part) {
    m[part] = (m[part] + 1) % PARTS[part];
    const i = Object.keys(PARTS).indexOf(part);
    PR.audio.pop(0.8 + i * 0.1);
    PR.audio.boop(m[part]);
    render(true);
    saveDeb();
  }

  function dice() {
    Object.keys(PARTS).forEach(k => {
      let v; do { v = Math.floor(Math.random() * PARTS[k]); } while (v === m[k]);
      m[k] = v;
    });
    PR.audio.whoosh(); PR.audio.sparkle();
    render(true);
    const r = stageEl.getBoundingClientRect(), rr = root.getBoundingClientRect();
    PR.fx.burst(root, r.left + r.width / 2 - rr.left, r.top + r.height / 2 - rr.top, null, 20);
    saveDeb();
  }

  function stopDance() {
    timers.splice(0).forEach(clearTimeout);
    dancing = 0;
    stageEl.classList.remove('dance');
  }
  function dance() {
    if (dancing) { stopDance(); PR.audio.down(); return; }
    dancing = 1;
    stageEl.classList.add('dance');
    const beat = 260;
    for (let i = 0; i < 32; i++) {
      timers.push(setTimeout(() => {
        PR.audio.instrument('mint', PR.audio.freqOf(TUNE[i % 16]));
        if (i % 4 === 0) PR.audio.drum();
        if (i % 4 === 2) PR.audio.shaker();
        if (i % 8 === 0) PR.audio.instrument('lilac', PR.audio.freqOf([0, 3][(i / 8) % 2]));
      }, i * beat));
    }
    timers.push(setTimeout(stopDance, 32 * beat));
  }

  // The SVG has every color written into it, so it can be painted straight to a PNG
  function photo() {
    PR.audio.click(1); PR.audio.sparkle();
    wrap.classList.remove('flash'); void wrap.offsetWidth; wrap.classList.add('flash');
    const img = new Image();
    const bg = C(COLORS[(m.color + 3) % COLORS.length]);
    img.onload = () => {
      try {
        const c = document.createElement('canvas');
        c.width = 800; c.height = 600;
        const g = c.getContext('2d');
        g.fillStyle = bg; g.fillRect(0, 0, 800, 600);
        g.drawImage(img, 115, 25, 570, 570);
        PR.gallery.add(c.toDataURL('image/png'));
      } catch (e) { /* ignore */ }
    };
    const svg = monsterSvg(m).replace('<svg ', '<svg width="570" height="570" overflow="visible" ');
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  function button(part, fn) {
    const b = document.createElement('button');
    b.className = 'mo-btn' + (part === 'dice' || part === 'dance' || part === 'photo' ? ' act' : '');
    b.setAttribute('aria-label', part);
    L.on(b, 'pointerdown', e => {
      e.preventDefault();
      fn();
      const p = PR.util.local(e, root);
      PR.fx.ripple(root, p.x, p.y, C('paper'));
    });
    btns[part] = b;
    return b;
  }

  PR.toys.monster = {
    init(container) {
      root = container;
      m = { color: 0, body: 0, skin: 1, top: 0, eyes: 0, mouth: 1 };
      const saved = PR.store.get(KEY, null) || {};
      Object.keys(PARTS).forEach(k => { if (Number.isInteger(saved[k]) && saved[k] >= 0 && saved[k] < PARTS[k]) m[k] = saved[k]; });
      wrap = document.createElement('div');
      wrap.className = 'mo';
      const left = document.createElement('div'), right = document.createElement('div'), acts = document.createElement('div');
      left.className = right.className = 'mo-side';
      acts.className = 'mo-acts';
      ['color', 'body', 'skin'].forEach(p => left.appendChild(button(p, () => next(p))));
      ['top', 'eyes', 'mouth'].forEach(p => right.appendChild(button(p, () => next(p))));
      acts.append(button('dance', dance), button('dice', dice), button('photo', photo));
      stageEl = document.createElement('div');
      stageEl.className = 'mo-stage';
      wrap.append(left, stageEl, right, acts);
      root.appendChild(wrap);
      saveDeb = PR.util.debounce(() => PR.toys.monster.save(), 600);
      L.on(stageEl, 'pointerdown', e => {
        e.preventDefault();
        const t = e.target.closest('[data-part]');
        const p = PR.util.local(e, root);
        PR.fx.ripple(root, p.x, p.y, C('paper'));
        if (t) next(t.dataset.part);
        else { PR.audio.boing(); render(true); }
      });
      dancing = 0;
      render(false);
    },
    save() { if (m) PR.store.set(KEY, m); },
    destroy() {
      stopDance();
      saveDeb.cancel();
      this.save();
      L.off();
      Object.keys(btns).forEach(k => delete btns[k]);
      if (wrap) wrap.remove();
      root = wrap = stageEl = null;
    }
  };
})();
