// What our rules read of a card's printings (cardFacts.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { landSlotCommon, ruleFacts, source } from '../src/cardFacts.mjs';

test('a printing comes from paper, Magic Online, MTG Arena or Alchemy by its set', () => {
  assert.equal(source('LEA', false), 'paper');
  assert.equal(source('ME2', true), 'mtgo');
  assert.equal(source('YNEO', true), 'alchemy');
  assert.equal(source('HBG', true), 'alchemy');
  assert.equal(source('AKR', true), 'arena');
  assert.equal(source('30A', false), 'excluded');
});

test('a land-slot land at Forge\'s rarity L counts as common; a basic land doesn\'t', () => {
  assert.equal(landSlotCommon('L', false), true);
  assert.equal(landSlotCommon('L', true), false);
  assert.equal(landSlotCommon('C', false), false);
});

test('common, uncommon and Arena common come from the printings', () => {
  assert.deepEqual(ruleFacts({ creature: true, printings: [['M11', 'U', 0], ['AKR', 'C', 1], ['30A', 'C', 0], ['YNEO', 'C', 1]] }),
    { creature: true, uncommon: true, arenaCommon: true }, '30A and Alchemy don\'t count');
  assert.deepEqual(ruleFacts({ printings: [['ME2', 'C', 1]] }), { common: true }, 'Magic Online counts as paper');
  assert.deepEqual(ruleFacts({ land: true, printings: [['SOS', 'L', 0]] }), { land: true, common: true });
  assert.deepEqual(ruleFacts({ basic: true, printings: [['M11', 'L', 0]] }), { basic: true });
  assert.deepEqual(ruleFacts(undefined), {});
});
