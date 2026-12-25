import {
    extractID, newCode, cleanCode, uid, orderQueue, waits, waitLabel, position, clock,
    searchSongs, byLetter, parseImport, singerKey,
} from './logic.js';
import { check, lookup, lookupMany, searchYouTube, karaokeTerm } from './youtube.js';
import { cloudRoom, soloRoom, NEW_SESSION } from './store.js';
import { createStage } from './stage.js';
import { $, el, toast, float, syncList } from './ui.js';

// Let people join with just a name. Before turning this on, switch on "Anonymous" under
// Firebase console > Authentication > Sign-in method, and check your Firestore rules:
// guests count as signed in for every app that shares this Firebase project.
const GUEST_JOIN = false;
const OWNER_EMAIL = 'isaacjana.h@gmail.com';
const PARTY_HOURS = 12;

const params = new URLSearchParams(location.search);
const saved = {
    get(k, d = null) { try { return JSON.parse(localStorage.getItem('mk-' + k)) ?? d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('mk-' + k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
};

let fb = null, me = null, isAdmin = false;
let room = null, stage = null, mode = 'welcome';
let S = {}, Q = [], loaded = false, unwatch = null;

const isHost = () => mode !== 'phone' || isAdmin || (me && S.hostUid === me.uid);
const isMine = (it) => mode === 'solo' || (me && it?.userId === me.uid);
const tvOn = () => S.hostSeen && Date.now() - S.hostSeen < 150e3;
const oops = (msg) => (e) => { console.error(e); toast(msg, { error: true }); };

// ---------- getting in ----------
const inviteCode = cleanCode(params.get('join'));
let inFlight = false;

async function boot() {
    if (params.has('solo')) return enter(soloRoom(), 'solo');

    if (inviteCode) showInvite();
    else $('#code').value = saved.get('last', {}).at > Date.now() - PARTY_HOURS * 3600e3 ? saved.get('last').code : '';
    $('#btn-guest').hidden = !GUEST_JOIN;
    busy(true);
    try { fb = await import('./firebase.js'); }
    catch (e) { busy(false); return oops('Couldn’t reach the party server. You can still use just this device.')(e); }

    let first = true;
    fb.onAuthStateChanged(fb.auth, async (user) => {
        me = user;
        $('#signin-note').hidden = !!user;
        if (!first) return;
        first = false;
        busy(false);
        // A scanned invite or a refreshed page goes straight in
        if (!user) return;
        if (params.get('tv')) attempt(() => host(cleanCode(params.get('tv'))));
        else if (inviteCode) attempt(() => join(inviteCode));
    });
}

function showInvite() {
    $('#invite').hidden = $('#btn-other-code').hidden = false;
    $('#invite-code').textContent = inviteCode;
    $('#code').value = inviteCode;
    $('#code-field').hidden = $('#other-ways').hidden = true;
}

function busy(on) { for (const id of ['btn-join', 'btn-host', 'btn-guest']) $('#' + id).disabled = on; }

async function attempt(fn) {
    if (inFlight) return;
    inFlight = true; busy(true);
    try { await fn(); }
    catch (e) {
        if (['auth/popup-closed-by-user', 'auth/cancelled-popup-request'].includes(e.code)) return;
        if (!e.friendly) console.error(e);
        toast(e.friendly || {
            'auth/popup-blocked': 'The sign-in window was blocked. Allow pop-ups for this site and try again.',
            'auth/operation-not-supported-in-this-environment': 'Sign-in doesn’t work inside this app. Open the link in Safari or Chrome.',
            'auth/admin-restricted-operation': 'Joining without an account isn’t switched on. Use Google instead.',
            'auth/operation-not-allowed': 'Joining without an account isn’t switched on. Use Google instead.',
            'permission-denied': 'This account isn’t allowed into the party.',
        }[e.code] || 'That didn’t work. Check the connection and try again.', { error: true });
    } finally { inFlight = false; busy(false); }
}
const friendly = (text) => Object.assign(new Error(text), { friendly: text });

async function signIn(guest) {
    if (me) return;
    const cred = guest ? await fb.signInAnonymously(fb.auth) : await fb.signInWithPopup(fb.auth, new fb.GoogleAuthProvider());
    me = cred.user;
}

async function join(code) {
    if (!code) throw friendly('Type the party code shown on the TV.');
    const r = cloudRoom(fb, code);
    if (!await r.get()) throw friendly(`No party called ${code}. Check the code on the TV.`);
    await loadAdmin();
    enter(r, 'phone');
}

const tabId = (() => { try { return sessionStorage.mkTab ||= uid(); } catch (e) { return uid(); } })();

async function host(code) {
    let old = null;
    if (code) old = await cloudRoom(fb, code).get();
    else for (let i = 0; i < 6; i++) { code = newCode(); old = await cloudRoom(fb, code).get(); if (!old) break; }
    await loadAdmin();
    const live = old?.hostSeen && Date.now() - old.hostSeen < PARTY_HOURS * 3600e3;
    if (live && old.hostUid && old.hostUid !== me.uid && !isAdmin) throw friendly(`Someone else is hosting ${code}. Join it instead, or start a new party.`);
    const r = cloudRoom(fb, code);
    await r.create({ ...(live ? {} : NEW_SESSION), hostUid: live ? old.hostUid : me.uid, hostId: tabId, hostSeen: Date.now() });
    enter(r, 'tv');
}

async function loadAdmin() {
    try { isAdmin = !!(await fb.getDoc(fb.doc(fb.db, 'users', me.uid))).data()?.isAdmin; } catch (e) { console.warn(e); }
}

function enter(r, m) {
    room = r; mode = m;
    document.body.dataset.mode = m;
    $('#panel').hidden = false;
    $('#stage').hidden = m === 'phone';
    if (r.code) {
        history.replaceState(null, '', `?${m === 'tv' ? 'tv' : 'join'}=${r.code}`);
        saved.set('last', { code: r.code, at: Date.now() });
    }
    const url = r.code && `${location.origin}${location.pathname}?join=${r.code}`;
    $('#room-code').textContent = r.code || 'This device';
    $('#lobby-code').textContent = r.code || '';
    $('#lobby-url').textContent = `or go to ${location.host}${location.pathname.replace(/index\.html$|\/$/g, '')}`;
    if (m === 'tv') for (const [sel, size] of [['#qr-big', 420], ['#qr-small', 160]]) new QRCode($(sel), { text: url, width: size, height: size, correctLevel: QRCode.CorrectLevel.M });
    $('#singer').value = saved.get('singer') || me?.displayName?.split(' ')[0] || '';
    $('#btn-paste').hidden = !navigator.clipboard?.readText;
    $('#m-library').hidden = !isAdmin;
    $('#m-admin').hidden = isAdmin || !me || me.email !== OWNER_EMAIL;
    $('#m-leave').textContent = m === 'phone' ? 'Leave the party' : m === 'solo' ? 'Close' : 'Close this screen';
    $('#menu-title').textContent = m === 'solo' ? 'Settings' : 'Party settings';
    if (m !== 'phone') stage = createStage({ room: r, hostId: tabId, onTakenOver: takenOver, onOrder: () => render(), onSkipped: skipped });

    unwatch = r.watch({
        onSession(s) {
            const first = !loaded; loaded = true;
            stage?.onSession(s);
            if (mode === 'moved') return;
            const prev = S; S = s;
            if (mode === 'phone') phoneEvents(prev, first);
            render();
        },
        onQueue(q) { Q = q; stage?.onQueue(q); render(); },
        onError(e) {
            console.error(e);
            toast(e.code === 'permission-denied' ? 'This account isn’t allowed into the party.' : 'Lost the connection to the party. Reload to reconnect.', { error: true, stay: true });
        },
    });
    render();
    // Fetch the library early so search answers instantly
    library();
}

function takenOver() {
    stage = null; mode = 'moved';
    unwatch?.();
    document.body.dataset.mode = mode;
    document.body.replaceChildren(el('main', { class: 'moved' },
        el('h2', {}, 'The party moved to another screen'),
        el('button', { class: 'btn main', type: 'button', onclick: () => location.reload() }, 'Bring it back here'),
        el('a', { class: 'quiet', href: './' }, 'Leave')));
}

$('#join-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const code = cleanCode($('#code').value);
    if (!code) { $('#code').focus(); return toast('Type the party code shown on the TV.', { error: true }); }
    attempt(async () => { await signIn(); await join(code); });
});
$('#btn-guest').addEventListener('click', () => attempt(async () => { await signIn(true); await join(cleanCode($('#code').value)); }));
$('#btn-host').addEventListener('click', () => attempt(async () => { await signIn(); await host(cleanCode(params.get('tv'))); }));
$('#btn-other-code').addEventListener('click', () => { location.href = './'; });

// ---------- drawing ----------
function view() {
    if (stage) { const v = stage.view(); if (v.session) return v; }
    const playing = S.status === 'playing' && S.now;
    const dur = S.play?.dur || S.now?.dur || 0;
    return { session: S, order: orderQueue(Q, S), remaining: playing ? Math.max(0, dur - position(S.play)) : 0 };
}

function render() {
    const { session, order, remaining } = view();
    const start = waits(order, remaining);

    $('#queue-title').textContent = order.length ? `Queue, ${order.length} ${order.length === 1 ? 'song' : 'songs'}` : 'Queue';
    $('#queue-empty').hidden = order.length > 0 || !loaded;
    syncList($('#queue'), order, (s) => s.id, queueRow, (li, s, i) => {
        li.classList.toggle('mine', mode !== 'solo' && isMine(s));
        $('.when', li).textContent = waitLabel(start[i], i);
        $('.bump', li).hidden = !isHost() || i === 0;
        $('.del', li).hidden = !(isMine(s) || isHost());
    });

    $('#tv-status').textContent = mode === 'phone' ? (!loaded ? 'Connecting…' : tvOn() ? '' : 'The TV is off') : '';
    $('#tv-status').classList.toggle('off', loaded && !tvOn());
    const canPause = session.now && (isHost() || isMine(session.now));
    $('#c-resume').hidden = !(mode === 'phone' && session.held && isHost());
    if (mode === 'phone') {
        $('#react').hidden = !session.now;
        $('#now-controls').hidden = !canPause || session.status !== 'playing';
        renderNow(order);
    }
    if ($('#menu').open) syncMenu();
}

function renderNow(order = view().order) {
    const n = S.now, next = order[0];
    const between = S.status === 'between' && next;
    $('#now-card').hidden = !(n || between || S.held);
    const who = (it) => (isMine(it) ? 'You' : it.userName);
    $('#now-label').textContent = S.held ? 'On a break' : between ? 'Up next' : n ? `${who(n)}${S.status === 'voting' ? ' just sang' : isMine(n) ? '’re singing' : ' is singing'}` : '';
    const title = $('#now-title');
    title.textContent = S.held ? 'Songs stay in the queue' : n?.name || (between ? `${next.name}` : '');
    const dur = S.play?.dur || 0, p = position(S.play);
    title.style.setProperty('--p', n && dur ? `${(p / dur) * 100}%` : S.status === 'voting' ? '100%' : '0%');
    $('#now-time').textContent = n && dur ? `${clock(p)} / ${clock(dur)}${S.play.state === 'paused' ? ', paused' : ''}` : '';
    const paused = S.play?.state === 'paused';
    $('#c-pause').dataset.icon = paused ? 'play' : 'pause';
    $('#c-pause').setAttribute('aria-label', paused ? 'Play' : 'Pause');

    const up = !S.held && next && me && next.userId === me.uid;
    const text = !up ? '' : between ? `You’re up, ${next.userName}!` : n ? `You’re next, ${next.userName}. Get ready.` : '';
    const box = $('#your-turn');
    if (text && box.textContent !== text) navigator.vibrate?.(between ? [120, 80, 120] : 80);
    box.textContent = text; box.hidden = !text;
}

function queueRow(s) {
    return el('li', {},
        el('img', { class: 'thumb', loading: 'lazy', src: `https://i.ytimg.com/vi/${encodeURIComponent(s.videoId)}/mqdefault.jpg`, alt: '' }),
        el('div', { class: 'song' }, el('b', {}, s.name), el('p', { class: 'small meta' }, s.userName && el('span', { class: 'who' }, s.userName), el('span', { class: 'when' }))),
        el('button', { class: 'ico bump', type: 'button', 'data-icon': 'up', 'aria-label': `Play ${s.name} next`, onclick: () => room.bump(s.id).catch(oops('Couldn’t move that song.')) }),
        el('button', { class: 'ico del', type: 'button', 'data-icon': 'close', 'aria-label': `Remove ${s.name}`, onclick: () => removeSong(s) }));
}

function removeSong(s) {
    room.remove(s.id).catch(oops('Couldn’t remove that song.'));
    toast('Removed', { action: 'Undo', onAction: () => room.restore(s).catch(oops('Couldn’t put it back.')) });
}

// A song YouTube refused to play: say why, and offer a way to still sing it
function skipped(n) {
    if (n.blocked) markBad(n.videoId);
    const why = n.code === 100 ? 'is no longer on YouTube' : n.blocked ? 'is blocked from playing outside YouTube' : `didn’t play (YouTube error ${n.code})`;
    toast(`“${n.title}” ${why}, so it was skipped.`, { error: true, action: 'Find another', onAction: () => findAnother(n.title) });
}
function findAnother(title) {
    $('#browse').close();
    $('#q').value = title;
    $('#search-form').scrollIntoView({ block: 'center' });
    searchOnline(title);
}

// ---------- phone: things that happen on the TV ----------
let ratedSong = null, seenNotice = null, seenFinal = null;
function phoneEvents(prev, first) {
    if (S.notice?.id !== seenNotice) {
        seenNotice = S.notice?.id;
        if (S.notice?.blocked) markBad(S.notice.videoId);
        if (!first && S.notice?.title && S.notice.to === me?.uid) skipped(S.notice);
    }
    const top = S.scores?.reduce((a, b) => (b.at > (a?.at || 0) ? b : a), null);
    if (top?.at !== seenFinal) { seenFinal = top?.at; if (!first && top) toast(`${top.name} scored ${top.score.toFixed(1)}`); }

    const dlg = $('#rate');
    const ask = S.status === 'voting' && S.now && !isMine(S.now) && ratedSong !== S.now.id && !S.votes?.[me.uid];
    if (ask && !dlg.open) {
        document.querySelectorAll('dialog[open]').forEach((d) => d.close());
        $('#rate-title').textContent = `How was ${S.now.userName}?`;
        $('#rate-song').textContent = S.now.name;
        document.querySelectorAll('#rate-stars button').forEach((b) => b.classList.remove('on'));
        dlg.showModal();
    } else if (S.status !== 'voting' && dlg.open) dlg.close();
}
$('#rate-stars').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || !S.now) return;
    const all = [...e.currentTarget.children], n = all.indexOf(b) + 1;
    all.forEach((x, i) => x.classList.toggle('on', i < n));
    ratedSong = S.now.id;
    room.update({ [`votes.${me.uid}`]: n }).catch(oops('Your rating didn’t send.'));
    setTimeout(() => $('#rate').close(), 350);
});
$('#rate').addEventListener('close', () => { ratedSong = S.now?.id ?? ratedSong; });
$('#rate-skip').addEventListener('click', () => $('#rate').close());

