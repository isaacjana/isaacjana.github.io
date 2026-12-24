// Everything the app reads or writes, on top of one of two drivers.
import { ADMIN_EMAIL } from './config.js';
import { normalise, coupleNames, longDate, slugify } from './model.js';

export const DEMO = new URLSearchParams(location.search).has('demo');
const driver = (await import(DEMO ? './driver-local.js' : './driver-firebase.js')).default;

export const { onUser, signIn, signOut } = driver;
export const isAdmin = (u) => !!u && !DEMO && u.verified && u.email === ADMIN_EMAIL;
const now = () => new Date().toISOString();
const E = (id) => `clients/${id}`;
const event = (r) => r && normalise(r);

// ---- Weddings ----
export async function eventBySlug(slug) {
    let link = null;
    try { link = await driver.get(`slugs/${slug}`); } catch { /* older security rules: use the search below */ }
    if (link) return event(await driver.get(E(link.eventId)));
    try { return event((await driver.list('clients', [['slug', '==', slug]], 1))[0]); } catch (err) {
        if (err.code === 'permission-denied') return null;
        throw err;
    }
}
export const watchEvent = (id, cb, fail) => driver.watchDoc(E(id), (r) => cb(event(r)), fail);

// Weddings I own, plus ones a partner shared with me.
export function watchMine(user, cb, fail) {
    let own = [], shared = [], offs = [], gotOwn = false, gotShared = false;
    const push = () => gotOwn && gotShared && cb([...own, ...shared.filter(Boolean)]);
    const offOwn = driver.watch('clients', [['owner', '==', user.uid]], (r) => { own = r.map(event); gotOwn = true; push(); }, fail);
    const offUser = driver.watchDoc(`users/${user.uid}`, async (u) => {
        const list = await Promise.all((u?.events || []).map((id) => driver.get(E(id)).catch(() => null)));
        shared = list.filter((e) => e && e.owner !== user.uid).map(event);
        gotShared = true; push();
    }, fail);
    offs = [offOwn, offUser];
    return () => offs.forEach((f) => f());
}

export async function freeSlug(wanted, tries = 6) {
    const base = slugify(wanted) || 'our-wedding';
    for (let i = 0; i < tries; i++) {
        const slug = i ? `${base}-${Math.floor(Math.random() * 900 + 100)}` : base;
        if (!(await driver.get(`slugs/${slug}`))) return slug;
    }
    return `${base}-${Date.now().toString(36)}`;
}
const derived = (ev) => ({ names: coupleNames(ev), date: longDate(ev.isoDate), venue: ev.sessions?.[0]?.venue || '' });

export async function createEvent(user, d) {
    const id = driver.id();
    const slug = await freeSlug(`${d.a} ${d.b}`);
    const ev = { v: 2, owner: user.uid, plan: 'free', slug, published: false, openRsvp: true, lang: 'en', createdAt: now(), ...d };
    await driver.batch([[E(id), { ...ev, ...derived(ev) }], [`slugs/${slug}`, { eventId: id }]]);
    return id;
}
export const saveEvent = (ev, patch) => driver.set(E(ev.id), { ...patch, ...derived({ ...ev, ...patch }), updatedAt: now() });
export async function changeSlug(ev, wanted) {
    const slug = slugify(wanted);
    if (slug.length < 3) throw new Error('Use at least 3 letters or numbers.');
    if (slug === ev.slug) return slug;
    if (await driver.get(`slugs/${slug}`)) throw new Error('That link is taken. Try another.');
    await driver.batch([[E(ev.id), { slug }], [`slugs/${slug}`, { eventId: ev.id }], [`slugs/${ev.slug}`, null]]);
    return slug;
}
export async function deleteEvent(ev) {
    const subs = ['media', 'invites', 'contacts', 'rsvps', 'members', 'private'];
    const found = await Promise.all(subs.map((s) => driver.list(`${E(ev.id)}/${s}`)));
    await driver.batch(found.flatMap((list, i) => list.map((d) => [`${E(ev.id)}/${subs[i]}/${d.id}`, null])));
    await driver.batch([[`slugs/${ev.slug}`, null], [E(ev.id), null]]);
}

