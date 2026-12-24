// The card editor. Every change saves by itself and shows in the live preview.
import { esc, coupleNames, planAllows, slugify, inviteUrl, shortDate, safeUrl } from './model.js';
import { THEMES, coverHTML } from './themes.js';
import { LANGS } from './i18n.js';
import { PLANS } from './config.js';
import * as store from './store.js';
import { icon } from './icons.js';
import { $, $$, toast, busy, shrink } from './ui.js';
import { S, designPicker, centreDesign } from './studio.js';

let opening = false, photoKey, root, ev, pending = {}, timer, frames = [];
const lock = (need, what) => `<div class="part"><p>${esc(what)}</p><div><button class="btn quiet small" type="button" data-act="upgrade" data-plan="${need}" style="background:#fff">${icon.lock}Included in ${esc(PLANS[need].name)}</button></div></div>`;
const input = (key, label, extra = '', hint = '') => `<label class="field"><span>${label}</span><input data-k="${key}" value="${esc(ev[key])}" ${extra}>${hint ? `<small>${hint}</small>` : ''}</label>`;
const area = (key, label, ph, max = 600) => `<label class="field"><span>${label}</span><textarea data-k="${key}" maxlength="${max}" placeholder="${esc(ph)}">${esc(ev[key])}</textarea></label>`;

const sums = {
    design: () => THEMES[ev.theme]?.name, names: () => [coupleNames(ev), shortDate(ev.isoDate)].filter(Boolean).join(', '),
    programme: () => ev.sessions.map((s) => s.title || s.venue).filter(Boolean).join(', ') || 'Add a time and venue',
    photos: () => { const n = Object.keys(S.media).filter((k) => k !== 'gift').length; return n ? `${n} ${n === 1 ? 'photo' : 'photos'}` : 'Add a photo of you both'; },
    words: () => [ev.quote && 'Quote', ev.hosts && 'Hosts', ev.dress && 'What to wear', ev.notes && 'Good to know'].filter(Boolean).join(', ') || 'Quote, hosts, dress code, parking',
    replies: () => (ev.rsvpBy ? `Reply by ${shortDate(ev.rsvpBy)}` : 'No deadline'),
    gift: () => (!planAllows(ev, 'card') ? `Included in ${PLANS.card.name}` : ev.gift.on ? 'Shown on your card' : 'Hidden'),
    contacts: () => ev.contacts.map((c) => c.name).filter(Boolean).join(', ') || 'Who guests can ask',
    link: () => `${LANGS[ev.lang]}, …?e=${ev.slug}`,
};
const group = (key, title, body, open) => `<details class="group" name="card" data-g="${key}" ${open ? 'open' : ''}><summary><div><b>${title}</b><span>${esc(sums[key]())}</span></div>${icon.next}</summary><div class="in">${body}</div></details>`;

const sessionPart = (s, i) => `<div class="part" data-s="${i}">
    <div class="between"><h3>Part ${i + 1}</h3>${ev.sessions.length > 1 ? `<button type="button" class="round" data-do="drop-session" data-i="${i}" aria-label="Remove part ${i + 1}">${icon.x}</button>` : ''}</div>
    <label class="field"><span>What’s happening</span><input data-f="title" maxlength="60" value="${esc(s.title)}" placeholder="Ceremony, reception, tea…"></label>
    <div class="two"><label class="field"><span>Starts</span><input type="time" data-f="time" value="${esc(s.time)}"></label><label class="field"><span>Ends</span><input type="time" data-f="end" value="${esc(s.end)}"></label></div>
    <label class="field"><span>Venue</span><input data-f="venue" maxlength="100" value="${esc(s.venue)}"></label>
    <label class="field"><span>Address</span><input data-f="address" maxlength="200" value="${esc(s.address)}" placeholder="Street, town"></label>
    <label class="field"><span>Google Maps link</span><input data-f="map" type="url" inputmode="url" value="${esc(s.map)}" placeholder="Optional, for an exact pin"></label>
    ${i ? `<label class="field"><span>Date, if it’s on another day</span><input type="date" data-f="date" value="${esc(s.date)}"></label>` : ''}</div>`;
