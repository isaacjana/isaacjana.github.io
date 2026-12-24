// The studio: sign in, list weddings, and the frame around each wedding's pages.
import { BRAND, PLANS } from './config.js';
import { esc, coupleNames, shortDate, daysUntil, planOf, planAllows, tally, joinParties, inviteUrl, isoOf } from './model.js';
import { coverHTML, THEMES, KINDS } from './themes.js';
import * as store from './store.js';
import { icon } from './icons.js';
import { $, $$, toast, sheet, closeSheet, confirmSheet, copy, busy, qrSheet } from './ui.js';
import * as card from './studio-card.js';
import * as guests from './studio-guests.js';
import * as day from './studio-day.js';
import * as plan from './studio-plan.js';

const app = $('#app');
export const S = { user: null, mine: null, ev: null, parties: null, media: {}, orders: [], offs: [], page: '' };
const VIEWS = { home: { label: 'Home', icon: icon.home }, card: { label: 'Card', icon: icon.card, view: card }, guests: { label: 'Guests', icon: icon.people, view: guests }, day: { label: 'The day', icon: icon.door, view: day } };
export const go = (hash) => { location.hash = hash; };
export const link = (page) => `#/w/${S.ev.id}/${page}`;
document.body.classList.toggle('demo', store.DEMO);

export function fail(err) {
    console.error(err);
    const denied = err?.code === 'permission-denied';
    app.innerHTML = `<div class="gate"><h1>${denied ? 'You can’t open this' : 'We can’t load your weddings'}</h1><p>${denied
        ? (store.isAdmin(S.user) ? 'The database is refusing the studio. Publish firestore.rules in the Firebase console, then reload.' : 'This wedding belongs to another account. Ask the person who made it for a partner link.')
        : 'Check your connection, then try again.'}</p><div class="row"><button class="btn" onclick="location.reload()">Reload</button><a class="btn quiet" href="#/">My weddings</a><button class="btn plain" data-act="out">Sign out</button></div></div>`;
}

const demoBar = () => (store.DEMO ? '<div class="demo-bar">Demo, saved in this browser. <a href="studio.html">Make yours</a></div>' : '');
function frame({ title, back, body, tabs = '' }) {
    app.innerHTML = `${demoBar()}<header class="top"><div class="in">${back ? `<a class="round" href="${back}" aria-label="All weddings">${icon.back}</a>` : ''}<a class="title" href="${tabs ? link('home') : '#/'}">${esc(title)}</a>
        ${tabs && S.page === 'card' ? `<button class="btn small peek" data-act="peek">${icon.eye}Preview</button>` : ''}${store.isAdmin(S.user) && !tabs ? '<a class="btn small quiet" href="#/business">Business</a>' : ''}<button class="round" data-act="account" aria-label="Account and settings">${icon.gear}</button></div></header>
        <main class="frame ${tabs ? 'has-tabs' : ''}" id="view">${body}</main>${tabs}`;
}

// ---- All my weddings ----
function weddings() {
    const list = S.mine;
    frame({
        title: BRAND, body: `<div class="stack" style="gap:26px"><h1>Your weddings</h1><div class="weddings">
        ${list.map((e) => `<a class="wed" href="#/w/${e.id}/home"><span class="thumb">${coverHTML(e, { tag: 'p' })}</span><b>${esc(coupleNames(e))}</b><span>${esc(shortDate(e.isoDate) || 'No date yet')}</span></a>`).join('')}
        <a class="newcard" href="#/new">${icon.plus}New wedding</a></div></div>`,
    });
}

