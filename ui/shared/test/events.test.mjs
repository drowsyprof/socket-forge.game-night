import test from 'node:test';
import assert from 'node:assert/strict';
import { diff } from '../src/game/events.js';

const player = (id, life, battlefield = []) => ({ id, life, zones: { Battlefield: battlefield } });
const state = (over = {}) => ({ me: 1, board: { turn: 1, phase: 'MAIN1', activePlayer: 1, stack: [], combat: { attackers: [] }, players: [player(1, 20), player(2, 20)], ...over } });

test('nothing to compare gives no events', () => {
  assert.deepEqual(diff(null, state()), []);
  assert.deepEqual(diff(state(), state()), []);
});

test('a new stack item is a cast, marked as mine or not', () => {
  const after = state({ stack: [{ id: 7, controller: 2 }] });
  assert.deepEqual(diff(state(), after), [{ type: 'cast', item: { id: 7, controller: 2 }, mine: false }]);
});

test('a land entering the battlefield, attackers declared, life lost and a new turn', () => {
  const before = state();
  const land = { id: 3, type: 'Basic Land - Forest' };
  const after = state({ turn: 2, activePlayer: 2, combat: { attackers: [{ card: 9, blockers: [] }] }, players: [player(1, 17, [land]), player(2, 20)] });
  const types = diff(before, after).map(e => e.type);
  assert.deepEqual(types, ['land', 'attack', 'damage', 'turn']);
});

test('combat damage is reported when a damage step begins with attackers', () => {
  const attackers = [{ card: 9, blockers: [] }];
  const before = state({ phase: 'COMBAT_DECLARE_BLOCKERS', combat: { attackers } });
  const after = state({ phase: 'COMBAT_DAMAGE', combat: { attackers } });
  assert.deepEqual(diff(before, after).map(e => e.type), ['combatDamage']);
});
