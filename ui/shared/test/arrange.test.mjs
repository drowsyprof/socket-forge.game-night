import test from 'node:test';
import assert from 'node:assert/strict';
import { isFullOrder, startOrder, moveItem, nudge, dropIndex, placeLabel } from '../src/game/arrange.js';

const opts = n => Array.from({ length: n }, (_, i) => ({ i, label: `c${i}` }));

test('the cards kept on top after scry are a full order, so they get the arrange row', () => {
  // As the server sends Forge's lblArrangeCardsToBePutOnTopOfYourLibrary question.
  assert.equal(isFullOrder({ kind: 'order', purpose: 'libraryTop', min: 3, max: 3, options: opts(3) }), true);
  assert.equal(isFullOrder({ kind: 'order', min: 2, max: 2, options: opts(2) }), true);
});

test('an order question that picks some of its options is not a full order', () => {
  assert.equal(isFullOrder({ kind: 'order', purpose: 'scry', min: 0, max: 4, options: opts(4) }), false);
  assert.equal(isFullOrder({ kind: 'order', min: 2, max: 2, options: opts(3) }), false);
  assert.equal(isFullOrder({ kind: 'order', min: 1, max: 1, options: opts(1) }), false, 'one card has no order');
  assert.equal(isFullOrder({ kind: 'choose', min: 2, max: 2, options: opts(2) }), false);
  assert.equal(isFullOrder(undefined), false);
});

test('more cards than the row holds are not arranged in a row', () => {
  assert.equal(isFullOrder({ kind: 'order', min: 13, max: 13, options: opts(13) }, 12), false);
  assert.equal(isFullOrder({ kind: 'order', min: 12, max: 12, options: opts(12) }, 12), true);
});

test('the row starts in the order Forge listed, and Done answers it as shown', () => {
  assert.deepEqual(startOrder({ options: [{ i: 0 }, { i: 1 }, { i: 2 }] }), [0, 1, 2]);
});

test('dragging a card moves it, and the others close up', () => {
  assert.deepEqual(moveItem([0, 1, 2, 3], 3, 0), [3, 0, 1, 2]);
  assert.deepEqual(moveItem([0, 1, 2, 3], 0, 2), [1, 2, 0, 3]);
  assert.deepEqual(moveItem([0, 1, 2], 1, 1), [0, 1, 2]);
  assert.deepEqual(moveItem([0, 1, 2], 0, 9), [1, 2, 0], 'past the end lands last');
});

test('the arrows move a card one place, and stop at the ends', () => {
  assert.deepEqual(nudge([0, 1, 2], 2, -1), [0, 2, 1]);
  assert.deepEqual(nudge([0, 1, 2], 0, 1), [1, 0, 2]);
  assert.deepEqual(nudge([0, 1, 2], 0, -1), [0, 1, 2]);
  assert.deepEqual(nudge([0, 1, 2], 2, 1), [0, 1, 2]);
});

test('a dragged card lands after every other card whose centre is left of the pointer', () => {
  const centres = [100, 200, 300];
  assert.equal(dropIndex(centres, 50), 0);
  assert.equal(dropIndex(centres, 150), 1);
  assert.equal(dropIndex(centres, 350), 3);
});

test('the badge says which card goes on top', () => {
  assert.equal(placeLabel(0, true), '1 · Top');
  assert.equal(placeLabel(1, true), '2');
  assert.equal(placeLabel(0, false), '1');
});
