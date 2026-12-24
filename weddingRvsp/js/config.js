// The settings most likely to change. Payment details are NOT here: fill those in
// from the studio (sign in as the admin, then Business > How customers pay you).

export const BRAND = 'Wedding RSVP';

// This Google account sees every wedding, approves payments and sets plans.
// If you change it, change it in firestore.rules too.
export const ADMIN_EMAIL = 'isaacjana.h@gmail.com';

export const FIREBASE = {
    apiKey: 'AIzaSyAOEMrxylKIxZQgsY-aHMI87KmVIqMh9AQ',
    authDomain: 'wedding-rvsp-e446c.firebaseapp.com',
    projectId: 'wedding-rvsp-e446c',
    storageBucket: 'wedding-rvsp-e446c.firebasestorage.app',
    messagingSenderId: '836260285764',
    appId: '1:836260285764:web:b1e8ca3ea64f7616e7db11',
};

export const CURRENCY = 'RM';

// One-off price per wedding. `rank` orders the plans; a couple moving up pays the difference.
export const PLANS = {
    free: {
        rank: 0, name: 'Free', price: 0, invites: 15,
        pitch: 'Design your card and try it with close family.',
        features: ['All 16 animated designs', 'Up to 15 invitations', 'Personal links and live replies', 'English, Malay and Chinese'],
    },
    card: {
        rank: 1, name: 'Invitation', price: 39, invites: Infinity,
        pitch: 'Invite everyone and know who is coming.',
        features: ['Unlimited invitations', 'One link for group chats', 'Money gift page with your QR', 'No Wedding RSVP credit on your card'],
    },
    day: {
        rank: 2, name: 'Wedding day', price: 89, invites: Infinity,
        pitch: 'Seat your guests and check them in at the door.',
        features: ['Everything in Invitation', 'QR check-in from any phone', 'Table planning', 'Photo gallery on your card'],
    },
};
