import test from 'node:test';
import assert from 'node:assert/strict';
import {
  newQuestForm, formProblem, newQuest, questLine, challengeLine, newQuestBuilder, questLeft, questAdd, questRemove,
  questPool, questSection, questDeckSize, questDeck, basketAdd, basketTotal, basketItems, shopFilter, bracketRounds, resultTitle,
} from '../src/quest/quest.js';

test('the new-quest form sends only what its choices use', () => {
  const f = newQuestForm();
  assert.equal(formProblem(f), 'Name the quest.');
  f.name = '  Game Night test ';
  assert.equal(formProblem(f), null);
  assert.deepEqual(newQuest(f), {
    name: 'Game Night test', difficulty: 0, mode: 'classic', commander: false, pool: 'Complete',
    distribution: 'balanced', artifacts: true, completeSet: false, duplicates: false, unlocks: true,
  });
  Object.assign(f, { pool: 'Sanctioned', difficulty: '2', mode: 'fantasy' });
  assert.equal(formProblem(f), 'Choose the format.');
  f.format = 'Modern';
  Object.assign(f, { distribution: 'boosters', boosters: '6', colors: ['R'], prizes: 'Casual', prizeSets: 'm20, eld' });
  const m = newQuest(f);
  assert.equal(m.format, 'Modern');
  assert.equal(m.difficulty, 2);
  assert.equal(m.boosters, 6);
  assert.equal(m.colors, undefined, 'colours only for a balanced pool');
  assert.deepEqual(m.prizeSets, ['M20', 'ELD']);
  f.pool = 'Cube';
  assert.equal(formProblem(f), 'Choose the deck the pool comes from.');
});

test('quest lines read the server codes', () => {
  assert.equal(questLine({ difficulty: 1, mode: 'fantasy', commander: true, wins: 3, losses: 1, credits: 250 }), 'Medium · Fantasy · Commander · 3–1 · 250 credits');
  assert.equal(challengeLine(0), 'A new challenge is ready.');
  assert.equal(challengeLine(1), 'Next challenge in 1 win.');
  assert.equal(resultTitle({ matchOver: false, games: 1, won: true }), 'Game 1 won · the match goes on');
  assert.equal(resultTitle({ matchOver: true, matchWon: false }), 'Match lost');
});

const deck = {
  type: 'questDeck', name: 'Red', commander: false,
  sections: { Main: [{ name: 'Shock', count: 2, mv: 1 }], Sideboard: [{ name: 'Shock', count: 1, mv: 1 }], Commander: [] },
  pool: [{ name: 'Shock', set: 'M20', count: 3, mv: 1 }, { name: 'Shock', set: 'M19', count: 1, mv: 1 }, { name: 'Goblin Guide', count: 1, mv: 1, type: 'Creature — Goblin' }, { name: 'Mountain', count: 2, group: 'land' }],
};

test('a quest deck takes each card as many times as the player owns it, and basic lands freely', () => {
  const b = newQuestBuilder(deck);
  assert.equal(questLeft(b, 'Shock'), 1, 'four owned, three in the deck and sideboard');
  assert.ok(questAdd(b, 'Shock'));
  assert.equal(questAdd(b, 'Shock'), false);
  for (let i = 0; i < 20; i++) assert.ok(questAdd(b, 'Mountain'));
  assert.equal(questDeckSize(b), 23);
  assert.deepEqual(questPool(b).map(c => c.name), ['Goblin Guide'], 'owned Mountains all in the deck; the rest of Shock used');
  assert.deepEqual(questPool(b, 'goblin').map(c => c.name), ['Goblin Guide']);
  assert.ok(questRemove(b, 'Shock', 'sideboard'));
  assert.equal(questSection(b, 'sideboard').length, 0);
  assert.deepEqual(questDeck(b), { name: 'Red', oldName: 'Red', main: [{ name: 'Shock', count: 3 }, { name: 'Mountain', count: 20 }], sideboard: [], commander: [] });
});

test('the basket buys at most what the shop has, at its prices', () => {
  const items = [{ key: 'a', price: 10, count: 1, name: 'Shock', kind: 'card', type: 'Instant' }, { key: 'b', price: 395, count: 3, name: 'M20 Booster', kind: 'booster' }];
  const basket = {};
  assert.ok(basketAdd(basket, items[0]));
  assert.equal(basketAdd(basket, items[0]), false);
  basketAdd(basket, items[1]); basketAdd(basket, items[1]);
  assert.equal(basketTotal(basket, items), 800);
  assert.deepEqual(basketItems(basket), [{ key: 'a', count: 1 }, { key: 'b', count: 2 }]);
  assert.deepEqual(shopFilter(items, 'inst').map(i => i.key), ['a']);
  assert.deepEqual(shopFilter(items, '', 'booster').map(i => i.key), ['b']);
});

test('the bracket shows Forge\'s fifteen places as rounds', () => {
  const st = Array.from({ length: 15 }, (_, i) => i < 8 ? { who: i === 1 ? 'you' : 'ai', name: `P${i}` } : { who: 'undetermined' });
  st[8] = { who: 'you', name: 'P1' };
  const r = bracketRounds(st);
  assert.deepEqual(r.map(x => x.pairs.length), [4, 2, 1, 1]);
  assert.equal(r[0].pairs[0][1].you, true);
  assert.deepEqual(r[1].pairs[0].map(p => p.name), ['P1', '—']);
});
