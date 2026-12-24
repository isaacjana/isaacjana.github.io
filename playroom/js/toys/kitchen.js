/* =========================================================
   Toy 14 - Soup Kitchen
   Drag (or tap) food into the pot, stir it round, then tap the
   bowl to feed a hungry friend. Any recipe is delicious.
   ========================================================= */
(function () {
  'use strict';
  const PR = window.PR = window.PR || {};
  PR.toys = PR.toys || {};

  const TAU = Math.PI * 2;
  const C = n => PR.color(n);
  const MAX_IN_POT = 9;
  const POT = { x: 370, y: 236, rx: 158, ry: 46 };   // soup surface, in scene units
  const st = w => `stroke="${C('ink')}" stroke-width="${w || 5}" stroke-linecap="round" stroke-linejoin="round"`;

  // Each food is drawn in a 100 x 100 box; tint is what it does to the soup
  const FOODS = {
    carrot: { tint: [242, 168, 106], art: () => `<path d="M50 24 q-16 -18 -24 -8 M50 24 q0 -22 6 -18 M50 24 q14 -18 24 -8" fill="none" stroke="${C('mint-d')}" stroke-width="8" stroke-linecap="round"/><path d="M28 32 Q50 18 72 32 Q66 72 50 94 Q34 72 28 32Z" fill="${C('peach-d')}" ${st()}/><path d="M36 48 h12 M54 62 h10" ${st(4)}/>` },
    tomato: { tint: [229, 119, 103], art: () => `<path d="M50 30 Q90 18 88 58 Q84 90 50 90 Q16 90 12 58 Q10 18 50 30Z" fill="${C('coral-d')}" ${st()}/><path d="M50 32 l-18 -8 l12 -2 l6 -12 l6 12 l12 2Z" fill="${C('mint-d')}" ${st(4)}/><ellipse cx="30" cy="50" rx="6" ry="10" fill="#fff" opacity=".5"/>` },
    broccoli: { tint: [127, 203, 159], art: () => `<path d="M40 58 h20 l4 34 h-28Z" fill="${C('sage')}" ${st()}/><circle cx="28" cy="48" r="17" fill="${C('mint-d')}" ${st()}/><circle cx="72" cy="48" r="17" fill="${C('mint-d')}" ${st()}/><circle cx="50" cy="32" r="21" fill="${C('mint-d')}" ${st()}/><path d="M34 54 h32" stroke="${C('mint-d')}" stroke-width="18" stroke-linecap="round"/>` },
    corn: { tint: [251, 227, 156], art: () => `<path d="M50 8 Q74 24 70 72 H30 Q26 24 50 8Z" fill="${C('butter')}" ${st()}/><path d="M42 24 v40 M58 24 v40 M33 38 h34 M32 54 h36" stroke="${C('butter-d')}" stroke-width="4" stroke-linecap="round"/><path d="M50 94 Q14 84 20 42 Q40 56 50 94 Q60 56 80 42 Q86 84 50 94Z" fill="${C('sage')}" ${st()}/>` },
    mushroom: { tint: [235, 205, 166], art: () => `<path d="M38 52 h24 l5 36 q-17 8 -34 0Z" fill="${C('paper')}" ${st()}/><path d="M10 56 Q12 14 50 14 Q88 14 90 56 Q50 68 10 56Z" fill="${C('wood-d')}" ${st()}/><circle cx="34" cy="36" r="7" fill="${C('paper')}"/><circle cx="62" cy="32" r="6" fill="${C('paper')}"/>` },
    pea: { tint: [173, 203, 162], art: () => `<path d="M8 44 Q50 96 92 44 Q50 20 8 44Z" fill="${C('sage-d')}" ${st()}/><circle cx="30" cy="50" r="10" fill="${C('mint')}" ${st(4)}/><circle cx="50" cy="54" r="11" fill="${C('mint')}" ${st(4)}/><circle cx="70" cy="50" r="10" fill="${C('mint')}" ${st(4)}/>` },
    berry: { tint: [174, 150, 222], art: () => `<circle cx="32" cy="58" r="22" fill="${C('lilac-d')}" ${st()}/><circle cx="68" cy="58" r="22" fill="${C('sky-d')}" ${st()}/><path d="M32 36 Q40 14 54 12 Q62 22 68 36" fill="none" ${st()}/><path d="M54 12 q18 -8 26 4 q-14 10 -26 -4Z" fill="${C('mint-d')}" ${st(4)}/>` },
    cheese: { tint: [237, 199, 90], art: () => `<path d="M8 62 L60 20 Q92 28 92 62Z" fill="${C('butter')}" ${st()}/><path d="M8 62 H92 V86 H8Z" fill="${C('butter-d')}" ${st()}/><circle cx="34" cy="74" r="6" fill="${C('butter')}" ${st(3)}/><circle cx="66" cy="76" r="5" fill="${C('butter')}" ${st(3)}/><circle cx="60" cy="46" r="7" fill="${C('butter-d')}" ${st(3)}/>` }
  };
  const FOOD_IDS = Object.keys(FOODS);

  // Hungry friends, facing us with the mouth at (0,40)
  const FRIENDS = {
    bear: k => `<circle cx="-62" cy="-66" r="28" fill="${C('wood-d')}" ${k}/><circle cx="62" cy="-66" r="28" fill="${C('wood-d')}" ${k}/><circle r="92" fill="${C('wood-d')}" ${k}/><ellipse cy="36" rx="48" ry="38" fill="${C('wood')}" ${k}/><ellipse cy="12" rx="15" ry="10" fill="${C('ink')}"/>`,
    bunny: k => `<ellipse cx="-34" cy="-118" rx="22" ry="56" fill="${C('paper')}" ${k} transform="rotate(-8 -34 -118)"/><ellipse cx="34" cy="-118" rx="22" ry="56" fill="${C('paper')}" ${k} transform="rotate(8 34 -118)"/><ellipse cx="-34" cy="-114" rx="9" ry="36" fill="${C('pink')}" transform="rotate(-8 -34 -114)"/><ellipse cx="34" cy="-114" rx="9" ry="36" fill="${C('pink')}" transform="rotate(8 34 -114)"/><circle r="88" fill="${C('paper')}" ${k}/><path d="M-10 6 h20 l-10 12Z" fill="${C('pink-d')}" ${st(4)}/>`,
    cat: k => `<path d="M-84 -28 L-80 -118 L-20 -78Z M84 -28 L80 -118 L20 -78Z" fill="${C('peach-d')}" ${k}/><ellipse rx="94" ry="86" fill="${C('peach')}" ${k}/><path d="M-10 6 h20 l-10 12Z" fill="${C('pink-d')}" ${st(4)}/><path d="M-60 18 L-104 8 M-60 32 L-102 38 M60 18 L104 8 M60 32 L102 38" ${st(4)} fill="none"/>`,
    monster: k => `<path d="M-50 -66 L-72 -124 L-18 -84Z M50 -66 L72 -124 L18 -84Z" fill="${C('butter')}" ${k}/><path d="${PR.art.blob(0, 0, 94, 92, 8, 0.05, 11)}" fill="${C('lilac')}" ${k}/><circle cx="-58" cy="48" r="8" fill="${C('lilac-d')}"/><circle cx="64" cy="40" r="10" fill="${C('lilac-d')}"/><circle cx="50" cy="60" r="6" fill="${C('lilac-d')}"/>`,
    panda: k => `<circle cx="-64" cy="-64" r="28" fill="${C('ink')}" ${k}/><circle cx="64" cy="-64" r="28" fill="${C('ink')}" ${k}/><circle r="92" fill="${C('paper')}" ${k}/><ellipse cx="-36" cy="-14" rx="24" ry="28" fill="${C('ink-soft')}" transform="rotate(20 -36 -14)"/><ellipse cx="36" cy="-14" rx="24" ry="28" fill="${C('ink-soft')}" transform="rotate(-20 36 -14)"/><ellipse cy="12" rx="14" ry="9" fill="${C('ink')}"/>`
  };
  const FRIEND_IDS = Object.keys(FRIENDS);

  let root, wrap, scene, shelf, raf = 0, last = 0, clock = 0;
  let pot = [], soup = [251, 236, 200], shown = [251, 236, 200];
  let phase = 0, stirV = 0, spoonX = 60, steamT = 0, bubT = 0;
  let friend = 0, eating = false;
  const drags = new Map();
  const timers = [];
  const L = PR.util.listeners();
  const $ = s => scene.querySelector(s);
  const later = (fn, ms) => timers.push(setTimeout(fn, ms));

  // ---------- Scene ----------
  function sceneSvg() {
    let tiles = '';
    for (let y = -14; y < 5; y++) for (let x = -6; x < 18; x++) tiles += `<rect x="${x * 82 + (y & 1) * 41}" y="${y * 82 - 70}" width="74" height="74" rx="14" fill="${C('paper')}" opacity=".28"/>`;
    return `<svg viewBox="0 0 1000 480" preserveAspectRatio="xMidYMax meet" aria-hidden="true">${tiles}
      <rect x="-800" y="394" width="2600" height="400" fill="${C('wood')}" ${st()}/>
      <path d="M-800 420 H1800" stroke="${C('wood-d')}" stroke-width="4"/>
      <g class="k-steam"></g>
      <g class="k-pot">
        <path d="M206 262 h-34 q-18 0 -18 20 t18 20 h34 M534 262 h34 q18 0 18 20 t-18 20 h-34" fill="none" stroke="${C('ink')}" stroke-width="16" stroke-linecap="round"/>
        <path d="M200 236 H540 V350 Q534 404 474 404 H266 Q206 404 200 350Z" fill="${C('coral')}" ${st(6)}/>
        <path d="M222 300 V346 Q226 372 246 382" fill="none" stroke="#fff" stroke-width="10" stroke-linecap="round" opacity=".45"/>
        <ellipse cx="${POT.x}" cy="${POT.y}" rx="176" ry="56" fill="${C('coral-d')}" ${st(6)}/>
        <clipPath id="k-soup-clip"><path d="M${POT.x - POT.rx} -200 H${POT.x + POT.rx} V${POT.y} A${POT.rx} ${POT.ry} 0 0 1 ${POT.x - POT.rx} ${POT.y}Z"/></clipPath>
        <ellipse class="k-soup" cx="${POT.x}" cy="${POT.y}" rx="${POT.rx}" ry="${POT.ry}" stroke="${C('ink')}" stroke-width="4"/>
        <g clip-path="url(#k-soup-clip)"><g class="k-float"></g><g class="k-bubs"></g>
          <g class="k-spoon"><path d="M0 26 V-150" stroke="${C('ink')}" stroke-width="22" stroke-linecap="round"/><path d="M0 26 V-150" stroke="${C('wood-d')}" stroke-width="12" stroke-linecap="round"/></g></g>
        ${PR.art.faceSvg(370, 334, 44)}
      </g>
      <g class="k-friend" transform="translate(800 224)"><g class="k-friend-in"></g></g>
      <g class="k-bowl" transform="translate(800 388)"><g class="k-bowl-in">
        <ellipse cy="-24" rx="78" ry="20" fill="${C('paper')}" ${st()}/><ellipse class="k-bowl-soup" cy="-22" rx="64" ry="14" opacity="0"/>
        <path d="M-78 -24 Q-74 46 -34 48 H34 Q74 46 78 -24 Q0 12 -78 -24Z" fill="${C('sky')}" ${st()}/>
        <path d="M0 14 c-14 -14 -24 4 0 20 c24 -16 14 -34 0 -20Z" fill="${C('pink-d')}"/></g></g>
    </svg>`;
  }

  function drawFriend() {
    const id = FRIEND_IDS[friend % FRIEND_IDS.length];
    const eye = d => `<g class="k-eye"><circle cx="${d * 36}" cy="-14" r="11" fill="${C('ink')}"/><circle cx="${d * 36 + 4}" cy="-18" r="4" fill="#fff"/></g>
      <path class="k-eye-happy" d="M${d * 36 - 14} -10 q14 -18 28 0" fill="none" ${st(6)}/>`;
    $('.k-friend-in').innerHTML = `<path d="M-70 210 Q-84 70 0 70 Q84 70 70 210Z" fill="${C(['mint', 'peach', 'sky', 'butter', 'pink'][friend % 5])}" ${st()}/>
      ${FRIENDS[id](st())}${eye(-1)}${eye(1)}
      <circle cx="-62" cy="22" r="13" fill="${C('pink')}" opacity=".7"/><circle cx="62" cy="22" r="13" fill="${C('pink')}" opacity=".7"/>
      <path class="k-smile" d="M-20 34 Q0 56 20 34" fill="none" ${st(6)}/>
      <g class="k-open"><ellipse cy="44" rx="22" ry="20" fill="${C('coral-d')}" ${st()}/><ellipse cy="54" rx="12" ry="7" fill="${C('pink')}"/></g>`;
  }

  function mood(cls, on) { $('.k-friend').classList.toggle(cls, on); }

  // ---------- Pot ----------
  function mixSoup() {
    if (!pot.length) { soup = [251, 236, 200]; }
    else {
      soup = [0, 1, 2].map(i => Math.round((pot.reduce((s, f) => s + FOODS[f.id].tint[i], 0) / pot.length) * 0.7 + 251 * 0.3));
    }
    wrap.classList.toggle('ready', pot.length > 0 && !eating);
  }
  const rgb = a => `rgb(${a.map(v => Math.round(v)).join(',')})`;

  function addToPot(id) {
    if (pot.length >= MAX_IN_POT) pot.shift().el.remove();
    const el = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    el.innerHTML = `<g transform="translate(-34 -46) scale(.68)">${FOODS[id].art()}</g>`;
    $('.k-float').appendChild(el);
    // spread the food around the pot
    pot.push({ id, el, a: pot.length * 2.4, r: pot.length % 2 ? 0.42 : 0.74, drop: 1 });
    PR.audio.plop();
    setTimeout(() => PR.audio.boop(FOOD_IDS.indexOf(id)), 120);
    const p = toScreen(POT.x, POT.y);
    PR.fx.burst(root, p.x, p.y, ['paper', 'butter'], 6);
    mixSoup();
  }

  function serve() {
    if (eating) return;
    if (!pot.length) {
      // nothing cooked yet: a hopeful open mouth, and the shelf wiggles
      mood('open', true); later(() => mood('open', false), 700);
      shelf.classList.remove('hint'); void shelf.offsetWidth; shelf.classList.add('hint');
      PR.audio.up();
      return;
    }
    eating = true;
    wrap.classList.remove('ready');
    const bowl = $('.k-bowl-soup');
    bowl.style.fill = rgb(soup);
    bowl.style.opacity = 1;
    PR.audio.plop();
    pot.forEach(f => f.el.remove());
    pot = [];
    mixSoup();
    [0, 1, 2].forEach(i => later(() => { mood('open', true); PR.audio.munch(); later(() => mood('open', false), 330); }, 600 + i * 700));
    later(() => {
      bowl.style.opacity = 0;
      mood('happy', true);
      PR.audio.yum();
      later(() => PR.audio.sparkle(), 500);
      const p = toScreen(800, 200);
      PR.fx.burst(root, p.x, p.y, ['pink-d', 'coral', 'butter-d'], 18);
    }, 2700);
    later(() => { mood('bye', true); PR.audio.whoosh(); }, 4500);
    later(() => {
      friend++;
      mood('happy', false);
      drawFriend();
      mood('bye', false);
      eating = false;
      PR.audio.boop(friend % 5);
      mixSoup();
    }, 5100);
  }

  function snack(id) {
    if (eating) { addToPot(id); return; }
    mood('open', true);
    PR.audio.munch();
    later(() => { mood('open', false); mood('happy', true); PR.audio.yum(); }, 420);
    later(() => mood('happy', false), 1500);
    const p = toScreen(800, 250);
    PR.fx.burst(root, p.x, p.y, ['butter-d', 'pink-d'], 7);
  }

  // ---------- Geometry ----------
  function toScreen(x, y) {
    const svg = scene.firstElementChild, m = svg.getScreenCTM(), r = root.getBoundingClientRect();
    return m ? { x: x * m.a + m.e - r.left, y: y * m.d + m.f - r.top } : { x: 0, y: 0 };
  }
  function toScene(e) {
    const m = scene.firstElementChild.getScreenCTM();
    return m ? { x: (e.clientX - m.e) / m.a, y: (e.clientY - m.f) / m.d } : { x: 0, y: 0 };
  }

  // ---------- Input ----------
  function down(e) {
    if (drags.has(e.pointerId)) return;
    e.preventDefault();
    try { wrap.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    const btn = e.target.closest('.k-food');
    if (btn) {
      const d = document.createElement('div');
      d.className = 'k-drag';
      d.innerHTML = btn.innerHTML;
      d.style.width = d.style.height = btn.offsetWidth * 1.15 + 'px';
      root.appendChild(d);
      const p = PR.util.local(e, root);
      d.style.left = p.x + 'px'; d.style.top = p.y + 'px';
      drags.set(e.pointerId, { el: d, id: btn.dataset.id, btn, sx: e.clientX, sy: e.clientY, moved: false });
      PR.audio.pop(1.1);
      return;
    }
    const s = toScene(e);
    if (s.x > 650) { serve(); return; }
    if (Math.abs(s.x - POT.x) < 260 && s.y < 420) {
      drags.set(e.pointerId, { stir: true, x: s.x, travelled: 0 });
      stirV += 2.2;
      PR.audio.soft(1.1);
      return;
    }
    const p = PR.util.local(e, root);
    PR.fx.ripple(root, p.x, p.y, C('paper'));
    PR.audio.tap(0.8);
  }

  function move(e) {
    const d = drags.get(e.pointerId);
    if (!d) return;
    if (d.stir) {
      const s = toScene(e), dx = s.x - d.x;
      d.x = s.x;
      stirV = PR.util.clamp(stirV + dx * 0.03, -7, 7);
      d.travelled += Math.abs(dx);
      if (d.travelled > 130) { d.travelled = 0; PR.audio.tone(PR.audio.freqOf(Math.floor(PR.util.rand(0, 5))), { type: 'sine', dur: 0.22, vol: 0.1 }); }
      return;
    }
    const p = PR.util.local(e, root);
    d.el.style.left = p.x + 'px'; d.el.style.top = p.y + 'px';
    if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 12) d.moved = true;
  }

  function flyTo(d, x, y, done) {
    d.el.classList.add('fly');
    d.el.style.left = x + 'px'; d.el.style.top = y + 'px';
    later(() => { d.el.remove(); if (done) done(); }, PR.reduced ? 20 : 330);
  }

  function up(e) {
    const d = drags.get(e.pointerId);
    if (!d) return;
    drags.delete(e.pointerId);
    if (d.stir) return;
    const s = toScene(e);
    const overShelf = e.clientY > shelf.getBoundingClientRect().top;
    if (d.moved && s.x > 650 && !overShelf) { d.el.remove(); snack(d.id); return; }
    if (!d.moved || !overShelf) {
      // a tap, or a drop anywhere above the shelf, always ends up in the pot
      const p = toScreen(POT.x, POT.y - 10);
      flyTo(d, p.x, p.y, () => addToPot(d.id));
      return;
    }
    const r = d.btn.getBoundingClientRect(), rr = root.getBoundingClientRect();
    PR.audio.down();
    flyTo(d, r.left + r.width / 2 - rr.left, r.top + r.height / 2 - rr.top);
  }

  // ---------- Frame ----------
  function puff(group, x, y, r, cls, ms) {
    const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    c.setAttribute('cx', x); c.setAttribute('cy', y); c.setAttribute('r', r);
    c.setAttribute('class', cls);
    $(group).appendChild(c);
    setTimeout(() => c.remove(), ms);
  }

  function frame(t) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (t - last) / 1000 || 0.016);
    last = t; clock += dt;
    stirV *= Math.exp(-1.1 * dt);
    phase += (stirV + 0.12) * dt;
    shown = shown.map((v, i) => v + (soup[i] - v) * Math.min(1, dt * 3));
    $('.k-soup').style.fill = rgb(shown);
    pot.forEach((f, i) => {
      f.drop = Math.max(0, f.drop - dt * 3);
      const a = f.a + phase;
      const x = POT.x + Math.cos(a) * POT.rx * 0.8 * f.r;
      const y = POT.y + 6 + Math.sin(a) * POT.ry * 0.62 * f.r + Math.sin(clock * 2 + i) * 3 - f.drop * 50;
      f.el.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(Math.sin(clock * 1.4 + i) * 9).toFixed(1)})`);
    });
    spoonX = Math.cos(phase * 1.0 + 0.6);
    $('.k-spoon').setAttribute('transform', `translate(${(POT.x + spoonX * 96).toFixed(1)} ${(POT.y + Math.sin(phase + 0.6) * 18).toFixed(1)}) rotate(${(spoonX * 14 + 6).toFixed(1)})`);
    if (PR.reduced) return;
    steamT -= dt; bubT -= dt * (1 + Math.abs(stirV));
    if (steamT <= 0 && pot.length) { steamT = 0.7; puff('.k-steam', POT.x + PR.util.rand(-90, 90), 180, PR.util.rand(14, 24), 'k-puff', 2300); }
    if (bubT <= 0) { bubT = pot.length ? 0.45 : 1.4; puff('.k-bubs', POT.x + PR.util.rand(-120, 120), POT.y + PR.util.rand(-8, 26), PR.util.rand(6, 13), 'k-bub', 850); }
  }

  PR.toys.kitchen = {
    init(container) {
      root = container;
      wrap = document.createElement('div');
      wrap.className = 'kt';
      scene = document.createElement('div');
      scene.className = 'kt-scene';
      scene.innerHTML = sceneSvg();
      shelf = document.createElement('div');
      shelf.className = 'kt-shelf';
      shelf.innerHTML = FOOD_IDS.map(id => `<button class="k-food" data-id="${id}" aria-label="${id}"><svg viewBox="0 0 100 100" aria-hidden="true">${FOODS[id].art()}</svg></button>`).join('');
      wrap.append(scene, shelf);
      root.appendChild(wrap);
      pot = []; phase = 0; stirV = 0; eating = false; clock = 0;
      friend = PR.store.get('kitchen.friend', 0) || 0;
      drawFriend();
      const saved = PR.store.get('kitchen.pot', []);
      (Array.isArray(saved) ? saved : []).filter(id => FOODS[id]).slice(0, MAX_IN_POT).forEach(id => {
        const el = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        el.innerHTML = `<g transform="translate(-34 -46) scale(.68)">${FOODS[id].art()}</g>`;
        $('.k-float').appendChild(el);
        pot.push({ id, el, a: pot.length * 2.4, r: pot.length % 2 ? 0.42 : 0.74, drop: 0 });
      });
      mixSoup(); shown = soup.slice();
      L.on(wrap, 'pointerdown', down);
      L.on(wrap, 'pointermove', move);
      L.on(wrap, 'pointerup', up);
      L.on(wrap, 'pointercancel', up);
      last = performance.now();
      raf = requestAnimationFrame(frame);
    },
    save() { PR.store.set('kitchen.friend', friend); PR.store.set('kitchen.pot', pot.map(f => f.id)); },
    destroy() {
      cancelAnimationFrame(raf);
      timers.splice(0).forEach(clearTimeout);
      L.off();
      drags.forEach(d => { if (d.el) d.el.remove(); });
      drags.clear();
      if (wrap) wrap.remove();
      root.querySelectorAll('.k-drag').forEach(n => n.remove());
      pot = [];
      root = wrap = shelf = null;
    }
  };
})();