// Taps are gathered up and sent together, so mashing the button stays one small write
let taps = {}, tapTimer = 0;
$('#react').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const emoji = b.textContent;
    float($('#panel'), emoji);
    taps[emoji] = (taps[emoji] || 0) + 1;
    tapTimer ||= setTimeout(() => {
        const send = taps; taps = {}; tapTimer = 0;
        room.update({ [`reactions.${me.uid}`]: { id: uid(), e: send } }).catch((err) => console.warn(err));
    }, 700);
});

// ---------- controls ----------
function command(type) {
    const song = S.now?.id || null;
    if (stage) return stage.run(type, song);
    if (!tvOn()) toast('The TV is off, so nothing will happen yet.', { error: true });
    room.update({ command: { id: uid(), type, song } }).catch(oops('That didn’t reach the TV.'));
}
$('#c-pause').addEventListener('click', () => command(S.play?.state === 'paused' ? 'play' : 'pause'));
$('#c-restart').addEventListener('click', () => command('restart'));
$('#c-skip').addEventListener('click', () => command('skip'));
$('#c-resume').addEventListener('click', () => command('resume'));

$('#btn-full').addEventListener('click', () => {
    const d = document.documentElement;
    if (document.fullscreenElement) return document.exitFullscreen();
    document.body.classList.add('no-panel');
    (d.requestFullscreen || d.webkitRequestFullscreen)?.call(d)?.catch?.(() => {});
});
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) document.body.classList.remove('no-panel'); });
$('#btn-panel').addEventListener('click', () => document.body.classList.toggle('no-panel'));

