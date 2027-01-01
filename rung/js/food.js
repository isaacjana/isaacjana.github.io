// Eating by hand size: a palm of protein, a fist of veg or fruit, a cupped hand of carbs.
// p, v and c are rough portions for a normal serving, in halves.
const meal = (id, name, when, p, v, c, tags = '') => ({ id, name, when, p, v, c, tags: tags.split(' ').filter(Boolean) });
export const MEALS = [
  meal('eggs-toast', 'Two eggs on wholemeal toast', 'breakfast', 0.5, 0, 1.5, 'veg quick'),
  meal('oats', 'Oats with milk, banana and peanut butter', 'breakfast', 0.5, 1, 2, 'veg quick'),
  meal('yogurt', 'Greek yogurt with fruit and oats', 'breakfast', 1, 1, 1, 'veg quick'),
  meal('omelette', 'Three-egg omelette with veg and toast', 'breakfast', 1, 1, 1, 'veg quick'),
  meal('nasi-lemak', 'Nasi lemak with egg and chicken', 'breakfast', 1, 0.5, 2.5, 'out'),
  meal('kolo-mee', 'Kolo mee with extra meat and greens', 'breakfast', 1, 0.5, 2.5, 'out'),
  meal('laksa', 'Sarawak laksa with prawns and chicken', 'breakfast', 1, 0.5, 2, 'out'),
  meal('roti-dhal', 'Roti canai with dhal and an egg', 'breakfast', 0.5, 0, 2, 'veg out'),
  meal('chicken-rice', 'Chicken rice, extra chicken, half rice', 'main', 1.5, 0.5, 2, 'out'),
  meal('campur', 'Nasi campur: fish, two veg, half rice', 'main', 1, 2, 2, 'out'),
  meal('soto', 'Soto ayam with rice cubes', 'main', 1, 0.5, 2, 'out'),
  meal('ytf', 'Yong tau foo in clear soup', 'main', 1, 1.5, 0.5, 'out'),
  meal('banana-leaf', 'Vegetarian banana leaf rice', 'main', 0.5, 2, 3, 'veg out'),
  meal('fish-midin', 'Grilled fish with midin and rice', 'main', 1.5, 1.5, 2, ''),
  meal('stir-chicken', 'Chicken and veg stir-fry with rice', 'main', 1.5, 2, 2, ''),
  meal('stir-tempeh', 'Tofu and tempeh stir-fry with rice', 'main', 1, 1.5, 2, 'veg'),
  meal('beef-broc', 'Beef and broccoli with rice', 'main', 1.5, 1.5, 2, ''),
  meal('salmon', 'Salmon, potatoes and greens', 'main', 1.5, 1.5, 1.5, ''),
  meal('chilli', 'Bean chilli with rice', 'main', 1, 1.5, 2, 'veg'),
  meal('lentil', 'Lentil soup with bread', 'main', 1, 1, 2, 'veg'),
  meal('tuna', 'Tuna sandwich with salad', 'main', 1, 0.5, 1.5, 'quick'),
  meal('wrap', 'Chicken and salad wrap', 'main', 1, 1, 1.5, 'quick'),
  meal('boiled', 'Two boiled eggs', 'snack', 0.5, 0, 0, 'veg quick'),
  meal('fruit', 'A piece of fruit', 'snack', 0, 1, 0.5, 'veg quick'),
  meal('shake', 'Protein shake', 'snack', 1, 0, 0, 'veg quick'),
  meal('soy', 'Glass of soy milk', 'snack', 0.5, 0, 0, 'veg quick'),
  meal('edamame', 'Bowl of edamame', 'snack', 0.5, 0.5, 0, 'veg quick'),
  meal('nuts', 'Handful of nuts and a banana', 'snack', 0, 1, 1, 'veg quick'),
];

// About 1.6 g of protein per kilo a day, at roughly 25 g a palm. Five fists is about 400 g of veg and fruit.
export function targets(profile, kg) {
  const w = kg || 70, lim = (n, a, b) => Math.max(a, Math.min(b, Math.round(n)));
  return { p: lim(w * 1.6 / 25, 3, 8), v: 5, c: lim(w * (profile.goal === 'lean' ? 2 : 2.8) / 25, 4, 11) };
}
export const sum = (meals) => meals.reduce((a, m) => ({ p: a.p + m.p, v: a.v + m.v, c: a.c + m.c }), { p: 0, v: 0, c: 0 });
