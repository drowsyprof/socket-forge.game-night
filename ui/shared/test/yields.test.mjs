import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canYieldTo, yieldText, yieldsTo, autoYieldControl } from '../src/game/yields.js';

const names = { UPKEEP: 'Upkeep', END_OF_TURN: 'End step' };
const stepName = id => names[id];
const players = [{ id: 1, name: 'You' }, { id: 2, name: 'Bo' }];

test('a yield stops only where Forge gives priority', () => {
  assert.equal(canYieldTo('UPKEEP'), true);
  assert.equal(canYieldTo('END_OF_TURN'), true);
  assert.equal(canYieldTo('UNTAP'), false);
  assert.equal(canYieldTo('CLEANUP'), false);
});

test('the yield in words', () => {
  assert.equal(yieldText(null, players, 1, stepName), '');
  assert.equal(yieldText({ until: 'turn' }, players, 1, stepName), 'until the end of the turn');
  assert.equal(yieldText({ until: 'stack' }, players, 1, stepName), 'until the stack is empty');
  assert.equal(yieldText({ until: 'step', player: 1, phase: 'UPKEEP' }, players, 1, stepName), 'until your Upkeep');
  assert.equal(yieldText({ until: 'step', player: 2, phase: 'END_OF_TURN' }, players, 1, stepName), "until Bo's End step");
  assert.equal(yieldText({ until: 'step', player: 9, phase: 'MAIN2' }, players, 1, stepName), 'until MAIN2');
});

test("the diamond of the yield's step", () => {
  const y = { until: 'step', player: 2, phase: 'END_OF_TURN' };
  assert.equal(yieldsTo(y, 2, 'END_OF_TURN'), true);
  assert.equal(yieldsTo(y, 1, 'END_OF_TURN'), false);
  assert.equal(yieldsTo({ until: 'turn' }, 2, 'END_OF_TURN'), false);
  assert.equal(yieldsTo(null, 2, 'END_OF_TURN'), false);
});

test('always pass: abilities only, and it toggles', () => {
  assert.equal(autoYieldControl({ id: 1, kind: 'spell' }), null);
  assert.deepEqual(autoYieldControl({ id: 2, yieldKey: 'k' }), { on: false, key: 'k' });
  assert.deepEqual(autoYieldControl({ id: 2, yieldKey: 'k', autoYield: true }), { on: true, key: 'k' });
});
