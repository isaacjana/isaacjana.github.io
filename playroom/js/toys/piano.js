/* =========================================================
   Toy 10 - Piano
   Eight colourful keys on a gentle pentatonic scale, plus four
   drum pads. Slide a finger across for a glissando. The round
   button swaps the instrument; the song buttons send a star
   hopping along the keys to follow (or ignore!).
   ========================================================= */
(function () {
  'use strict';
  const PR = window.PR = window.PR || {};
  PR.toys = PR.toys || {};

  const KEYS = ['coral', 'peach', 'butter', 'mint', 'teal', 'sky', 'lilac', 'pink'];
  const C = n => PR.color(n);
  const st = w => `stroke="${C('ink')}" stroke-width="${w || 5}" stroke-linecap="round" stroke-linejoin="round"`;
  const svg = inner => `<svg viewBox="0 0 100 100" aria-hidden="true">${inner}</svg>`;

  const PADS = [
    { c: 'lilac', f: () => PR.audio.drum(), art: () => `<path d="M16 34 V68 Q50 92 84 68 V34" fill="${C('coral')}" ${st()}/><ellipse cx="50" cy="34" rx="34" ry="14" fill="${C('paper')}" ${st()}/><path d="M16 46 L33 76 L50 50 L67 76 L84 46" fill="none" ${st(3.5)}/>` },
    { c: 'butter', f: () => { PR.audio.clack(); PR.audio.knock(2.4); }, art: () => `<rect x="12" y="42" width="60" height="30" rx="12" fill="${C('wood-d')}" ${st()}/><path d="M26 58 H58" ${st(6)}/><path d="M60 34 L86 16" ${st(7)}/><circle cx="57" cy="36" r="9" fill="${C('coral')}" ${st()}/>` },
    { c: 'mint', f: () => PR.audio.shaker(), art: () => `<g transform="rotate(35 50 50)"><rect x="43" y="52" width="14" height="42" rx="7" fill="${C('wood-d')}" ${st()}/><ellipse cx="50" cy="34" rx="22" ry="28" fill="${C('pink')}" ${st()}/><path d="M30 28 Q50 38 70 28 M30 42 Q50 52 70 42" fill="none" ${st(3.5)}/></g>` },
    { c: 'sky', f: () => PR.audio.cymbal(), art: () => `<path d="M50 40 V90 M34 92 H66" ${st(6)}/><path d="M10 48 Q50 14 90 48 Q50 62 10 48Z" fill="${C('butter')}" ${st()}/><circle cx="50" cy="33" r="6" fill="${C('butter-d')}" ${st(4)}/>` }
  ];

  const VOICES = [
    { art: () => `<rect x="14" y="24" width="72" height="52" rx="9" fill="${C('paper')}" ${st()}/><path d="M38 26 v48 M62 26 v48" ${st(4)}/><path d="M38 26 v26 M62 26 v26" stroke="${C('ink')}" stroke-width="13" stroke-linecap="round"/>`,
      play: f => PR.audio.tone(f, { type: 'triangle', dur: 0.8, vol: 0.2 }) },
    { art: () => `<path d="M20 70 Q26 20 50 20 Q74 20 80 70Z" fill="${C('butter')}" ${st()}/><circle cx="50" cy="78" r="9" fill="${C('butter-d')}" ${st()}/><path d="M50 20 V10" ${st(6)}/>`,
      play: f => PR.audio.bell(f, 0.17) },
    { art: () => `<path d="M12 30 h14 v44 h-14Z" fill="${C('coral')}" ${st(4)}/><path d="M33 34 h14 v36 h-14Z" fill="${C('butter')}" ${st(4)}/><path d="M54 38 h14 v28 h-14Z" fill="${C('mint')}" ${st(4)}/><path d="M75 42 h14 v20 h-14Z" fill="${C('sky')}" ${st(4)}/>`,
      play: f => PR.audio.instrument('mint', f) },
    { art: () => `<path d="M16 46 L18 12 L42 28Z M84 46 L82 12 L58 28Z" fill="${C('peach-d')}" ${st()}/><ellipse cx="50" cy="56" rx="38" ry="32" fill="${C('peach')}" ${st()}/><circle cx="36" cy="50" r="4.5" fill="${C('ink')}"/><circle cx="64" cy="50" r="4.5" fill="${C('ink')}"/><ellipse cx="50" cy="68" rx="8" ry="9" fill="${C('coral-d')}" ${st(4)}/>`,
      play: f => PR.audio.tone(f * 1.0, { type: 'sawtooth', dur: 0.45, vol: 0.12, slide: f * 0.82, filter: 1500, attack: 0.07 }) }
  ];

  // Songs that fit the scale: numbers are keys, left to right
  const SONGS = [
    // Mary Had a Little Lamb
    { notes: [2, 1, 0, 1, 2, 2, 2, 1, 1, 1, 2, 3, 3, 2, 1, 0, 1, 2, 2, 2, 2, 1, 1, 2, 1, 0], art: () => `${[0, 1, 2, 3, 4, 5, 6].map(i => { const a = i / 7 * 6.28; return `<circle cx="${50 + Math.cos(a) * 27}" cy="${46 + Math.sin(a) * 25}" r="14" fill="${C('paper')}" ${st(4)}/>`; }).join('')}<circle cx="50" cy="46" r="26" fill="${C('paper')}"/><ellipse cx="50" cy="54" rx="18" ry="21" fill="${C('hair-4')}" ${st(4)}/><circle cx="43" cy="50" r="3" fill="${C('ink')}"/><circle cx="57" cy="50" r="3" fill="${C('ink')}"/><path d="M44 61 q6 6 12 0" fill="none" ${st(3.5)}/>` },
    // Old MacDonald
    { notes: [5, 5, 5, 3, 4, 4, 3, 7, 7, 6, 6, 5, 3, 5, 5, 5, 3, 4, 4, 3, 7, 7, 6, 6, 5], art: () => `<path d="M14 88 V44 L50 14 L86 44 V88Z" fill="${C('coral')}" ${st()}/><path d="M34 88 V56 H66 V88 M34 56 L66 88 M66 56 L34 88" fill="none" ${st(4.5)}/><circle cx="50" cy="38" r="7" fill="${C('paper')}" ${st(4)}/>` },
    // Rain, Rain, Go Away
    { notes: [3, 2, 3, 3, 2, 3, 3, 2, 4, 3, 3, 2], art: () => `<path d="M26 58 a17 17 0 0 1 3 -33 a21 21 0 0 1 39 -4 a18 18 0 0 1 7 37Z" fill="${C('paper')}" ${st()}/><path d="M30 70 l-5 14 M50 70 l-5 14 M70 70 l-5 14" fill="none" stroke="${C('sky-d')}" stroke-width="7" stroke-linecap="round"/>` }
  ];

  let root, wrap, keysEl, star, voiceBtn;
  let keyEls = [], songBtns = [];
  let voice = 0, song = -1, at = 0;
  const fingers = new Map();
  const timers = new Set();
  const L = PR.util.listeners();
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); };

  function light(node) {
    node.classList.remove('lit'); void node.offsetWidth; node.classList.add('lit');
    clearTimeout(node._lit);
    node._lit = setTimeout(() => node.classList.remove('lit'), 220);
  }

  function playKey(i, x, y) {
    VOICES[voice].play(PR.audio.freqOf(i));
    light(keyEls[i]);
    const p = PR.util.local({ clientX: x, clientY: y }, root);
    PR.fx.ripple(wrap, p.x, p.y, C('paper'));
    if (song >= 0 && SONGS[song].notes[at] === i) advance();
  }

  // ---------- Follow the star ----------
  function moveStar() {
    const on = song >= 0 && at < SONGS[song].notes.length;
    star.hidden = !on;
    keyEls.forEach((k, i) => k.classList.toggle('next', on && SONGS[song].notes[at] === i));
    if (!on) return;
    const k = keyEls[SONGS[song].notes[at]];
    star.style.left = (k.offsetLeft + k.offsetWidth / 2) + 'px';
    star.classList.remove('hop'); void star.offsetWidth; star.classList.add('hop');
  }
  function advance() {
    at++;
    moveStar();
    if (at < SONGS[song].notes.length) return;
    // the end: a little cheer, then from the top
    const s = song;
    later(() => {
      PR.audio.sparkle();
      PR.fx.burst(root, root.clientWidth / 2, root.clientHeight * 0.55, null, 26);
      keyEls.forEach((k, i) => later(() => light(k), i * 60));
    }, 450);
    later(() => { if (song === s) { at = 0; moveStar(); } }, 2400);
  }
  function pickSong(i) {
    song = song === i ? -1 : i;
    at = 0;
    songBtns.forEach((b, k) => { b.classList.toggle('on', k === song); b.setAttribute('aria-pressed', k === song); });
    if (song < 0) PR.audio.down(); else PR.audio.up();
    moveStar();
  }

  // ---------- Input: fingers can slide from key to key ----------
  function keyAt(x, y) {
    const el = document.elementFromPoint(x, y);
    const k = el && el.closest ? el.closest('.pi-key') : null;
    return k ? keyEls.indexOf(k) : -1;
  }
  function down(e) {
    e.preventDefault();
    const i = keyAt(e.clientX, e.clientY);
    fingers.set(e.pointerId, i);
    if (i >= 0) playKey(i, e.clientX, e.clientY);
  }
  function move(e) {
    if (!fingers.has(e.pointerId)) return;
    const i = keyAt(e.clientX, e.clientY);
    if (i === fingers.get(e.pointerId)) return;
    fingers.set(e.pointerId, i);
    if (i >= 0) playKey(i, e.clientX, e.clientY);
  }
  function up(e) { fingers.delete(e.pointerId); }

  function button(cls, label, html, fn) {
    const b = document.createElement('button');
    b.className = cls;
    b.setAttribute('aria-label', label);
    b.innerHTML = html;
    L.on(b, 'pointerdown', e => { e.preventDefault(); fn(b, e); });
    return b;
  }

  PR.toys.piano = {
    init(container) {
      root = container;
      voice = PR.util.clamp(Math.floor(+PR.store.get('piano.voice', 0)) || 0, 0, VOICES.length - 1);
      song = -1; at = 0;
      wrap = document.createElement('div');
      wrap.className = 'pi';

      const bar = document.createElement('div');
      bar.className = 'pi-bar';
      songBtns = SONGS.map((s, i) => button('pi-btn', 'song ' + (i + 1), svg(s.art()), () => pickSong(i)));
      voiceBtn = button('pi-btn voice', 'instrument', svg(VOICES[voice].art()), () => {
        voice = (voice + 1) % VOICES.length;
        voiceBtn.innerHTML = svg(VOICES[voice].art());
        light(voiceBtn);
        [0, 2, 4].forEach((n, i) => later(() => VOICES[voice].play(PR.audio.freqOf(n)), i * 110));
        PR.store.set('piano.voice', voice);
      });
      bar.append(...songBtns, voiceBtn);

      const pads = document.createElement('div');
      pads.className = 'pi-pads';
      PADS.forEach((p, i) => {
        const b = button('pi-pad', 'drum ' + (i + 1), svg(p.art()), (node, e) => {
          p.f();
          light(node);
          const q = PR.util.local(e, root);
          PR.fx.ripple(wrap, q.x, q.y, C('paper'));
        });
        b.style.setProperty('--c', C(p.c));
        pads.appendChild(b);
      });

      keysEl = document.createElement('div');
      keysEl.className = 'pi-keys';
      keyEls = KEYS.map((c, i) => {
        const b = document.createElement('button');
        b.className = 'pi-key';
        b.setAttribute('aria-label', 'key ' + (i + 1));
        b.style.setProperty('--c', C(c));
        keysEl.appendChild(b);
        return b;
      });
      star = document.createElement('div');
      star.className = 'pi-star';
      star.hidden = true;
      star.innerHTML = svg(`<path d="M50 6 L62 36 L95 38 L70 59 L78 92 L50 74 L22 92 L30 59 L5 38 L38 36Z" fill="${C('butter')}" ${st(6)}/>${PR.art.faceSvg(50, 54, 17)}`);
      keysEl.appendChild(star);

      wrap.append(bar, pads, keysEl);
      root.appendChild(wrap);
      L.on(keysEl, 'pointerdown', e => {
        // let the finger slide off the key it started on
        try { e.target.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        down(e);
      });
      L.on(wrap, 'pointermove', move);
      L.on(window, 'pointerup', up);
      L.on(window, 'pointercancel', up);
      L.on(window, 'resize', () => moveStar());
    },
    save() {},
    destroy() {
      timers.forEach(clearTimeout);
      timers.clear();
      L.off();
      fingers.clear();
      if (wrap) wrap.remove();
      keyEls = []; songBtns = [];
      root = wrap = keysEl = star = voiceBtn = null;
    }
  };
})();
