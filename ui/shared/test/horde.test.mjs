import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultDeckRules, deckRuleCards, deckRulesLines, deckRulesProblems } from '../src/modes/horde.js';

const ZOMBIES = { library: [45, 60, 75, 100], wave: 'tokens', block: 'none', noHand: false, tokenType: 'Creature' };

test("a Horde deck's rules are its rules cards, in words, and checked", () => {
  const r = defaultDeckRules();
  assert.deepEqual(deckRuleCards(r), ['Horde Wave: Tokens and a Card', "Horde Can't Block"]);
  assert.deepEqual(deckRuleCards({ ...r, wave: 'uncommon', block: 'defenders', noHand: true }), ['Horde Wave: Until Uncommon', 'Horde Blocks with Defenders', 'Horde Has No Hand']);
  assert.deepEqual(deckRuleCards({ ...r, block: 'any' }), ['Horde Wave: Tokens and a Card'], 'any may block: no card');
  assert.equal(deckRulesLines(r).at(-1), 'Uses all its cards');
  assert.equal(deckRulesLines(ZOMBIES).at(-1), 'Uses 45, 60, 75, 100 cards for 1, 2, 3, 4 survivors');
  assert.deepEqual(deckRulesProblems(r), []);
  assert.equal(deckRulesProblems({ ...r, library: [1, 2, 3, 1000] }).length, 1);
  assert.equal(deckRulesProblems({ ...r, tokenType: 'Land' }).length, 1);
});
