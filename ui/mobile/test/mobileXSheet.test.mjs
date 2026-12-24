import test from 'node:test';
import assert from 'node:assert/strict';
import { xRange, startX, nudgeX, xChips, answerFor, costWithX, maxNote, CHIPS_MAX } from '../src/xsheet.js';

// Forge lists 0 to 3 and "Other..."; the server takes any number within Forge's bounds.
const opts = ['0', '1', '2', '3', 'Other...'].map((label, i) => ({ i, label }));
const fireball = { purpose: 'x', options: opts, numbers: { min: 0, max: 99 }, affordable: 6 };

test('the range runs from Forge\'s least X to the most worth paying', () => {
  assert.deepEqual(xRange(fireball), { lo: 0, hi: 6, most: 6, capped: false });
  assert.deepEqual(xRange({ ...fireball, useful: 4 }), { lo: 0, hi: 4, most: 4, capped: true });
  assert.equal(xRange({ options: opts }).hi, 3, 'no bounds and no affordable: Forge\'s list');
  assert.equal(startX(fireball), 6);
  assert.equal(startX({ options: opts }), 0);
});

test('− and + stay within Forge\'s bounds, past the most worth paying if asked', () => {
  assert.equal(nudgeX(fireball, 0, -1), 0);
  assert.equal(nudgeX(fireball, 6, 1), 7);
  assert.equal(nudgeX({ ...fireball, numbers: { min: 1, max: 8 } }, 8, 1), 8);
});

test('a chip for every amount the seat can pay, at most CHIPS_MAX', () => {
  assert.deepEqual(xChips(fireball), [0, 1, 2, 3, 4, 5, 6]);
  const many = xChips({ ...fireball, affordable: 40 });
  assert.equal(many.length, CHIPS_MAX);
  assert.deepEqual([many[CHIPS_MAX - 2], many[CHIPS_MAX - 1]], [CHIPS_MAX - 2, 40], 'the last chip is Max');
});

test('the answer: Forge\'s option where it lists one, else the number', () => {
  assert.deepEqual(answerFor(fireball, 2), [2]);
  assert.deepEqual(answerFor(fireball, 9), { number: 9 });
  assert.equal(answerFor({ options: opts }, 9), null);
});

test('the cost with X filled in', () => {
  assert.equal(costWithX('{X}{R}', 3), '{3}{R}');
  assert.equal(costWithX('{X}{X}{G}', 2), '{4}{G}');
  assert.equal(costWithX('{2}{X}{U}', 3), '{5}{U}');
  assert.equal(costWithX('{X}{R}', 0), '{R}');
  assert.equal(costWithX('{X}', 0), '{0}');
  assert.equal(costWithX('', 3), '');
});

test('Max in words', () => {
  assert.match(maxNote(fireball), /^Max 6: the most you can pay now/);
  assert.match(maxNote({ ...fireball, useful: 4 }), /^Max 4: the most worth paying\. You can pay 6/);
  assert.equal(maxNote({ options: opts }), '');
});
