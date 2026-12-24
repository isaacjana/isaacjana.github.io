// The guest page: opens a wedding by its link, shows the card and takes the reply.
import { BRAND } from './config.js';
import { esc, planAllows, longDate, shortDate, niceTime, daysUntil, calendarEntry, mapLinks, safeUrl, waLink, waPhone, coupleNames, inviteUrl, normalise, isoOf } from './model.js';
import { LANGS, LANG_SHORT, tr } from './i18n.js';
import { coverHTML, themeKey, initials } from './themes.js';
import { envelope, burst, watchCovers, REDUCED } from './fx.js';
import { SAMPLES } from './sample.js';
import { icon } from './icons.js';

const q = new URLSearchParams(location.search);
const app = document.getElementById('app');
const sampleName = SAMPLES[q.get('sample')] ? q.get('sample') : '';
const PREVIEW = q.has('preview');
const $ = (s, el = document) => el.querySelector(s);

let store, ev, media = {}, invite = null, reply = null, replyId = null, lang = 'en', t = tr('en'), editing = false, played = '', sealed = false, eye;
let form = { attendance: '', guests: 1, foods: [], dietary: '', message: '', name: '' };

const saved = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } } };
const setLang = (l) => { lang = LANGS[l] ? l : 'en'; t = tr(lang); document.documentElement.lang = lang === 'zh' ? 'zh-Hans' : lang; };

function countdown() {
    const n = daysUntil(ev.isoDate);
    if (n === null) return '';
    return n > 1 ? t('toGo', { n }) : n === 1 ? t('tomorrow') : n === 0 ? t('today') : t('married');
}
const lastDay = () => ev.sessions.map((s) => s.date || ev.isoDate).filter(Boolean).sort().pop() || '';
function replyState() {
    const today = isoOf(new Date());
    if ((ev.rsvpBy && today > ev.rsvpBy) || (lastDay() && today > lastDay())) return 'closed';
    if (invite || PREVIEW || sampleName) return 'open';
    return ev.openRsvp && planAllows(ev, 'card') ? 'open' : 'byInvite';
}
const maxSeats = () => (invite ? Math.max(1, invite.max || 1) : 10);

