// Garruk's and the Horde's players, from their rules cards (garruk.js, horde.js): once Socket Forge's rulesPlayer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { garrukLoyalty, isGarrukPlayer } from '../src/modes/garruk.js';
import { isHordePlayer } from '../src/modes/horde.js';

const player = (command, battlefield = []) => ({ zones: { Command: command, Battlefield: battlefield } });

test('a rules card marks the side it runs; Booster Blitz marks no one', () => {
  assert.equal(isGarrukPlayer(player([{ name: 'Hunted by Garruk', piece: 'rules' }])), true);
  assert.equal(isHordePlayer(player([{ name: 'Horde Rules', piece: 'rules' }, { name: 'Horde Wave: Tokens and a Card', piece: 'rules' }])), true);
  const blitz = player([{ name: 'Booster Blitz', piece: 'rules' }]);
  assert.equal(isHordePlayer(blitz) || isGarrukPlayer(blitz), false);
  assert.equal(isHordePlayer(player([{ name: 'Horde Rules', piece: 'plane' }])), false, 'only a rules piece');
  assert.equal(isHordePlayer({}), false);
});

test("Garruk the Slayer's loyalty is what counts on his side", () => {
  assert.equal(garrukLoyalty(player([], [{ name: 'Garruk the Slayer', counters: { Loyal: 17 } }])), 17);
  assert.equal(garrukLoyalty(player([], [{ name: 'Garruk the Slayer', counters: { LOYALTY: 3 } }])), 3);
  assert.equal(garrukLoyalty(player([], [])), 0, 'once he has left');
});
