# Rung

Bodyweight training that starts where you are and moves up when you do. Plain HTML, CSS and JavaScript modules, no build step. Data lives in the browser (`localStorage`, key `rung.v1`) and, only if someone signs in, in their own account too.

- `js/moves.js`: every exercise, its instructions, its animation poses and its place on a ladder. Add a move here.
- `js/figure.js`: the animated coach. Poses are joint targets; knees and elbows are solved, so hands and feet stay planted.
- `js/plan.js`: starting levels, session building, four-week blocks, how targets move after each workout, harder versions for the top of a ladder (`tiers`), rep speed (`repSecs`) and personal bests (`bests`).
- `js/player.js`: the workout screen and the check-in tests.
- `js/app.js`: the five tabs, settings and onboarding.
- `js/food.js`: meal ideas in hand portions.
- `js/sync.js`: optional backup and sync. `js/merge.js` combines two devices' changes, and `js/cloud.js` is the only file that talks to Firebase.

## Backup and sync

Rung shares the `penny-wise-bfdaa` Firebase project with PennyWise and Life, and keeps everything under `users/<uid>/rung/`. The rule in `esoesReview/firestore.rules` that gives people their own `users/<uid>` folder covers it, so there is nothing to set up. The documents are `state`, one `log-YYYY-MM` for each month, and `copy-0` to `copy-6`, a whole copy for each weekday.

Each sync compares this device, the account and the last copy they shared, so changes and deletions on either side are kept. If the shape of the data changes, raise `FORMAT` in `js/sync.js` so older versions stop instead of overwriting it.

Each logged workout stores the block and week it belonged to (`b`, `w`), so changing the plan never rewrites history. `upgrade` in `js/store.js` adds this to older saves.

Open `?demo` for sample data that never touches saved data. Bump `CACHE` in `sw.js` when the file list changes.