// ---- Sections ----
function sessions() {
    const many = ev.sessions.length > 1;
    const items = ev.sessions.map((s, i) => {
        const time = [niceTime(s.time, lang), niceTime(s.end, lang)].filter(Boolean).join(' – ');
        const m = mapLinks(s);
        // Same place as the next part of the day: show the address and map once, at the end.
        const nxt = ev.sessions[i + 1];
        const place = !(nxt && nxt.venue === s.venue && nxt.address === s.address && nxt.map === s.map);
        return `<div class="session ${place ? '' : 'joined'}">
            <p class="t">${esc([s.title || (many ? t('ceremony') : ''), s.date && s.date !== ev.isoDate ? longDate(s.date, lang) : '', time].filter(Boolean).join(', '))}</p>
            ${place && s.venue ? `<p class="v">${esc(s.venue)}</p>` : ''}${place && s.address ? `<p class="soft pre">${esc(s.address)}</p>` : ''}
            ${place && (s.venue || s.map) ? `<div class="row"><a class="btn line small" href="${esc(m.google)}" target="_blank" rel="noopener">${icon.pin}${esc(t('directions'))}</a><a class="btn line small" href="${esc(m.waze)}" target="_blank" rel="noopener">${esc(t('waze'))}</a></div>` : ''}
        </div>`;
    }).join('');
    const cal = calendarEntry(ev, coupleNames(ev));
    return `<section id="when"><h2>${esc(longDate(ev.isoDate, lang) || t('whenWhere'))}</h2>${items}
        ${cal ? `<div class="row cal" id="cal"><a class="btn line small" href="${esc(cal.google)}" target="_blank" rel="noopener">${icon.cal}${esc(t('googleCal'))}</a><button class="btn line small" data-do="ics">${esc(t('appleCal'))}</button></div>` : ''}</section>`;
}
const textSection = (title, text) => (text ? `<section><h2>${esc(title)}</h2><p class="pre">${esc(text)}</p></section>` : '');
function gift() {
    const g = ev.gift;
    if (!g.on || !planAllows(ev, 'card') || !(g.number || media.gift)) return '';
    return `<section><h2>${esc(t('gift'))}</h2><p class="pre">${esc(g.text || t('giftText'))}</p><div class="giftbox">
        ${media.gift ? `<img src="${esc(media.gift)}" alt="QR">` : ''}
        ${g.number ? `<p class="acct">${esc(g.number)}</p><p class="soft">${esc([g.name, g.bank].filter(Boolean).join(', '))}</p>` : ''}
        <div class="row">${g.number ? `<button class="btn line small" data-do="copy">${icon.copy}${esc(t('copy'))}</button>` : ''}${media.gift ? `<a class="btn line small" href="${esc(media.gift)}" download="gift-qr.jpg">${icon.down}${esc(t('saveQr'))}</a>` : ''}</div></div></section>`;
}
function contacts() {
    const list = ev.contacts.filter((c) => c.name && waPhone(c.phone));
    if (!list.length) return '';
    return `<section><h2>${esc(t('contacts'))}</h2>${list.map((c) => `<div class="person"><b>${esc(c.name)}</b><div class="row">
        <a class="btn line small" href="tel:+${waPhone(c.phone)}" aria-label="${esc(t('call'))} ${esc(c.name)}">${icon.phone}${esc(t('call'))}</a>
        <a class="btn line small" href="${esc(waLink(c.phone, ''))}" target="_blank" rel="noopener" aria-label="${esc(t('whatsapp'))} ${esc(c.name)}">${icon.chat}${esc(t('whatsapp'))}</a></div></div>`).join('')}</section>`;
}
function rsvp() {
    const state = replyState();
    if (reply && !editing) {
        const yes = reply.attendance === 'attending';
        const pass = yes && planAllows(ev, 'day') && replyId;
        return `<section id="rsvp"><div class="panel done" tabindex="-1"><h2>${esc(t(yes ? 'thanksYes' : 'thanksNo', { name: invite?.name || reply.name }))}</h2>
            <p>${esc(yes ? t('thanksYesSub', { n: reply.guests }) : t('thanksNoSub'))}</p>
            ${sampleName ? `<p class="soft">${esc(t('sample'))}</p>` : ''}
            ${pass ? `<div class="pass" id="pass"></div><p class="pass-note">${esc(t('pass'))}${invite?.table ? `<br>${esc(t('table', { t: invite.table }))}` : ''}</p>` : ''}
            ${state === 'open' ? `<button class="btn line small" data-do="change" style="margin-top:20px">${esc(t('change'))}</button>` : ''}</div></section>`;
    }
    if (state !== 'open') return `<section id="rsvp"><div class="panel"><h2>${esc(t('rsvp'))}</h2><p>${esc(t(state))}</p></div></section>`;
    const max = maxSeats();
    const choice = (v, label) => `<button type="button" class="choice" role="radio" aria-checked="${form.attendance === v}" data-pick="${v}"><span class="dot">${icon.check}</span>${esc(label)}</button>`;
    return `<section id="rsvp"><form class="panel" novalidate><h2>${esc(t('rsvp'))}</h2>
        ${ev.rsvpBy ? `<p class="soft">${esc(t('rsvpBy', { date: shortDate(ev.rsvpBy, lang) }))}</p>` : ''}
        <div class="choices" role="radiogroup" aria-label="${esc(t('rsvp'))}">${choice('attending', t('yes'))}${choice('declined', t('no'))}</div>
        <div id="more" ${form.attendance ? '' : 'hidden'}>
            ${invite ? '' : `<div class="field"><label for="f-name">${esc(t('name'))}</label><input id="f-name" maxlength="80" autocomplete="name" placeholder="${esc(t('namePh'))}" value="${esc(form.name)}"></div>`}
            <div id="yes-only" ${form.attendance === 'attending' ? '' : 'hidden'}>
                ${max > 1 ? `<div class="field"><span class="label">${esc(t('howMany'))}${invite ? `<br><small>${esc(t('upTo', { n: max }))}</small>` : ''}</span>
                <div class="stepper"><button type="button" data-step="-1" ${form.guests <= 1 ? 'disabled' : ''} aria-label="${esc(t('fewer'))}">${icon.minus}</button><output id="f-n" aria-live="polite">${form.guests}</output><button type="button" data-step="1" ${form.guests >= max ? 'disabled' : ''} aria-label="${esc(t('more'))}">${icon.plus}</button></div></div>` : `<div class="field"><small>${esc(t('reserved'))}</small></div>`}
                <div class="field"><label for="f-food">${esc(t('food'))} <small>(${esc(t('optional'))})</small></label>
                <div class="tags">${t('foods').map((f) => `<button type="button" class="tag" data-food="${esc(f)}" aria-pressed="${form.foods.includes(f)}">${esc(f)}</button>`).join('')}</div>
                <input id="f-food" maxlength="200" placeholder="${esc(t('foodPh'))}" value="${esc(form.dietary)}"></div>
            </div>
            <div class="field"><label for="f-msg">${esc(t('message'))} <small>(${esc(t('optional'))})</small></label><textarea id="f-msg" maxlength="500">${esc(form.message)}</textarea></div>
        </div>
        <p class="error" id="f-err" role="alert"></p>
        <button class="btn wide" id="f-send">${esc(t(reply ? 'update' : 'send'))}</button></form></section>`;
}
function gallery() {
    const shots = planAllows(ev, 'day') ? ['g1', 'g2', 'g3', 'g4', 'g5', 'g6'].filter((k) => media[k]) : [];
    return shots.length ? `<section><h2>${esc(t('photos'))}</h2><div class="gallery">${shots.map((k) => `<img src="${esc(media[k])}" alt="${esc(coupleNames(ev))}" loading="lazy">`).join('')}</div></section>` : '';
}

