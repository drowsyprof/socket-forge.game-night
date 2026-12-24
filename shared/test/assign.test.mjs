import test from 'node:test';
import assert from 'node:assert/strict';
import { problem, suggest, canAdd } from '../src/assign.mjs';

const blockers = lethal => lethal.map((n, i) => ({ i, label: `Blocker ${i + 1}`, lethal: n }));
const noTrample = { amount: 5, options: blockers([2, 2]), rules: { combat: true, defender: false, ordered: false, free: false } };
const trample = { amount: 5, options: [...blockers([2, 2]), { i: 2, label: 'Ada', lethal: 20 }], rules: { combat: true, defender: true, ordered: false, free: false } };

test('combat damage: all of it must be assigned', () => {
  assert.equal(problem(noTrample, [3, 2]), '');
  assert.match(problem(noTrample, [2, 2]), /1 left to assign/);
  assert.notEqual(problem(noTrample, [5]), '', 'one amount per target');
});

test('combat damage: blockers may be dealt damage in any split', () => {
  assert.equal(problem(noTrample, [1, 4]), '');
  assert.equal(problem(noTrample, [5, 0]), '');
});

test('trample: nothing reaches the player until every blocker has lethal damage', () => {
  assert.equal(problem(trample, [2, 2, 1]), '');
  assert.equal(problem(trample, [3, 2, 0]), '');
  assert.match(problem(trample, [2, 1, 2]), /lethal damage to every blocker/);
  assert.match(problem(trample, [0, 0, 5]), /lethal damage to every blocker/);
});

test('damage assignment order: each blocker needs lethal before the next', () => {
  const ordered = { ...noTrample, rules: { ...noTrample.rules, ordered: true } };
  assert.equal(problem(ordered, [2, 3]), '');
  assert.match(problem(ordered, [1, 4]), /each blocker before the next/);
});

test('a creature that divides as it chooses has no order', () => {
  const free = { ...trample, rules: { ...trample.rules, free: true } };
  assert.equal(problem(free, [0, 0, 5]), '');
});

test('the suggested split is always allowed', () => {
  for (const base of [noTrample, trample]) {
    for (let amount = 0; amount <= 30; amount++) {
      const ask = { ...base, amount };
      assert.equal(problem(ask, suggest(ask)), '', `amount ${amount}`);
    }
  }
  assert.deepEqual(suggest(trample), [2, 2, 1]);
  assert.deepEqual(suggest(noTrample), [2, 3]);
});

test('dividing an amount: limits, at least one each, and an even suggestion', () => {
  const ask = { amount: 5, options: [{ i: 0, label: 'A', max: 5 }, { i: 1, label: 'B', max: 1 }], rules: { atLeastOne: false } };
  assert.equal(problem(ask, [4, 1]), '');
  assert.match(problem(ask, [3, 2]), /B can get at most 1/);
  assert.match(problem(ask, [3, 1]), /1 left to assign/);
  assert.deepEqual(suggest(ask), [4, 1]);
  const each = { ...ask, rules: { atLeastOne: true } };
  assert.match(problem(each, [5, 0]), /at least 1/);
  assert.equal(problem(each, suggest(each)), '');
  assert.equal(canAdd(ask, [4, 0], 1), true);
  assert.equal(canAdd(ask, [3, 1], 1), false, 'B is full');
  assert.equal(canAdd(ask, [4, 1], 0), false, 'nothing left');
});

test('deathtouch makes one damage lethal, so the rest can trample over', () => {
  const ask = { amount: 5, rules: { combat: true, defender: true }, options: [{ label: 'A', lethal: 1 }, { label: 'B', lethal: 1 }, { label: 'Player', lethal: 20 }] };
  assert.equal(problem(ask, [1, 1, 3]), '');
  assert.notEqual(problem(ask, [1, 0, 4]), '');
});