// ---------- finding and adding songs ----------
// Everyone gets the ready-made list in songs.json. Admins can save more songs, which live in Firestore.
let GROUPS = [], STARTER = [], SAVED = [], LIB = [];   // LIB is both together, ready-made songs first
let libPromise = null, libFailed = false;
let libJunk = 0;   // saved songs without a usable video ID
const LIB_MAX = 1500;
const starter = fetch('songs.json').then((r) => r.json()).then(({ groups }) => {
    GROUPS = groups.map(({ id, name }) => ({ id, name }));
    STARTER = groups.flatMap((g) => g.songs.map(([videoId, title, artist, dur]) => ({ videoId, title, artist, dur, lang: g.id })));
    $('#import-lang').append(...GROUPS.map((g) => el('option', { value: g.id }, g.name)));
}).catch((e) => console.warn(e));

function useSaved(songs, junk = libJunk) {
    SAVED = songs; libJunk = junk;
    const have = new Set(STARTER.map((s) => s.videoId));
    return LIB = [...STARTER, ...SAVED.filter((s) => !have.has(s.videoId))];
}
async function library(force) {
    await starter;
    if (room.solo) return useSaved([]);
    const c = saved.get('lib');
    if (!force && c && Date.now() - c.at < 12 * 3600e3) return useSaved(c.songs, c.junk || 0);
    if (!SAVED.length) useSaved(c?.songs || []);
    if (!libPromise || force) {
        libPromise = fb.getDocs(fb.query(fb.collection(fb.db, 'songs'), fb.limit(LIB_MAX))).then((snap) => {
            // Offline, Firestore answers with an empty list rather than an error
            if (snap.metadata.fromCache) throw new Error('offline');
            const songs = snap.docs.map((d) => { const s = d.data(); return { id: d.id, title: String(s.title || ''), artist: String(s.artist || ''), videoId: s.videoId, dur: s.dur || 0, lang: String(s.lang || '') }; })
                .filter((s) => /^[\w-]{11}$/.test(s.videoId || ''));
            libFailed = false;
            saved.set('lib', { at: Date.now(), songs, junk: snap.size - songs.length });
            return useSaved(songs, snap.size - songs.length);
        }).catch((e) => { console.warn(e); libPromise = null; libFailed = true; return LIB; });
    }
    return libPromise;
}
// Has anyone added or deleted songs since this device saved its copy? Costs a read or two, not one per song.
async function libraryChanged() {
    if (room.solo) return false;
    const n = (await fb.getCountFromServer(fb.collection(fb.db, 'songs'))).data().count;
    return Math.min(n, LIB_MAX) !== SAVED.length + libJunk;
}

