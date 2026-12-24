// Guest list: add, send on WhatsApp, follow up, export.
import { PLANS } from './config.js';
import { esc, tally, parseGuests, clampSeats, waLink, waPhone, coupleNames, longDate, inviteUrl, toCsv, planOf } from './model.js';
import { tr, fill } from './i18n.js';
import * as store from './store.js';
import { icon } from './icons.js';
import { $, $$, toast, sheet, closeSheet, confirmSheet, copy, busy, qrSheet, saveFile } from './ui.js';
import { S, guard } from './studio.js';
import { upgrade } from './studio-plan.js';

const LABEL = { yes: 'Coming', no: 'Can’t come', waiting: 'No reply yet', unsent: 'Not sent' };
let root, filter = 'all', query = '', shown = 60;
export const setFilter = (f) => { filter = f; };
const people = (n) => `${n} ${n === 1 ? 'person' : 'people'}`;
const invited = () => S.parties.filter((p) => p.invited).length;
const room = () => PLANS[planOf(S.ev)].invites - invited();

export function show(el) {
    root = el; shown = 60;
    root.innerHTML = `<div class="stack" style="gap:18px"><div class="between"><h1>Guests</h1><div class="row" style="flex-wrap:nowrap"><button class="round tool" data-g="more-menu" aria-label="Message and export">${icon.dots}</button><button class="btn fab" data-g="add">${icon.plus}Add guests</button></div></div><div id="g-top"></div>
        <div class="find">${icon.search}<label class="sr" for="g-q">Search guests</label><input id="g-q" type="search" placeholder="Search guests" value="${esc(query)}" autocomplete="off"></div><div class="chips" id="g-chips"></div><div id="g-list"></div></div>`;
    update();
}
export function update() {
    const t = tally(S.parties);
    const left = room();
    $('#g-top', root).innerHTML = t.parties ? `<div class="row">${t.unsent ? `<button class="btn small" data-act="send-run">Send ${t.unsent} on WhatsApp</button>` : ''}${t.waiting ? `<button class="btn small quiet" data-act="remind-run">Remind ${t.waiting}</button>` : ''}</div>${left < 5 ? `<p class="hint" style="margin-top:12px">${left > 0 ? `${left} of ${PLANS.free.invites} free invitations left.` : `You’ve used all ${PLANS.free.invites} free invitations.`} <button class="btn plain small" data-act="upgrade" data-plan="card">See plans</button></p>` : ''}` : '';
    const chips = { all: ['All', t.parties], unsent: ['Not sent', t.unsent], waiting: ['No reply', t.waiting], yes: ['Coming', t.yes], no: ['Can’t come', t.no] };
    $('#g-chips', root).innerHTML = Object.entries(chips).map(([k, [l, n]]) => `<button data-chip="${k}" aria-pressed="${k === filter}">${l} ${n}</button>`).join('');
    $('.find', root).hidden = $('#g-chips', root).hidden = !t.parties;
    const q = query.toLowerCase();
    const list = S.parties.filter((p) => (filter === 'all' || p.status === filter) && (!q || `${p.name} ${p.phone} ${p.table}`.toLowerCase().includes(q)));
    $('#g-list', root).innerHTML = !t.parties
        ? '<div class="empty"><h2>No guests yet</h2><p>Add one name per family or couple. They’ll tell you how many are coming.</p><button class="btn" data-g="add">Add guests</button></div>'
        : !list.length ? '<div class="empty"><p>No guests match. Try another name or filter.</p></div>'
            : `<ul class="list">${list.slice(0, shown).map(rowHTML).join('')}</ul>${list.length > shown ? `<button class="btn quiet wide" data-g="more">Show ${Math.min(60, list.length - shown)} more</button>` : ''}`;
}
function rowHTML(p) {
    const info = p.status === 'yes' ? people(p.heads) : p.invited ? `${p.max} ${p.max === 1 ? 'seat' : 'seats'}` : '';
    const send = p.status === 'unsent' ? 'Send' : p.status === 'waiting' ? 'Remind' : '';
    return `<li class="item"><button class="main" data-open="${p.id}"><b>${esc(p.name)}</b><span><span class="pill ${p.status}">${LABEL[p.status]}</span> ${esc([info, p.table && `table ${p.table}`, p.reply?.dietary].filter(Boolean).join(', '))}</span></button>${send ? `<button class="btn small ${send === 'Send' ? '' : 'quiet'}" data-send="${p.id}" aria-label="${send} ${esc(p.name)}">${send}</button>` : ''}</li>`;
}

