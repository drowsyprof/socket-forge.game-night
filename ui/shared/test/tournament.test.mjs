import test from 'node:test';
import assert from 'node:assert/strict';
import { matchResult, myMatch, nextGameWaits, ordinal, progress, roundRows, roundTitle, savedLine, standingRows } from '../src/tournament/tournament.js';

// Ann (p1), Bo (p2) and one of Forge's AI, after a first round in which the AI had the bye.
const swiss = {
  system: 'swiss', rounds: 3, round: 1, players: [{ name: 'Ann', player: 'p1', deck: { name: 'Elves' } }, { name: 'Bo', player: 'p2' }, { name: 'Forge' }],
  matches: [[{ players: [0, 1], state: 'over', wins: [2, 1], draws: 0, winner: 0 }, { players: [2], state: 'over', wins: [0, 0], draws: 0, winner: 2 }]],
  standings: [{ player: 2, rank: 1, points: 3, wins: 1, losses: 0, draws: 0 }, { player: 0, rank: 1, points: 3, wins: 1, losses: 0, draws: 0 }, { player: 1, rank: 3, points: 0, wins: 0, losses: 1, draws: 0 }],
};
const playing = { ...swiss, matches: [[{ players: [0, 1], state: 'playing', game: 4, wins: [1, 0], draws: 0 }, swiss.matches[0][1]]] };

test("a round's matches show their score, their winner and whose they are", () => {
  const [mine, bye] = roundRows(swiss, 0, 'p2');
  assert.deepEqual([mine.a, mine.b, mine.score, mine.winner, mine.yours, mine.live], ['Ann', 'Bo', '2–1', 'Ann', true, false]);
  assert.deepEqual([bye.bye, bye.b, bye.score, bye.yours], [true, null, null, false]);
  assert.deepEqual(roundRows(playing, 0, 'p1').map(r => [r.how, r.score]), [['playing now', '1–0'], ['', null]]);
  assert.deepEqual(roundRows(swiss, 2), [], 'a round to come');
});

test("the standings mark the page's own player", () => {
  const rows = standingRows(swiss, 'p1');
  assert.deepEqual(rows.map(r => [r.name, r.you, r.record]), [['Forge', false, '1–0'], ['Ann', true, '1–0'], ['Bo', false, '0–1']]);
  assert.equal(rows[1].deck, 'Elves');
});

test('where the tournament is, in words', () => {
  assert.equal(progress(playing), 'Round 1: 1 match still playing');
  assert.equal(progress(swiss), 'Round 1 is over');
  assert.equal(progress({ ...swiss, over: true, champion: 0 }), 'Ann won the event');
  assert.equal(progress({ ...swiss, over: true }), 'The event is over');
});

test("a player's own match and its result", () => {
  assert.equal(myMatch(swiss, 'p2').players.length, 2);
  assert.equal(myMatch(swiss, 'p9'), null);
  assert.equal(matchResult(swiss, 'p1'), 'You won 2–1 against Bo');
  assert.equal(matchResult(swiss, 'p2'), 'You lost 1–2 against Ann');
  assert.equal(matchResult(playing, 'p1'), null);
});

test("a bracket's last rounds have names", () => {
  const bracket = { system: 'elimination', rounds: 4 };
  assert.deepEqual([0, 1, 2, 3].map(r => roundTitle(bracket, r)), ['Round 1', 'Quarterfinals', 'Semifinals', 'Final']);
  assert.equal(roundTitle(swiss, 2), 'Round 3');
  assert.deepEqual([1, 2, 3, 4, 11, 21].map(ordinal), ['1st', '2nd', '3rd', '4th', '11th', '21st']);
});

test('a saved tournament in one line', () => {
  assert.equal(savedLine({ tournament: swiss }, 'Creature Feature'), 'Creature Feature · Swiss · round 1 of 3 · Ann, Bo, Forge');
});

test("a player's match waits for its next game only between its games", () => {
  const between = { ...playing, matches: [[{ ...playing.matches[0][0], state: 'between' }, playing.matches[0][1]]] };
  assert.equal(nextGameWaits(between, 'p1'), true);
  assert.equal(nextGameWaits(between, 'p9'), false, 'someone watching');
  assert.equal(nextGameWaits(playing, 'p1'), false);
  assert.equal(nextGameWaits(swiss, 'p1'), false, 'their match is over');
  assert.equal(nextGameWaits(null, 'p1'), false);
});
