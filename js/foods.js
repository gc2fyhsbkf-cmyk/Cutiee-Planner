/*
 * Rough "standard principles" for common groceries: typical fridge/cupboard life once bought,
 * how it's usually sold, and a sensible portion to deduct. Used only as a starting guess:
 * every value can be changed, and the app learns from your edits.
 *
 * days: null means "long life / don't track expiry" (tins, pasta, loo roll…).
 * Order matters: more specific names first ("oat milk" before "milk").
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FoodGuess = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  // [match words, emoji, days, unit, packSize, packName, portion, where]
  const T = [
    ['oat milk|almond milk|soy milk|soya milk', '🥛', 7, 'ml', 1000, 'carton', 200, 'fridge'],
    ['coconut milk', '🥥', null, 'ml', 400, 'tin', 400, 'cupboard'],
    ['milk', '🥛', 7, 'ml', 568, 'pint', 200, 'fridge'],
    ['ice cream', '🍨', 60, 'ml', 900, 'tub', 100, 'freezer'],
    ['cream', '🥛', 7, 'ml', 300, 'pot', 50, 'fridge'],
    ['yoghurt|yogurt', '🥣', 10, 'g', 500, 'pot', 125, 'fridge'],
    ['peanut butter', '🥜', null, 'g', 340, 'jar', 20, 'cupboard'],
    ['butter', '🧈', 30, 'g', 250, 'block', 20, 'fridge'],
    ['mozzarella', '🧀', 5, 'g', 125, 'ball', 125, 'fridge'],
    ['cheese|cheddar|parmesan', '🧀', 21, 'g', 400, 'block', 30, 'fridge'],
    ['egg', '🥚', 21, 'pcs', 6, 'box', 1, 'fridge'],
    ['bread|loaf', '🍞', 5, 'pcs', 20, 'loaf', 2, 'cupboard'],
    ['wrap|tortilla|pitta|bagel', '🫓', 7, 'pcs', 6, 'pack', 1, 'cupboard'],
    ['chicken', '🍗', 2, 'g', 500, 'pack', 150, 'fridge'],
    ['mince|beef|steak|pork|lamb', '🥩', 2, 'g', 500, 'pack', 250, 'fridge'],
    ['sausage', '🌭', 4, 'pcs', 8, 'pack', 2, 'fridge'],
    ['bacon', '🥓', 7, 'pcs', 10, 'pack', 2, 'fridge'],
    ['ham', '🍖', 5, 'pcs', 10, 'pack', 2, 'fridge'],
    ['salmon|fish|cod|haddock|prawn|tuna steak', '🐟', 2, 'g', 240, 'pack', 120, 'fridge'],
    ['tuna', '🐟', null, 'pcs', 4, 'multipack', 1, 'cupboard'],
    ['lettuce|salad|rocket|spinach|kale', '🥬', 4, 'g', 150, 'bag', 50, 'fridge'],
    ['chopped tomato|tinned tomato|passata', '🥫', null, 'pcs', 1, 'tin', 1, 'cupboard'],
    ['tomato', '🍅', 7, 'pcs', 6, 'pack', 1, 'fridge'],
    ['cucumber', '🥒', 7, 'pcs', 1, '', 1, 'fridge'],
    ['peas|frozen veg|sweetcorn', '🫛', 180, 'g', 1000, 'bag', 80, 'freezer'],
    ['pepper', '🫑', 10, 'pcs', 3, 'pack', 1, 'fridge'],
    ['mushroom', '🍄', 5, 'g', 250, 'punnet', 80, 'fridge'],
    ['broccoli', '🥦', 7, 'pcs', 1, 'head', 1, 'fridge'],
    ['carrot', '🥕', 14, 'g', 1000, 'bag', 100, 'fridge'],
    ['potato|chips', '🥔', 21, 'g', 2000, 'bag', 250, 'cupboard'],
    ['onion', '🧅', 30, 'pcs', 3, 'bag', 1, 'cupboard'],
    ['garlic', '🧄', 60, 'pcs', 1, 'bulb', 1, 'cupboard'],
    ['banana', '🍌', 5, 'pcs', 5, 'bunch', 1, 'cupboard'],
    ['apple', '🍎', 21, 'pcs', 6, 'bag', 1, 'fridge'],
    ['strawberr|blueberr|raspberr|berries', '🍓', 4, 'g', 250, 'punnet', 80, 'fridge'],
    ['grape', '🍇', 7, 'g', 500, 'bag', 100, 'fridge'],
    ['avocado', '🥑', 4, 'pcs', 2, 'pack', 1, 'cupboard'],
    ['lemon|lime', '🍋', 21, 'pcs', 4, 'pack', 1, 'fridge'],
    ['orange|satsuma|clementine', '🍊', 14, 'pcs', 6, 'bag', 1, 'cupboard'],
    ['juice', '🧃', 7, 'ml', 1000, 'carton', 200, 'fridge'],
    ['hummus|houmous|dip', '🫙', 5, 'g', 200, 'pot', 50, 'fridge'],
    ['pesto', '🫙', 14, 'g', 190, 'jar', 30, 'fridge'],
    ['leftover', '🍱', 3, 'pcs', 1, 'tub', 1, 'fridge'],
    ['pizza', '🍕', 90, 'pcs', 1, '', 1, 'freezer'],
    ['pasta|spaghetti|penne|noodle', '🍝', null, 'g', 500, 'bag', 100, 'cupboard'],
    ['rice', '🍚', null, 'g', 1000, 'bag', 75, 'cupboard'],
    ['flour|sugar|salt', '🧂', null, 'g', 1000, 'bag', 100, 'cupboard'],
    ['cereal|granola|cornflakes|weetabix|bran flakes|crispies|hoops|muesli', '🥣', 60, 'g', 500, 'box', 40, 'cupboard'],
    ['oats|porridge', '🥣', 180, 'g', 1000, 'bag', 40, 'cupboard'],
    ['beans|soup|tin', '🥫', null, 'pcs', 1, 'tin', 1, 'cupboard'],
    ['crisps', '🥔', 60, 'pcs', 6, 'multipack', 1, 'cupboard'],
    ['chocolate', '🍫', 90, 'g', 100, 'bar', 25, 'cupboard'],
    ['biscuit|cookie', '🍪', 60, 'pcs', 16, 'pack', 2, 'cupboard'],
    ['nuts|almonds|cashew', '🥜', 60, 'g', 200, 'bag', 30, 'cupboard'],
    ['popcorn|sweets|haribo', '🍬', 90, 'pcs', 1, 'bag', 1, 'cupboard'],
    ['coffee', '☕', 90, 'g', 200, 'jar', 10, 'cupboard'],
    ['tea', '🫖', null, 'pcs', 80, 'box', 1, 'cupboard'],
    ['wine', '🍷', null, 'ml', 750, 'bottle', 175, 'cupboard'],
    ['beer|cider', '🍺', null, 'pcs', 4, 'pack', 1, 'cupboard'],
    ['water|fizzy|cola|lemonade', '🥤', null, 'ml', 2000, 'bottle', 330, 'cupboard'],
    ['toilet roll|loo roll|kitchen roll', '🧻', null, 'pcs', 9, 'pack', 1, 'cupboard'],
    ['washing up|dishwasher|detergent|laundry|soap|shampoo', '🧴', null, 'pcs', 1, 'bottle', 1, 'cupboard']
  ].map(([words, emoji, days, unit, pack, packName, portion, where]) =>
    ({ re: new RegExp('(^|\\b)(' + words + ')', 'i'), emoji, days, unit, pack, packName, portion, where }));

  const FALLBACK = { emoji: '🛒', days: null, unit: 'pcs', pack: 1, packName: '', portion: 1, where: null, known: false };

  /** Best guess for a product name. Unknown items get a neutral default with no expiry. */
  function guess(name) {
    const n = String(name || '').toLowerCase();
    const hit = T.find((t) => t.re.test(n));
    if (!hit) return Object.assign({}, FALLBACK);
    return { emoji: hit.emoji, days: hit.days, unit: hit.unit, pack: hit.pack, packName: hit.packName, portion: hit.portion, where: hit.where, known: true };
  }

  return { guess, table: T };
});