// ---- Messages ----
export function messageFor(p, remind = p.status === 'waiting') {
    const t = tr(S.ev.lang);
    const tpl = (remind ? S.ev.msgRemind : S.ev.msgInvite) || t(remind ? 'remindMsg' : 'inviteMsg');
    let text = fill(tpl, { name: p.name, couple: coupleNames(S.ev), date: longDate(S.ev.isoDate, S.ev.lang), link: inviteUrl(S.ev, p.id) });
    if (!text.includes(inviteUrl(S.ev, p.id))) text += `\n${inviteUrl(S.ev, p.id)}`;
    return text;
}
function openWhatsApp(p) {
    // Opened first, inside the tap, or phones block it as a pop-up.
    window.open(waLink(p.phone, messageFor(p)), '_blank', 'noopener');
    if (!p.sent) store.saveGuest(S.ev.id, p.id, { sent: true }).catch((err) => { console.error(err); toast('We couldn’t mark that as sent.'); });
}
// Walks through everyone who needs a message, one tap each.
export async function sendRun(status) {
    if (!(await guard())) return;
    const queue = S.parties.filter((p) => p.status === status && p.invited);
    let i = 0;
    const step = () => {
        const p = queue[i];
        if (!p) { sheet('All done', `<p>You’ve been through ${queue.length === 1 ? 'the only guest' : `all ${queue.length} guests`}.</p><button class="btn wide" data-shut>Close</button>`); return; }
        const el = sheet(status === 'unsent' ? 'Send invitations' : 'Send reminders', `<p class="soft">${i + 1} of ${queue.length}</p><h2>${esc(p.name)}</h2><p class="soft">${waPhone(p.phone) ? esc(p.phone) : 'No phone number. WhatsApp will ask you who to send it to.'}</p>
            <div class="say" style="white-space:pre-line">${esc(messageFor(p))}</div><button class="btn big wide" id="run-go">${icon.chat}Open WhatsApp</button><div class="between"><button class="btn quiet" id="run-copy">Copy message</button><button class="btn plain" id="run-skip">Skip</button></div>`);
        $('#run-go', el).onclick = () => { openWhatsApp(p); i += 1; step(); };
        $('#run-copy', el).onclick = async () => { await copy(messageFor(p), 'Message copied'); if (!p.sent) store.saveGuest(S.ev.id, p.id, { sent: true }).catch(console.error); };
        $('#run-skip', el).onclick = () => { i += 1; step(); };
    };
    step();
}
function messageSheet() {
    const t = tr(S.ev.lang);
    const el = sheet('Your WhatsApp message', `<label class="field"><span>Invitation</span><textarea id="m-i" rows="7">${esc(S.ev.msgInvite || t('inviteMsg'))}</textarea></label><label class="field"><span>Reminder</span><textarea id="m-r" rows="5">${esc(S.ev.msgRemind || t('remindMsg'))}</textarea></label><p class="hint">{name}, {couple}, {date} and {link} are filled in for each guest.</p><button class="btn wide" id="m-ok">Save message</button>`);
    $('#m-ok', el).onclick = (e) => busy(e.target, async () => {
        const v = (id, key) => { const s = $(id, el).value.trim(); return !s || s === t(key) ? '' : s; };
        await store.saveEvent(S.ev, { msgInvite: v('#m-i', 'inviteMsg'), msgRemind: v('#m-r', 'remindMsg') }); closeSheet(); toast('Message saved');
    });
}

