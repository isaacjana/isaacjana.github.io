// The only file that talks to Google: sign-in and a private folder of documents for each person.
// It shares a Firebase project with other apps here, whose rules let people read and write only under users/<their id>/.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js';
import { getFirestore, doc, getDoc, setDoc, runTransaction } from 'https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore-lite.js';

// A named app keeps this sign-in separate, so signing out here never signs anyone out of the other apps.
const app = initializeApp({
  apiKey: 'AIzaSyBjemuEa89QZI68Ttv5iW9DjQMhLwU9Kmk',
  authDomain: 'penny-wise-bfdaa.firebaseapp.com',
  projectId: 'penny-wise-bfdaa',
  storageBucket: 'penny-wise-bfdaa.firebasestorage.app',
  messagingSenderId: '438298356973',
  appId: '1:438298356973:web:198dc164a067952a4cb0e4',
}, 'rung');
const auth = getAuth(app), db = getFirestore(app);
const provider = new GoogleAuthProvider();
provider.setCustomParameters({ prompt: 'select_account' });

const first = new Promise((ok) => { const off = onAuthStateChanged(auth, () => { off(); ok(); }); });
export const user = async () => { await first; return auth.currentUser; };
// Pop-up only: the redirect flow needs cross-site storage, which Safari blocks for an app hosted here.
export const signIn = async () => (await signInWithPopup(auth, provider)).user;
export const leave = () => signOut(auth);

const ref = (uid, name) => doc(db, 'users', uid, 'rung', name);
const data = (s) => (s.exists() ? s.data() : null);
export const read = async (uid, name) => data(await getDoc(ref(uid, name)));
export const write = (uid, name, value) => setDoc(ref(uid, name), value);
export const transact = (uid, job) => runTransaction(db, (tx) => job({
  get: async (name) => data(await tx.get(ref(uid, name))),
  set: (name, value) => tx.set(ref(uid, name), value),
  del: (name) => tx.delete(ref(uid, name)),
}));
