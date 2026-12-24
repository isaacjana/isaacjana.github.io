// The wedding day: check guests in and see who sits where.
import { PLANS } from './config.js';
import { esc, planAllows, tally } from './model.js';
import * as store from './store.js';
import { icon } from './icons.js';
import { $, $$, toast, sheet, closeSheet, busy, loadScript } from './ui.js';
import { S } from './studio.js';

let root, query = '', mode = 'door', stopCamera = null;
const coming = () => S.parties.filter((p) => p.status === 'yes');

export function show(el) {
    root = el;
    if (!planAllows(S.ev, 'day')) {
        root.innerHTML = `<div class="narrow stack" style="gap:20px"><h1>The day</h1><section class="next"><h2>Greet every guest by name</h2><p>Guests show the QR on their invitation. Whoever is at the door scans it with a phone and sees their name, party size and table.</p><ul class="ticks">${PLANS.day.features.slice(1).map((f) => `<li>${icon.check}${esc(f)}</li>`).join('')}</ul><button class="btn" data-act="upgrade" data-plan="day">See the ${PLANS.day.name} plan</button></section></div>`;
        return;
    }
    root.innerHTML = `<div class="stack" style="gap:18px"><div class="between"><h1>The day</h1><button class="btn" data-d="scan">${icon.qr}Scan guest</button></div><div id="d-nums" class="nums"></div>
        <div class="chips"><button data-mode="door">Check-in</button><button data-mode="tables">Tables</button></div>
        <div class="find">${icon.search}<label class="sr" for="d-q">Find a guest</label><input id="d-q" type="search" placeholder="Find a guest" value="${esc(query)}" autocomplete="off"></div><div id="d-list"></div></div>`;
    update();
}
export function update() {
    if (!planAllows(S.ev, 'day') || !$('#d-list', root)) { show(root); return; }
    const t = tally(S.parties);
    const seated = coming().filter((p) => p.table).length;
    $('#d-nums', root).innerHTML = mode === 'door'
        ? `<div class="num yes"><b>${t.arrived}</b><span>here now</span></div><div class="num"><b>${Math.max(0, t.heads - t.arrived)}</b><span>on the way</span></div><div class="num"><b>${t.heads}</b><span>expected</span></div>`
        : `<div class="num yes"><b>${seated}</b><span>parties seated</span></div><div class="num"><b>${coming().length - seated}</b><span>need a table</span></div><div class="num"><b>${new Set(coming().map((p) => p.table).filter(Boolean)).size}</b><span>tables</span></div>`;
    $$('[data-mode]', root).forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === mode));
    const q = query.toLowerCase();
    const hit = (p) => !q || `${p.name} ${p.table}`.toLowerCase().includes(q);
    // Searching at the door also finds people who never replied. They do turn up.
    const list = (q && mode === 'door' ? S.parties : coming()).filter(hit);
    $('#d-list', root).innerHTML = !list.length
        ? `<div class="empty"><p>${q ? 'No one by that name. Try part of it.' : 'Guests appear here once they say they’re coming.'}</p></div>`
        : mode === 'door' ? `<ul class="list">${list.sort((a, b) => (a.arrived ? 1 : 0) - (b.arrived ? 1 : 0) || a.name.localeCompare(b.name)).map(doorRow).join('')}</ul>` : tables(list);
}
const doorRow = (p) => `<li class="item"><button class="main" data-in="${p.id}"><b>${esc(p.name)}</b><span>${p.arrived ? `<span class="in-now">${p.arrived} here</span>` : esc([p.heads ? `${p.heads} coming` : p.status === 'no' ? 'said they can’t come' : 'didn’t reply', p.table ? `table ${p.table}` : ''].filter(Boolean).join(', '))}</span></button>${p.arrived ? '' : `<button class="btn small quiet" data-in="${p.id}" aria-label="Check in ${esc(p.name)}">Check in</button>`}</li>`;
function tables(list) {
    const by = {};
    list.forEach((p) => { (by[p.table || ''] ||= []).push(p); });
    return Object.keys(by).sort((a, b) => (a === '' ? -1 : b === '' ? 1 : a.localeCompare(b, undefined, { numeric: true }))).map((k) => `<div class="tablehead"><h2>${k ? `Table ${esc(k)}` : 'No table yet'}</h2><span class="soft">${by[k].reduce((n, p) => n + p.heads, 0)} people</span></div><ul class="list">${by[k].map((p) => `<li class="item"><div class="main"><b>${esc(p.name)}</b><span>${esc([`${p.heads} coming`, p.reply?.dietary].filter(Boolean).join(', '))}</span></div><label class="sr" for="t-${p.id}">Table for ${esc(p.name)}</label><input id="t-${p.id}" data-table="${p.id}" value="${esc(p.table)}" maxlength="20" placeholder="Table" style="width:92px"></li>`).join('')}</ul>`).join('');
}

