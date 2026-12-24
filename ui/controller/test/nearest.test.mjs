import assert from 'node:assert/strict';
import { test } from 'node:test';
import { alongRows, nearest } from '../src/nearest.js';

const box = (left, top, width = 100, height = 40) => ({ left, top, right: left + width, bottom: top + height });

test('a direction leads to the nearest box that way, and one in line wins over a nearer one aside', () => {
  const from = box(200, 200);
  const boxes = [box(320, 200), box(80, 200), box(200, 100), box(200, 300), box(380, 250)];
  assert.equal(nearest(from, boxes, 'right'), 0);
  assert.equal(nearest(from, boxes, 'left'), 1);
  assert.equal(nearest(from, boxes, 'up'), 2);
  assert.equal(nearest(from, boxes, 'down'), 3);
  assert.equal(nearest(box(0, 0), [box(0, 100)], 'up'), -1);
});

test('a wide button above a small one is above it, not to its left', () => {
  const small = box(1108, 710, 74, 27), wide = box(995, 640, 270, 60), beside = box(700, 690);
  assert.equal(nearest(small, [wide, beside], 'left'), 1);
  assert.equal(nearest(small, [wide, beside], 'up'), 0);
});

test('on a board, left and right stay in the row, and up and down go to the next row', () => {
  const rows = [[box(300, 0), box(100, 0)], [], [box(100, 100), box(210, 100), box(320, 100)]];
  assert.deepEqual(alongRows(rows, [2, 1], 'right'), [2, 2]);
  assert.equal(alongRows(rows, [2, 2], 'right'), null);
  assert.deepEqual(alongRows(rows, [0, 1], 'right'), [0, 0]);
  assert.deepEqual(alongRows(rows, [2, 0], 'up'), [0, 1]);
  assert.equal(alongRows(rows, [0, 0], 'up'), null);
});