// ---- Adding ----
function addSheet() {
    if (room() <= 0) { upgrade('card'); return; }
    const canPick = 'contacts' in navigator && 'select' in navigator.contacts;
    const el = sheet('Add guests', `<label class="field"><span>One guest or family per line</span><textarea id="a-t" rows="6" placeholder="Aunty Rose, 013-555 0102, 2&#10;Uncle Rahman and family, 012-555 0101, 5&#10;Mei Yee"></textarea><small>Name, phone, seats. Only the name is needed. You can paste straight from Excel or Google Sheets.</small></label>
        ${canPick ? '<div><button class="btn quiet small" id="a-c">Choose from my contacts</button></div>' : ''}<p id="a-n" class="hint" role="status"></p><div class="stick"><button class="btn wide" id="a-ok" disabled>Add guests</button></div>`);
    const box = $('#a-t', el), ok = $('#a-ok', el);
    const read = () => {
        const list = parseGuests(box.value), left = room();
        ok.disabled = !list.length || list.length > left;
        ok.textContent = list.length ? `Add ${list.length} ${list.length === 1 ? 'guest' : 'guests'}` : 'Add guests';
        $('#a-n', el).innerHTML = list.length > left ? `The Free plan has room for ${left} more. <button class="btn plain small" data-act="upgrade" data-plan="card">See plans</button>`
            : list.length ? esc(`First one: ${list[0].name}, ${list[0].phone || 'no phone'}, ${list[0].max} ${list[0].max === 1 ? 'seat' : 'seats'}`) : '';
        return list;
    };
    box.oninput = read; box.focus();
    if (canPick) $('#a-c', el).onclick = async () => {
        const got = await navigator.contacts.select(['name', 'tel'], { multiple: true }).catch(() => []);
        box.value = [box.value.trim(), ...got.map((c) => `${(c.name?.[0] || '').replace(/[,;]/g, ' ')}, ${c.tel?.[0] || ''}, 2`)].filter(Boolean).join('\n'); read();
    };
    ok.onclick = () => busy(ok, async () => {
        const list = read(), have = new Set(S.parties.map((p) => `${p.name.toLowerCase()}|${waPhone(p.phone)}`));
        const fresh = list.filter((g) => !have.has(`${g.name.toLowerCase()}|${waPhone(g.phone)}`));
        if (fresh.length) await store.addGuests(S.ev.id, fresh);
        filter = 'all'; closeSheet();
        toast(fresh.length === list.length ? `${fresh.length} added` : `${fresh.length} added, ${list.length - fresh.length} already on your list`);
    });
}

