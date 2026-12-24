import test from 'node:test';
import assert from 'node:assert/strict';
import { newRope, startRope, tickRope, ropeAction, turnEnded, ropeLeft, FUSE_MS } from '../src/game/rope.js';

test('a quiet allowance, then the rope burns for 30 seconds, then the default', () => {
  const r = newRope();
  startRope(r, 0, 30000);
  assert.equal(tickRope(r, 29000), 'waiting');
  assert.equal(r.ropedThisTurn, false);
  assert.equal(tickRope(r, 30000), 'burning');
  assert.equal(ropeLeft(r, 45000), 0.5);
  assert.equal(tickRope(r, 30000 + FUSE_MS), 'timeout');
  assert.equal(tickRope(r, 70000), 'none');
});

test('an action adds a little, but never more than a fresh rope', () => {
  const r = newRope();
  startRope(r, 0, 10000);
  ropeAction(r, 5000);
  assert.equal(r.fuseAt, 15000);
  assert.equal(r.end, 45000);
  tickRope(r, 40000);
  ropeAction(r, 40000);
  assert.equal(r.end, 50000);
  ropeAction(r, 40000); ropeAction(r, 40000); ropeAction(r, 40000); ropeAction(r, 40000);
  assert.equal(r.end, 40000 + FUSE_MS);
});

test('three turns without the rope earn an hourglass, which buys 30 seconds when it runs out', () => {
  const r = newRope();
  turnEnded(r); turnEnded(r);
  assert.equal(r.hourglasses, 0);
  turnEnded(r);
  assert.equal(r.hourglasses, 1);
  startRope(r, 0, 0);
  assert.equal(tickRope(r, FUSE_MS), 'hourglass');
  assert.equal(r.hourglasses, 0);
  assert.equal(tickRope(r, FUSE_MS + 29000), 'burning');
  assert.equal(tickRope(r, FUSE_MS + 30000), 'timeout');
});

test('a turn with the rope showing starts the streak again; hourglasses stop at three', () => {
  const r = newRope();
  turnEnded(r); turnEnded(r);
  startRope(r, 0, 0); tickRope(r, 1);
  turnEnded(r);
  assert.equal(r.cleanTurns, 0);
  for (let i = 0; i < 12; i++) turnEnded(r);
  assert.equal(r.hourglasses, 3);
});
