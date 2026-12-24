// Talks to Firestore. Same small interface as driver-local.js.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js';
import {
    initializeFirestore, persistentLocalCache, persistentMultipleTabManager, connectFirestoreEmulator,
    collection, doc, getDoc, getDocs, setDoc, deleteDoc, writeBatch, onSnapshot, query, where, limit, arrayUnion, deleteField,
} from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js';
import {
    getAuth, GoogleAuthProvider, signInWithPopup, signInWithCredential, onAuthStateChanged, signOut, connectAuthEmulator,
} from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js';
import { FIREBASE } from './config.js';

// For testing against the Firebase emulators: http://localhost:8765/weddingRvsp/studio.html?emulator
const params = new URLSearchParams(location.search);
const EMULATOR = ['localhost', '127.0.0.1'].includes(location.hostname) && params.has('emulator');

const app = initializeApp(EMULATOR ? { ...FIREBASE, projectId: 'demo-wedding' } : FIREBASE);
// The saved copy keeps the check-in list usable when the hall has no signal.
const db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
let auth;
const getA = () => {
    if (!auth) {
        auth = getAuth(app);
        if (EMULATOR) connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    }
    return auth;
};
if (EMULATOR) connectFirestoreEmulator(db, '127.0.0.1', 8080);

const ref = (path) => doc(db, path);
const col = (path, filters = [], max) => query(collection(db, path), ...filters.map((f) => where(...f)), ...(max ? [limit(max)] : []));
const row = (s) => ({ ...s.data(), id: s.id });
const clean = (data) => Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined).map(([k, v]) => [k, v === null ? deleteField() : v]));

export default {
    id: () => doc(collection(db, 'x')).id,
    union: (v) => arrayUnion(v),
    onUser: (cb) => onAuthStateChanged(getA(), (u) => cb(u && { uid: u.uid, email: u.email || '', verified: u.emailVerified, name: u.displayName || '' })),
    signIn: () => (EMULATOR
        ? signInWithCredential(getA(), GoogleAuthProvider.credential(JSON.stringify({ sub: params.get('as'), email: params.get('as'), email_verified: true })))
        : signInWithPopup(getA(), new GoogleAuthProvider())),
    signOut: () => signOut(getA()),
    get: async (path) => { const s = await getDoc(ref(path)); return s.exists() ? row(s) : null; },
    list: async (path, filters, max) => (await getDocs(col(path, filters, max))).docs.map(row),
    watch: (path, filters, cb, fail) => onSnapshot(col(path, filters), (s) => cb(s.docs.map(row)), fail),
    watchDoc: (path, cb, fail) => onSnapshot(ref(path), (s) => cb(s.exists() ? row(s) : null), fail),
    set: (path, data) => setDoc(ref(path), clean(data), { merge: true }),
    del: (path) => deleteDoc(ref(path)),
    // ops: [path, data] to write, [path, null] to delete. Firestore takes 500 writes at a time.
    batch: async (ops) => {
        for (let i = 0; i < ops.length; i += 400) {
            const b = writeBatch(db);
            ops.slice(i, i + 400).forEach(([path, data]) => (data ? b.set(ref(path), clean(data), { merge: true }) : b.delete(ref(path))));
            await b.commit();
        }
    },
};
