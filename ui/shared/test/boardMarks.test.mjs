import test from 'node:test';
import assert from 'node:assert/strict';
import { garrukLoyalty, isGarrukPlayer, GARRUK_RULES } from '../src/modes/garruk.js';
import { isHordePlayer } from '../src/modes/horde.js';

const withRules = name => ({ zones: { Command: [{ id: 1, piece: 'rules', name }], Battlefield: [] } });

test("the board knows Garruk's and the Horde's side by their rules cards", () => {
  assert.equal(isGarrukPlayer(withRules(GARRUK_RULES)), true);
  assert.equal(isGarrukPlayer(withRules('Horde Setup')), false);
  assert.equal(isHordePlayer(withRules('Horde Setup')), true);
  assert.equal(isHordePlayer({ zones: { Command: [{ id: 1, piece: 'commander', name: 'Horde of Notions' }] } }), false);
});

test("Garruk's loyalty is his planeswalker's, and 0 once he has left", () => {
  assert.equal(garrukLoyalty({ zones: { Battlefield: [{ name: 'Garruk the Slayer', counters: { LOYALTY: 17 } }] } }), 17);
  assert.equal(garrukLoyalty({ zones: { Battlefield: [{ name: 'Forest' }] } }), 0);
  assert.equal(garrukLoyalty(null), 0);
});