// Videos known not to play here, so they aren't offered again for a month
const isBad = (id) => Date.now() - (saved.get('bad', {})[id] || 0) < 30 * 86400e3;
function markBad(id) {
    const recent = Object.entries(saved.get('bad', {})).sort((a, b) => b[1] - a[1]).slice(0, 199);
    saved.set('bad', { ...Object.fromEntries(recent), [id]: Date.now() });
}

async function addSong(s) {
    const name = $('#singer').value.trim();
    if (!room.solo && !name) { $('#browse').close(); $('#singer').focus(); toast('Add a name first, so the TV can call you up.', { error: true }); return false; }
    const item = { name: s.title.slice(0, 200), videoId: s.videoId, dur: s.dur || 0, userName: room.solo ? '' : name, userId: me?.uid || '' };
    if (view().order.some((q) => q.videoId === s.videoId && singerKey(q) === singerKey(item))) { toast('You already have that one in the queue.'); return false; }
    // Library and earlier songs may have been blocked since, so ask YouTube before queueing
    if (!s.checked) {
        const { error } = await check(s.videoId);
        if (error) {
            markBad(s.videoId);
            toast(error, { error: true, action: 'Find another', onAction: () => findAnother(s.title) });
            return false;
        }
    }
    // Shows up straight away; the write finishes in the background
    room.add(item).catch(oops('Couldn’t add that song.'));
    const mine = saved.get('mine', []).filter((m) => m.videoId !== s.videoId);
    saved.set('mine', [{ title: s.title, artist: s.artist || '', videoId: s.videoId, dur: s.dur || 0 }, ...mine].slice(0, 30));
    toast(`Added ${item.name}`);
    return true;
}

