# Playroom

A calm, wordless "digital playroom" of open-ended toys for ages 2–7.
Plain HTML, CSS and vanilla JavaScript: no frameworks, no build step, no server.
Open `index.html` and it works. Sound, saving and every toy also work from `file://`;
installing and offline mode need it served over https (e.g. GitHub Pages).

Live (once Pages is on): `https://isaacjana.github.io/playroom/`

## The toys
| Toy | What little hands do |
| --- | --- |
| Wobbly Blocks | Tap empty space for a new block, drag blocks to stack, watch them topple and pull faces |
| Doodle Pad | Finger paint with chunky brushes, rainbow, stamps, eraser, a magic mirror (butterfly) and undo. Frame = save to gallery; fresh page keeps the old one in the gallery |
| Fish Tank | Tap the water to feed the fish, tap a fish for a loop, open the treasure chest, tickle the crab and seaweed |
| Sound Blobs | Drag blobs onto the 8-step loop. Higher = higher note (pentatonic), color = voice. Drag off to remove |
| Bubbles | Tap or sweep to pop. Some hold a surprise, rainbow ones burst into baby bubbles |
| Animal Friends | Tap one of twelve faces to hear it. The paw swaps between two pages |
| Garden | Tap soil to plant, slide the cloud to rain, tap the sun, tap flowers to hear them, pull one up to pick it |
| Tiny Town | Drag sideways to explore. Tap doors, windows, cars, people, the dog, duck, clouds, flowers, swing, chimney, sun/moon |
| Monster Maker | Tap a part (or a side button) to swap it. Note = dance, dice = surprise, frame = save to gallery |
| Busy Board | Switches + lights, knobs, sliders, push buttons, spinner, peekaboo door, sliding beads |
| Spin Wheel | Tap or fling the wheel; the animal it lands on says hello |
| Marble Run | Drag ramps, bells and springs out of the tray, tap to drop marbles, tap a ramp to turn it |
| Soup Kitchen | Tap or drag food into the pot, stir, then tap the bowl to feed a hungry friend |
| Twinkle | Touch or swipe for stars and soft notes; the moon hums a lullaby |
| Shape Puzzle | Match shapes to holes. Starts with three, grows to six. A wrong hole only wobbles |
| Piano | Eight keys (slide across them), four drums, four instruments and three songs to follow with the star |

**Grown-ups:** press and hold the faint dots in the top-right corner of the playroom floor for 3 seconds.
There you can:
- mute sound or set the volume
- set a **play timer** (10-45 min): the light dims for the last minute, then a sleepy moon covers the toys until you hold the corner dots again
- choose **which toys** are on the floor (the floor re-arranges itself)
- turn the Baby lock on/off (on by default: traps Back, re-enters full screen, ignores the keyboard, warns before closing)
- view / download / delete saved pictures, or clear everything the child made (your settings stay)
- read tips on Guided Access (iOS) and App Pinning (Android)

## Files
```
index.html             playroom home + grown-up area
css/style.css          all styles; palette as CSS variables in :root
js/core.js             shared helpers: storage, utilities, touch effects, picture gallery (loads first)
js/audio.js            Web Audio synth (soft tones, no audio files)
js/physics.js          tiny 2D rigid-body engine used by Blocks and Marble Run
js/toys/*.js           one file per toy: PR.toys.<name> = { init(container), destroy(), save() }
js/app.js              the toy list, floor layout, navigation, grown-up area, timer, PWA (loads last)
assets/art.js          inline SVG art: wobbly shapes, diverse characters, tiles
assets/icon*.svg/png   app icons
manifest.json, sw.js   installable PWA, works offline
```
**Adding a toy:** write `js/toys/<name>.js`, draw its tile in `PR.art.tiles`, add a line to `TOYS` in
`js/app.js`, and list the script in `index.html` and `sw.js`. The floor makes room by itself.

Toys register on a global (`window.PR.toys`) instead of using ES `export`, because browsers
block ES modules on `file://`. That is what lets you simply double-click `index.html`.

## Renaming
Change "Playroom" in `index.html` (`<title>`, `apple-mobile-web-app-title`) and in
`manifest.json` (`name`, `short_name`).

## Updating after you change files
Bump `VERSION` in `sw.js` (e.g. `playroom-v6`) so installed copies fetch the new files.
