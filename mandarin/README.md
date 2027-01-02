# MandarinFlow

Chinese from the first hello to HSK 2: read it, write it, hear it, say it. Plain HTML, CSS and JavaScript modules, no build step and nothing loaded from other sites. Progress lives in the browser only (`localStorage`, key `mandarin.v2`).

- `js/course-text.js`: the whole course as plain text. Change or add lessons here; the format is at the top of the file.
- `js/course.js`: turns that text into units, lessons, words, sentences and readings.
- `js/plan.js`: builds lessons, reviews, tests and practice rounds, picks believable wrong answers, and accepts other correct word orders.
- `js/steps.js`: each kind of question. `js/session.js` plays them in order and shows the results.
- `js/writer.js`: the writing pad. [Hanzi Writer](https://hanziwriter.org) checks every stroke for shape, order and direction.
- `js/srs.js`: when each word comes back (FSRS-6, default weights, whole days). A word that slips is always asked again the next day.
- `js/pitch.js`: finds the pitch of a voice and compares its shape with the four tones. `js/sounds.js` has the sound guide and the speaking screen.
- `js/speech.js`: the phone's own Chinese voice. Cantonese voices are left out on purpose. With no Chinese voice, listening questions switch off and tones are hummed.
- `js/store.js`: saved progress, streak, backups, and bringing over progress from the first version of the app (`mandarin_flow_progress`, which is read once and never changed).
- `js/app.js`: the five tabs, settings and the welcome screen.

## After changing the course

Run `node tools/check.mjs`. It finds words used before they are taught, pinyin that doesn't match, missing strokes, and characters the font doesn't have. If it asks for `tools/build.py`, that file explains how to rebuild the strokes and the font.

Bump `CACHE` in `sw.js` when the file list changes.

## Credits

Strokes: Make Me a Hanzi and hanzi-writer-data (Arphic Public License, `data/ARPHICPL.TXT`). Hanzi Writer (MIT). Fonts: LXGW WenKai GB and Lexend (both OFL, in `fonts/`).
