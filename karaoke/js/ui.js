// Small DOM helpers. Text always goes in as text, never as HTML.
export const $ = (s, r = document) => r.querySelector(s);

export function el(tag, props = {}, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
        if (v == null || v === false) continue;
        if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
        else if (k === 'class') n.className = v;
        else n.setAttribute(k, v === true ? '' : v);
    }
    n.append(...kids.filter((x) => x != null && x !== false));
    return n;
}

export function toast(text, { error = false, action, onAction, stay = false } = {}) {
    const box = $('#toasts');
    // <dialog> sits above everything, so toasts move into whichever one is open
    ($('dialog[open]') || document.body).append(box);
    const t = el('div', { class: `toast${error ? ' error' : ''}`, role: error ? 'alert' : 'status' }, el('span', {}, text));
    const close = () => { t.classList.add('out'); setTimeout(() => t.remove(), 200); };
    if (action) t.append(el('button', { type: 'button', onclick: () => { onAction(); close(); } }, action));
    box.append(t);
    while (box.children.length > 3) box.firstChild.remove();
    if (!stay) setTimeout(close, action && error ? 12000 : action || error ? 6000 : 2600);
}

export function float(root, emoji, n = 1) {
    const box = $('.floats', root);
    for (let i = 0; i < n && box.children.length < 40; i++) {
        const s = el('span', { 'aria-hidden': 'true' }, emoji);
        s.style.left = `${5 + Math.random() * 85}%`;
        s.style.animationDelay = `${i * 90}ms`;
        s.addEventListener('animationend', () => s.remove());
        box.append(s);
    }
}

// Update a list in place: rows keep their element, and slide to their new spot
export function syncList(list, items, key, make, update) {
    const old = new Map([...list.children].map((c) => [c.dataset.key, c]));
    const before = new Map([...old].map(([k, n]) => [k, n.getBoundingClientRect().top]));
    const nodes = items.map((it, i) => {
        const k = key(it);
        let n = old.get(k);
        if (!n) { n = make(it); n.dataset.key = k; }
        update(n, it, i);
        return n;
    });
    const keep = new Set(nodes);
    old.forEach((n) => { if (!keep.has(n)) n.remove(); });
    nodes.forEach((n, i) => { if (list.children[i] !== n) list.insertBefore(n, list.children[i] || null); });
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden) return;
    nodes.forEach((n) => {
        const was = before.get(n.dataset.key);
        if (was == null) { if (old.size) n.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220 }); return; }
        const d = was - n.getBoundingClientRect().top;
        if (Math.abs(d) > 1) n.animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' });
    });
}
