// Small shared pieces: dialog, toast, confirm, copy, QR, photos.
import { esc } from './model.js';
import { icon } from './icons.js';

export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];

const box = $('#sheet'), note = $('#toast');
let onShut = null, timer;

export function toast(text) {
    note.textContent = text;
    // A popover sits above an open dialog.
    if (note.showPopover) { if (note.matches(':popover-open')) note.hidePopover(); note.showPopover(); }
    note.classList.add('on');
    clearTimeout(timer);
    timer = setTimeout(() => { note.classList.remove('on'); setTimeout(() => note.hidePopover?.(), 250); }, 3200);
}
export function sheet(title, html, { wide = false, onClose = null } = {}) {
    const old = onShut; onShut = null; old?.();
    onShut = onClose;
    box.className = wide ? 'wide' : '';
    box.innerHTML = `<div class="head"><h2 id="sheet-title">${esc(title)}</h2><button class="round" data-shut aria-label="Close">${icon.x}</button></div><div class="inner stack">${html}</div>`;
    if (!box.open) box.showModal();
    box.scrollTop = 0;
    return $('.inner', box);
}
// The browser reports a close a moment late. Tidy up straight away, and ignore the late
// report if another sheet has opened since, or it would be emptied.
const tidy = () => { if (box.open) return; const f = onShut; onShut = null; box.innerHTML = ''; f?.(); };
export const closeSheet = () => { if (box.open) { box.close(); tidy(); } };
box.addEventListener('close', tidy);
box.addEventListener('click', (e) => { if (e.target === box || e.target.closest('[data-shut]')) closeSheet(); });

// On a phone, pulling the top of a sheet down closes it.
let from = null;
box.addEventListener('touchstart', (e) => { from = e.target.closest('.head') && !e.target.closest('button') && innerWidth < 640 ? e.touches[0].clientY : null; }, { passive: true });
box.addEventListener('touchmove', (e) => { if (from !== null) box.style.transform = `translateY(${Math.max(0, e.touches[0].clientY - from)}px)`; }, { passive: true });
box.addEventListener('touchend', (e) => { if (from === null) return; const far = e.changedTouches[0].clientY - from > 90; from = null; box.style.transform = ''; if (far) closeSheet(); });

export const confirmSheet = (title, text, yes) => new Promise((done) => {
    let answer = false;
    const el = sheet(title, `<p>${esc(text)}</p><div class="row"><button class="btn" id="cf-yes">${esc(yes)}</button><button class="btn quiet" data-shut>Cancel</button></div>`, { onClose: () => done(answer) });
    $('#cf-yes', el).onclick = () => { answer = true; closeSheet(); };
});

export async function copy(text, said = 'Link copied') {
    try { await navigator.clipboard.writeText(text); toast(said); } catch {
        const el = sheet('Copy this', '<textarea id="cp" readonly></textarea>');
        $('#cp', el).value = text; $('#cp', el).select();
    }
}
// Runs something that talks to the server, with the button disabled and a plain message if it fails.
export async function busy(btn, job, failed = 'That didn’t save. Check your connection and try again.') {
    if (btn) btn.disabled = true;
    try { return await job(); } catch (err) {
        console.error(err);
        toast(err.code ? (err.code === 'permission-denied' ? 'You don’t have permission to do that.' : failed) : (err.message || failed));
        return undefined;
    } finally { if (btn) btn.disabled = false; }
}

export function loadScript(src) {
    loadScript.seen ||= {};
    return (loadScript.seen[src] ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { delete loadScript.seen[src]; no(new Error('That didn’t load. Check your connection.')); }; document.head.append(s); }));
}
export async function qrSheet(title, url, hint) {
    await loadScript('lib/qrcode.min.js');
    const el = sheet(title, `<div class="qrbox"></div><p class="soft" style="text-align:center">${esc(hint)}</p><div class="row" style="justify-content:center"><button class="btn" id="qr-save">${icon.down}Save image</button><button class="btn quiet" id="qr-copy">${icon.copy}Copy link</button></div>`);
    new window.QRCode($('.qrbox', el), { text: url, width: 720, height: 720, correctLevel: window.QRCode.CorrectLevel.M });
    $('.qrbox', el).removeAttribute('title');
    $('#qr-copy', el).onclick = () => copy(url);
    $('#qr-save', el).onclick = () => {
        const src = $('canvas', el), out = document.createElement('canvas');
        out.width = out.height = 840;
        const c = out.getContext('2d');
        c.fillStyle = '#fff'; c.fillRect(0, 0, 840, 840); c.drawImage(src, 60, 60, 720, 720);
        saveFile(out.toDataURL('image/png'), 'invitation-qr.png');
    };
}
export function saveFile(href, name) { Object.assign(document.createElement('a'), { href, download: name }).click(); }

// Shrinks a photo until it fits in a database record.
export async function shrink(file, max = 1200) {
    let img;
    const url = URL.createObjectURL(file);
    try {
        img = new Image(); img.src = url; await img.decode();
    } catch { throw new Error('That file isn’t a photo this browser can open. Try a JPG or PNG.'); } finally { URL.revokeObjectURL(url); }
    const c = document.createElement('canvas');
    for (let side = max, q = .84; ; q -= .12) {
        const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
        c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
        const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
        const out = c.toDataURL('image/jpeg', q);
        if (out.length < 420000) return out;
        if (q < .5) { q = .84; side *= .75; }
    }
}