// ---- Page ----
function render() {
    document.title = `${coupleNames(ev)}: ${t('opening')}`;
    document.body.className = `t-${themeKey(ev)}`;
    // The full entrance plays once per design. Redrawing, say for another language, keeps it calm.
    const motion = sealed ? 'waiting' : played === themeKey(ev) ? 'play settled' : 'play';
    if (!sealed) played = themeKey(ev);
    const reg = safeUrl(ev.registry);
    const place = ev.sessions.find((s) => s.venue || s.map);
    const foot = `<p class="toggo">${esc(countdown())}</p><button class="btn" data-do="enter">${esc(t('details'))}</button>`;
    app.innerHTML = `
        ${sampleName ? `<div class="banner">Sample card. <a href="studio.html?demo" target="_top">Make yours free</a></div>` : ''}
        <main class="page ${sampleName ? 'has-banner' : ''}"><div class="stage"><div class="langs"><label class="sr" for="lang">Language</label><select id="lang">${Object.entries(LANGS).map(([k, v]) => `<option value="${k}" aria-label="${v}" ${k === lang ? 'selected' : ''}>${LANG_SHORT[k]}</option>`).join('')}</select></div>
        ${coverHTML(ev, { lang, motion, photo: media.cover, dear: invite ? t('dear', { name: invite.name }) : '', foot })}</div>
        <div class="content" id="details">
            ${ev.hosts || ev.quote ? `<section class="lead">${ev.hosts ? `<p class="hosts">${esc(ev.hosts)}</p>` : ''}${ev.quote ? `<p class="quote">${esc(ev.quote)}</p>` : ''}</section>` : ''}
            ${media.cover && themeKey(ev) !== 'foto' ? `<img class="photo-main" src="${esc(media.cover)}" alt="${esc(coupleNames(ev))}">` : ''}
            ${sessions()}${rsvp()}${textSection(t('dress'), ev.dress)}${textSection(t('notes'), ev.notes)}${gallery()}
            ${reg ? `<section><h2>${esc(t('registry'))}</h2><a class="btn line" href="${esc(reg)}" target="_blank" rel="noopener">${esc(t('viewRegistry'))}</a></section>` : ''}
            ${gift()}${contacts()}
            ${planAllows(ev, 'card') ? '' : `<p class="credit"><a href="./" target="_blank" rel="noopener">${esc(t('madeWith', { brand: BRAND }))}</a></p>`}
        </div></main>
        <nav class="dock off" id="dock">${place ? `<a href="${esc(mapLinks(place).google)}" target="_blank" rel="noopener">${icon.pin}${esc(t('map'))}</a>` : ''}<button data-do="to-cal">${icon.cal}${esc(t('calendar'))}</button>${reply && !editing ? '' : `<button class="main" data-do="to-rsvp">${esc(t('reply'))}</button>`}</nav>`;
    eye?.disconnect(); eye = watchCovers($('.stage'));
    drawPass();
    watchDock();
}
// A sealed envelope first. Once opened on this phone it stays open.
function seal(remember) {
    const open = () => {
        sealed = false; played = themeKey(ev);
        const c = $('.stage .cover'); c.classList.remove('waiting', 'settled'); c.classList.add('play');
        if (remember) saved.set(remember, '1');
    };
    envelope({
        key: themeKey(ev), initials: initials(ev), dear: invite ? t('dear', { name: invite.name }) : '', invited: t('opening'), label: t('open'),
        card: coverHTML(ev, { lang, tag: 'p', photo: media.cover }), reveal: open,
    });
}
async function drawPass() {
    const box = $('#pass');
    if (!box) return;
    if (!window.QRCode) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'lib/qrcode.min.js'; s.onload = ok; s.onerror = no; document.head.append(s); });
    box.innerHTML = '';
    new window.QRCode(box, { text: inviteUrl(ev, replyId), width: 360, height: 360, correctLevel: window.QRCode.CorrectLevel.M });
    box.querySelectorAll('img,canvas').forEach((el) => { if (el.style.display !== 'none') el.style.cssText = 'width:180px;height:180px'; });
    box.removeAttribute('title');
}
let dockWatch;
function watchDock() {
    dockWatch?.disconnect();
    const dock = $('#dock');
    const seen = { stage: true, rsvp: false };
    const wide = matchMedia('(min-width: 900px)').matches;
    dockWatch = new IntersectionObserver((list) => {
        list.forEach((e) => { seen[e.target.id === 'rsvp' ? 'rsvp' : 'stage'] = e.isIntersecting; });
        dock.classList.toggle('off', (seen.stage && !wide) || seen.rsvp);
    }, { rootMargin: '-25% 0px -25% 0px' });
    dockWatch.observe($('.stage')); dockWatch.observe($('#rsvp'));
}
const readForm = () => {
    form.name = $('#f-name')?.value.trim() ?? form.name;
    form.dietary = $('#f-food')?.value.trim() ?? form.dietary;
    form.message = $('#f-msg')?.value.trim() ?? form.message;
};
function redrawRsvp(focus) {
    $('#rsvp').outerHTML = rsvp();
    drawPass(); watchDock();
    if (focus) { $('#rsvp').scrollIntoView({ block: 'center' }); $('#rsvp .panel').focus?.({ preventScroll: true }); }
}
function loadForm(r) {
    const known = t('foods');
    const bits = (r.dietary || '').split(', ').filter(Boolean);
    form = { attendance: r.attendance, guests: Math.min(r.guests || 1, maxSeats()), foods: bits.filter((b) => known.includes(b)), dietary: bits.filter((b) => !known.includes(b)).join(', '), message: r.message || '', name: r.name || '' };
}

