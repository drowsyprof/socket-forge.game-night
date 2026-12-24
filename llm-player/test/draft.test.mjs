import test from 'node:test';
import assert from 'node:assert/strict';
import { draftKey, draftView, draftMove, picksSoFar } from '../src/draft.mjs';
import { wakePrompt, DRAFT_RULES, RULES } from '../src/prompt.mjs';

const card = (name, extra = {}) => ({ name, set: 'M20', img: 'x', mv: 1, cost: '{R}', type: 'Instant', rarity: 'Common', ...extra });
const shock = { name: 'Shock', cost: '{R}', type: 'Instant' };
const pack = (cards, more = {}) => ({ type: 'draftPack', product: 'Core Set 2020', round: 2, rounds: 3, pick: 4, pass: 'left', pack: cards, picked: { Commander: [], Main: [], Sideboard: [shock, shock] }, ...more });

test('a pack has a key of its own, and waiting for one has none', () => {
  assert.equal(draftKey(pack([card('Shock'), card('Bog Wraith')])), 'draft:2:4:2');
  assert.equal(draftKey(pack([])), null);
  assert.equal(draftKey(null), null);
});

test('the LLM reads the pack with each card\'s index and text, and its picks counted', () => {
  const ogre = { cost: '{2}{B}{R}', type: 'Creature — Ogre Berserker', pt: '4/3', rarity: 'Uncommon', text: 'Destroy target creature that was dealt damage this turn.' };
  const v = draftView(pack([card('Ogre Siegebreaker', ogre)], { seconds: 30 }));
  assert.deepEqual(v.pack, [{ i: 0, name: 'Ogre Siegebreaker', ...ogre }]);
  assert.deepEqual([v.secondsLeft, v.round, v.pick], [30, 2, 4]);
  assert.deepEqual(v.picks, [{ ...shock, count: 2 }]);
  assert.equal(draftView(pack([])).waiting, true);
  assert.deepEqual(picksSoFar({ Main: [{ name: 'Forest', count: 3 }] }), [{ name: 'Forest', count: 3 }]);
});

test('a pick must be a card in the pack', () => {
  assert.match(draftMove(pack([]), { action: 'pick', id: 0 }).error, /No pack/);
  const d = pack([card('Shock'), card('Bog Wraith')]);
  assert.match(draftMove(d, { action: 'card', id: 0 }).error, /only action is "pick"/);
  assert.match(draftMove(d, { action: 'pick', id: 2 }).error, /from 0 to 1/);
  assert.deepEqual(draftMove(d, { action: 'pick', id: 1 }), { request: { type: 'pickCard', round: 2, pick: 4, index: 1 } });
});

test('a draft\'s first wake carries the draft\'s rules, not a game\'s', () => {
  const p = wakePrompt({ name: 'Claude', decision: draftView(pack([card('Shock')])), first: true });
  assert.ok(p.includes(DRAFT_RULES) && !p.includes(RULES));
});