const hit = (s, onAdded = clearSearch) => el('li', {}, el('button', {
    class: 'hit', type: 'button', 'aria-label': `Add ${s.title}`,
    onclick: async (e) => { const b = e.currentTarget; b.disabled = true; if (await addSong(s)) onAdded(b); else b.disabled = false; },
},
    el('img', { class: 'thumb', loading: 'lazy', src: `https://i.ytimg.com/vi/${encodeURIComponent(s.videoId)}/mqdefault.jpg`, alt: '' }),
    el('span', { class: 'song' }, el('b', {}, s.title), el('p', { class: 'small' }, [s.artist, s.dur && clock(s.dur)].filter(Boolean).join(', '))),
    el('span', { class: 'add', 'aria-hidden': 'true' }, '+')));
const group = (title, songs) => (songs.length ? el('div', {}, el('h2', {}, title), el('ul', {}, ...songs.map((s) => hit(s)))) : null);

let searchSeq = 0;
function show(...nodes) {
    const list = nodes.filter(Boolean);
    $('#results').replaceChildren(...list);
    $('#results').hidden = !list.length;
    $('#queue-wrap').hidden = list.length > 0;
}
function clearSearch() { searchSeq++; $('#q').value = ''; $('#q').blur(); show(); }

const sung = () => saved.get('mine', []).filter((s) => !isBad(s.videoId));
function localHits(term) {
    const mine = searchSongs(sung(), term, 4);
    const have = new Set(mine.map((s) => s.videoId));
    return [group('You’ve sung', mine), group('In the library', searchSongs(LIB.filter((s) => !have.has(s.videoId) && !isBad(s.videoId)), term))];
}

function onType() {
    const text = $('#q').value.trim();
    const seq = ++searchSeq;
    if (!text) {
        const mine = sung().slice(0, 8);
        return document.activeElement === $('#q') && mine.length ? show(group('You’ve sung', mine), backButton()) : show();
    }
    if (extractID(text)) return addLink(extractID(text), seq);
    show(...localHits(text), el('button', { class: 'btn', type: 'submit', form: 'search-form' }, `Search YouTube for “${text}”`));
}
const backButton = () => el('button', { class: 'quiet', type: 'button', onclick: clearSearch }, 'Back to the queue');

