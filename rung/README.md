# Rung

Bodyweight training that starts where you are and moves up when you do. Plain HTML, CSS and JavaScript modules, no build step. All data stays in the browser (`localStorage`, key `rung.v1`).

- `js/moves.js`: every exercise, its instructions, its animation poses and its place on a ladder. Add a move here.
- `js/figure.js`: the animated coach. Poses are joint targets; knees and elbows are solved, so hands and feet stay planted.
- `js/plan.js`: starting levels, session building, four-week blocks, how targets move after each workout, harder versions for the top of a ladder (`tiers`), rep speed (`repSecs`) and personal bests (`bests`).
- `js/player.js`: the workout screen and the check-in tests.
- `js/app.js`: the five tabs, settings and onboarding.
- `js/food.js`: meal ideas in hand portions.

Each logged workout stores the block and week it belonged to (`b`, `w`), so changing the plan never rewrites history. `upgrade` in `js/store.js` adds this to older saves.

Open `?demo` for sample data that never touches saved data. Bump `CACHE` in `sw.js` when the file list changes.
