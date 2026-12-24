import { test } from 'node:test';
import assert from 'node:assert/strict';
import { poolOrbs, poolTotal, poolLabel, PAY_INPUTS } from '../src/game/manaPool.js';

test('an empty or missing pool has no orbs', () => {
  assert.deepEqual(poolOrbs({}), []);
  assert.deepEqual(poolOrbs(undefined), []);
  assert.deepEqual(poolOrbs({ R: 0 }), []);
  assert.equal(poolLabel({}), '');
  assert.equal(poolTotal(null), 0);
});

test('one orb per point of mana, in WUBRG order then colourless', () => {
  assert.deepEqual(poolOrbs({ C: 1, R: 2, W: 1 }), [
    { key: 'W0', color: 'W', count: 1, paying: false },
    { key: 'R0', color: 'R', count: 1, paying: false },
    { key: 'R1', color: 'R', count: 1, paying: false },
    { key: 'C0', color: 'C', count: 1, paying: false },
  ]);
});

test('a colour with many points is one orb with a count', () => {
  assert.deepEqual(poolOrbs({ B: 4, G: 1 }), [
    { key: 'B0', color: 'B', count: 4, paying: false },
    { key: 'G0', color: 'G', count: 1, paying: false },
  ]);
});

test('a big pool groups every colour, keeping the first orb of each', () => {
  const orbs = poolOrbs({ W: 2, U: 2, B: 3 });
  assert.deepEqual(orbs.map(o => [o.key, o.count]), [['W0', 2], ['U0', 2], ['B0', 3]]);
});

test('the first orb of a colour keeps its key as the amount grows', () => {
  const before = poolOrbs({ B: 1 }).map(o => o.key);
  const after = poolOrbs({ B: 3 }).map(o => o.key);
  assert.deepEqual(before, ['B0']);
  assert.deepEqual(after, ['B0', 'B1', 'B2']);
  assert.deepEqual(poolOrbs({ B: 5 }).map(o => o.key), ['B0']);
});

test('letters the server adds later are kept, after the known ones', () => {
  assert.deepEqual(poolOrbs({ S: 1, G: 1 }).map(o => o.color), ['G', 'S']);
});

test('the pool in words', () => {
  assert.equal(poolLabel({ R: 1, B: 2 }), 'Floating mana: 2 black, 1 red');
  assert.equal(poolTotal({ R: 1, B: 2, C: 3 }), 6);
  assert.equal(poolLabel({ R: 1 }, { B: 1 }), 'Floating mana: 1 red; paying with 1 black');
  assert.equal(poolLabel({}, { G: 2 }), 'Floating mana: none; paying with 2 green');
});

test('mana put towards a cost stays as the same orbs, marked paying', () => {
  // Pool BB, then one B paid: the pool says B 1, paying says B 1.
  const before = poolOrbs({ B: 2 });
  const during = poolOrbs({ B: 1 }, { paying: { B: 1 } });
  assert.deepEqual(during.map(o => o.key), before.map(o => o.key));
  assert.deepEqual(during.map(o => o.paying), [true, false]);
  // Cancelled: back in the pool, the same orbs, none paying. Spent: the paying one goes.
  assert.deepEqual(poolOrbs({ B: 2 }, { paying: {} }).map(o => [o.key, o.paying]), [['B0', false], ['B1', false]]);
  assert.deepEqual(poolOrbs({ B: 1 }).map(o => o.key), ['B0']);
});

test('mana from a land tapped while paying shows as paying', () => {
  assert.deepEqual(poolOrbs({}, { paying: { G: 1 } }), [{ key: 'G0', color: 'G', count: 1, paying: true }]);
});

test('a grouped colour splits into what is paid and what is left', () => {
  assert.deepEqual(poolOrbs({ R: 3 }, { paying: { R: 2 } }).map(o => [o.key, o.count, o.paying]), [['R0', 2, true], ['R1', 3, false]]);
  assert.deepEqual(poolOrbs({}, { paying: { R: 5 } }).map(o => [o.key, o.count, o.paying]), [['R0', 5, true]]);
});

test('the pool can be clicked only while paying mana', () => {
  assert.ok(PAY_INPUTS.has('InputPayMana'));
  assert.ok(PAY_INPUTS.has('InputPayManaOfCostPayment'));
  assert.ok(!PAY_INPUTS.has('InputPassPriority'));
});
