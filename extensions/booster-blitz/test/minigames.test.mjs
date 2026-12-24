import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lines, packWarsDeck } from '../src/decks.mjs';
import { ended, over, standing, wins } from '../src/match.mjs';
import { aiPiles, asPiles, pileCount } from '../src/piles.mjs';

test('one pack makes four piles, two packs three', () => {
  assert.deepEqual([pileCount(1), pileCount(2)], [4, 3]);
  assert.deepEqual(asPiles([5, 1, 9, 0, 2, 3]), [[5, 1, 9], [0, 2, 3]]);
});

test("the AI's piles leave out lands and spread its best cards", () => {
  const common = mv => ({ rarity: 'Common', type: 'Instant', mv });
  const cards = [{ rarity: 'BasicLand', type: 'Basic Land - Forest', mv: 0 }, { rarity: 'MythicRare', type: 'Creature - Dragon', pt: '6/6', mv: 6 },
    { rarity: 'Rare', type: 'Creature - Beast', pt: '4/*', mv: 4 }, ...Array.from({ length: 12 }, (_, i) => common(i % 4))];
  const piles = aiPiles(cards, 4);
  assert.deepEqual(piles.map(p => p.length), [3, 3, 3, 3]);
  assert.equal(new Set(piles.flat()).size, 12);
  assert.ok(!piles.flat().includes(0));
  assert.notEqual(piles.findIndex(p => p.includes(1)), piles.findIndex(p => p.includes(2)));
});

test('the loser goes first next, and two wins end the match', () => {
  let m = { first: 0, rounds: [{ first: 0 }] };
  m = ended(m, 0);
  assert.equal(m.first, 1);
  assert.equal(over(m, 4), false);
  assert.equal(standing(m, ['Ann', 'Ben'], false), 'Ann leads 1 to 0');
  m = ended({ ...m, rounds: [...m.rounds, { first: 1 }] }, -1);
  assert.equal(m.first, 0, 'after a draw, whoever went second');
  m = ended({ ...m, rounds: [...m.rounds, { first: 0 }] }, 0);
  assert.equal(wins(m, 0), 2);
  assert.equal(over(m, 4), true);
  assert.equal(standing(m, ['Ann', 'Ben'], true), 'Ann wins 2 to 0');
});

test('the match is over when the piles have run out', () => {
  const m = { first: 0, rounds: [{ first: 0, winner: 0 }, { first: 1, winner: 1 }, { first: 0, winner: -1 }] };
  assert.equal(over(m, 4), false);
  assert.equal(over(m, 3), true);
  assert.equal(standing(m, ['Ann', 'Ben'], true), 'A draw, 1 to 1');
});

test('decks of opened cards', () => {
  const cards = [{ name: 'Shock', set: 'M20', art: 1 }, { name: 'Shock', set: 'M20', art: 1 }, { name: 'Opt', set: 'M20' }];
  assert.deepEqual(lines(cards), [{ name: 'Shock', set: 'M20', art: 1, count: 2 }, { name: 'Opt', set: 'M20', count: 1 }]);
  const deck = packWarsDeck('Pack Wars', cards, 'M20');
  assert.equal(deck.sections.Main.reduce((n, c) => n + c.count, 0), 3 + 15);
});
