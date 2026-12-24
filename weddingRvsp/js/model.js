// Pure helpers: no DOM, no network.
import { PLANS } from './config.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const slugify = (s) => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/&/g, ' ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50);

// Weddings made before plans existed keep every feature.
export const planOf = (ev) => (PLANS[ev?.plan] ? ev.plan : 'day');
export const planAllows = (ev, need) => PLANS[planOf(ev)].rank >= PLANS[need].rank;
export const upgradePrice = (ev, to) => Math.max(0, PLANS[to].price - PLANS[planOf(ev)].price);

export const coupleNames = (ev) => [ev.a, ev.b].map((n) => (n || '').trim()).filter(Boolean).join(' & ') || ev.names || '';
export const splitNames = (names) => {
    const [a = '', ...rest] = String(names || '').split(/\s*(?:&|\band\b|\bdan\b)\s*/i);
    return { a: a.trim(), b: rest.join(' & ').trim() };
};

// ---- Dates. Weddings happen in local time, so dates stay as plain YYYY-MM-DD text. ----
export const isIso = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
export const toDate = (iso, time) => {
    if (!isIso(iso)) return null;
    const [y, m, d] = iso.split('-').map(Number);
    const [hh, mm] = /^\d{1,2}:\d{2}$/.test(time || '') ? time.split(':').map(Number) : [0, 0];
    return new Date(y, m - 1, d, hh, mm);
};
export const isoOf = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
export const parseLegacyDate = (text) => {
    const d = new Date(String(text || '').replace(/^[A-Za-z]+day,?\s*/i, ''));
    return Number.isNaN(d.getTime()) ? '' : isoOf(d);
};
export const daysUntil = (iso, now = new Date()) => {
    const d = toDate(iso);
    return d ? Math.round((d - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 864e5) : null;
};
const LOCALE = { en: 'en-GB', ms: 'ms-MY', zh: 'zh-CN' };
export const longDate = (iso, lang = 'en') => {
    const d = toDate(iso);
    return d ? d.toLocaleDateString(LOCALE[lang], { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : '';
};
export const shortDate = (iso, lang = 'en') => {
    const d = toDate(iso);
    return d ? d.toLocaleDateString(LOCALE[lang], { day: 'numeric', month: 'short', year: 'numeric' }) : '';
};
export const niceTime = (t, lang = 'en') => {
    const d = toDate('2020-01-01', t);
    return d && t ? d.toLocaleTimeString(LOCALE[lang], { hour: 'numeric', minute: '2-digit', hour12: true }) : '';
};

// ---- Older weddings had one venue, a typed-out date and different designs. ----
const OLD_THEMES = { 'classic-emerald': 'melati', 'royal-dark': 'malam', 'midnight-garden': 'malam', 'classic-light': 'lights', 'rose-gold': 'lights' };
export const normalise = (ev) => {
    const out = { ...ev };
    if (!out.a && !out.b) Object.assign(out, splitNames(ev.names));
    if (!isIso(out.isoDate)) out.isoDate = parseLegacyDate(ev.date);
    if (!Array.isArray(out.sessions) || !out.sessions.length) {
        out.sessions = [{ title: '', time: '', end: '', venue: ev.venue || '', address: '', map: '' }];
    }
    out.contacts = Array.isArray(ev.contacts) ? ev.contacts : [];
    out.gift = ev.gift || {};
    out.theme = OLD_THEMES[ev.theme] || ev.theme || 'melati';
    out.notes = ev.notes ?? ev.accommodation ?? '';
    out.lang = ev.lang || 'en';
    out.published = ev.published !== false;
    out.openRsvp = ev.openRsvp !== false;
    return out;
};

// ---- Phones. Local Malaysian numbers become international ones for WhatsApp. ----
export const waPhone = (raw) => {
    const s = String(raw || '').trim();
    let d = s.replace(/\D/g, '');
    if (!d) return '';
    if (s.startsWith('+')) return d;
    if (d.startsWith('00')) return d.slice(2);
    if (d.startsWith('0')) return '6' + d;
    if (/^1\d{8,9}$/.test(d)) return '60' + d;
    return d;
};
export const waLink = (phone, text) => `https://wa.me/${waPhone(phone)}?text=${encodeURIComponent(text)}`;

// Only http(s) links are ever put on a card.
export const safeUrl = (u) => {
    const s = String(u || '').trim();
    if (!s) return '';
    try {
        const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(s) ? s : 'https://' + s);
        return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
    } catch { return ''; }
};

// ---- Pasted guest lists: one guest per line, "Name, phone, seats" in any order after the name. ----
export const parseGuests = (text) => String(text || '').split(/\r?\n/).map((line) => {
    const cells = line.split(/[\t,;]/).map((c) => c.trim().replace(/^"|"$/g, '')).filter(Boolean);
    if (!cells.length) return null;
    const guest = { name: '', phone: '', max: 2 };
    for (const c of cells) {
        const digits = c.replace(/\D/g, '');
        const numeric = /^[+\d\s().-]+$/.test(c);
        if (numeric && digits.length >= 7) guest.phone = c;
        else if (numeric && digits.length && digits.length <= 2) guest.max = clampSeats(digits);
        else if (!guest.name) guest.name = c.slice(0, 80);
    }
    // "Siti 012-3456789" typed without a comma
    if (!guest.phone) {
        const m = guest.name.match(/^(.*?\D)\s*(\+?\d[\d\s-]{6,}\d)$/);
        if (m) { guest.name = m[1].trim(); guest.phone = m[2]; }
    }
    return guest.name ? guest : null;
}).filter(Boolean).filter((g, i) => !(i === 0 && /^(name|nama|guest)$/i.test(g.name)));
export const clampSeats = (n) => Math.min(20, Math.max(1, parseInt(n, 10) || 1));

// ---- Joins invitations, private contact details and replies into one list. ----
export const joinParties = (invites, contacts, replies) => {
    const byId = new Map();
    const at = (id) => { if (!byId.has(id)) byId.set(id, { id }); return byId.get(id); };
    invites.forEach((i) => Object.assign(at(i.id), { ...i, invited: true }));
    contacts.forEach((c) => { if (byId.has(c.id)) { at(c.id).phone = c.phone || ''; } });
    replies.forEach((r) => {
        const p = at(r.id);
        p.reply = r;
        if (!p.name) p.name = r.name || 'Guest';
        if (r.via === 'link' || !p.invited) p.viaLink = true;
    });
    return [...byId.values()].map((p) => ({
        phone: '', table: '', arrived: 0, max: 1, ...p,
        status: !p.reply ? (p.sent ? 'waiting' : 'unsent') : (p.reply.attendance === 'attending' ? 'yes' : 'no'),
        heads: p.reply?.attendance === 'attending' ? (Number(p.reply.guests) || 1) : 0,
    })).sort((x, y) => x.name.localeCompare(y.name));
};
export const tally = (parties) => {
    const t = { parties: parties.length, yes: 0, no: 0, waiting: 0, unsent: 0, heads: 0, arrived: 0, replied: 0 };
    parties.forEach((p) => { t[p.status] += 1; t.heads += p.heads; t.arrived += Number(p.arrived) || 0; });
    t.replied = t.yes + t.no;
    return t;
};

// Cells that start with = + - @ would run as formulas in Excel, so they get a leading apostrophe.
const cell = (v) => {
    let s = String(v ?? '');
    if (/^[=+\-@\t]/.test(s) && !/^\+?[\d\s-]+$/.test(s)) s = "'" + s;
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const toCsv = (parties) => {
    const label = { yes: 'Coming', no: 'Not coming', waiting: 'Waiting', unsent: 'Not sent' };
    const rows = [['Name', 'Phone', 'Reply', 'Guests coming', 'Seats offered', 'Table', 'Arrived', 'Food needs', 'Message']];
    parties.forEach((p) => rows.push([p.name, p.phone, label[p.status], p.heads, p.invited ? p.max : '', p.table, p.arrived || 0, p.reply?.dietary, p.reply?.message]));
    return '\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n');
};

// ---- Calendar ----
const stamp = (d) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}T${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}00`;
export const calendarEntry = (ev, title) => {
    const s = ev.sessions[0] || {};
    const start = toDate(s.date || ev.isoDate, s.time);
    if (!start) return null;
    const place = [s.venue, s.address].filter(Boolean).join(', ');
    let dates;
    if (s.time) {
        let end = toDate(s.date || ev.isoDate, s.end);
        if (!s.end || end <= start) end = new Date(start.getTime() + 3 * 36e5);
        dates = [stamp(start), stamp(end)];
    } else {
        const next = new Date(start); next.setDate(next.getDate() + 1);
        dates = [stamp(start).slice(0, 8), stamp(next).slice(0, 8)];
    }
    const ical = (t) => t.replace(/([\\;,])/g, '\\$1').replace(/\n/g, '\\n');
    const kind = s.time ? '' : ';VALUE=DATE';
    return {
        google: `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(title)}&dates=${dates.join('/')}&location=${encodeURIComponent(place)}`,
        ics: ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Wedding RSVP//EN', 'BEGIN:VEVENT', `UID:${ev.id || ev.slug || 'wedding'}@wedding-rsvp`,
            `DTSTAMP:${stamp(new Date())}`, `DTSTART${kind}:${dates[0]}`, `DTEND${kind}:${dates[1]}`, `SUMMARY:${ical(title)}`, `LOCATION:${ical(place)}`,
            'END:VEVENT', 'END:VCALENDAR'].join('\r\n'),
    };
};
export const mapLinks = (s) => {
    const own = safeUrl(s.map);
    const q = encodeURIComponent([s.venue, s.address].filter(Boolean).join(', '));
    return { google: own || `https://www.google.com/maps/search/?api=1&query=${q}`, waze: `https://waze.com/ul?q=${q}&navigate=yes` };
};

// ---- Links ----
export const inviteUrl = (ev, guestId) => {
    const u = new URL('invite.html', location.href);
    u.search = '';
    u.hash = '';
    u.searchParams.set('e', ev.slug);
    if (guestId) u.searchParams.set('g', guestId);
    if (new URLSearchParams(location.search).has('demo')) u.searchParams.set('demo', '');
    return u.href.replace('demo=&', 'demo&').replace(/demo=$/, 'demo');
};
