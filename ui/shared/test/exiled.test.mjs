import test from 'node:test';
import assert from 'node:assert/strict';
import { waitingInExile, timeCounters, waitingLabel, perRow, crowded } from '../src/game/exiled.js';

const player = exile => ({ zones: { Exile: exile } });

test('only exiled cards with a reason wait', () => {
  const p = player([{ id: 1 }, { id: 2, exiledFor: 'suspend' }, { id: 3, exiledFor: 'playable' }]);
  assert.deepEqual(waitingInExile(p).map(c => c.id), [2, 3]);
});

test('a player with no exile has nothing waiting', () => {
  assert.deepEqual(waitingInExile({ zones: {} }), []);
  assert.deepEqual(waitingInExile(null), []);
});

test('a hidden foretold card still waits', () => {
  const p = player([{ id: 4, hidden: true, exiledFor: 'foretold' }]);
  assert.deepEqual(waitingInExile(p).map(c => c.id), [4]);
});

test('time counters are read by name', () => {
  assert.equal(timeCounters({ counters: { Time: 3 } }), 3);
  assert.equal(timeCounters({ counters: { TIME: 2 } }), 2);
  assert.equal(timeCounters({ counters: { Charge: 1 } }), 0);
  assert.equal(timeCounters({}), 0);
});

test('a suspended card shows the turns it has left', () => {
  assert.equal(waitingLabel({ exiledFor: 'suspend', counters: { Time: 2 } }), 'Suspended · 2');
  assert.equal(waitingLabel({ exiledFor: 'suspend' }), 'Suspended');
});

test('other reasons are named', () => {
  assert.equal(waitingLabel({ exiledFor: 'adventure' }), 'On an adventure');
  assert.equal(waitingLabel({ exiledFor: 'foretold' }), 'Foretold');
  assert.equal(waitingLabel({ exiledFor: 'plotted' }), 'Plotted');
  assert.equal(waitingLabel({ exiledFor: 'warp' }), 'Warped');
  assert.equal(waitingLabel({ exiledFor: 'playable' }), 'May play');
  assert.equal(waitingLabel({ exiledFor: 'something new' }), 'Exiled');
});


test('four cards to a row, then two rows, then two rows of smaller cards', () => {
  assert.equal(perRow(1), 4);
  assert.equal(perRow(4), 4);
  assert.equal(perRow(7), 4);
  assert.equal(perRow(8), 4);
  assert.equal(perRow(9), 5);
  assert.equal(perRow(12), 6);
});

test('the labels go once two full rows are not enough', () => {
  assert.equal(crowded(4), false);
  assert.equal(crowded(8), false);
  assert.equal(crowded(9), true);
});
