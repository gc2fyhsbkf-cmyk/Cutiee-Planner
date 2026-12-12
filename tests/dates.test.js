const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('../js/dates.js');

const daysAgo = (n, from = new Date()) => { const d = new Date(from); d.setDate(d.getDate() - n); return d; };

test('weekly job done 8 days ago is 1 day overdue', () => {
  const due = D.addInterval(daysAgo(8), 1, 'weeks');
  assert.equal(D.status(due).label, '1 day overdue');
  assert.equal(D.status(due).state, 'overdue');
});

test('marking done today pushes next due a full cycle away', () => {
  const due = D.addInterval(new Date(), 1, 'weeks');
  assert.equal(D.status(due).label, 'Due in 7 days');
});

test('due today / tomorrow labels', () => {
  assert.equal(D.status(new Date()).label, 'Due today');
  assert.equal(D.status(D.addInterval(new Date(), 1, 'days')).label, 'Due tomorrow');
});

test('months clamp to end of shorter months', () => {
  const d = D.addInterval(new Date(2026, 0, 31, 12), 1, 'months');
  assert.equal(d.getMonth(), 1);
  assert.equal(d.getDate(), 28);
});

test('frequency labels', () => {
  assert.equal(D.freqLabel({ value: 1, unit: 'days' }), 'Every day');
  assert.equal(D.freqLabel({ value: 1, unit: 'weeks' }), 'Every week');
  assert.equal(D.freqLabel({ value: 2, unit: 'weeks' }), 'Every fortnight');
  assert.equal(D.freqLabel({ value: 3, unit: 'months' }), 'Every 3 months');
});

test('date input round trip', () => {
  const d = new Date(2026, 11, 12, 15, 30);
  assert.equal(D.toInput(d), '2026-12-12');
  assert.equal(D.toInput(D.fromInput('2026-12-12')), '2026-12-12');
  assert.equal(D.fromInput('nonsense'), null);
});

test('ago wording', () => {
  assert.equal(D.ago(new Date()), 'today');
  assert.equal(D.ago(daysAgo(1)), 'yesterday');
  assert.equal(D.ago(daysAgo(3)), '3 days ago');
});
