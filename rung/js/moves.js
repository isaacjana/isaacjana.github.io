// Every exercise: what it is, how to do it, how it is animated, and where it sits on its ladder.

// ---------- pose helpers ----------
const nudge = (s, dx, dy) => (s.length === 3 ? [s[0] + 4, s[1] + 4, 'a'] : [s[0] + dx, s[1] + dy]);
const P = (hx, hy, t, A, F, o = {}) => ({ h: [hx, hy], t, A, F, B: nudge(A, 4, 0), G: nudge(F, 5, 2), a: [0, 0], ...o });
// A straight line from ankle to shoulder (planks, push-ups).
const line = (ax, ay, deg, A, o = {}) => {
  const r = deg * Math.PI / 180;
  return P(ax + Math.cos(r) * 79.9, ay + Math.sin(r) * 79.9, deg, A, [ax, ay], { a: [-72, -72], n: deg + 6, ...o });
};
// A straight line from knee to shoulder.
const kneeling = (kx, deg, A, ankle, o = {}) => {
  const r = deg * Math.PI / 180;
  return P(kx + Math.cos(r) * 40, 7 + Math.sin(r) * 40, deg, A, ankle, { a: [190, 190], n: deg + 6, ...o });
};
const DOWN = [-96, -82, 'a'];
const STAND = P(0, 85, 90, DOWN, [0, 5]);
const AHEAD = [-8, 2, 'a'];
const two = (a, b, wa = 1, wb = 1, o = {}) => ({ frames: [[a, wa], [b, wb]], ...o });
// Holds breathe slightly, so the figure never looks frozen.
const hold = (p, o = {}) => ({ frames: [[p, 1], [{ ...p, h: [p.h[0], p.h[1] + 0.9], c: (p.c || 0) + 0.8 }, 1]], still: 0, ...o });
const TALL = [-112, -14, 224, 216];

// ---------- ladders ----------
export const LANES = {
  push: { name: 'Push', top: 'One-arm incline push-up', body: 'Chest, shoulders and triceps' },
  pull: { name: 'Pull', top: 'Pull-up', body: 'Back, biceps and grip' },
  squat: { name: 'Squat', top: 'Pistol squat', body: 'Thighs and glutes' },
  hinge: { name: 'Hinge', top: 'Nordic curl', body: 'Hamstrings, glutes and lower back' },
  core: { name: 'Core', top: 'L-sit', body: 'Abs and deep trunk muscles' },
  press: { name: 'Handstand', top: 'Handstand push-up', body: 'Shoulders and balance' },
};