async function addLink(id, seq) {
    show(el('p', { class: 'small' }, 'Checking that video…'));
    const { song, error, title } = await lookup(id);
    if (seq !== searchSeq) return;
    if (song) return show(group('Add this song', [song]), backButton());
    show(el('p', { role: 'alert' }, error), title && el('button', { class: 'btn', type: 'button', onclick: () => findAnother(title) }, 'Find another version'), backButton());
}

async function searchOnline(text) {
    const seq = ++searchSeq;
    const local = localHits(text);
    show(...local, el('p', { class: 'small', role: 'status' }, 'Searching YouTube…'));
    const found = await searchYouTube(text);
    if (seq !== searchSeq) return;
    const playable = found?.filter((s) => !isBad(s.videoId));
    if (playable?.length) return show(...local, group('On YouTube', playable), backButton());
    show(...local, el('div', {},
        el('p', {}, found ? 'YouTube has nothing for that. Try fewer words.' : 'Search isn’t available here right now. Find the song on YouTube, copy its link, then paste it above.'),
        el('br'),
        el('a', { class: 'btn', target: '_blank', rel: 'noopener', href: `https://www.youtube.com/results?search_query=${encodeURIComponent(karaokeTerm(text))}` }, 'Open YouTube')), backButton());
}

$('#q').addEventListener('input', onType);
$('#q').addEventListener('focus', () => { if (!$('#q').value) onType(); });
$('#search-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const text = $('#q').value.trim();
    if (document.activeElement === $('#singer')) return $('#singer').blur();
    if (!text) return;
    if (extractID(text)) onType(); else { $('#q').blur(); searchOnline(text); }
});
$('#btn-paste').addEventListener('click', async () => {
    try {
        const t = await navigator.clipboard.readText();
        if (!extractID(t)) return toast('There’s no YouTube link on the clipboard.', { error: true });
        $('#q').value = t.trim(); onType();
    } catch (e) { $('#q').focus(); }
});
$('#singer').addEventListener('change', (e) => { e.target.value = e.target.value.trim(); saved.set('singer', e.target.value); });

// ---------- browsing every song ----------
let browse = { group: '', az: false, ...saved.get('browse', {}) };
function drawBrowse() {
    if (!GROUPS.some((g) => g.id === browse.group)) browse.group = '';
    const term = $('#browse-q').value.trim();
    const all = browse.group ? LIB.filter((s) => s.lang === browse.group) : LIB;
    const songs = all.filter((s) => !isBad(s.videoId)), hidden = all.length - songs.length;
    const found = term ? searchSongs(songs, term, Infinity) : songs;
    const row = (s) => hit(s, (b) => { b.classList.add('added'); $('.add', b).textContent = '✓'; });
    const list = (rows) => el('ul', {}, ...rows.map(row));
    const section = ([name, rows]) => rows.length > 0 && el('section', {}, el('h3', {}, name), list(rows));
    const count = (n) => `${n} ${n === 1 ? 'song' : 'songs'}`;
    const known = new Set(GROUPS.map((g) => g.id));
    const popular = () => [
        ...GROUPS.map((g) => [g.name, songs.filter((s) => s.lang === g.id)]),
        ['More songs', byLetter(songs.filter((s) => !known.has(s.lang))).flatMap(([, rows]) => rows)],
    ];

    $('#browse-groups').replaceChildren(...(GROUPS.length ? [{ id: '', name: 'All' }, ...GROUPS] : []).map((g) => el('button', {
        class: 'chip', type: 'button', 'aria-pressed': String(g.id === browse.group), 'data-group': g.id,
        onclick: () => { setBrowse({ group: g.id }); $(`#browse-groups [data-group="${g.id}"]`).focus(); },
    }, g.name)));
    $('#browse-sort').hidden = !!term || !songs.length;
    $('#browse-sort').textContent = browse.az ? 'Show popular first' : 'Show A to Z';
    $('#browse-count').textContent = !all.length ? '' : term ? `${found.length} of ${count(songs.length)}`
        : `${count(songs.length)}, ${browse.az ? 'A to Z' : 'popular first'}${hidden ? `. ${hidden} hidden because ${hidden === 1 ? 'it' : 'they'} won’t play here` : ''}${libFailed ? '. Songs added by the host couldn’t load' : ''}`;
    $('#browse-list').scrollTop = 0;
    $('#browse-list').replaceChildren(...(
        !LIB.length && libFailed ? [el('p', {}, 'Couldn’t load the songs. Check your connection.'), el('button', { class: 'btn', type: 'button', onclick: () => openBrowse(true) }, 'Try again')]
            : !all.length ? [el('p', {}, 'No songs here yet. Search for one instead.')]
                : term && !found.length ? [el('p', {}, 'No song in this list matches that.'), el('button', { class: 'btn', type: 'button', onclick: () => findAnother(term) }, `Search YouTube for “${term}”`)]
                    : term ? [list(found)]
                        : (browse.az ? byLetter(songs) : popular()).map(section).filter(Boolean)));
}
function setBrowse(change) { browse = { ...browse, ...change }; saved.set('browse', browse); drawBrowse(); }
async function openBrowse(force) {
    const box = $('#browse');
    $('#browse-q').value = '';
    if (!box.open) box.showModal();
    if (!LIB.length || force) { $('#browse-list').replaceChildren(); $('#browse-count').textContent = 'Loading…'; await library(libFailed); }
    drawBrowse();
    if (libFailed) return;
    try {
        if (!await libraryChanged()) return;
        await library(true);
        // Don't pull the list out from under someone who is already using it
        if (box.open && !$('#browse-q').value && $('#browse-list').scrollTop < 40 && !$('#browse-list .added')) drawBrowse();
    } catch (e) { console.warn(e); }
}
$('#btn-browse').addEventListener('click', () => openBrowse());
$('#browse-sort').addEventListener('click', () => setBrowse({ az: !browse.az }));
$('#browse-q').addEventListener('input', drawBrowse);
$('#browse-q').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); });