function checkIn(id) {
    const p = S.parties.find((x) => x.id === id);
    if (!p) { toast('That guest isn’t on this list.'); return; }
    let n = p.arrived || p.heads || p.max || 1;
    const el = sheet(p.name, `${p.table ? `<p style="font-size:30px;font-weight:750">Table ${esc(p.table)}</p>` : ''}<p class="soft">${esc([p.heads ? `${p.heads} expected` : 'No reply on file', p.reply?.dietary].filter(Boolean).join(', '))}</p>
        ${p.arrived ? `<p class="in-now"><b>Already checked in: ${p.arrived}</b></p>` : ''}<div><span class="label">How many are here?</span><div class="stepper"><button data-n="-1" aria-label="One fewer">${icon.minus}</button><output aria-live="polite">${n}</output><button data-n="1" aria-label="One more">${icon.plus}</button></div></div>
        <button class="btn big wide" id="in-ok">${p.arrived ? 'Update' : 'Check in'}</button>${p.arrived ? '<button class="btn plain" id="in-undo">Undo check-in</button>' : ''}`);
    $$('[data-n]', el).forEach((b) => { b.onclick = () => { n = Math.min(30, Math.max(1, n + Number(b.dataset.n))); $('output', el).textContent = n; }; });
    // Saved on this phone at once and sent when there's signal, so the door never waits.
    const save = (arrived, said) => {
        store.saveGuest(S.ev.id, id, { arrived, arrivedAt: arrived ? new Date().toISOString() : '', ...(p.invited ? {} : { name: p.name, max: p.heads || 1, sent: true }) }).catch((err) => { console.error(err); toast('That check-in didn’t save. Try again.'); });
        closeSheet(); toast(said);
    };
    $('#in-ok', el).onclick = () => save(n, `${p.name}: ${n} checked in`);
    if (p.arrived) $('#in-undo', el).onclick = () => save(0, 'Check-in undone');
}

async function scan() {
    const el = sheet('Scan guest', '<div class="scan"><video playsinline muted></video></div><p class="soft" id="sc-msg" role="status">Point the camera at the QR on their invitation.</p>', { onClose: () => stopCamera?.() });
    const video = $('video', el), msg = $('#sc-msg', el);
    let stream, live = true;
    stopCamera = () => { live = false; stream?.getTracks().forEach((t) => t.stop()); stopCamera = null; };
    try {
        await loadScript('lib/jsQR.js');
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        if (!live) { stream.getTracks().forEach((t) => t.stop()); return; }
        video.srcObject = stream; await video.play();
    } catch (err) {
        console.error(err);
        if (live) msg.textContent = 'The camera isn’t available. Allow camera access in your browser, or search for the guest by name.';
        return;
    }
    const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true });
    const look = () => {
        if (!live) return;
        if (video.videoWidth) {
            const k = Math.min(1, 640 / video.videoWidth);
            c.width = video.videoWidth * k; c.height = video.videoHeight * k;
            g.drawImage(video, 0, 0, c.width, c.height);
            const code = window.jsQR(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height, { inversionAttempts: 'dontInvert' });
            if (code?.data) {
                const id = guestFrom(code.data);
                if (id) { navigator.vibrate?.(60); closeSheet(); checkIn(id); return; }
                msg.textContent = 'That QR isn’t from this wedding’s guest list.';
            }
        }
        setTimeout(look, 140);
    };
    look();
}
export function guestFrom(text) {
    try {
        const u = new URL(text), id = u.searchParams.get('g');
        return u.searchParams.get('e') === S.ev.slug && S.parties.some((p) => p.id === id) ? id : null;
    } catch { return null; }
}
export const leave = () => stopCamera?.();

document.addEventListener('input', (e) => { if (e.target.id === 'd-q') { query = e.target.value.trim(); update(); } });
document.addEventListener('change', (e) => {
    const id = e.target.dataset?.table;
    if (!id) return;
    const p = S.parties.find((x) => x.id === id);
    busy(null, () => store.saveGuest(S.ev.id, id, { table: e.target.value.trim(), ...(p.invited ? {} : { name: p.name, max: p.heads || 1, sent: true }) }));
});
document.addEventListener('click', (e) => {
    if (!root?.isConnected || !root.contains(e.target)) return;
    const m = e.target.closest('[data-mode]'), i = e.target.closest('[data-in]');
    if (m) { mode = m.dataset.mode; update(); }
    if (i) checkIn(i.dataset.in);
    if (e.target.closest('[data-d="scan"]')) scan();
});