const LIST = [
  // ---------- push ----------
  { id: 'wall-push', name: 'Wall push-up', lane: 'push', lo: 8, hi: 15, tempo: 3, avoid: [],
    cue: 'Body in one straight line.', steps: ['Stand an arm’s length from a wall, hands at chest height.', 'Bend your elbows and bring your chest to the wall.', 'Push back until your arms are straight.'], fix: 'If your hips sag, squeeze your glutes before each rep.',
    anim: two(line(-12, 5, 75, [70, 120], { a: [0, 0] }), line(-12, 6, 66, [70, 120], { a: [-10, -10] }), 1.2, 1, { props: [['wallRight', 73]] }) },
  { id: 'incline-push', name: 'Incline push-up', lane: 'push', lo: 6, hi: 12, tempo: 3, avoid: [],
    cue: 'Chest to the edge, elbows back.', steps: ['Put your hands on a kitchen counter or heavy table.', 'Walk your feet back until your body is straight.', 'Lower your chest to the edge, then push away.'], fix: 'Elbows flaring wide? Aim them back at about 45 degrees.',
    anim: two(line(-43, 12, 43.4, [60, 51]), line(-43, 12, 27, [60, 51]), 1.2, 1, { props: [['counter', 46, 50]] }) },
  { id: 'knee-push', name: 'Knee push-up', lane: 'push', lo: 6, hi: 15, tempo: 3, avoid: ['knee'],
    cue: 'Straight from knees to head.', steps: ['Kneel on something soft, hands under your shoulders.', 'Lean forward so hips, back and head line up.', 'Lower until your chest nearly touches, then press up.'], fix: 'Don’t fold at the hips. They travel down with your chest.',
    anim: two(kneeling(-25, 32, [50, 3], [-64, 14]), kneeling(-25, 11, [52, 3], [-64, 14]), 1.2, 1) },
  { id: 'push-up', name: 'Push-up', lane: 'push', lo: 5, hi: 15, tempo: 3, avoid: [],
    cue: 'Brace, lower slowly, press.', steps: ['Hands under your shoulders, legs straight behind you.', 'Lower in two seconds until your chest is a fist from the floor.', 'Press the floor away and finish with straight arms.'], fix: 'Half reps add up to half the strength. If depth goes, tap Easier.',
    anim: two(line(-75, 13, 18.2, [48, 3]), line(-75, 13, 4.5, [48, 3]), 1.2, 1) },
  { id: 'close-push', name: 'Close push-up', lane: 'push', lo: 5, hi: 12, tempo: 3.2, avoid: [],
    cue: 'Elbows brush your ribs.', steps: ['Set your hands together under your chest, thumbs almost touching.', 'Lower with your elbows sliding past your ribs.', 'Press up without letting your hips drop.'], fix: 'Sore wrists? Turn your hands out slightly.',
    anim: two(line(-75, 13, 18.4, [40, 3]), line(-75, 13, 5, [41, 3]), 1.2, 1) },
  { id: 'decline-push', name: 'Decline push-up', lane: 'push', lo: 5, hi: 12, tempo: 3.2, avoid: ['shoulder'],
    cue: 'Feet high, belly tight.', steps: ['Put your toes on a sturdy chair pushed against a wall.', 'Hands on the floor under your shoulders.', 'Lower your chest towards the floor, then press up.'], fix: 'A sagging lower back means the chair is too high for now.',
    anim: two(line(-72, 55, -1, [54, 3]), line(-72, 55, -13.5, [54, 3]), 1.2, 1, { props: [['chair', -98, 42, -1]] }) },
  { id: 'lean-push', name: 'Lean push-up', lane: 'push', lo: 4, hi: 10, tempo: 3.4, avoid: ['shoulder', 'wrist'],
    cue: 'Shoulders stay ahead of your hands.', steps: ['Set your hands beside your ribs, fingers turned out.', 'Lean forward until your shoulders pass your wrists.', 'Keep that lean while you lower and press.'], fix: 'If the lean disappears as you push, shorten the set.',
    anim: two(line(-66, 14, 17.5, [36, 3]), line(-62, 14, 5, [38, 3]), 1.2, 1) },
  { id: 'one-arm-incline', name: 'One-arm incline push-up', lane: 'push', lo: 3, hi: 8, tempo: 3.6, side: 'each', avoid: ['shoulder', 'wrist'],
    cue: 'Feet wide, hips square.', steps: ['One hand on a counter, feet wide, other hand behind you.', 'Lower under control without twisting.', 'Press back up in one piece.'], fix: 'Twisting? Move to a higher surface.',
    anim: two(line(-43, 12, 43.4, [60, 51], { B: [-178, -130, 'a'] }), line(-43, 12, 28, [60, 51], { B: [-192, -144, 'a'] }), 1.2, 1, { props: [['counter', 46, 50]] }) },

  // ---------- pull, without a bar ----------
  { id: 'prone-pull', name: 'Floor pull-down', lane: 'pull', kit: 'none', lo: 8, hi: 15, tempo: 3, avoid: [],
    cue: 'Squeeze your shoulder blades.', steps: ['Lie face down with your arms stretched ahead of you.', 'Lift your chest and hands just off the floor.', 'Pull your elbows to your ribs, then reach out again.'], fix: 'Look at the floor, not forward, to keep your neck long.',
    anim: two(P(-12, 10, 7, [90, 19], [-91, 8], { a: [188, 188], n: 8, e: [1, 1] }), P(-12, 10, 12, [52, 22], [-91, 8], { a: [188, 188], n: 12, e: [1, 1] }), 1, 1.2) },
  { id: 'door-row', name: 'Doorway row', lane: 'pull', kit: 'none', lo: 8, hi: 15, tempo: 3, avoid: [],
    cue: 'Lead with your elbows.', steps: ['Hold both sides of a door frame and put your feet close to it.', 'Lean back until your arms are straight.', 'Pull your chest to the frame, then lower slowly.'], fix: 'Too easy? Walk your feet further through the doorway.',
    anim: two(P(2, 79, 111, [42, 116], [30, 5]), P(23, 84, 96, [42, 118], [30, 5]), 1, 1.2, { props: [['post', 38]] }) },
  { id: 'table-row-bent', name: 'Table row, knees bent', lane: 'pull', kit: 'table', lo: 6, hi: 12, tempo: 3, avoid: [],
    cue: 'Chest to the table edge.', steps: ['Lie under a heavy table that cannot tip, and hold its edge.', 'Keep your knees bent and hips lifted.', 'Pull your chest up to the table, then lower slowly.'], fix: 'Test the table with a gentle pull first. Skip it if anything moves.',
    anim: two(P(13, 24, 180, [-35, 72], [50, 5], { n: 178 }), P(10, 44, 171, [-35, 72], [50, 5], { n: 168 }), 1, 1.2, { props: [['table', -104, 78, 72]] }) },
  { id: 'table-row', name: 'Table row, legs straight', lane: 'pull', kit: 'table', lo: 5, hi: 12, tempo: 3, avoid: [],
    cue: 'One straight line, heels down.', steps: ['Lie under a heavy table that cannot tip, and hold its edge.', 'Straighten your legs and lift your hips so only your heels touch.', 'Pull your chest to the edge and pause for a beat.'], fix: 'Hips dropping? Go back to bent knees for your last few reps.',
    anim: two(P(12.6, 19, 172.8, [-35, 72], [92, 9], { a: [80, 80] }), P(16.7, 36, 160.4, [-35, 72], [92, 9], { a: [72, 72] }), 1, 1.2, { props: [['table', -104, 78, 72]] }) },
  { id: 'raised-row', name: 'Table row, feet raised', lane: 'pull', kit: 'table', lo: 5, hi: 12, tempo: 3.2, avoid: ['back'],
    cue: 'Stay level, pull hard.', steps: ['Set up under a heavy table with your heels on a chair.', 'Lift your hips until your body is level.', 'Pull your chest to the edge and lower in two seconds.'], fix: 'Your chest arrives first, never your chin.',
    anim: two(P(12.8, 34, 190, [-35, 72], [91, 48], { a: [84, 84] }), P(12, 50, 178, [-35, 72], [91, 48], { a: [84, 84] }), 1, 1.2, { props: [['table', -104, 78, 72], ['chair', 76, 42, 0]] }) },

  // ---------- pull, with a bar ----------
  { id: 'dead-hang', name: 'Dead hang', lane: 'pull', kit: 'bar', type: 'hold', lo: 15, hi: 45, avoid: ['shoulder'],
    cue: 'Long arms, easy breathing.', steps: ['Hold the bar a little wider than your shoulders.', 'Lift your feet and let your body hang.', 'Keep a light squeeze between your shoulder blades.'], fix: 'Grip gives out first for everyone. Rest your feet and go again.',
    anim: hold(P(-2, 76, 90, [0, 176], [-30, 12], { a: [-110, -110] }), { box: TALL, props: [['bar']] }) },
  { id: 'scap-pull', name: 'Shoulder-blade pull', lane: 'pull', kit: 'bar', lo: 6, hi: 12, tempo: 2.8, avoid: ['shoulder'],
    cue: 'Arms straight, shoulders down.', steps: ['Hang from the bar with straight arms.', 'Pull your shoulders down away from your ears.', 'Your body rises a few centimetres. Lower slowly.'], fix: 'If your elbows bend, make the movement smaller.',
    anim: two(P(-2, 75, 90, [0, 176], [-30, 12], { a: [-110, -110] }), P(-6, 83, 94, [0, 176], [-32, 19], { a: [-110, -110], n: 100 }), 1, 1, { box: TALL, props: [['bar']] }) },
  { id: 'negative-pull', name: 'Slow lowering pull-up', lane: 'pull', kit: 'bar', lo: 3, hi: 6, tempo: 6, avoid: ['shoulder'],
    cue: 'Fight gravity all the way down.', steps: ['Step or jump up so your chin is over the bar.', 'Lower yourself as slowly as you can, about four seconds.', 'Step back up and repeat.'], fix: 'If you drop quickly past halfway, rest longer between reps.',
    anim: two(P(-15, 114, 92, [0, 176], [-44, 52], { a: [-110, -110] }), P(-2, 76, 90, [0, 176], [-30, 12], { a: [-110, -110] }), 4, 1.2, { box: TALL, props: [['bar']], still: 0.1 }) },
  { id: 'chin-up', name: 'Chin-up', lane: 'pull', kit: 'bar', lo: 3, hi: 8, tempo: 3.6, avoid: ['shoulder'],
    cue: 'Elbows to your ribs.', steps: ['Hold the bar with your palms facing you.', 'Pull until your chin clears the bar.', 'Lower all the way to straight arms.'], fix: 'Swinging? Cross your ankles and squeeze your legs together.',
    anim: two(P(-2, 76, 90, [0, 176], [-30, 12], { a: [-110, -110] }), P(-15, 114, 92, [0, 176], [-44, 52], { a: [-110, -110] }), 1, 1.3, { box: TALL, props: [['bar']] }) },
  { id: 'pull-up', name: 'Pull-up', lane: 'pull', kit: 'bar', lo: 3, hi: 10, tempo: 3.6, avoid: ['shoulder'],
    cue: 'Chest up to the bar.', steps: ['Hold the bar with your palms facing away.', 'Pull your elbows down until your chin clears the bar.', 'Lower under control to straight arms.'], fix: 'Start every rep from a full hang so each one counts.',
    anim: two(P(-4, 76, 88, [0, 176], [-22, 2], { a: [-95, -95] }), P(-17, 114, 90, [0, 176], [-36, 40], { a: [-95, -95] }), 1, 1.3, { box: TALL, props: [['bar']] }) },
  { id: 'l-pull-up', name: 'L-sit pull-up', lane: 'pull', kit: 'bar', lo: 2, hi: 6, tempo: 3.8, avoid: ['shoulder', 'back'],
    cue: 'Legs level, pull high.', steps: ['Hang and raise your legs straight in front of you.', 'Keep them level while you pull up.', 'Lower slowly, legs still up.'], fix: 'Bend your knees if your legs start to drop.',
    anim: two(P(-2, 76, 90, [0, 176], [76, 80], { a: [70, 70] }), P(-17, 114, 94, [0, 176], [62, 118], { a: [70, 70] }), 1, 1.3, { box: TALL, props: [['bar']] }) },

  // ---------- squat ----------
  { id: 'chair-squat', name: 'Chair squat', lane: 'squat', lo: 8, hi: 15, tempo: 3.2, avoid: [],
    cue: 'Tap the seat, stand tall.', steps: ['Stand in front of a chair, feet hip-width apart.', 'Sit back until you lightly touch the seat.', 'Drive through your whole foot to stand.'], fix: 'Don’t drop onto the seat. Hover, touch, go.',
    anim: two(P(0, 85, 90, DOWN, [3, 5]), P(-25, 50, 62, AHEAD, [3, 5], { n: 74 }), 1.1, 1, { props: [['chair', -58, 42, -1]] }) },
  { id: 'squat', name: 'Squat', lane: 'squat', lo: 10, hi: 20, tempo: 3, avoid: ['knee'],
    cue: 'Hips back, chest proud.', steps: ['Feet shoulder-width apart, toes slightly out.', 'Sit down between your hips until your thighs are level.', 'Stand up and squeeze at the top.'], fix: 'Heels lifting? Widen your feet a little.',
    anim: two(P(0, 85, 90, DOWN, [3, 5]), P(-24, 39, 58, AHEAD, [3, 5], { n: 72 }), 1.1, 1) },
  { id: 'split-squat', name: 'Split squat', lane: 'squat', lo: 6, hi: 12, tempo: 3, side: 'each', avoid: ['knee'],
    cue: 'Straight down, straight up.', steps: ['Take a long step forward and stay there.', 'Lower until your back knee is just above the floor.', 'Push through your front foot to rise.'], fix: 'Wobbly? Hold a wall with one finger.',
    anim: two(P(-4, 78, 90, DOWN, [28, 5], { G: [-40, 14], a: [0, -66] }), P(-5, 42, 88, DOWN, [28, 5], { G: [-44, 14], a: [0, -66] }), 1.1, 1) },
  { id: 'reverse-lunge', name: 'Reverse lunge', lane: 'squat', lo: 6, hi: 12, tempo: 5, side: 'alt', avoid: ['knee'],
    cue: 'Step back softly.', steps: ['Stand tall, then step one foot straight back.', 'Lower until both knees are bent at right angles.', 'Push off your front foot to stand. Swap legs.'], fix: 'Most of your weight stays on the front leg.',
    anim: { frames: [[P(8, 85, 90, DOWN, [10, 5]), 1], [P(-14, 44, 86, DOWN, [10, 5], { G: [-54, 14], a: [0, -66] }), 1], [P(8, 85, 90, DOWN, [10, 5]), 1], [P(-14, 44, 86, DOWN, [-54, 14], { G: [12, 7], a: [-66, 0] }), 1]], still: 0.25 } },
  { id: 'bulgarian', name: 'Bulgarian split squat', lane: 'squat', lo: 6, hi: 12, tempo: 3.4, side: 'each', avoid: ['knee'],
    cue: 'Front leg does the work.', steps: ['Rest the top of your back foot on a chair.', 'Hop your front foot forward and find your balance.', 'Lower slowly, then push through your front heel.'], fix: 'If your front knee feels pinched, step further forward.',
    anim: two(P(2, 78, 88, DOWN, [28, 5], { G: [-48, 50], a: [0, 192] }), P(-6, 47, 80, DOWN, [28, 5], { G: [-48, 50], a: [0, 192], n: 86 }), 1.1, 1, { props: [['chair', -82, 42, -1]] }) },
  { id: 'box-pistol', name: 'One-leg chair squat', lane: 'squat', lo: 4, hi: 10, tempo: 3.6, side: 'each', avoid: ['knee'],
    cue: 'Reach forward, sit slowly.', steps: ['Stand on one leg in front of a chair.', 'Reach forward and sit back slowly until you touch the seat.', 'Stand up on the same leg.'], fix: 'Falling the last bit? Put a cushion on the seat.',
    anim: two(P(0, 85, 90, [-40, -20, 'a'], [3, 5], { G: [26, 14], a: [0, 20] }), P(-25, 50, 60, AHEAD, [3, 5], { G: [44, 32], a: [0, 50], n: 72 }), 1.1, 1, { props: [['chair', -58, 42, -1]] }) },
  { id: 'pistol', name: 'Pistol squat', lane: 'squat', lo: 3, hi: 8, tempo: 3.8, side: 'each', avoid: ['knee'],
    cue: 'Slow down, strong up.', steps: ['Stand on one leg, other leg straight ahead.', 'Sink all the way down with your heel planted.', 'Drive up without letting the free leg touch.'], fix: 'Heel lifting? Hold a small weight in front for balance.',
    anim: two(P(0, 85, 90, [-40, -20, 'a'], [3, 5], { G: [30, 16], a: [0, 30] }), P(-20, 29, 54, AHEAD, [3, 5], { G: [58, 28], a: [0, 62], n: 72 }), 1.1, 1) },

  // ---------- hinge ----------
  { id: 'bridge', name: 'Glute bridge', lane: 'hinge', lo: 10, hi: 20, tempo: 3, avoid: [],
    cue: 'Squeeze at the top.', steps: ['Lie on your back, knees bent, feet flat.', 'Push through your heels and lift your hips.', 'Pause for a second, then lower.'], fix: 'Feel it in your lower back? Lift a little less and squeeze more.',
    anim: two(P(-2, 10, 180, [2, 4], [36, 5], { n: 180 }), P(-8, 36, 213, [2, 4], [36, 5], { n: 180 }), 1, 1.1, { still: 0.5 }) },
  { id: 'bridge-march', name: 'Marching bridge', lane: 'hinge', lo: 6, hi: 12, tempo: 4, side: 'alt', avoid: [],
    cue: 'Hips stay level.', steps: ['Lift into a glute bridge and stay up.', 'Raise one knee over your hip.', 'Put it down and raise the other, hips steady.'], fix: 'Rest your hips down between reps if they start to dip.',
    anim: { frames: [[P(-8, 36, 213, [2, 4], [36, 5], { n: 180 }), 1], [P(-8, 36, 213, [2, 4], [36, 5], { n: 180, G: [30, 76] }), 1], [P(-8, 36, 213, [2, 4], [36, 5], { n: 180 }), 1], [P(-8, 36, 213, [2, 4], [30, 76], { n: 180, G: [41, 7] }), 1]], still: 0.25 } },
  { id: 'one-leg-bridge', name: 'One-leg bridge', lane: 'hinge', lo: 6, hi: 12, tempo: 3, side: 'each', avoid: [],
    cue: 'Drive through your heel.', steps: ['Lie on your back with one foot flat and the other leg up.', 'Push your hips up until your body is straight.', 'Lower slowly without resting on the floor.'], fix: 'Cramping hamstring? Bring your heel closer.',
    anim: two(P(-2, 11, 180, [2, 4], [36, 5], { n: 180, G: [46, 74], a: [0, 128] }), P(-8, 36, 213, [2, 4], [36, 5], { n: 180, G: [52, 87], a: [0, 120] }), 1, 1.1) },
  { id: 'one-leg-rdl', name: 'One-leg deadlift', lane: 'hinge', lo: 6, hi: 12, tempo: 3.6, side: 'each', avoid: ['back'],
    cue: 'Long spine, slow hinge.', steps: ['Stand on one leg with a soft knee.', 'Tip forward while the other leg floats back.', 'Stop when your body is level, then stand tall.'], fix: 'Keep both hip bones pointing at the floor.',
    anim: two(P(0, 84, 90, DOWN, [2, 5], { G: [-96, -92, 'a'], a: [0, -8] }), P(-8, 82, 12, [-90, -90, 'a'], [2, 5], { G: [-184, -180, 'a'], a: [0, -94], n: 14 }), 1.1, 1) },
  { id: 'sliding-curl', name: 'Sliding leg curl', lane: 'hinge', lo: 5, hi: 12, tempo: 3.4, avoid: [],
    cue: 'Hips high as you slide.', steps: ['Lie on your back with your heels on a towel or in socks.', 'Lift into a bridge and slide your heels away.', 'Pull them back in without dropping your hips.'], fix: 'Only slide out as far as you can pull back.',
    anim: two(P(-8, 36, 213, [2, 4], [32, 6], { n: 180, a: [40, 40] }), P(-2, 19, 192, [2, 4], [75, 6], { n: 180, a: [70, 70] }), 1, 1.2) },
  { id: 'nordic', name: 'Nordic curl, slow lower', lane: 'hinge', lo: 3, hi: 6, tempo: 5, avoid: ['knee', 'back'],
    cue: 'Lower as slowly as you can.', steps: ['Kneel on a cushion with your heels hooked under a heavy sofa.', 'Keep knees to head straight and lean forward slowly.', 'Catch yourself with your hands and push back up.'], fix: 'Start with a small lean. It grows quickly.',
    anim: two(P(-20, 47, 88, [-30, 40, 'a'], [-60, 9], { a: [190, 190] }), P(13, 29, 34, [-50, 10, 'a'], [-60, 9], { a: [190, 190], n: 44 }), 3.6, 1.2, { props: [['couch', -62]], still: 0.5 }) },

  // ---------- core ----------
  { id: 'dead-bug', name: 'Dead bug', lane: 'core', lo: 6, hi: 12, tempo: 5, side: 'alt', avoid: [],
    cue: 'Lower back glued to the floor.', steps: ['Lie on your back, arms up, knees over your hips.', 'Stretch one arm back and the opposite leg out.', 'Come back to the middle and swap.'], fix: 'If your back arches, don’t reach the leg as far.',
    anim: { frames: [[P(3, 10, 180, [-45, 62], [43, 50], { n: 180, a: [85, 85] }), 1], [P(3, 10, 180, [-94, 20], [43, 50], { n: 180, B: [-41, 62], G: [81, 18], a: [85, 85] }), 1], [P(3, 10, 180, [-45, 62], [43, 50], { n: 180, a: [85, 85] }), 1], [P(3, 10, 180, [-45, 62], [81, 18], { n: 180, B: [-94, 22], G: [48, 52], a: [85, 85] }), 1]], still: 0.25 } },
  { id: 'plank', name: 'Forearm plank', lane: 'core', type: 'hold', lo: 20, hi: 60, avoid: [],
    cue: 'Ribs down, glutes tight.', steps: ['Elbows under your shoulders, legs straight.', 'Tuck your hips so your back is flat.', 'Push the floor away and breathe.'], fix: 'Lower back aching? Your hips have dropped. Lift them a little.',
    anim: hold(line(-75, 13, 8.1, [77, 4])) },
  { id: 'hollow', name: 'Hollow hold', lane: 'core', type: 'hold', lo: 15, hi: 45, avoid: ['back'],
    cue: 'Press your back into the floor.', steps: ['Lie on your back and press your lower back down.', 'Lift your shoulders and legs off the floor.', 'Reach your arms past your ears and hold.'], fix: 'Too much? Bend your knees or reach your arms forward.',
    anim: hold(P(0, 11, 164, [158, 154, 'a'], [12, 12, 'a'], { n: 152, c: -2, a: [30, 30] })) },
  { id: 'leg-raise', name: 'Lying leg raise', lane: 'core', lo: 6, hi: 15, tempo: 3.4, avoid: ['back'],
    cue: 'Slow on the way down.', steps: ['Lie flat with your hands by your hips.', 'Raise straight legs until they point up.', 'Lower slowly and stop just above the floor.'], fix: 'Bend your knees slightly if your back lifts.',
    anim: two(P(0, 10, 180, [2, 4], [4, 4, 'a'], { n: 180, a: [70, 70] }), P(0, 11, 180, [2, 4], [86, 88, 'a'], { n: 180, a: [150, 150] }), 1, 1.2) },
  { id: 'v-up', name: 'V-up', lane: 'core', lo: 5, hi: 12, tempo: 3, avoid: ['back'],
    cue: 'Hands and feet meet.', steps: ['Lie long with your arms overhead.', 'Lift your legs and chest at the same time.', 'Touch your toes, then lower with control.'], fix: 'Alternate legs if you lose the rhythm.',
    anim: two(P(0, 10, 178, [176, 178, 'a'], [3, 3, 'a'], { a: [60, 60], n: 178 }), P(0, 11, 124, [32, 24, 'a'], [52, 52, 'a'], { a: [110, 110], n: 116 }), 1, 1.1) },
  { id: 'tuck-sit', name: 'Tucked L-sit', lane: 'core', type: 'hold', lo: 8, hi: 25, avoid: ['wrist', 'shoulder'],
    cue: 'Push down, lift your hips.', steps: ['Sit between two stacks of books or low sturdy stools.', 'Press down until your hips leave the floor.', 'Tuck your knees in and hold.'], fix: 'Keep your toes down lightly until the press feels strong.',
    anim: hold(P(0, 27, 86, [6, 23], [34, 22], { a: [-20, -20] }), { props: [['blocks', -1, 20]] }) },
  { id: 'l-sit', name: 'L-sit', lane: 'core', type: 'hold', lo: 6, hi: 20, avoid: ['wrist', 'shoulder', 'back'],
    cue: 'Legs long, shoulders down.', steps: ['Press up between two sturdy supports.', 'Straighten your legs in front of you.', 'Point your toes and hold.'], fix: 'Straighten one leg at a time until both are there.',
    anim: hold(P(0, 27, 84, [6, 23], [79, 32], { a: [30, 30] }), { props: [['blocks', -1, 20]] }) },

  // ---------- press ----------
  { id: 'wall-slide', name: 'Wall slide', lane: 'press', lo: 8, hi: 15, tempo: 3.2, avoid: [],
    cue: 'Ribs down as you reach.', steps: ['Face a wall with your forearms resting on it.', 'Slide your arms up as high as you can.', 'Slide back down, pulling your shoulder blades in.'], fix: 'Keep your lower back still. Only your arms travel.',
    anim: two(P(0, 85, 90, [29, 140], [2, 5]), P(0, 85, 90, [27, 179], [2, 5]), 1, 1, { box: TALL, props: [['wallRight', 32]] }) },
  { id: 'pike-hold', name: 'Pike hold', lane: 'press', type: 'hold', lo: 20, hi: 45, avoid: ['wrist', 'shoulder'],
    cue: 'Hips high, push the floor away.', steps: ['From a push-up position, walk your feet in.', 'Lift your hips into an upside-down V.', 'Push your chest towards your thighs.'], fix: 'Tight hamstrings? Bend your knees and keep your hips high.',
    anim: hold(P(-10, 79, -42, [53, 3], [-52, 12], { n: -58, a: [-52, -52] })) },
  { id: 'pike-push', name: 'Pike push-up', lane: 'press', lo: 5, hi: 12, tempo: 3.2, avoid: ['wrist', 'shoulder'],
    cue: 'Head forward of your hands.', steps: ['Start in an upside-down V with your hips high.', 'Bend your elbows and lower your head in front of your hands.', 'Press back up to the V.'], fix: 'Your head and hands should make a triangle on the floor.',
    anim: two(P(-10, 79, -42, [53, 3], [-52, 12], { n: -58, a: [-52, -52] }), P(12, 59, -46, [53, 3], [-52, 14], { n: -40, a: [-62, -62] }), 1.1, 1) },
  { id: 'raised-pike', name: 'Raised pike push-up', lane: 'press', lo: 4, hi: 10, tempo: 3.4, avoid: ['wrist', 'shoulder'],
    cue: 'Stack hips over shoulders.', steps: ['Put your toes on a sturdy chair and walk your hands in.', 'Lift your hips straight above your shoulders.', 'Lower your head towards the floor, then press.'], fix: 'Push the chair against a wall so it cannot slide.',
    anim: two(P(10, 101, -74, [38, 4], [-50, 52], { n: -84, a: [-52, -52] }), P(22, 76, -75, [38, 4], [-50, 52], { n: -62, a: [-52, -52] }), 1.1, 1, { props: [['chair', -82, 42, -1]] }) },
  { id: 'wall-handstand', name: 'Wall handstand', lane: 'press', type: 'hold', lo: 15, hi: 45, avoid: ['wrist', 'shoulder', 'back'],
    cue: 'Tall through your shoulders.', steps: ['Start in a push-up with your feet touching a wall.', 'Walk your feet up and your hands in.', 'Stop when you feel steady, push tall and breathe.'], fix: 'Come down while you still have strength to walk out.',
    anim: hold(P(24, 102, -79, [34, 3], [9, 180], { n: -96, a: [104, 104], k: [1, 1] }), { box: TALL, props: [['wallLeft', -2]] }) },
  { id: 'handstand-push', name: 'Handstand push-up', lane: 'press', lo: 2, hi: 6, tempo: 4.4, avoid: ['wrist', 'shoulder', 'back'],
    cue: 'Slow down, strong up.', steps: ['Walk up into a wall handstand over a cushion.', 'Lower your head slowly to the cushion.', 'Press up, or walk down and reset after each slow lower.'], fix: 'Count only the reps you lower under control.',
    anim: two(P(24, 102, -79, [34, 3], [9, 180], { n: -96, a: [104, 104] }), P(20, 76, -76, [34, 3], [9, 154], { n: -72, a: [104, 104] }), 1.4, 1, { box: TALL, props: [['wallLeft', -2]] }) },

  // ---------- extras ----------
  { id: 'side-plank', name: 'Side plank', group: 'extra', type: 'hold', side: 'each', lo: 15, hi: 40, avoid: ['shoulder'],
    cue: 'Hips high, long line.', steps: ['Lie on your side with your elbow under your shoulder.', 'Lift your hips until you are straight from head to feet.', 'Reach your top arm to the ceiling.'], fix: 'Put your lower knee down to make it easier.',
    anim: hold(line(-72, 9, 10, [88, 92, 'a'], { B: [77, 4], a: [84, 84], n: 12 })) },
  { id: 'calf-raise', name: 'Calf raise', group: 'extra', lo: 12, hi: 25, tempo: 2.4, avoid: [],
    cue: 'All the way up, slowly down.', steps: ['Stand tall with a hand on a wall for balance.', 'Rise onto the balls of your feet.', 'Pause, then lower slowly.'], fix: 'Push through your big toe so your ankles stay straight.',
    anim: two(P(0, 85, 90, [44, 112], [0, 5]), P(3, 95, 90, [44, 120], [1, 15], { a: [-48, -48] }), 1, 1, { props: [['wallRight', 48]] }) },
  { id: 'bird-dog', name: 'Bird dog', group: 'extra', lo: 6, hi: 12, tempo: 5, side: 'alt', avoid: [],
    cue: 'Reach long, stay level.', steps: ['Start on your hands and knees.', 'Stretch one arm forward and the opposite leg back.', 'Return with control and swap.'], fix: 'Imagine a cup of tea on your lower back.',
    anim: { frames: [[P(-22, 47, 8, [27, 3], [-60, 8], { a: [190, 190], n: 4 }), 1], [P(-22, 47, 8, [79, 60], [-60, 8], { B: [31, 3], G: [-101, 50], a: [190, 200], n: 8 }), 1], [P(-22, 47, 8, [27, 3], [-60, 8], { a: [190, 190], n: 4 }), 1], [P(-22, 47, 8, [27, 3], [-101, 48], { B: [79, 60], G: [-55, 10], a: [200, 190], n: 8 }), 1]], still: 0.25 } },
  { id: 'superman', name: 'Superman lift', group: 'extra', lo: 8, hi: 15, tempo: 3.2, avoid: ['back'],
    cue: 'Lift long, not high.', steps: ['Lie face down with your arms stretched ahead.', 'Lift your arms, chest and legs together.', 'Hold for a beat and lower.'], fix: 'Keep your eyes on the floor to protect your neck.',
    anim: two(P(-12, 10, 5, [88, 10], [-91, 8], { a: [188, 188], n: 4, e: [1, 1] }), P(-12, 10, 16, [84, 42], [-90, 26], { a: [178, 178], n: 18, c: -3, e: [1, 1] }), 1, 1) },

  // ---------- conditioning ----------
  { id: 'march', name: 'Fast march', group: 'cardio', type: 'hold', quiet: true, pace: 1.1, avoid: [],
    cue: 'Knees up, arms pumping.', steps: ['March on the spot with tall posture.', 'Bring each knee to hip height.', 'Swing your arms to set the pace.'], fix: 'Land softly and stay upright.',
    anim: { frames: [[P(0, 85, 88, [-130, -40, 'a'], [0, 5], { B: [-60, 30, 'a'], G: [22, 46], a: [0, -20] }), 1], [P(0, 85, 88, [-60, 30, 'a'], [22, 46], { B: [-130, -40, 'a'], G: [3, 5], a: [-20, 0] }), 1]], still: 0 } },
  { id: 'step-jack', name: 'Step jack', group: 'cardio', type: 'hold', quiet: true, pace: 2, avoid: [],
    cue: 'Big arms, quiet feet.', steps: ['Step one foot out as your arms go overhead.', 'Step back in as they come down.', 'Swap sides and keep a steady beat.'], fix: 'Stay on the balls of your feet for more effort.',
    anim: { box: TALL, still: 0.25, frames: [
      [{ v: 1, h: [0, 85], t: 90, A: [-72, -78, 'a'], B: [-108, -102, 'a'], F: [7, 5], G: [-7, 5], a: [0, 0] }, 1],
      [{ v: 1, h: [8, 83], t: 90, A: [58, 84, 'a'], B: [122, 96, 'a'], F: [38, 5], G: [-7, 5], a: [0, 0] }, 1],
      [{ v: 1, h: [0, 85], t: 90, A: [-72, -78, 'a'], B: [-108, -102, 'a'], F: [7, 5], G: [-7, 5], a: [0, 0] }, 1],
      [{ v: 1, h: [-8, 83], t: 90, A: [58, 84, 'a'], B: [122, 96, 'a'], F: [7, 5], G: [-38, 5], a: [0, 0] }, 1]] } },
  { id: 'shadow-box', name: 'Shadow boxing', group: 'cardio', type: 'hold', quiet: true, pace: 1.3, avoid: [],
    cue: 'Snap the punches back.', steps: ['Stand with one foot forward, fists by your chin.', 'Punch straight ahead, one arm at a time.', 'Turn your hips with every punch.'], fix: 'Keep your knees soft and breathe out on each punch.',
    anim: { still: 0.02, frames: [[P(-4, 82, 84, [66, 128], [22, 5], { B: [20, 136], G: [-28, 10], a: [0, -40] }), 1], [P(-2, 82, 86, [22, 136], [22, 5], { B: [68, 128], G: [-28, 10], a: [0, -40] }), 1]] } },
  { id: 'slow-climber', name: 'Slow mountain climber', group: 'cardio', type: 'hold', quiet: true, pace: 2.2, avoid: ['wrist'],
    cue: 'Knee to chest, hips low.', steps: ['Start at the top of a push-up.', 'Bring one knee towards your chest.', 'Step it back and swap, no hopping.'], fix: 'Shoulders stay over your hands.',
    anim: { still: 0, frames: [[line(-75, 13, 18.2, [48, 3], { F: [-14, 15], a: [-60, -72] }), 1], [line(-75, 13, 18.2, [48, 3], { F: [-75, 13], G: [-10, 17], a: [-72, -60] }), 1]] } },
  { id: 'climber', name: 'Mountain climber', group: 'cardio', type: 'hold', pace: 0.9, avoid: ['wrist', 'jump'],
    cue: 'Quick feet, steady hips.', steps: ['Start at the top of a push-up.', 'Drive your knees in one after the other.', 'Go as fast as you can with level hips.'], fix: 'Hips bouncing? Slow down by half.',
    anim: { still: 0, frames: [[line(-75, 13, 18.2, [48, 3], { F: [-14, 15], a: [-60, -72] }), 1], [line(-75, 13, 18.2, [48, 3], { F: [-75, 13], G: [-10, 17], a: [-72, -60] }), 1]] } },
  { id: 'jumping-jack', name: 'Jumping jack', group: 'cardio', type: 'hold', pace: 1, avoid: ['jump', 'knee'],
    cue: 'Light and quick.', steps: ['Jump your feet wide as your arms go overhead.', 'Jump back in as they come down.', 'Keep the rhythm steady.'], fix: 'Land on the balls of your feet with soft knees.',
    anim: { box: TALL, still: 0.5, frames: [
      [{ v: 1, h: [0, 85], t: 90, A: [-72, -78, 'a'], B: [-108, -102, 'a'], F: [7, 5], G: [-7, 5], a: [0, 0] }, 1],
      [{ v: 1, h: [0, 81], t: 90, A: [58, 84, 'a'], B: [122, 96, 'a'], F: [34, 5], G: [-34, 5], a: [0, 0] }, 1]] } },
  { id: 'high-knees', name: 'High knees', group: 'cardio', type: 'hold', pace: 0.7, avoid: ['jump', 'knee'],
    cue: 'Run tall on the spot.', steps: ['Run on the spot, knees to hip height.', 'Pump your arms.', 'Stay on the balls of your feet.'], fix: 'Lean slightly forward, not back.',
    anim: { still: 0, frames: [[P(0, 90, 86, [-130, -40, 'a'], [0, 12], { B: [-60, 30, 'a'], G: [24, 54], a: [-40, -30] }), 1], [P(0, 90, 86, [-60, 30, 'a'], [24, 54], { B: [-130, -40, 'a'], G: [3, 12], a: [-30, -40] }), 1]] } },
  { id: 'squat-jump', name: 'Squat jump', group: 'cardio', type: 'hold', pace: 2, avoid: ['jump', 'knee'],
    cue: 'Land like a cat.', steps: ['Sit into a squat.', 'Jump as high as you can.', 'Land softly and sink straight into the next one.'], fix: 'If your landings get loud, switch to plain squats.',
    anim: { box: TALL, still: 0.72, frames: [[P(-22, 44, 58, [-130, -120, 'a'], [3, 5], { n: 70 }), 1], [P(2, 86, 90, [70, 84, 'a'], [3, 6]), 0.4], [P(3, 106, 90, [80, 86, 'a'], [2, 26], { a: [-60, -60] }), 0.5], [P(2, 84, 88, [10, 20, 'a'], [3, 5]), 0.7]] } },
  { id: 'burpee', name: 'Burpee', group: 'cardio', type: 'hold', pace: 4, avoid: ['jump', 'knee', 'wrist'],
    cue: 'Smooth, not frantic.', steps: ['Squat and put your hands on the floor.', 'Step or jump back to a push-up position.', 'Come back in, stand and jump.'], fix: 'Step back one foot at a time to save your breath.',
    anim: { box: TALL, still: 0.32, frames: [[P(0, 85, 90, DOWN, [0, 5]), 1], [P(-22, 36, 34, [38, 3], [0, 8], { a: [-30, -30], n: 40 }), 0.8], [line(-75, 13, 18.2, [48, 3]), 0.9], [P(-22, 36, 34, [38, 3], [0, 8], { a: [-30, -30], n: 40 }), 0.9], [P(3, 104, 90, [80, 86, 'a'], [2, 24], { a: [-60, -60] }), 0.7]] } },
  { id: 'walkout', name: 'Walkout', group: 'cardio', type: 'hold', quiet: true, pace: 5, avoid: ['wrist'],
    cue: 'Walk out, walk back.', steps: ['Bend down and put your hands on the floor.', 'Walk them out to a push-up position.', 'Walk back in and stand up tall.'], fix: 'Bend your knees as much as you like on the way down.',
    anim: { still: 0.3, frames: [[P(-60, 85, 90, DOWN, [-58, 5]), 1], [P(-64, 78, -52, [-20, 4], [-58, 6], { n: -70, a: [0, 0] }), 1.1], [line(-75, 13, 18.2, [48, 3]), 1.1], [P(-64, 78, -52, [-20, 4], [-58, 6], { n: -70, a: [0, 0] }), 1]] } },

  // ---------- warm-up ----------
  { id: 'arm-circle', name: 'Arm circles', group: 'warm', type: 'hold', pace: 2.4, avoid: [],
    cue: 'Big slow circles.', steps: ['Stand tall.', 'Circle both arms backwards.', 'Make each circle a little bigger.'], fix: 'Keep your ribs down.',
    anim: { box: TALL, still: 0.42, frames: [[P(0, 85, 90, [-90, -90, 'a'], [0, 5]), 1], [P(0, 85, 90, [30, 30, 'a'], [0, 5]), 1], [P(0, 85, 90, [150, 150, 'a'], [0, 5]), 1], [P(0, 85, 90, [269.9, 269.9, 'a'], [0, 5]), 0.001]] } },
  { id: 'cat-cow', name: 'Cat and cow', group: 'warm', type: 'hold', pace: 4, avoid: ['wrist'],
    cue: 'Round up, then arch.', steps: ['Start on your hands and knees.', 'Breathe out and round your back up.', 'Breathe in and let your belly sink.'], fix: 'Move one bone at a time.',
    anim: two(P(-22, 47, 7, [27, 3], [-60, 8], { a: [190, 190], n: -46, c: 9 }), P(-22, 47, 7, [27, 3], [-60, 8], { a: [190, 190], n: 40, c: -6 }), 1, 1, { still: 0 }) },
  { id: 'squat-reach', name: 'Squat and reach', group: 'warm', type: 'hold', pace: 3.6, avoid: [],
    cue: 'Sit, stand, reach.', steps: ['Sit into an easy squat.', 'Stand up and reach for the ceiling.', 'Go a little lower each time.'], fix: 'Only go as low as feels comfortable.',
    anim: two(P(-20, 50, 60, [-70, -60, 'a'], [3, 5], { n: 72 }), P(0, 85, 90, [84, 88, 'a'], [3, 5]), 1, 1, { box: TALL, still: 0.02 }) },
  { id: 'leg-swing', name: 'Leg swings', group: 'warm', type: 'hold', side: 'each', pace: 2, avoid: [],
    cue: 'Loose and easy.', steps: ['Hold a wall for balance.', 'Swing one leg forwards and back.', 'Swap legs halfway.'], fix: 'Stay tall. Only the leg moves.',
    anim: two(P(0, 85, 92, [44, 112], [-52, -56, 'a'], { G: [0, 5], a: [20, 0] }), P(0, 85, 88, [44, 112], [-122, -136, 'a'], { G: [0, 5], a: [-40, 0] }), 1, 1, { props: [['wallRight', 48]], still: 0 }) },

  // ---------- stretches ----------
  { id: 'child-pose', name: 'Child’s pose', group: 'cool', type: 'hold', avoid: ['knee'],
    cue: 'Sink back and breathe.', steps: ['Kneel and sit back on your heels.', 'Stretch your arms out in front.', 'Let your forehead rest.'], fix: 'Put a cushion under your hips if your knees complain.',
    anim: hold(P(-34, 24, -8, [64, 3], [-44, 7], { a: [190, 190], n: -16, c: 4, e: [1, 1] })) },
  { id: 'cobra', name: 'Cobra stretch', group: 'cool', type: 'hold', avoid: ['back', 'wrist'],
    cue: 'Hips heavy, chest open.', steps: ['Lie face down with your hands under your shoulders.', 'Press your chest up, hips on the floor.', 'Look forward and breathe.'], fix: 'Keep your elbows bent if your back feels tight.',
    anim: hold(P(-16, 11, 46, [26, 3], [-95, 8], { a: [188, 188], n: 70, c: -6 })) },
  { id: 'forward-fold', name: 'Forward fold', group: 'cool', type: 'hold', avoid: ['back'],
    cue: 'Soft knees, heavy head.', steps: ['Stand with soft knees.', 'Fold forward and let your head hang.', 'Hold your elbows or touch the floor.'], fix: 'Bend your knees until your back relaxes.',
    anim: hold(P(-10, 82, -62, [20, 6], [0, 5], { n: -88, c: 3 })) },
  { id: 'hip-stretch', name: 'Half-kneeling hip stretch', group: 'cool', type: 'hold', side: 'each', avoid: ['knee'],
    cue: 'Tuck your hips, ease forward.', steps: ['Kneel on one knee, other foot in front.', 'Tuck your hips under and shift forward.', 'Swap sides halfway.'], fix: 'You should feel it at the front of your hip, not your back.',
    anim: hold(P(-4, 44, 92, [26, 52], [36, 5], { G: [-60, 9], a: [0, 190] })) },
  { id: 'figure-four', name: 'Knee hug', group: 'cool', type: 'hold', avoid: [],
    cue: 'Pull in gently and breathe.', steps: ['Lie on your back.', 'Hug both knees to your chest.', 'Rock gently from side to side.'], fix: 'Let your shoulders rest on the floor.',
    anim: hold(P(0, 13, 184, [-8, 46], [4, 36], { n: 180, a: [60, 60] })) },
  { id: 'breathing', name: 'Slow breathing', group: 'cool', type: 'hold', avoid: [],
    cue: 'In for four, out for six.', steps: ['Lie down with your knees bent.', 'Breathe in through your nose for four.', 'Breathe out slowly for six.'], fix: 'Let your belly rise, not your shoulders.',
    anim: hold(P(-2, 10, 180, [-14, 20], [36, 5], { n: 180 })) },
];

export const MOVES = Object.fromEntries(LIST.map((m) => [m.id, { type: 'reps', avoid: [], tempo: 3, ...m }]));
export const byGroup = (g) => LIST.filter((m) => m.group === g).map((m) => MOVES[m.id]);

// The ladder a person climbs depends on what they have to pull on.
export function ladder(lane, kit = []) {
  const all = LIST.filter((m) => m.lane === lane).map((m) => MOVES[m.id]);
  if (lane !== 'pull') return all;
  if (kit.includes('bar')) return all.filter((m) => m.kit === 'bar');
  return all.filter((m) => m.kit === 'none' || (m.kit === 'table' && kit.includes('table')));
}
