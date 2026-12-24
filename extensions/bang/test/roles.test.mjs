import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deal, known, outcome, roles } from '../src/roles.mjs';

// Seat 0 Sheriff, 1 Deputy, 2 and 3 Outlaws, 4 Renegade.
const FIVE = ['sheriff', 'deputy', 'outlaw', 'outlaw', 'renegade'];
const set = (...x) => new Set(x);

test('the roles for each number of players', () => {
  assert.deepEqual(roles(5, 1), FIVE);
  assert.deepEqual(roles(6, 1), ['sheriff', 'deputy', 'outlaw', 'outlaw', 'outlaw', 'renegade']);
  assert.deepEqual(roles(6, 2), ['sheriff', 'deputy', 'deputy', 'outlaw', 'outlaw', 'renegade']);
  assert.throws(() => roles(5, 2), RangeError, 'at least two Outlaws');
  assert.throws(() => roles(4, 1), RangeError);
  assert.throws(() => roles(6, 0), RangeError, 'at least one Deputy');
  assert.deepEqual(deal(6, 2).sort(), roles(6, 2).sort());
});

test('the law wins when every Outlaw and the Renegade is out, with its fallen Deputies', () => {
  assert.equal(outcome(FIVE, set(0, 1, 2, 3, 4), set(0, 1, 3, 4)), null);
  assert.deepEqual(outcome(FIVE, set(0, 3), set(0)), { side: 'law', winners: [0, 1] });
});

test('the Outlaws win when the Sheriff falls, with their fallen', () => {
  assert.deepEqual(outcome(FIVE, set(0, 1, 2, 4), set(1, 2, 4)), { side: 'outlaws', winners: [2, 3] });
  assert.equal(outcome(FIVE, set(0, 1, 2), set(1)).side, 'outlaws');
});

test('the Renegade wins only as the last one alive', () => {
  assert.deepEqual(outcome(FIVE, set(0, 4), set(4)), { side: 'renegade', winners: [4] });
  assert.equal(outcome(FIVE, set(0, 1, 4), set(1, 4)).side, 'outlaws');
  assert.equal(outcome(FIVE, set(0, 4), set()).side, 'draw', 'the last two fall together');
});

test("a player knows their own role, the Sheriff's and those of the fallen", () => {
  assert.deepEqual(known(FIVE, 2, set(0, 2, 3, 4)), [{ seat: 0, role: 'sheriff' }, { seat: 1, role: 'deputy' }, { seat: 2, role: 'outlaw' }]);
  assert.equal(known(FIVE, 2, set(0, 1, 2, 3, 4), true).length, 5, 'everyone at the end');
});
