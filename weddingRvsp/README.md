# Wedding RSVP

Digital wedding cards with a guest list, live replies and check-in. Static files, plus Firebase for sign-in and data.

| Page | Who it's for |
| --- | --- |
| `index.html` | Home page with designs and prices. Old `?e=` invitation links go on to the card. |
| `invite.html?e=<link>&g=<guest>` | The card a guest opens. Without `g` it is the group link. |
| `studio.html` | Couples: card, guests, the day. Admin: also Business. `?demo` needs no account. |

## Before you sell

1. **Publish the rules.** Firebase console > project `wedding-rvsp-e446c` > Firestore > Rules. Save a copy of what is there, paste in `firestore.rules`, publish. New accounts can't create weddings until this is done.
2. **Check sign-in.** Authentication > Sign-in method: Google is on. Authentication > Settings > Authorized domains: your site's domain is listed.
3. **Sign in to the studio as the admin** (`ADMIN_EMAIL` in `js/config.js`). This also brings weddings from the first version up to date.
4. **Business > How customers pay you.** Add your DuitNow or bank details, QR and WhatsApp number.

## Taking payments

A customer picks a plan, pays you and enters their reference. It appears under Business > Payments to check. Look for the money in your account, then approve; their plan turns on at once. The rules let only the admin change a plan.

Payment links (Stripe, Billplz, ToyyibPay) can be added on the same page. Orders paid that way still need your approval, because confirming them automatically needs a server.

Prices, plan names and the free limit are in `js/config.js`. The free limit of 15 invitations is checked in the browser only. The group link, gift QR image, gallery and changing plans are also enforced by the rules.

## Adding a card design

Add an entry to `THEMES` and `ART` in `js/themes.js`, a colour line and cover styles in `css/cards.css`, and a sample couple in `js/sample.js`. `kind` decides which filter it appears under.

## Animations

- `css/motion.css` holds every card animation. It only moves covers with the class `play`, and does nothing for people whose phone is set to reduce motion.
- Drawings are marked with small classes so they can move: `bl` opens like a flower, `gr` grows, `dr` is drawn as a line, `sw` sways, `tw` twinkles. Use the `part()` helper in `js/themes.js`.
- `js/fx.js` has the drifting petals and sparks (one line per design in `FX`), the opening envelope, and the burst when a guest says yes.
- Couples can turn the envelope off under Card, Design. It is saved as `envelope: false` on the wedding.

## Running it locally

From the repository root: `python -m http.server 8765`, then open `http://localhost:8765/weddingRvsp/`. To test without touching real data, run the Firebase Auth (9099) and Firestore (8080) emulators for project `demo-wedding` and open `studio.html?emulator&as=someone@example.com`.