async function send() {
    readForm();
    const err = $('#f-err');
    err.textContent = '';
    if (!form.attendance) { err.textContent = t('pick'); return; }
    if (!invite && !form.name) { err.textContent = t('needName'); $('#f-name').focus(); return; }
    const yes = form.attendance === 'attending';
    const data = {
        name: invite?.name || form.name, attendance: form.attendance, guests: yes ? form.guests : 0,
        dietary: yes ? [...form.foods, form.dietary].filter(Boolean).join(', ').slice(0, 300) : '', message: form.message, via: invite ? 'invite' : 'link',
    };
    if (PREVIEW) { err.textContent = t('sample'); return; }
    const btn = $('#f-send');
    btn.disabled = true; btn.textContent = t('sending');
    try {
        if (!sampleName) {
            replyId ||= store.newId();
            // Offline, Firestore waits forever. Better to say so than to leave the guest guessing.
            await Promise.race([store.sendReply(ev.id, replyId, data), new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 15000))]);
            if (!invite) saved.set(`rsvp-${ev.id}`, replyId);
        }
        reply = data; editing = false;
        redrawRsvp(true);
        $('#dock .main')?.remove();
        if (yes) setTimeout(() => burst($('#rsvp .done'), themeKey(ev)), 350);
    } catch (e) {
        console.error(e);
        btn.disabled = false; btn.textContent = t(reply ? 'update' : 'send');
        err.textContent = t('failed');
    }
}

