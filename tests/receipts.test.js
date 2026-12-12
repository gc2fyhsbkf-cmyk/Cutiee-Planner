const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../js/receipt-parse.js');

// Text as the free OCR actually read our test Aldi photo (note "5006" for "500G").
const ALDI = `ALDI
Aldi Stores Ltd
FLKD CORN PIECES 5006        1.15 A
COWBELLE SS MILK 4PT         1.45 A
BANANAS LOOSE               1.78 A
2 x 0.89
CHKN BRST FLLTS 650G         3.99 A
WHT MED BRD 866G            0.75 A
CARRIER BAG                 0.10 B
HARVEST MORN WHT BISKS       1.69 A
TOTAL                        11.50
VISA                         11.50
12/12/26 14:32 ST 451`;

test('reads shop, date, total and items from an Aldi receipt', () => {
  const r = P.parseReceipt(ALDI);
  assert.equal(r.store, 'Aldi');
  assert.equal(r.date, '2026-12-12');
  assert.equal(r.total, 11.5);
  assert.deepEqual(r.items.map((i) => i.name), ['Cornflakes', 'Milk', 'Bananas', 'Chicken breasts', 'Bread', 'Carrier Bag', 'Weetabix']);
  assert.equal(r.items[2].qty, 2);
  assert.equal(r.items.find((i) => /bag/i.test(i.raw)).skip, true);
});

test('Clubcard discounts come off the line above; repeated lines merge', () => {
  const r = P.parseReceipt(`TESCO\nTESCO SEMI SKIMMED MILK 4PT £1.65\nClubcard Price -£0.30\nHEINZ BAKED BEANS 415G £1.40\nHEINZ BAKED BEANS 415G £1.40\nSUB-TOTAL £4.45\nTOTAL £4.15`);
  assert.equal(r.items[0].price, 1.35);
  assert.equal(r.items[1].qty, 2);
  assert.equal(r.items[1].price, 2.8);
  assert.equal(r.total, 4.15);
});

test('Aldi own-brand dupe and Tesco name land on the same item', () => {
  const items = [{ id: 'cf', name: 'Cornflakes' }, { id: 'mk', name: 'Milk' }];
  assert.equal(P.matchItem('FLKD CORN PIECES 500G', items, {}).item.id, 'cf');
  assert.equal(P.matchItem('TESCO CORN FLAKES 500G', items, {}).item.id, 'cf');
  assert.equal(P.matchItem('COWBELLE SS MILK 4PT', items, {}).item.id, 'mk');
});

test('learned aliases win', () => {
  const items = [{ id: 'x', name: 'Oat drink' }];
  const aliases = { [P.normalise('OATLY BARISTA 1L')]: 'x' };
  const m = P.matchItem('OATLY BARISTA 1L', items, aliases);
  assert.equal(m.item.id, 'x');
  assert.equal(m.via, 'remembered');
});

test('meal kit email: provider, delivery day and recipes', () => {
  const k = P.parseMealKit('Your Gousto box is on its way!\nArriving Thursday 17 December 2026\nChicken Katsu Curry With Sticky Rice - 2 portions\nSpeedy Beef Ragu Rigatoni\nOrder total £35.99\nManage your subscription');
  assert.equal(k.provider, 'Gousto');
  assert.equal(k.delivery, '2026-12-17');
  assert.deepEqual(k.recipes, ['Chicken Katsu Curry With Sticky Rice', 'Speedy Beef Ragu Rigatoni']);
});
