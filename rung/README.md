# Rung

Bodyweight training that starts where you are and moves up when you do. Plain HTML, CSS and JavaScript modules, no build step. All data stays in the browser (`localStorage`, key `rung.v1`).

- `js/moves.js`: every exercise, its instructions, its animation poses and its place on a ladder. Add a move here.
- `js/figure.js`: the animated coach. Poses are joint targets; knees and elbows are solved, so hands and feet stay planted.
- `js/plan.js`: starting levels, session building, four-week blocks and how targets move after each workout.
- `js/player.js`: the workout screen and the check-in tests.
- `js/app.js`: the five tabs, settings and onboarding.
- `js/food.js`: meal ideas in hand portions.

Open `?demo` for sample data that never touches saved data. Bump `CACHE` in `sw.js` when the file list changes.