app.addEventListener('submit', (e) => { e.preventDefault(); send(); });
app.addEventListener('change', (e) => { if (e.target.id === 'lang') { if ($('form.panel')) readForm(); form.foods = []; setLang(e.target.value); saved.set('rsvp-lang', lang); render(); } });
app.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.pick) {
        form.attendance = b.dataset.pick;
        app.querySelectorAll('[data-pick]').forEach((x) => x.setAttribute('aria-checked', x === b));
        $('#more').hidden = false; $('#yes-only').hidden = form.attendance !== 'attending'; $('#f-err').textContent = '';
    } else if (b.dataset.step) {
        form.guests = Math.min(maxSeats(), Math.max(1, form.guests + Number(b.dataset.step)));
        $('#f-n').textContent = form.guests;
        app.querySelectorAll('[data-step]').forEach((x) => { x.disabled = Number(x.dataset.step) < 0 ? form.guests <= 1 : form.guests >= maxSeats(); });
    } else if (b.dataset.food) {
        const f = b.dataset.food;
        form.foods = form.foods.includes(f) ? form.foods.filter((x) => x !== f) : [...form.foods, f];
        b.setAttribute('aria-pressed', form.foods.includes(f));
    }
    switch (b.dataset.do) {
        case 'enter': $('#details').scrollIntoView(); break;
        case 'to-rsvp': $('#rsvp').scrollIntoView(); break;
        case 'to-cal': ($('#cal') || $('#when')).scrollIntoView({ block: 'center' }); break;
        case 'change': loadForm(reply); editing = true; redrawRsvp(true); break;
        case 'copy': await navigator.clipboard?.writeText(ev.gift.number.replace(/\s/g, '')).catch(() => { }); b.lastChild.textContent = t('copied'); break;
        case 'ics': {
            const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([calendarEntry(ev, coupleNames(ev)).ics], { type: 'text/calendar' })), download: 'wedding.ics' });
            a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); break;
        }
        case 'retry': location.reload(); break;
        default:
    }
});

const say = (kind) => { document.body.className = 't-lights'; app.innerHTML = `<div class="message"><h1>${esc(t(kind))}</h1><p>${esc(t(`${kind}Sub`))}</p>${kind === 'offline' ? `<button class="btn" data-do="retry">${esc(t('retry'))}</button>` : ''}</div>`; };

async function start() {
    const guess = saved.get('rsvp-lang') || '';
    if (PREVIEW) {
        // The studio sends the card as it is being edited.
        window.addEventListener('message', (e) => {
            if (e.origin !== location.origin || e.source !== parent || !e.data?.event) return;
            const y = scrollY;
            ev = normalise(e.data.event); media = e.data.media || {}; setLang(ev.lang);
            sealed = !!e.data.open && !REDUCED;
            render();
            if (sealed) { scrollTo(0, 0); seal(); } else scrollTo({ top: y, behavior: 'instant' });
        });
        parent.postMessage({ ready: true }, location.origin);
        return;
    }
    if (sampleName) { ev = normalise(SAMPLES[sampleName]); setLang(ev.lang); sealed = !REDUCED; render(); if (sealed) seal(); return; }
    const slug = q.get('e');
    setLang(guess || 'en');
    if (!slug) { say('notFound'); return; }
    try {
        store = await import('./store.js');
        ev = await store.eventBySlug(slug);
        if (!ev) { say('notFound'); return; }
        setLang(guess || ev.lang);
        const gid = q.get('g');
        replyId = gid || saved.get(`rsvp-${ev.id}`);
        [media, invite, reply] = await Promise.all([
            store.getMedia(ev.id).catch(() => ({})),
            gid ? store.getInvite(ev.id, gid).catch(() => null) : null,
            replyId ? store.getReply(ev.id, replyId).catch(() => null) : null,
        ]);
        // A pass from the group link carries the reply's id, not an invitation's.
        if (gid && !invite && !reply) replyId = null;
        if (invite) form.guests = Math.max(1, invite.max || 1);
        const key = `opened-${ev.id}`;
        sealed = !REDUCED && ev.envelope !== false && !reply && !saved.get(key);
        render();
        if (sealed) seal(key);
    } catch (err) {
        console.error(err);
        say(err.code === 'permission-denied' ? 'notFound' : 'offline');
    }
}
start();