$('#btn-lucky').addEventListener('click', async () => {
    const from = (await library()).filter((s) => !isBad(s.videoId));
    for (let i = 0; i < 6 && from.length; i++) {
        const [s] = from.splice(Math.floor(Math.random() * from.length), 1);
        const { error } = await check(s.videoId);
        if (!error) return addSong({ ...s, checked: true });
        markBad(s.videoId);
    }
    toast('Couldn’t find one that plays. Try searching instead.', { error: true });
});

// ---------- settings ----------
document.querySelectorAll('dialog').forEach((d) => {
    d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('[data-close]')) d.close(); });
    // A message shown inside the dialog, like "Find another", stays up after it closes
    d.addEventListener('close', () => { if ($('#toasts', d)) document.body.append($('#toasts')); });
});
function syncMenu() {
    const s = view().session;
    $('#host-settings').hidden = !isHost();
    if (document.activeElement !== $('#volume')) $('#volume').value = s.volume ?? 100;
    $('#set-fair').checked = s.fair !== false;
    $('#set-rate').checked = s.rate !== false;
    $('#m-break').textContent = s.held ? 'End the break' : 'Take a break';
}
$('#btn-menu').addEventListener('click', () => { syncMenu(); $('#menu').showModal(); });
const setting = (f) => room.update(f).catch(oops('Couldn’t save that setting.'));
$('#set-fair').addEventListener('change', (e) => setting({ fair: e.target.checked }));
$('#set-rate').addEventListener('change', (e) => setting({ rate: e.target.checked }));
let volTimer;
$('#volume').addEventListener('input', (e) => { clearTimeout(volTimer); volTimer = setTimeout(() => setting({ volume: +e.target.value }), 150); });
$('#volume').addEventListener('change', (e) => e.target.blur());
$('#m-break').addEventListener('click', () => { command(view().session.held ? 'resume' : 'break'); $('#menu').close(); });
$('#m-invite').addEventListener('click', async () => {
    const url = `${location.origin}${location.pathname}?join=${room.code}`;
    try {
        if (navigator.share) await navigator.share({ title: 'Munch Karaoke', text: `Join karaoke party ${room.code}`, url });
        else { await navigator.clipboard.writeText(url); toast('Invite link copied'); }
    } catch (e) { if (e.name !== 'AbortError') toast(url, { stay: true }); }
});
$('#m-leave').addEventListener('click', () => { saved.set('last', null); location.href = room.solo ? '../' : './'; });
$('#m-signout').addEventListener('click', async () => { await fb.signOut(fb.auth); location.href = './'; });
$('#m-admin').addEventListener('click', async () => {
    try {
        await fb.setDoc(fb.doc(fb.db, 'users', me.uid), { name: me.displayName, email: me.email, isAdmin: true }, { merge: true });
        isAdmin = true; $('#m-admin').hidden = true; $('#m-library').hidden = false; render();
        toast('You’re an admin now');
    } catch (e) { oops('Couldn’t set up admin.')(e); }
});

