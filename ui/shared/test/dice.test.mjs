import test from 'node:test';
import assert from 'node:assert/strict';
import { enqueue, shape, shown, rollCaption, rollTotal, tumbleFace, MAX_QUEUE, MAX_DICE } from '../src/game/dice.js';

test('rolls queue up, and too many waiting are dropped', () => {
  let q = [];
  for (let i = 0; i < MAX_QUEUE + 2; i++) q = enqueue(q, { type: 'dice', sides: 6, results: [i + 1], player: 1 });
  assert.equal(q.length, MAX_QUEUE);
  assert.deepEqual(q[0], { sides: 6, results: [1], planar: null, player: 1 });
});

test('a roll with nothing to show is not queued', () => {
  assert.deepEqual(enqueue([], { sides: 6, results: [] }), []);
  assert.equal(enqueue([], { planar: 'chaos' }).length, 1);
});

test('dice are drawn by their sides', () => {
  assert.equal(shape(4), 'd4');
  assert.equal(shape(6), 'd6');
  assert.equal(shape(20), 'd20');
  assert.equal(shape(100), 'd20');
  assert.equal(shape(2), 'd4');
});

test('at most six dice are drawn; the rest are counted', () => {
  const r = { sides: 6, results: [1, 2, 3, 4, 5, 6, 1, 2], planar: null };
  const s = shown(r);
  assert.equal(s.dice.length, MAX_DICE);
  assert.equal(s.more, 2);
});

test('the caption says who rolled what', () => {
  const players = [{ id: 1, name: 'Ana' }, { id: 2, name: 'Bo' }];
  assert.equal(rollCaption({ sides: 20, results: [7], player: 2 }, players, 1), 'Bo rolled a d20');
  assert.equal(rollCaption({ sides: 6, results: [3, 4], player: 1 }, players, 1), 'You rolled 2d6');
  assert.equal(rollCaption({ planar: 'chaos', results: [], player: 1 }, players, 2), 'Ana rolled the planar die');
  assert.equal(rollCaption({ sides: 6, results: [3], player: null }, players, 1), 'Someone rolled a d6');
});

test('the planar die names its face; numbered dice give no total, since some may be ignored', () => {
  assert.equal(rollTotal({ results: [3, 4] }), '');
  assert.equal(rollTotal({ planar: 'planeswalk', results: [] }), 'Planeswalk');
});

test('a tumbling die shows a face it has', () => {
  assert.equal(tumbleFace({ sides: 20 }, () => 0.999), 20);
  assert.equal(tumbleFace({ sides: 20 }, () => 0), 1);
  assert.equal(tumbleFace({ planar: 'blank' }, () => 0), 'planeswalk');
});
