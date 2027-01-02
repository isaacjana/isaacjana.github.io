# Bao Bao

One soft, squishy friend for babies and toddlers (about 9 months to 4 years). Bao is a steamed bun;
his name also means "baby" in Mandarin (宝宝). Real-time 3D in plain HTML, CSS and JavaScript:
no build step, no server, no image, sound or model files. Works upright or sideways, on phones,
tablets and laptops, and offline once installed.

Live (once Pages is on): `https://isaacjana.github.io/bao/`

**How it differs from [Playroom](../playroom/):** Playroom is a floor of sixteen separate flat toys.
Bao Bao is one character whose day joins up. What he eats changes his colour, the colour stays until
bath time washes it off, and he looks the same when you come back tomorrow.

## The rooms
| Room | What little hands do |
| --- | --- |
| Steamer (start) | Tap the lid: two eyes peek out. Tap again: BOO! |
| Cuddle | Poke, pull his cheeks like dough, shake to tickle, hold still for a hug. Every body part reacts and is named. Throw the ball and he heads it back. A butterfly lands on him and makes him sneeze |
| Eat | Tap or drag food to his mouth. He turns that colour, and each food does something different (lemon: sour face, blueberry: blows up like a balloon). All six foods: rainbow bun |
| Bath | Rub to make foam, pop bubbles, squeak the duck, then tap the red dipper (a gayung) to rinse him white |
| Hide and seek | He jumps in a basket, giggles and peeks. Other baskets hold a duck, cat, frog or hornbill. After a few rounds the baskets swap places |
| Sing | Five buns, five notes that always sound good together. Hold to sing, drag up to stretch and go higher. Leave them alone and they sing *Mary Had a Little Lamb* or *Jasmine Flower* |
| Sleep | Pat him to sleep. Tap stars for notes. Lullaby, rain or "shhh", and the screen slowly dims |

There is no score, no wrong answer and no sad face. Bao never gets hungry or ill if he is left alone.

**Grown-ups:** hold the three dots in the top-right corner for 2 seconds.
- Volume, and the language for first words: English, 中文, Bahasa Melayu or none
- **Use your own voice:** record any word and your child hears you instead of the device
- **Let Bao listen:** he repeats your child's babble in a small voice (microphone, off by default)
- **Bedtime after** 10, 20 or 30 minutes: Bao goes to bed and the other rooms close
- Sleep sound, baby lock, Guided Access / App pinning tips, and Start fresh

Recordings and settings stay on the device. Microphone sound used for "Let Bao listen" is never saved or sent.

## Files
```
index.html            page, room buttons, grown-ups' panel
css/style.css         styles for those two
js/core.js            storage, springs, the clock (delays and tweens that stop with their room)
js/sound.js           every sound, including Bao's formant voice and the choir
js/words.js           word list in three languages, device voice, recordings, listening
js/ear-worklet.js     passes microphone samples to words.js
js/stage.js           renderer, camera fitting, lights, the colour backdrop
js/bao.js             Bao: shape, soft-body shader, painted face, moods, movement
js/props.js           food, tub, steamers, animals, moon, built from simple shapes
js/bits.js            crumbs, drops, hearts, steam, foam, bubbles
js/touch.js           poke, pull, tickle and hug
js/scenes/*.js        one file per room
js/grown.js           settings, recording, bedtime timer, baby lock
js/main.js            rooms, input, idle behaviour, the loop (loads last)
lib/three.min.js      three.js r170 (MIT, see three.LICENSE.txt), only the parts used here
```

**Adding a food:** draw it in `P.food` in `js/props.js`, add it to `KINDS` and `TASTE` in
`js/scenes/eat.js`, and add its name to `TABLE` in `js/words.js`.

**Adding a room:** make `BB.scenes.<id>` with `bg`, `frame(view)`, `enter()`, `exit()` and `update(dt)`
(plus `down/move/up/empty` for touches), then list it in `ROOMS` and `ICON` in `js/main.js`,
in `index.html` and in `sw.js`.

**Checking the night look:** in the console, `BB.hour = 21`, then switch rooms.

## Updating after you change files
Bump `VERSION` in `sw.js` (e.g. `baobao-v2`) so installed copies fetch the new files.

## Rebuilding three.js
`lib/three.min.js` is a tree-shaken bundle with the global name `THREE`. To change what it includes,
write an `entry.js` that re-exports the classes you need (`export { Mesh, ... } from 'three'`), then:
```
npm i three@0.170.0 esbuild
npx esbuild entry.js --bundle --minify --format=iife --global-name=THREE --outfile=three.min.js
```
