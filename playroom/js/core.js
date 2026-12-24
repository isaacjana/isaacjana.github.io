/* =========================================================
   Playroom - core.js
   Shared helpers every toy can use: storage, small utilities,
   touch effects and the picture gallery. Loads first.
   ========================================================= */
(function () {
  'use strict';
  const PR = window.PR = window.PR || {};
  PR.toys = PR.toys || {};

  // ---------- Storage (every call is wrapped) ----------
  const PREFIX = 'playroom.';
  PR.store = {
    get(key, fallback) {
      try {
        const v = localStorage.getItem(PREFIX + key);
        return v == null ? fallback : JSON.parse(v);
      } catch (e) { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); return true; } catch (e) { return false; }
    },
    remove(key) {
      try { localStorage.removeItem(PREFIX + key); } catch (e) { /* ignore */ }
    },
    clearAll() {
      try {
        const keys = [];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && k.indexOf(PREFIX) === 0) keys.push(k);
        }
        keys.forEach(k => localStorage.removeItem(k));
      } catch (e) { /* ignore */ }
    }
  };

  // ---------- Small utilities ----------
  PR.reduced = (() => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } })();

  PR.util = {
    clamp: (v, a, b) => Math.max(a, Math.min(b, v)),
    rand: (a, b) => a + Math.random() * (b - a),
    pick: arr => arr[Math.floor(Math.random() * arr.length)],
    // Size a canvas to its CSS box at device resolution (max 2x)
    fitCanvas(canvas) {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.max(1, canvas.clientWidth), h = Math.max(1, canvas.clientHeight);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      const ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return { w, h, dpr, ctx };
    },
    // Pointer position relative to an element
    local(e, el) {
      const r = el.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    },
    debounce(fn, ms) {
      let t = 0;
      const d = function () { clearTimeout(t); t = setTimeout(fn, ms); };
      d.flush = () => { clearTimeout(t); fn(); };
      d.cancel = () => clearTimeout(t);
      return d;
    },
    // Event listeners that can all be taken off again in one go
    listeners() {
      const offs = [];
      return {
        on(target, ev, fn, opts) {
          target.addEventListener(ev, fn, opts);
          offs.push(() => target.removeEventListener(ev, fn, opts));
        },
        off() { offs.splice(0).forEach(f => f()); }
      };
    },
    shuffle(arr) {
      const a = arr.slice();
      for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
      return a;
    },
    svg(markup) {
      const t = document.createElement('template');
      t.innerHTML = markup.trim();
      return t.content.firstChild;
    }
  };

  // Shared touch feedback: an expanding soft ring
  PR.fx = {
    ripple(container, x, y, color) {
      if (!container) return;
      const r = document.createElement('div');
      r.className = 'ripple';
      r.style.left = x + 'px';
      r.style.top = y + 'px';
      if (color) r.style.setProperty('--rc', color);
      container.appendChild(r);
      setTimeout(() => r.remove(), 700);
    },
    // Soft confetti: dots that fly out and fade. x/y are relative to container.
    burst(container, x, y, colors, count) {
      if (!container) return;
      const n = PR.reduced ? 5 : (count || 16);
      const reach = Math.min(window.innerWidth, window.innerHeight) * 0.28;
      for (let i = 0; i < n; i++) {
        const d = document.createElement('div');
        d.className = 'confetti';
        const a = (i / n) * Math.PI * 2 + Math.random() * 0.4, r = reach * PR.util.rand(0.45, 1);
        d.style.left = x + 'px';
        d.style.top = y + 'px';
        d.style.background = PR.color(PR.util.pick(colors || ['pink-d', 'butter-d', 'mint-d', 'sky-d', 'lilac-d']));
        d.style.setProperty('--dx', (Math.cos(a) * r).toFixed(1) + 'px');
        d.style.setProperty('--dy', (Math.sin(a) * r).toFixed(1) + 'px');
        container.appendChild(d);
        setTimeout(() => d.remove(), 950);
      }
    }
  };

  // Pictures the child kept (Doodle Pad and Monster Maker share one gallery)
  PR.gallery = {
    KEY: 'doodle.gallery',
    MAX: 12,
    list() { const l = PR.store.get(this.KEY, []); return Array.isArray(l) ? l : []; },
    add(png) {
      const list = this.list();
      list.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), t: Date.now(), png });
      while (list.length > this.MAX) list.shift();
      // drop the oldest pictures until it fits in storage
      while (list.length && !PR.store.set(this.KEY, list)) list.shift();
      return list.length > 0;
    },
    remove(id) { PR.store.set(this.KEY, this.list().filter(x => x.id !== id)); }
  };
})();