const contactPart = (c, i) => `<div class="part" data-c="${i}"><div class="between"><h3>Contact ${i + 1}</h3><button type="button" class="round" data-do="drop-contact" data-i="${i}" aria-label="Remove contact ${i + 1}">${icon.x}</button></div><div class="two"><label class="field"><span>Name</span><input data-f="name" maxlength="60" value="${esc(c.name)}"></label><label class="field"><span>Phone</span><input data-f="phone" type="tel" value="${esc(c.phone)}"></label></div></div>`;
const shot = (key, label, one) => `<label class="shot ${one ? 'one' : ''}">${S.media[key] ? `<img src="${esc(S.media[key])}" alt=""><button type="button" class="round gone" data-do="drop-photo" data-key="${key}" aria-label="Remove photo">${icon.x}</button>` : `<span>${icon.image}<br>${label}</span>`}<input type="file" accept="image/*" data-photo="${key}" aria-label="${label}"></label>`;

const parts = {
    design: () => `${designPicker(ev, S.media.cover)}<p class="hint" id="need-photo" ${ev.theme === 'foto' && !S.media.cover ? '' : 'hidden'}>This design uses your main photo. <button type="button" class="btn plain small" data-do="to-photos">Add your photo</button></p>
        <label class="switch"><span>Open with an envelope<br><small class="hint">Guests tap a sealed envelope to reveal your card.</small></span><input type="checkbox" data-b="envelope" ${ev.envelope !== false ? 'checked' : ''}></label><div><button type="button" class="btn quiet" data-do="play">${icon.play}Play the opening</button></div>`,
    names: () => `<div class="two">${input('a', 'Your name', 'maxlength="40"')}${input('b', 'Partner’s name', 'maxlength="40"')}</div>${input('isoDate', 'Wedding date', 'type="date"')}`,
    programme: () => `${ev.sessions.map(sessionPart).join('')}${ev.sessions.length < 6 ? `<div><button type="button" class="btn quiet" data-do="add-session">${icon.plus}Add another part</button></div>` : ''}`,
    photos: () => `<div><span class="label">Main photo</span>${shot('cover', 'Choose a photo', true)}</div>${planAllows(ev, 'day') ? `<div><span class="label">Gallery</span><div class="shots">${[1, 2, 3, 4, 5, 6].map((n) => shot(`g${n}`, 'Add')).join('')}</div></div>` : lock('day', 'Add a gallery of six more photos.')}`,
    words: () => `${area('quote', 'Quote or welcome', 'A line that means something to you both', 300)}${area('hosts', 'Hosted by', 'Parents’ names, one per line', 300)}${area('dress', 'What to wear', 'Batik, pastel, smart casual…', 300)}${area('notes', 'Good to know', 'Parking, hotels, children, prayer room…')}${input('registry', 'Gift registry link', 'type="url" inputmode="url" placeholder="Optional"')}`,
    replies: () => `${input('rsvpBy', 'Reply by', 'type="date"', 'Replies close at the end of this day.')}${planAllows(ev, 'card') ? `<label class="switch"><span>Allow replies from the group link<br><small class="hint">Turn off to accept only guests on your list.</small></span><input type="checkbox" data-b="openRsvp" ${ev.openRsvp ? 'checked' : ''}></label>` : lock('card', 'Share one link in a group chat and let guests add themselves.')}`,
    gift: () => (planAllows(ev, 'card') ? `<label class="switch"><span>Show money gift on my card</span><input type="checkbox" data-gift="on" ${ev.gift.on ? 'checked' : ''}></label><p class="hint">Anyone who opens your card can see these details.</p><div><span class="label">Your DuitNow or bank QR</span>${shot('gift', 'Choose a QR image', true)}</div><div class="two"><label class="field"><span>Bank</span><input data-gift="bank" maxlength="60" value="${esc(ev.gift.bank)}"></label><label class="field"><span>Account number</span><input data-gift="number" maxlength="40" inputmode="numeric" value="${esc(ev.gift.number)}"></label></div><label class="field"><span>Account name</span><input data-gift="name" maxlength="80" value="${esc(ev.gift.name)}"></label><label class="field"><span>Message</span><textarea data-gift="text" maxlength="300" placeholder="Leave empty for our usual wording">${esc(ev.gift.text)}</textarea></label>`
        : lock('card', 'Show your bank details and QR so guests can send a gift.')),
    contacts: () => `${ev.contacts.map(contactPart).join('')}${ev.contacts.length < 4 ? `<div><button type="button" class="btn quiet" data-do="add-contact">${icon.plus}Add a contact</button></div>` : ''}<p class="hint">Guests see call and WhatsApp buttons for each person.</p>`,
    link: () => `<label class="field"><span>Card language</span><select data-k="lang">${Object.entries(LANGS).map(([k, v]) => `<option value="${k}" ${k === ev.lang ? 'selected' : ''}>${v}</option>`).join('')}</select><small>Guests can switch language themselves.</small></label>
        <div class="field"><label class="label" for="slug">Card link</label><div class="row" style="flex-wrap:nowrap"><input id="slug" value="${esc(ev.slug)}" maxlength="50" autocapitalize="none" spellcheck="false"><button type="button" class="btn quiet" data-do="slug">Change</button></div><small id="slug-show">${esc(inviteUrl(ev).replace(/^https?:\/\//, ''))}</small><small>Changing it breaks links you’ve already sent.</small></div>`,
};
const TITLES = { design: 'Design', names: 'Names and date', programme: 'Programme and venue', photos: 'Photos', words: 'Words', replies: 'Replies', gift: 'Money gift', contacts: 'Contacts', link: 'Language and link' };