// ---- Three short questions, then a finished card ----
const draft = { step: 1, a: '', b: '', isoDate: '', venue: '', theme: 'melati' };
// Names and design typed on the home page carry over, through sign-in too.
try { const d = JSON.parse(localStorage.getItem('wedding-draft')); if (d) Object.assign(draft, { a: String(d.a || '').slice(0, 40), b: String(d.b || '').slice(0, 40), theme: THEMES[d.theme] ? d.theme : 'melati' }); } catch { /* nothing saved */ }
function wizard() {
    const s = draft.step;
    const steps = `<div class="steps" role="img" aria-label="Step ${s} of 3">${[1, 2, 3].map((i) => `<i class="${i <= s ? 'on' : ''}"></i>`).join('')}</div>`;
    const body = {
        1: `<h1>Who’s getting married?</h1><label class="field"><span>Your name</span><input name="a" maxlength="40" value="${esc(draft.a)}" placeholder="Aiman" autocomplete="off" required></label><label class="field"><span>Your partner’s name</span><input name="b" maxlength="40" value="${esc(draft.b)}" placeholder="Sofia" autocomplete="off" required></label>`,
        2: `<h1>When and where?</h1><label class="field"><span>Date</span><input type="date" name="isoDate" value="${esc(draft.isoDate)}" min="${isoOf(new Date())}"></label><label class="field"><span>Venue</span><input name="venue" maxlength="100" value="${esc(draft.venue)}" placeholder="Dewan Seri Kenanga"></label><p class="hint">Not sure yet? Leave these empty and add them later.</p>`,
        3: `<h1>Pick a design</h1><p class="soft">You can change it at any time.</p>${designPicker({ ...draft, sessions: [{ venue: draft.venue }] })}`,
    }[s];
    frame({ title: 'New wedding', back: '#/', body: `<form class="${s === 3 ? '' : 'narrow '}stack" id="wiz" style="gap:20px">${steps}${body}<div class="between wizbar"><button type="button" class="btn quiet" data-act="wiz-back" ${s === 1 ? 'hidden' : ''}>Back</button><button class="btn big" style="margin-left:auto">${s === 3 ? 'Make my card' : 'Next'}</button></div></form>` });
    if (s === 3) centreDesign(app);
    if (matchMedia('(min-width: 900px)').matches) $('#wiz input')?.focus();
}
export const designPicker = (ev, photo = '') => `<div class="picker"><div class="chips kinds" role="group" aria-label="Kind of design">${Object.entries(KINDS).map(([k, l]) => `<button type="button" data-kind="${k}" aria-pressed="${k === 'all'}">${l}</button>`).join('')}</div>
    <div class="designs" role="radiogroup" aria-label="Card design">${Object.entries(THEMES).map(([k, t]) => `<button type="button" class="design" role="radio" aria-checked="${ev.theme === k}" data-design="${k}" data-of="${t.kind}"><span class="thumb">${coverHTML({ ...ev, theme: k }, { tag: 'p', photo })}<i class="tick">${icon.check}</i></span><b>${esc(t.name)}</b><small>${esc(t.note)}</small></button>`).join('')}</div></div>`;
// Brings the chosen design into view when the row scrolls sideways.
export const centreDesign = (root) => { const d = $('[data-design][aria-checked="true"]', root), row = d?.parentElement; if (row) row.scrollLeft = d.offsetLeft - row.offsetLeft - (row.clientWidth - d.offsetWidth) / 2; };

