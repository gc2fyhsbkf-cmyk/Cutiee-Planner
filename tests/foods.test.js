const test = require('node:test');
const assert = require('node:assert/strict');
const F = require('../js/foods.js');

test('milk comes as a pint, used 200 ml at a time, keeps ~7 days', () => {
  const g = F.guess('Semi-skimmed milk');
  assert.equal(g.unit, 'ml'); assert.equal(g.pack, 568); assert.equal(g.portion, 200); assert.equal(g.days, 7);
});
test('specific names win over generic ones', () => {
  assert.equal(F.guess('Oat milk').pack, 1000);
  assert.equal(F.guess('Ice cream').where, 'freezer');
  assert.equal(F.guess('Peanut butter').days, null);
  assert.equal(F.guess('Chopped tomatoes').unit, 'pcs');
});
test('no false matches inside other words', () => {
  assert.notEqual(F.guess('Steak').emoji, '🫖'); // "tea" inside "steak"
  assert.equal(F.guess('Shampoo').emoji, '🧴');
});
test('unknown items are not punished: no expiry, plain count', () => {
  const g = F.guess('Kimchi');
  assert.equal(g.known, false); assert.equal(g.days, null); assert.equal(g.unit, 'pcs');
});