export function show(el) {
    root = el; ev = structuredClone(S.ev); pending = {}; photoKey = S.media.cover?.length; drawn = '';
    const need = !ev.sessions[0].venue ? 'programme' : 'design';
    root.innerHTML = `<div class="editor"><div><div class="cardtop"><button class="thumb" type="button" data-act="peek" id="mini" aria-label="Preview your card"></button><div><h1>Your card</h1><p class="soft" id="mini-t"></p><span class="saved" id="saved" role="status"></span></div></div>${Object.keys(parts).map((k) => group(k, TITLES[k], parts[k](), k === need)).join('')}</div>
        <div class="live"><iframe src="invite.html?preview" title="Preview of your card"></iframe></div></div>`;
    frames = [$('.live iframe', root)];
    mini(); centreDesign(root);
    // Opening a section closes the last one, so bring its heading back to the top.
    $$('.group', root).forEach((g) => g.addEventListener('toggle', () => {
        if (!g.open) return;
        if (g.dataset.g === 'design') centreDesign(root);
        const top = g.getBoundingClientRect().top;
        if (top < 60 || top > innerHeight * .6) scrollBy({ top: top - 68, behavior: 'smooth' });
    }));
}
export function leave() { flush(); $('.previewer')?.close(); frames = []; }
// Someone else may be editing too: take their changes unless we have unsaved ones.
export function update() {
    if (Object.keys(pending).length) return;
    const typing = root.contains(document.activeElement) && document.activeElement.matches('input:not([type=file]), textarea, select');
    const planChanged = S.ev.plan !== ev.plan;
    if (!typing || planChanged) ev = structuredClone(S.ev);
    if (planChanged) ['photos', 'replies', 'gift'].forEach(redraw);
    if (!typing) { redraw('photos'); redraw('gift'); if (photoKey !== S.media.cover?.length) { photoKey = S.media.cover?.length; redraw('design'); centreDesign(root); } }
    push(); titles(); mini();
}
const redraw = (key) => { $(`[data-g="${key}"] .in`, root).innerHTML = parts[key](); };
const titles = () => $$('.group', root).forEach((g) => { $('summary span', g).textContent = sums[g.dataset.g](); });
// The small card at the top of the page on phones: shows each change as it's made.
let drawn = '';
function mini() {
    const html = coverHTML(ev, { tag: 'p', photo: S.media.cover });
    const key = JSON.stringify([ev.theme, ev.a, ev.b, ev.isoDate, ev.lang, ev.sessions[0]?.venue, S.media.cover?.length]);
    if (key === drawn && $('#mini', root).innerHTML) return;
    drawn = key;
    $('#mini', root).innerHTML = html;
    $('#mini-t', root).textContent = THEMES[ev.theme]?.name || '';
}
export function peek(open = false) {
    opening = open;
    const p = document.createElement('dialog');
    p.className = 'previewer';
    p.setAttribute('aria-label', 'Preview of your card');
    p.innerHTML = `<iframe src="invite.html?preview" title="Preview of your card"></iframe><button class="btn small close">${icon.x}Close</button>`;
    p.addEventListener('close', () => { p.remove(); frames.length = 1; opening = false; });
    $('.close', p).onclick = () => p.close();
    document.body.append(p); frames[1] = $('iframe', p); p.showModal();
}
const push = () => frames.forEach((f) => f.contentWindow?.postMessage({ event: ev, media: S.media }, location.origin));
// "Play the opening" shows the envelope in the full preview, once.
const hello = (e) => {
    if (e.origin !== location.origin || !e.data?.ready) return;
    const open = opening && e.source === frames[1]?.contentWindow;
    e.source.postMessage({ event: ev, media: S.media, open }, location.origin);
    if (open) opening = false;
};
window.addEventListener('message', hello);

