import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js';
import { getAuth } from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js';
import { getFirestore } from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js';

export * from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js';
export * from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js';

const app = initializeApp({
    apiKey: 'AIzaSyCk6mub0hDCzJ5iDmV-61v3WLSHMC51JP4',
    authDomain: 'munch-24119.firebaseapp.com',
    projectId: 'munch-24119',
    storageBucket: 'munch-24119.firebasestorage.app',
    messagingSenderId: '834099093086',
    appId: '1:834099093086:web:2f618d05d479f49e17decf',
});
export const auth = getAuth(app);
export const db = getFirestore(app);
