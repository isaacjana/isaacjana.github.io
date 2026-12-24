// The moving extras: drifting petals and sparks, the opening envelope, and the burst after a yes.
import { esc } from './model.js';

// What floats over each design. move: fall, rise, float, bird or shoot.
const FX = {
    melati: { move: 'fall', shape: 'petal', n: 12, colours: ['#ffffff', '#dbe8cd'] },
    foto: { move: 'float', shape: 'glow', n: 14, colours: ['#ffe6b8', '#fff6e2'] },
    songket: { move: 'rise', shape: 'spark', n: 18, colours: ['#f3cf7c', '#fff0c0'] },
    raya: { move: 'fall', shape: 'petal', n: 12, colours: ['#ec4567', '#f79a9a'] },
    xi: { move: 'fall', shape: 'paper', n: 18, colours: ['#f0c987', '#ff6b61', '#e8a552'] },
    pantai: { move: 'bird', shape: 'bird', n: 4, colours: ['#6c2a5a'] },
    marigold: { move: 'fall', shape: 'petal', n: 16, colours: ['#f07b12', '#f6b40e', '#ffcf45'] },
    nyonya: { move: 'fall', shape: 'petal', n: 9, colours: ['#e4637f', '#f3a1b1'] },
    rimba: { move: 'float', shape: 'glow', n: 16, colours: ['#f4ff9a', '#ffe08a'] },
    borneo: { move: 'rise', shape: 'spark', n: 16, colours: ['#ff8a4c', '#ffc27a'] },
    batik: { move: 'fall', shape: 'petal', n: 9, colours: ['#7fb3d9', '#f0a3a1'] },
    malam: { move: 'float', shape: 'glow', n: 10, colours: ['#f1d79a'], shoot: 2 },
    kolam: { move: 'float', shape: 'glow', n: 12, colours: ['#ffc94d', '#ff9d6e'] },
    lights: { move: 'float', shape: 'bokeh', n: 12, colours: ['#ffd98f', '#ffe9c2'] },
    kota: { move: 'fall', shape: 'paper', n: 16, colours: ['#ff6f4e', '#1c1f8f', '#ffc23d', '#ffffff'] },
    klasik: { move: 'fall', shape: 'petal', n: 7, colours: ['#d9d9de', '#ececf0'] },
};
export const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (l) => l[Math.floor(Math.random() * l.length)];
const SIZE = { petal: [9, 17], paper: [6, 11], spark: [2, 4.5], glow: [3, 7], bokeh: [18, 54], bird: [16, 26] };

export function fxHTML(key) {
    const f = FX[key];
    if (!f || REDUCED) return '';
    const bit = (move, shape) => {
        const time = { fall: rnd(9, 16), rise: rnd(6, 12), float: rnd(5, 10), bird: rnd(16, 26), shoot: 9 }[move];
        const s = rnd(...(SIZE[shape] || [2, 2]));
        return `<i class="${move} ${shape}" style="--x:${rnd(0, 100).toFixed(1)}%;--y:${rnd(4, move === 'bird' ? 40 : 92).toFixed(1)}%;--s:${s.toFixed(1)}px;--c:${pick(f.colours)};--t:${time.toFixed(1)}s;--d:-${rnd(0, time).toFixed(1)}s;--w:${rnd(14, 46).toFixed(0)}px;--r:${rnd(-220, 220).toFixed(0)}deg"></i>`;
    };
    return `<div class="fx" aria-hidden="true">${Array.from({ length: f.n }, () => bit(f.move, f.shape)).join('')}${f.shoot ? Array.from({ length: f.shoot }, () => bit('shoot', 'shoot')).join('') : ''}</div>`;
}

// Petals (or paper, or sparks) thrown out from the middle of an element.
export function burst(from, key, n = 44) {
    if (REDUCED) return;
    const f = FX[key] || FX.melati;
    const shape = ['petal', 'paper'].includes(f.shape) ? f.shape : 'paper';
    const r = from.getBoundingClientRect();
    const el = document.createElement('div');
    el.className = 'burst';
    el.setAttribute('aria-hidden', 'true');
    el.style.cssText = `left:${r.left + r.width / 2}px;top:${r.top + Math.min(r.height / 2, innerHeight * .4)}px`;
    el.innerHTML = Array.from({ length: n }, () => {
        const a = rnd(0, Math.PI * 2), d = rnd(70, Math.min(innerWidth, 620) * .62);
        return `<i class="${shape}" style="--s:${rnd(8, 17).toFixed(1)}px;--c:${pick(f.colours)};--dx:${(Math.cos(a) * d).toFixed(0)}px;--dy:${(Math.sin(a) * d - 90).toFixed(0)}px;--g:${rnd(160, 420).toFixed(0)}px;--r:${rnd(-540, 540).toFixed(0)}deg;--t:${rnd(1.5, 2.6).toFixed(2)}s"></i>`;
    }).join('');
    document.body.append(el);
    setTimeout(() => el.remove(), 2800);
}

// The sealed envelope a guest taps to open. Calls reveal() as the card comes forward.
export function envelope({ key, card, initials, dear, invited, label, reveal }) {
    document.querySelector('.sealed')?.remove();
    const el = document.createElement('div');
    el.className = `sealed t-${key}`;
    el.innerHTML = `<button type="button"><span class="to">${dear ? `<b>${esc(dear)}</b>` : ''}<span>${esc(invited)}</span></span>
        <span class="env" aria-hidden="true"><span class="back"></span><span class="slip">${card}</span><span class="front"></span><span class="flap"></span><span class="wax">${initials}</span></span>
        <span class="btn">${esc(label)}</span></button>`;
    const page = document.querySelector('.page');
    page.inert = true;
    document.documentElement.style.overflow = 'hidden';
    document.body.append(el);
    const button = el.querySelector('button');
    button.focus({ preventScroll: true });
    button.onclick = () => {
        button.onclick = null;
        el.classList.add('open');
        setTimeout(() => burst(el.querySelector('.env'), key, 36), 650);
        setTimeout(() => { el.classList.add('gone'); page.inert = false; document.documentElement.style.overflow = ''; reveal(); page.querySelector('.cover h1')?.focus({ preventScroll: true }); }, 1500);
        setTimeout(() => el.remove(), 2200);
    };
}

// Stops the animation of covers that are off screen, to save battery.
export const watchCovers = (root, onSeen) => {
    const eye = new IntersectionObserver((list) => list.forEach((e) => { e.target.classList.toggle('rest', !e.isIntersecting); if (e.isIntersecting) onSeen?.(e.target); }), { threshold: onSeen ? .35 : 0 });
    root.querySelectorAll('.cover').forEach((c) => eye.observe(c));
    return eye;
};