function change(patch) {
    Object.assign(ev, patch); Object.assign(pending, structuredClone(patch));
    $('#saved').textContent = 'Saving…';
    titles(); mini();
    clearTimeout(timer);
    timer = setTimeout(flush, 600);
    clearTimeout(push.t); push.t = setTimeout(push, 150);
}
async function flush() {
    clearTimeout(timer);
    if (!Object.keys(pending).length) return;
    const patch = pending; pending = {};
    const said = () => $('#saved');
    try {
        await store.saveEvent(ev, patch);
        if (!Object.keys(pending).length && said()) said().textContent = 'Saved';
    } catch (err) {
        console.error(err);
        pending = { ...patch, ...pending };
        if (said()) said().innerHTML = 'Not saved. <button class="btn plain small" data-do="retry">Try again</button>';
        else toast('Your last change didn’t save.');
    }
}
window.addEventListener('pagehide', flush);
document.addEventListener('visibilitychange', () => { if (document.hidden && root?.isConnected) flush(); });

function onInput(e) {
    const el = e.target, d = el.dataset;
    if (!root?.contains(el)) return;
    if (d.k) {
        if (d.k === 'a' || d.k === 'b') { change({ [d.k]: el.value.slice(0, 40) }); return; }
        if (d.k === 'registry') { change({ registry: safeUrl(el.value) }); return; }
        change({ [d.k]: el.value });
    } else if (d.b) change({ [d.b]: el.checked });
    else if (d.gift) change({ gift: { ...ev.gift, [d.gift]: el.type === 'checkbox' ? el.checked : el.value } });
    else if (d.f) {
        const s = el.closest('[data-s]'), key = s ? 'sessions' : 'contacts', i = Number(s ? s.dataset.s : el.closest('[data-c]').dataset.c);
        change({ [key]: ev[key].map((x, n) => (n === i ? { ...x, [d.f]: el.value } : x)) });
    }
}
document.addEventListener('input', onInput);
document.addEventListener('change', async (e) => {
    const key = e.target.dataset?.photo;
    if (!key || !root?.contains(e.target) || !e.target.files[0]) return;
    $('#saved').textContent = 'Adding photo…';
    const done = await busy(null, async () => { await store.setMedia(ev.id, key, await shrink(e.target.files[0], key === 'gift' ? 900 : 1300)); return true; }, 'That photo didn’t save. Check your connection and try again.');
    if ($('#saved')) $('#saved').textContent = done ? 'Saved' : '';
    if (done && key === 'gift' && !ev.gift.on) { change({ gift: { ...ev.gift, on: true } }); redraw('gift'); }
});
document.addEventListener('click', async (e) => {
    if (!root?.isConnected || !root.contains(e.target)) return;
    const design = e.target.closest('[data-design]');
    if (design) { $$('[data-design]', root).forEach((x) => { x.setAttribute('aria-checked', x === design); $('.cover', x).classList.toggle('play', x === design); }); change({ theme: design.dataset.design }); $('#need-photo').hidden = !(ev.theme === 'foto' && !S.media.cover); return; }
    const b = e.target.closest('[data-do]');
    if (!b) return;
    const i = Number(b.dataset.i);
    switch (b.dataset.do) {
        case 'add-session': { const last = ev.sessions.at(-1); change({ sessions: [...ev.sessions, { title: '', time: '', end: '', venue: last.venue, address: last.address, map: last.map }] }); redraw('programme'); $$('[data-s]', root).at(-1).querySelector('input').focus(); break; }
        case 'drop-session': change({ sessions: ev.sessions.filter((_, n) => n !== i) }); redraw('programme'); break;
        case 'add-contact': change({ contacts: [...ev.contacts, { name: '', phone: '' }] }); redraw('contacts'); $$('[data-c]', root).at(-1).querySelector('input').focus(); break;
        case 'drop-contact': change({ contacts: ev.contacts.filter((_, n) => n !== i) }); redraw('contacts'); break;
        case 'drop-photo': e.preventDefault(); await busy(b, () => store.setMedia(ev.id, b.dataset.key, null)); break;
        case 'retry': flush(); break;
        case 'play': peek(true); break;
        case 'to-photos': $('[data-g=photos]', root).open = true; break;
        case 'slug': await busy(b, async () => { await flush(); ev.slug = await store.changeSlug(ev, $('#slug').value); $('#slug').value = ev.slug; $('#slug-show').textContent = inviteUrl(ev).replace(/^https?:\/\//, ''); titles(); toast('Link changed'); }); break;
        default:
    }
});
document.addEventListener('focusout', (e) => { if (e.target.id === 'slug') e.target.value = slugify(e.target.value) || ev.slug; });
