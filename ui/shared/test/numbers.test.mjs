import test from 'node:test';
import assert from 'node:assert/strict';
import { payableOptions, maxPayable } from '../src/app/numbers.js';

const ask = (affordable, labels = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'Other...']) =>
  ({ affordable, options: labels.map((label, i) => ({ i, label })) });

test('only the amounts the seat can pay come first, with Forge\'s Other', () => {
  const { options, hidden } = payableOptions(ask(2));
  assert.deepEqual(options.map(o => o.label), ['0', '1', '2', 'Other...']);
  assert.equal(hidden, 7);
  assert.equal(payableOptions(ask(2), true).options.length, 11, 'shown all on request');
});

test('a question without an affordable amount shows every option', () => {
  assert.equal(payableOptions(ask(undefined)).options.length, 11);
  assert.equal(payableOptions(ask(0)).options.map(o => o.label).join(','), '0,Other...');
  assert.equal(payableOptions(ask(1, ['Destroy', 'Exile'])).hidden, 0, 'only numbers are held back');
});

test('the most the seat can pay picks its option, or names a number past Forge\'s list', () => {
  const numbers = { min: 0, max: 99 };
  assert.deepEqual(maxPayable({ ...ask(4), numbers }), { n: 4, answer: [4], capped: false });
  assert.deepEqual(maxPayable({ ...ask(12), numbers }), { n: 12, answer: { number: 12 }, capped: false }, 'past 9: the number itself');
  assert.deepEqual(maxPayable({ ...ask(12), numbers: { min: 0, max: 10 } }), { n: 10, answer: { number: 10 }, capped: false }, 'within Forge\'s bounds');
  assert.equal(maxPayable({ ...ask(0), numbers: { min: 1, max: 99 } }), null, 'can\'t pay Forge\'s least');
  assert.equal(maxPayable(ask(12)), null, 'past the list without a server that takes numbers');
  assert.deepEqual(maxPayable(ask(3)), { n: 3, answer: [3], capped: false });
  assert.equal(maxPayable(ask(undefined)), null);
});

test('the most worth paying stops at what the card can use', () => {
  const numbers = { min: 0, max: 99 };
  // Chord of Calling with 10 mana and Craw Wurm (6) the biggest creature in the library.
  assert.deepEqual(maxPayable({ ...ask(10), numbers, useful: 6 }), { n: 6, answer: [6], capped: true });
  assert.equal(maxPayable({ ...ask(4), numbers, useful: 6 }).capped, false, 'less mana than the card could use');
  assert.equal(maxPayable({ ...ask(4), numbers, useful: 6 }).n, 4);
});
