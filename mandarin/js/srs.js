// When to show a word again. This is FSRS-6, the open scheduler Anki uses, with its published default weights.
// s is stability (days until the chance of remembering falls to 90%), d is difficulty from 1 to 10.
const W = [0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722, 0.1666, 0.796, 1.4835, 0.0614, 0.2629, 1.6483, 0.6014, 1.8729, 0.5425, 0.0912, 0.0658, 0.1542];
const DAY = 864e5, FACTOR = 0.9 ** (-1 / W[20]) - 1;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const AGAIN = 1, HARD = 2, GOOD = 3, EASY = 4;

const midnight = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
// Whole calendar days, so summer time changes never shift a review.
export const daysBetween = (a, b) => Math.round((midnight(b) - midnight(a)) / DAY);
export const addDays = (t, n) => { const d = new Date(midnight(t)); d.setDate(d.getDate() + n); return d.getTime(); };

export const recall = (card, now = Date.now()) => (1 + FACTOR * Math.max(0, daysBetween(card.last, now)) / card.s) ** -W[20];
const firstD = (g) => W[4] - Math.exp(W[5] * (g - 1)) + 1;

export function review(card, g, now = Date.now()) {
  let s, d;
  if (!card || !card.s) { s = W[g - 1]; d = clamp(firstD(g), 1, 10); } else {
    const r = recall(card, now);
    if (daysBetween(card.last, now) === 0) {
      let grow = Math.exp(W[17] * (g - 3 + W[18])) * card.s ** -W[19];
      if (g >= HARD) grow = Math.max(1, grow);
      s = card.s * grow;
    } else if (g === AGAIN) {
      s = Math.min(W[11] * card.d ** -W[12] * ((card.s + 1) ** W[13] - 1) * Math.exp(W[14] * (1 - r)), card.s / Math.exp(W[17] * W[18]));
    } else {
      s = card.s * (1 + Math.exp(W[8]) * (11 - card.d) * card.s ** -W[9] * (Math.exp(W[10] * (1 - r)) - 1) * (g === HARD ? W[15] : 1) * (g === EASY ? W[16] : 1));
    }
    const moved = card.d - W[6] * (g - 3) * (10 - card.d) / 9;
    d = clamp(W[7] * firstD(EASY) + (1 - W[7]) * moved, 1, 10);
  }
  s = clamp(s, 0.1, 3650);
  // A word that slipped is always asked again the next day, however well it was known.
  return { ...card, s, d, last: now, due: addDays(now, g === AGAIN ? 1 : clamp(Math.round(s), 1, 365)), reps: (card?.reps || 0) + 1, lapses: (card?.lapses || 0) + (card?.s && g === AGAIN ? 1 : 0) };
}

export const isDue = (card, now = Date.now()) => card.due <= now;
// For the word list: how settled a word is
export const level = (card) => (!card ? 'new' : card.s < 7 ? 'learning' : card.s < 30 ? 'known' : 'strong');