// ---- One guest ----
export function guestSheet(id) {
    const p = S.parties.find((x) => x.id === id);
    if (!p) return;
    const r = p.reply;
    const el = sheet(p.name, `
        ${r ? `<div class="say"><span class="pill ${p.status}">${LABEL[p.status]}</span> ${p.status === 'yes' ? people(p.heads) : ''}${r.dietary ? `<p style="margin-top:8px">Food: ${esc(r.dietary)}</p>` : ''}${r.message ? `<p style="margin-top:8px">${esc(r.message)}</p>` : ''}</div>` : ''}
        <label class="field"><span>Name</span><input id="p-name" maxlength="80" value="${esc(p.name)}"></label>
        <label class="field"><span>Phone</span><input id="p-phone" type="tel" value="${esc(p.phone)}"></label>
        <div class="two"><label class="field"><span>Seats offered</span><input id="p-max" type="number" min="1" max="20" inputmode="numeric" value="${p.max || 1}"></label><label class="field"><span>Table</span><input id="p-table" maxlength="20" value="${esc(p.table)}"></label></div>
        <div><span class="label">Replied by phone or in person?</span><div class="row"><button class="btn small quiet" id="p-yes">Coming</button><button class="btn small quiet" id="p-no">Can’t come</button>${r ? '<button class="btn small plain" id="p-clear">Clear reply</button>' : ''}</div></div>
        <div><span class="label">Their link</span><div class="row"><button class="btn small quiet" id="p-copy">${icon.copy}Copy</button><button class="btn small quiet" id="p-qr">${icon.qr}QR</button><button class="btn small quiet" id="p-wa">${icon.chat}WhatsApp</button></div></div>
        <div><button class="btn danger" id="p-del" style="padding-left:0">Remove guest</button></div><div class="stick"><button class="btn wide" id="p-ok">Save</button></div>`);
    const val = (s) => $(s, el).value.trim();
    // Someone who came through the group link becomes a normal guest once they're edited.
    $('#p-ok', el).onclick = (e) => busy(e.target, async () => {
        if (!val('#p-name')) throw new Error('Add a name.');
        await store.saveGuest(S.ev.id, id, { name: val('#p-name'), phone: val('#p-phone'), max: clampSeats(val('#p-max')), table: val('#p-table') }); closeSheet(); toast('Saved');
    });
    const mark = (attendance) => async (e) => {
        const seats = clampSeats(val('#p-max'));
        await busy(e.target, async () => {
            await store.sendReply(S.ev.id, id, { name: p.name, attendance, guests: attendance === 'attending' ? seats : 0, dietary: r?.dietary || '', message: r?.message || '', via: p.viaLink ? 'link' : 'invite' });
            closeSheet(); toast(attendance === 'attending' ? `${p.name}: ${people(seats)} coming` : `${p.name} can’t come`);
        });
    };
    $('#p-yes', el).onclick = mark('attending'); $('#p-no', el).onclick = mark('declined');
    if (r) $('#p-clear', el).onclick = (e) => busy(e.target, async () => {
        if (!p.invited) await store.saveGuest(S.ev.id, id, { name: p.name, max: p.heads || 1, sent: true });
        await store.deleteReply(S.ev.id, id); closeSheet(); toast('Reply cleared');
    });
    $('#p-copy', el).onclick = async () => { if (await guard()) copy(inviteUrl(S.ev, id)); };
    $('#p-qr', el).onclick = async () => { if (await guard()) qrSheet(p.name, inviteUrl(S.ev, id), 'This opens their personal invitation.'); };
    $('#p-wa', el).onclick = async () => { if (S.ev.published || await guard()) openWhatsApp(p); };
    $('#p-del', el).onclick = async () => { if (await confirmSheet(`Remove ${p.name}?`, r ? 'Their reply will be deleted too, and their link will stop working.' : 'Their link will stop working.', 'Remove guest')) busy(null, async () => { await store.deleteGuest(S.ev.id, id); toast('Guest removed'); }); };
}

document.addEventListener('input', (e) => { if (e.target.id === 'g-q') { query = e.target.value.trim(); shown = 60; update(); } });
document.addEventListener('click', async (e) => {
    if (!root?.isConnected || !root.contains(e.target)) return;
    const c = e.target.closest('[data-chip]'), o = e.target.closest('[data-open]'), s = e.target.closest('[data-send]'), g = e.target.closest('[data-g]');
    if (c) { filter = c.dataset.chip; shown = 60; update(); $$('[data-chip]', root).find((x) => x.dataset.chip === filter)?.focus(); }
    if (o) guestSheet(o.dataset.open);
    if (s && (S.ev.published || await guard())) openWhatsApp(S.parties.find((p) => p.id === s.dataset.send));
    if (!g) return;
    if (g.dataset.g === 'add') addSheet();
    if (g.dataset.g === 'more-menu') {
        const el = sheet('Guest list', `<button class="menu" id="mn-m">${icon.chat}<span><b>Edit WhatsApp message</b><small>Change the invitation and reminder wording</small></span></button><button class="menu" id="mn-c" ${S.parties.length ? '' : 'disabled'}>${icon.down}<span><b>Export to Excel</b><small>Everyone, with replies, tables and food needs</small></span></button>`);
        $('#mn-m', el).onclick = messageSheet;
        $('#mn-c', el).onclick = () => { closeSheet(); const url = URL.createObjectURL(new Blob([toCsv(S.parties)], { type: 'text/csv' })); saveFile(url, `${S.ev.slug}-guests.csv`); setTimeout(() => URL.revokeObjectURL(url), 5000); };
    }
    if (g.dataset.g === 'more') { shown += 60; update(); }
});
