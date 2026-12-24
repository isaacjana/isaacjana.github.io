// A "room" is where the queue and the session live. Two kinds with the same methods:
//   cloudRoom - Firestore, shared by the TV and everyone's phones
//   soloRoom  - this device only, no sign-in, kept in localStorage
//
// Session fields:
//   hostUid, hostId, hostSeen   who runs the party, which tab is the TV, when it last checked in
//   status                      'lobby' | 'between' | 'voting' | 'playing'
//   now, play                   current song; { state, pos, at, dur }
//   held, fair, rate, volume    party settings
//   command { id, type, song }  a request to the TV; `song` stops two skips from skipping two songs
//   votes { uid: 1-5 }, scores, sang { singer: ms }, reactions { uid: { id, e } }, notice
import { uid } from './logic.js';

export const NEW_SESSION = {
    status: 'lobby', now: null, play: null, held: false, fair: true, rate: true, volume: 100,
    command: null, votes: {}, scores: [], sang: {}, reactions: {}, notice: null,
};

export function cloudRoom(fb, code) {
    const { db } = fb;
    const sRef = fb.doc(db, 'session_status', code);
    const qCol = fb.collection(db, 'munch_queue');
    const item = (d) => {
        const { timestamp, ...x } = d.data({ serverTimestamps: 'estimate' });
        return { id: d.id, ...x, ts: timestamp?.toMillis?.() ?? 0 };
    };
    return {
        code, solo: false,
        async get() { const s = await fb.getDoc(sRef); return s.exists() ? s.data() : null; },
        create: (data) => fb.setDoc(sRef, data, { merge: true }),
        watch({ onSession, onQueue, onError }) {
            // Wait for the server's copy first, so a half-filled local cache is never acted on
            let sReady = false, qReady = false;
            const a = fb.onSnapshot(sRef, { includeMetadataChanges: true }, (s) => {
                if (!sReady && s.metadata.fromCache) return;
                sReady = true; onSession(s.data() || {});
            }, onError);
            // Sorted on the device: no composite index needed, and new songs show up instantly
            const b = fb.onSnapshot(fb.query(qCol, fb.where('sessionCode', '==', code)), { includeMetadataChanges: true }, (s) => {
                if (!qReady && s.metadata.fromCache) return;
                qReady = true; onQueue(s.docs.map(item));
            }, onError);
            return () => { a(); b(); };
        },
        update: (fields) => fb.updateDoc(sRef, fields),
        add: (song) => fb.addDoc(qCol, { ...song, sessionCode: code, timestamp: fb.serverTimestamp() }),
        restore: ({ id, ts, ...x }) => fb.setDoc(fb.doc(qCol, id), { ...x, timestamp: fb.Timestamp.fromMillis(ts) }),
        remove: (id) => fb.deleteDoc(fb.doc(qCol, id)),
        bump: (id) => fb.updateDoc(fb.doc(qCol, id), { top: Date.now() }),
        // Take a song off the queue and put it on stage in one step
        start(id, fields) {
            const b = fb.writeBatch(db);
            b.delete(fb.doc(qCol, id));
            b.update(sRef, fields);
            return b.commit();
        },
    };
}

export function soloRoom() {
    const KEY = 'mk-solo';
    let data = { session: { ...NEW_SESSION, rate: false, fair: false }, queue: [] };
    try { const d = JSON.parse(localStorage.getItem(KEY)); if (d?.session && d?.queue) data = d; } catch (e) { /* start fresh */ }
    let w = null;
    const push = async () => {
        try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* private mode */ }
        await null;
        w?.onQueue([...data.queue]); w?.onSession({ ...data.session });
    };
    const set = (f) => Object.assign(data.session, f);
    return {
        code: null, solo: true,
        get: async () => data.session,
        create: (f) => { set(f); return push(); },
        watch(h) { w = h; push(); return () => { w = null; }; },
        update: (f) => { set(f); return push(); },
        add: (song) => { data.queue.push({ ...song, id: uid(), ts: Date.now() }); return push(); },
        restore: (it) => { data.queue.push(it); return push(); },
        remove: (id) => { data.queue = data.queue.filter((q) => q.id !== id); return push(); },
        bump: (id) => { data.queue = data.queue.map((q) => (q.id === id ? { ...q, top: Date.now() } : q)); return push(); },
        start(id, f) { data.queue = data.queue.filter((q) => q.id !== id); set(f); return push(); },
    };
}