// ---- Photos live in the database as small JPEGs, so no paid file storage is needed. ----
const mediaMap = (list) => Object.fromEntries(list.map((m) => [m.id, m.src]));
export const getMedia = async (id) => mediaMap(await driver.list(`${E(id)}/media`));
export const watchMedia = (id, cb, fail) => driver.watch(`${E(id)}/media`, [], (l) => cb(mediaMap(l)), fail);
export const setMedia = (id, key, src) => (src ? driver.set(`${E(id)}/media/${key}`, { src }) : driver.del(`${E(id)}/media/${key}`));

// ---- Guests and replies ----
export const getInvite = (id, gid) => driver.get(`${E(id)}/invites/${gid}`);
export const getReply = (id, gid) => driver.get(`${E(id)}/rsvps/${gid}`);
export function watchGuests(id, cb, fail) {
    const parts = { invites: null, contacts: null, rsvps: null };
    const offs = Object.keys(parts).map((k) => driver.watch(`${E(id)}/${k}`, [], (l) => {
        parts[k] = l;
        if (Object.values(parts).every(Boolean)) cb(parts);
    }, fail));
    return () => offs.forEach((f) => f());
}
export const addGuests = (id, list) => driver.batch(list.flatMap((g) => {
    const gid = driver.id();
    return [[`${E(id)}/invites/${gid}`, { name: g.name, max: g.max, table: g.table || '', createdAt: now() }], [`${E(id)}/contacts/${gid}`, { phone: g.phone || '' }]];
}));
export const saveGuest = (id, gid, { phone, ...rest }) => driver.batch([
    ...(Object.keys(rest).length ? [[`${E(id)}/invites/${gid}`, rest]] : []),
    ...(phone !== undefined ? [[`${E(id)}/contacts/${gid}`, { phone }]] : []),
]);
export const deleteGuest = (id, gid) => driver.batch(['invites', 'contacts', 'rsvps'].map((s) => [`${E(id)}/${s}/${gid}`, null]));
export const newId = () => driver.id();
export const sendReply = (id, gid, r) => driver.set(`${E(id)}/rsvps/${gid}`, { ...r, timestamp: now() });
export const deleteReply = (id, gid) => driver.del(`${E(id)}/rsvps/${gid}`);

// ---- Sharing the studio with a partner ----
export async function joinKey(id) {
    const cur = await driver.get(`${E(id)}/private/access`);
    if (cur?.key) return cur.key;
    const key = driver.id() + driver.id();
    await driver.set(`${E(id)}/private/access`, { key });
    return key;
}
export const joinEvent = async (user, id, key) => {
    await driver.set(`${E(id)}/members/${user.uid}`, { key, email: user.email });
    await driver.set(`users/${user.uid}`, { events: driver.union(id) });
};

// ---- Selling ----
export const getPay = async () => (await driver.get('settings/pay')) || {};
export const savePay = (d) => driver.set('settings/pay', d);
export const createOrder = (user, ev, o) => driver.set(`orders/${driver.id()}`, {
    uid: user.uid, email: user.email, eventId: ev.id, names: coupleNames(ev), slug: ev.slug, status: 'pending', createdAt: now(), ...o,
});
export const watchMyOrders = (user, cb, fail) => driver.watch('orders', [['uid', '==', user.uid]], cb, fail);
export const watchOrders = (cb, fail) => driver.watch('orders', [], cb, fail);
export const approveOrder = (o) => driver.batch([[`orders/${o.id}`, { status: 'paid', paidAt: now() }], [E(o.eventId), { plan: o.plan }]]);
export const rejectOrder = (o) => driver.set(`orders/${o.id}`, { status: 'rejected' });
export const setPlan = (id, plan) => driver.set(E(id), { plan });
export const watchAll = (cb, fail) => driver.watch('clients', [], (l) => cb(l.map(event)), fail);

// Brings weddings from the first version of the app up to date. Runs when the admin signs in.
export async function upgradeOld(user, events) {
    const old = events.filter((e) => e.v !== 2 && e.slug);
    if (!old.length) return 0;
    await driver.batch(old.flatMap((e) => {
        const n = normalise(e);
        return [[`slugs/${e.slug}`, { eventId: e.id }], [E(e.id), {
            v: 2, owner: e.owner || user.uid, plan: 'day', a: n.a, b: n.b, isoDate: n.isoDate, sessions: n.sessions, published: true, openRsvp: true,
            notes: n.notes, theme: n.theme,
        }]];
    }));
    return old.length;
}