// ---------- library (admins) ----------
let broken = null;   // videoId -> reason, after a check
function drawLibrary() {
    const term = $('#lib-q').value.trim(), all = SAVED;
    const pool = broken?.size ? all.filter((s) => broken.has(s.videoId)) : all;
    const list = term ? searchSongs(pool, term, Infinity) : byLetter(pool).flatMap(([, songs]) => songs);
    $('#lib-count').textContent = `${all.length} saved ${all.length === 1 ? 'song' : 'songs'}${list.length < all.length ? `, showing ${list.length}` : ''}`;
    $('#lib-list').replaceChildren(...list.map((s) => el('li', {},
        el('div', { class: 'song' }, el('b', {}, s.title), el('p', { class: 'small' }, broken?.get(s.videoId) || s.artist)),
        el('button', { class: 'ico', type: 'button', 'data-icon': 'close', 'aria-label': `Delete ${s.title}`, onclick: () => deleteFromLibrary(s) }))));
}
const songDoc = (s) => ({ title: s.title, artist: s.artist, videoId: s.videoId, dur: s.dur || 0, searchKey: s.title.toLowerCase(), ...(s.lang && { lang: s.lang }) });
const setLib = (songs) => { useSaved(songs); saved.set('lib', { at: Date.now(), songs, junk: libJunk }); drawLibrary(); };
function deleteFromLibrary(s) {
    const ref = fb.doc(fb.db, 'songs', s.id);
    fb.deleteDoc(ref).then(() => {
        setLib(SAVED.filter((x) => x.id !== s.id));
        toast(`Deleted ${s.title}`, { action: 'Undo', onAction: () => fb.setDoc(ref, songDoc(s)).then(() => setLib([...SAVED, s])).catch(oops('Couldn’t put it back.')) });
    }).catch(oops('Couldn’t delete that song.'));
}
$('#m-library').addEventListener('click', async () => { $('#menu').close(); $('#library').showModal(); $('#lib-count').textContent = 'Loading…'; await library(true); drawLibrary(); });
$('#lib-q').addEventListener('input', drawLibrary);
$('#library').addEventListener('close', () => { broken = null; $('#btn-check').textContent = 'Find songs that won’t play'; });
$('#btn-check').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    if (broken?.size) { broken = null; btn.textContent = 'Find songs that won’t play'; return drawLibrary(); }
    const todo = [...SAVED], total = todo.length, bad = new Map();
    let done = 0, unsure = 0;
    btn.disabled = true;
    await Promise.all(Array.from({ length: 6 }, async () => {
        for (let s; (s = todo.pop());) {
            const r = await check(s.videoId);
            if (r.error) { bad.set(s.videoId, r.error); markBad(s.videoId); } else if (!r.ok) unsure++;
            btn.textContent = `Checked ${++done} of ${total}`;
        }
    }));
    broken = bad; btn.disabled = false;
    btn.textContent = bad.size ? 'Show all songs' : 'Find songs that won’t play';
    toast(`${bad.size ? `${bad.size} won’t play here` : 'No blocked songs found'}${unsure ? `. Couldn’t check ${unsure}` : ''}`);
    drawLibrary();
});
$('#btn-import').addEventListener('click', async (e) => {
    const btn = e.currentTarget, box = $('#import');
    if (!box.value.trim()) return box.focus();
    let parsed;
    try { parsed = parseImport(box.value); } catch (err) { return toast('That JSON isn’t valid. Check for a missing comma or quote.', { error: true }); }
    const have = new Set(LIB.map((s) => s.videoId));
    const rows = parsed.good.filter((r) => !have.has(r.videoId));
    if (!rows.length) return toast(parsed.good.length ? 'Those are all in the library already.' : 'No YouTube links found in that.', { error: true });
    btn.disabled = true; btn.textContent = 'Checking…';
    try {
        const info = await lookupMany(rows.map((r) => r.videoId));
        const add = [], unplayable = [];
        for (const r of rows) {
            let v = info?.get(r.videoId);
            if (info && (!v || !v.embeddable)) { unplayable.push(r); continue; }
            if (!info) {
                const c = await check(r.videoId);
                if (c.error || (!c.title && !r.title)) { unplayable.push(r); continue; }
                v = c.ok ? c : null;
            }
            add.push({ title: r.title || v.title, artist: r.artist || v?.artist || '', videoId: r.videoId, dur: v?.dur || 0, lang: $('#import-lang').value });
        }
        const col = fb.collection(fb.db, 'songs');
        for (let i = 0; i < add.length; i += 400) {
            const batch = fb.writeBatch(fb.db);
            add.slice(i, i + 400).forEach((s) => { const ref = fb.doc(col); s.id = ref.id; batch.set(ref, songDoc(s)); });
            await batch.commit();
        }
        setLib([...SAVED, ...add]);
        // Leave anything that failed in the box, so it can be fixed
        box.value = unplayable.map((r) => `${r.title} https://youtu.be/${r.videoId}`.trim()).join('\n');
        toast(`Added ${add.length}${unplayable.length ? `. ${unplayable.length} can’t be played outside YouTube` : ''}`, { error: !add.length });
    } catch (err) { oops('Couldn’t add those songs.')(err); }
    btn.disabled = false; btn.textContent = 'Add to library';
});

setInterval(() => { if (mode === 'phone' && !document.hidden && S.status === 'playing') renderNow(); }, 1000);
setInterval(() => { if (room && mode !== 'moved' && !document.hidden) render(); }, 15e3);

boot();
