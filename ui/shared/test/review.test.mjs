// Saved games on the review pages, with a small one shaped as the server keeps it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { turnLabel, seatName, seatPlayer, resultLabel, finished, duration, filterGames, timeline, turnStarts, deckSections } from '../src/saved/review.js';

const seats = [
  { seat: 0, name: 'Ana', player: 'human', deck: 'Elves' },
  { seat: 1, name: 'Forge', player: 'ai', deck: 'Burn', cards: { Main: [{ name: 'Shock', count: 4 }, { name: 'Mountain', set: 'J25', count: 8 }, { name: 'Mountain', set: 'M12', count: 8 }], Commander: [{ name: 'Krenko', count: 1 }] } },
];
const board = (turn, activePlayer, logLength, log) => ({ turn, activePlayer, logLength, log, players: [{ id: 0, name: 'Ana' }, { id: 1, name: 'Forge' }] });
const boards = [
  board(1, 0, 1, ['Ana plays Forest']),
  board(1, 0, 3, ['Ana plays Forest', 'Ana casts Llanowar Elves', 'Llanowar Elves resolves']),
  board(2, 1, 4, ['Ana casts Llanowar Elves', 'Llanowar Elves resolves', 'Forge plays Mountain']),
];
const won = { game: 'a', seats, result: { winner: 'Forge', turn: 3 } };

test('seats and results read as words', () => {
  assert.deepEqual(seats.map(seatPlayer), ['Player', 'Forge AI']);
  assert.equal(seatName({ seat: 2 }), 'Seat 3');
  assert.equal(resultLabel(won), 'Forge won on turn 3');
  assert.equal(resultLabel({ result: { draw: true } }), 'Draw');
  assert.equal(resultLabel({}), 'Not finished');
  assert.deepEqual([finished(won), finished({ result: {} })], [true, false]);
  assert.deepEqual([duration(45_400), duration(125_000), duration(NaN)], ['45 s', '2 min', '']);
});

test('the list filters by status and by player or deck', () => {
  const games = [won, { game: 'b', seats: [{ seat: 0, name: 'Bo', player: 'human', deck: 'Elves' }], result: {} }];
  const found = filter => filterGames(games, filter).map(g => g.game);
  assert.deepEqual(found({ status: 'finished' }), ['a']);
  assert.deepEqual(found({ status: 'unfinished' }), ['b']);
  assert.deepEqual(found({ query: 'elves' }), ['a', 'b']);
  assert.deepEqual(found({ query: 'forge ai' }), ['a']);
});

test('the timeline has each turn, and each line of the log once', () => {
  assert.deepEqual(timeline(boards).map(i => [i.pos, i.kind, i.text]), [
    [0, 'turn', 'Turn 1 · Ana'], [0, 'log', 'Ana plays Forest'],
    [1, 'log', 'Ana casts Llanowar Elves'], [1, 'log', 'Llanowar Elves resolves'],
    [2, 'turn', 'Turn 2 · Forge'], [2, 'log', 'Forge plays Mountain'],
  ]);
  assert.deepEqual(turnStarts(boards), [{ pos: 0, label: 'Turn 1 · Ana' }, { pos: 2, label: 'Turn 2 · Forge' }]);
  assert.equal(turnLabel(0), 'Before the first turn');
});

test('a deck lists each card once, its commander first', () => {
  assert.deepEqual(deckSections(seats[1]).map(s => [s.name, s.total, s.cards.map(c => `${c.count} ${c.name}`)]), [
    ['Commander', 1, ['1 Krenko']], ['Main', 20, ['16 Mountain', '4 Shock']],
  ]);
  assert.deepEqual(deckSections(seats[0]), []);
});