// ---- One wedding: home ----
function nextStep(ev, t) {
    const pending = S.orders.find((o) => o.eventId === ev.id && o.status === 'pending');
    const box = (title, text, button, cls = '') => `<section class="next ${cls}"><h2>${title}</h2><p>${text}</p>${button}</section>`;
    const notice = pending ? box('We’re checking your payment', `The ${esc(PLANS[pending.plan]?.name)} plan turns on as soon as it’s confirmed.`, '', 'wait-box') : '';
    const past = ev.isoDate && daysUntil(ev.isoDate) < 0;
    let main;
    if (!ev.isoDate || !ev.sessions[0]?.venue) main = box('Add the date and venue', 'Guests need these before anything else.', `<a class="btn" href="${link('card')}">Finish your card</a>`);
    else if (!ev.published) main = box('Your card is ready to publish', 'Only you can see it until you publish. You can still change anything afterwards.', '<button class="btn" data-act="publish">Publish card</button>');
    else if (past) main = box('Congratulations!', 'Your guest list, replies and messages stay here.', `<a class="btn quiet" href="${link('guests')}">See messages</a>`, 'ok-box');
    else if (!t.parties) main = box('Add your guests', 'Paste a list or type a few names. Each guest gets their own link, so you know exactly who has replied.', `<a class="btn" href="${link('guests')}">Add guests</a>`);
    else if (t.unsent) main = box(`${t.unsent} ${t.unsent === 1 ? 'invitation' : 'invitations'} to send`, 'We’ll write each WhatsApp message for you. You just press send.', '<button class="btn" data-act="send-run">Send invitations</button>');
    else if (t.waiting) main = box(`Waiting for ${t.waiting} ${t.waiting === 1 ? 'reply' : 'replies'}`, 'A friendly reminder usually helps.', '<button class="btn" data-act="remind-run">Send reminders</button>');
    else main = box('Everyone has replied', 'Time to plan tables and get ready for the day.', `<a class="btn" href="${link('day')}">Plan the day</a>`, 'ok-box');
    return notice + main;
}
function home() {
    const ev = S.ev, t = tally(S.parties);
    const notes = S.parties.filter((p) => p.reply?.message).sort((a, b) => String(b.reply.timestamp).localeCompare(String(a.reply.timestamp)));
    const food = {};
    S.parties.filter((p) => p.status === 'yes' && p.reply.dietary).forEach((p) => p.reply.dietary.split(', ').forEach((f) => { food[f] = (food[f] || 0) + 1; }));
    const n = daysUntil(ev.isoDate);
    const share = t.parties ? 100 / t.parties : 0;
    $('#view').innerHTML = `<div class="stack" style="gap:28px"><div><h1>${esc(coupleNames(ev))}</h1><p class="soft">${esc([shortDate(ev.isoDate), n > 1 ? `${n} days to go` : n === 1 ? 'tomorrow' : n === 0 ? 'today' : ''].filter(Boolean).join(', ') || 'No date yet')}</p></div>
    ${nextStep(ev, t)}
    <div class="cols"><div class="stack" style="gap:28px">
        <section class="stack"><div class="nums"><a class="num yes" href="${link('guests')}" data-filter="yes"><b>${t.heads}</b><span>coming</span></a><a class="num" href="${link('guests')}" data-filter="no"><b>${t.no}</b><span>can’t come</span></a><a class="num" href="${link('guests')}" data-filter="waiting"><b>${t.waiting}</b><span>no reply</span></a></div>
        ${t.parties ? `<div><div class="meter" role="img" aria-label="${t.replied} of ${t.parties} replied"><i class="y" style="width:${t.yes * share}%"></i><i class="n" style="width:${t.no * share}%"></i></div><p class="hint" style="margin-top:8px">${t.replied} of ${t.parties} invitations answered</p></div>` : ''}</section>
        ${notes.length ? `<section class="stack"><h2>Messages for you</h2>${notes.slice(0, 5).map((p) => `<div class="say"><p>${esc(p.reply.message)}</p><b>${esc(p.name)}</b></div>`).join('')}${notes.length > 5 ? '<button class="btn quiet small" data-act="all-notes" style="justify-self:start">See all messages</button>' : ''}</section>` : ''}
        ${Object.keys(food).length ? `<section class="stack"><h2>Food needs</h2><ul class="list">${Object.entries(food).sort((a, b) => b[1] - a[1]).map(([f, c]) => `<li class="between" style="padding:12px 0"><span>${esc(f)}</span><b>${c} ${c === 1 ? 'reply' : 'replies'}</b></li>`).join('')}</ul></section>` : ''}
    </div><div class="stack" style="gap:28px">
        <section class="stack"><h2>Link for group chats</h2>${planAllows(ev, 'card')
        ? `<p class="soft">Anyone with this link can reply and type their own name.</p><div class="linkbox"><span>${esc(inviteUrl(ev).replace(/^https?:\/\//, ''))}</span><button class="round" data-act="copy-link" aria-label="Copy link">${icon.copy}</button><button class="round" data-act="qr-link" aria-label="Show QR code">${icon.qr}</button></div><div class="row"><a class="btn quiet small" target="_blank" href="${esc(inviteUrl(ev))}">${icon.eye}View card</a></div>`
        : `<p class="soft">One link the whole group can use. It comes with the ${PLANS.card.name} plan.</p><div class="row"><button class="btn quiet small" data-act="upgrade" data-plan="card">${icon.lock}See plans</button>${ev.published ? `<a class="btn plain small" target="_blank" href="${esc(inviteUrl(ev))}">View card</a>` : ''}</div>`}</section>
        <section class="stack"><h2>Plan</h2><p class="soft">${esc(PLANS[planOf(ev)].name)}${planOf(ev) === 'free' ? `, up to ${PLANS.free.invites} invitations` : ''}</p>${planOf(ev) === 'day' ? '' : '<div><button class="btn quiet small" data-act="upgrade">See plans</button></div>'}</section>
        <section class="stack"><h2>Plan it together</h2><p class="soft">Give your partner or a planner full access to this wedding.</p><div><button class="btn quiet small" data-act="partner">Get partner link</button></div></section>
    </div></div></div>`;
}

// ---- Routing ----
function stop() { S.offs.forEach((f) => f()); S.offs = []; S.view?.leave?.(); S.view = null; }
function paint() {
    if (!S.ev || !S.parties) return;
    if (S.view) S.view.update ? S.view.update() : S.view.show($('#view'));
    else home();
}
export const guard = async (btn) => {
    // Sending a link that nobody can open helps no one.
    if (S.ev.published) return true;
    if (!(await confirmSheet('Publish your card first?', 'Guests can’t open their link until your card is published. You can still change it afterwards.', 'Publish card'))) return false;
    await busy(btn, () => store.saveEvent(S.ev, { published: true }));
    S.ev.published = true;
    return true;
};
function route() {
    if (!S.user) return;
    const [, a = '', id, page = 'home'] = location.hash.split('/');
    closeSheet();
    scrollTo(0, 0);
    if (a !== 'w') { stop(); S.ev = null; S.id = ''; }
    if (a === 'join') { join(id, page); return; }
    if (a === 'business' && store.isAdmin(S.user)) { frame({ title: 'Business', back: '#/', body: '' }); plan.business($('#view')); return; }
    if (a === 'new') { wizard(); return; }
    if (a === 'w' && id) {
        const view = VIEWS[page]?.view || null;
        if (S.id !== id) {
            stop(); S.id = id; S.ev = null; S.parties = null; S.media = {}; S.gotMedia = false;
            app.innerHTML = '<div class="gate"><div class="spin" role="status" aria-label="Loading"></div></div>';
            S.offs = [
                store.watchEvent(id, (ev) => { if (!ev) { go('#/'); return; } S.ev = ev; ready(); }, fail),
                store.watchGuests(id, (g) => { S.parties = joinParties(g.invites, g.contacts, g.rsvps); ready(); }, fail),
                store.watchMedia(id, (m) => { S.media = m; S.gotMedia = true; ready(); }, fail),
                store.watchMyOrders(S.user, (o) => { S.orders = o; if (S.ev && S.parties && !S.view) paint(); }, () => { }),
            ];
            S.page = '';
        }
        S.want = VIEWS[page] ? page : 'home';
        if (S.ev && S.parties && S.gotMedia) enter(view);
        return;
    }
    if (!S.mine) return;
    if (!S.mine.length && !store.isAdmin(S.user)) { wizard(); return; }
    weddings();
}
function ready() {
    if (!S.ev || !S.parties || !S.gotMedia) return;
    if (S.page !== S.want || !$('.tabs')) enter(VIEWS[S.want].view || null); else paint();
}
function enter(view) {
    S.view?.leave?.();
    S.view = view; S.page = S.want;
    frame({ title: coupleNames(S.ev), back: '#/', body: '', tabs: `<nav class="tabs" aria-label="Wedding">${Object.entries(VIEWS).map(([k, v]) => `<a href="${link(k)}" ${k === S.page ? 'aria-current="page"' : ''}>${v.icon}${v.label}</a>`).join('')}</nav>` });
    if (view) view.show($('#view')); else home();
}
async function join(id, key) {
    app.innerHTML = '<div class="gate"><div class="spin" role="status" aria-label="Loading"></div></div>';
    try { await store.joinEvent(S.user, id, key); toast('You can now edit this wedding'); go(`#/w/${id}/home`); } catch (err) { fail(err); }
}
function signedOut(msg = '') {
    const joining = location.hash.startsWith('#/join');
    app.innerHTML = `<div class="gate"><img src="assets/icon.svg" width="72" height="72" alt=""><h1>${joining ? 'You’ve been invited to help plan' : 'Make your wedding card'}</h1><p>${joining ? 'Sign in to open the guest list and card.' : 'Sign in to design your card, add guests and see replies. It’s free to start.'}</p>
        <button class="btn big" data-act="in">Continue with Google</button><p class="error" role="alert">${esc(msg)}</p><a href="studio.html?demo">Try it without an account</a></div>`;
}

// ---- Clicks shared by every page ----
app.addEventListener('submit', async (e) => {
    if (e.target.id !== 'wiz') return;
    e.preventDefault();
    new FormData(e.target).forEach((v, k) => { draft[k] = v.trim(); });
    if (draft.step < 3) { draft.step += 1; wizard(); scrollTo(0, 0); return; }
    const id = await busy(e.submitter, () => store.createEvent(S.user, { a: draft.a, b: draft.b, isoDate: draft.isoDate, theme: draft.theme, sessions: [{ title: '', time: '', end: '', venue: draft.venue, address: '', map: '' }] }), 'We couldn’t create your card. Check your connection and try again.');
    if (id) { try { localStorage.removeItem('wedding-draft'); } catch { /* fine */ } Object.assign(draft, { step: 1, a: '', b: '', isoDate: '', venue: '' }); go(`#/w/${id}/card`); }
});
document.addEventListener('click', async (e) => {
    const design = e.target.closest('#wiz [data-design]');
    if (design) { draft.theme = design.dataset.design; $$('#wiz [data-design]').forEach((x) => { x.setAttribute('aria-checked', x === design); $('.cover', x).classList.toggle('play', x === design); }); return; }
    const kind = e.target.closest('[data-kind]');
    if (kind) {
        const box = kind.closest('.picker');
        $$('[data-kind]', box).forEach((x) => x.setAttribute('aria-pressed', x === kind));
        $$('[data-of]', box).forEach((x) => { x.hidden = kind.dataset.kind !== 'all' && x.dataset.of !== kind.dataset.kind; });
        $('.designs', box).scrollLeft = 0;
        return;
    }
    const f = e.target.closest('[data-filter]');
    if (f && f.closest('.nums')) guests.setFilter(f.dataset.filter);
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const ev = S.ev;
    switch (b.dataset.act) {
        case 'in': b.disabled = true; try { await store.signIn(); } catch (err) { console.error(err); signedOut(/popup-(closed|blocked)|cancelled/.test(err.code) ? 'The Google window closed before you finished. Try again.' : 'Google sign-in didn’t work here. If you opened this inside another app, open it in Safari or Chrome instead.'); } break;
        case 'out': stop(); closeSheet(); await store.signOut(); break;
        case 'wiz-back': $$('#wiz input').forEach((i) => { draft[i.name] = i.value.trim(); }); draft.step -= 1; wizard(); break;
        case 'publish': await busy(b, async () => { await store.saveEvent(ev, { published: true }); toast('Your card is live'); }); break;
        case 'copy-link': copy(inviteUrl(ev)); break;
        case 'qr-link': qrSheet('QR for your card', inviteUrl(ev), 'Print it on a paper card or a sign.'); break;
        case 'send-run': guests.sendRun('unsent'); break;
        case 'remind-run': guests.sendRun('waiting'); break;
        case 'upgrade': plan.upgrade(b.dataset.plan); break;
        case 'all-notes': sheet('Messages for you', S.parties.filter((p) => p.reply?.message).map((p) => `<div class="say"><p>${esc(p.reply.message)}</p><b>${esc(p.name)}</b></div>`).join('')); break;
        case 'partner': await busy(b, async () => {
            const key = await store.joinKey(ev.id);
            const url = `${location.href.split('#')[0]}#/join/${ev.id}/${key}`;
            const el = sheet('Partner link', '<p>Anyone who opens this link and signs in can change the card and guest list. Only send it to people you trust.</p><div class="row"><button class="btn" id="pl-copy">Copy partner link</button></div>');
            $('#pl-copy', el).onclick = () => copy(url);
        }); break;
        case 'account': accountSheet(); break;
        case 'peek': card.peek(); break;
        case 'unpublish': closeSheet(); if (await confirmSheet('Take your card offline?', 'Guests who open their link will see that it isn’t available.', 'Take offline')) await busy(null, async () => { await store.saveEvent(ev, { published: false }); toast('Your card is offline'); }); break;
        case 'delete': if (await confirmSheet('Delete this wedding?', `This removes the card, ${S.parties.length} guests and every reply. It can’t be undone. Export your guest list first if you may need it.`, 'Delete wedding')) await busy(null, async () => { const gone = S.ev; stop(); S.id = ''; await store.deleteEvent(gone); toast('Wedding deleted'); go('#/'); }); break;
        case 'reset-demo': (await import('./driver-local.js')).resetDemo(); closeSheet(); toast('Demo reset'); break;
        default:
    }
});
function accountSheet() {
    const mineToDelete = S.ev && (S.ev.owner === S.user.uid || store.isAdmin(S.user));
    sheet('Settings', `<p class="soft">${store.DEMO ? 'This is the demo. Nothing leaves this browser.' : `Signed in as ${esc(S.user.email)}`}</p>
        ${S.ev?.published ? '<div><button class="btn quiet" data-act="unpublish">Take card offline</button></div>' : ''}
        ${store.DEMO ? '<div><button class="btn quiet" data-act="reset-demo">Reset the demo</button></div>' : '<div><button class="btn quiet" data-act="out">Sign out</button></div>'}
        ${mineToDelete ? '<div><button class="btn danger" data-act="delete" style="padding-left:0">Delete this wedding</button></div>' : ''}`);
}

window.addEventListener('hashchange', route);
let offMine;
// A shared wedding can arrive a moment after the empty form is shown. Swap it in unless someone is typing.
const untouched = () => draft.step === 1 && !$$('#wiz input').some((x) => x.value);
store.onUser((u) => {
    offMine?.(); stop(); S.id = ''; S.user = u; S.mine = null;
    if (!u) { signedOut(); return; }
    let first = true;
    offMine = store.watchMine(u, (list) => {
        S.mine = list;
        const h = location.hash;
        if (first || h === '' || h === '#/') { if (first || !$('#wiz') || (list.length && untouched())) { first = false; if (store.DEMO && !h) { go('#/w/demo/home'); return; } if (!S.id) route(); } }
    }, (err) => { if (!S.id) fail(err); });
    if (location.hash.startsWith('#/w/') || location.hash.startsWith('#/join')) route();
    if (store.isAdmin(u)) plan.adminStart(u);
});
