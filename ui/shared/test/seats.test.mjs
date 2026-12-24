import test from 'node:test';
import assert from 'node:assert/strict';
import { watching, waitingFor, programLabel, endTitle } from '../src/game/seats.js';

const table = [
  { seat: 0, name: 'Ann', player: 'human', connected: true },
  { seat: 1, name: 'Claude', player: 'human', llm: true, bot: true, connected: false },
  { seat: 2, name: 'Forge', player: 'ai' },
  { seat: 3, name: 'Helper', player: 'human', bot: true, connected: true },
];

test('a page plays its own seat, and watches one of Forge\'s AI or none', () => {
  assert.equal(watching(null, 0), false, 'before a game there is nothing to watch');
  assert.equal(watching(table, 0), false);
  assert.equal(watching(table, 2), true, 'Forge plays seat 2');
  assert.equal(watching(table, 5), true, 'seat 5 is not in the game');
  assert.equal(watching(table, null), true);
});

test('the game waits for the other players who have lost their connection', () => {
  assert.deepEqual(waitingFor(table, 0).map(s => s.seat), [1]);
  assert.deepEqual(waitingFor(table, 1), [], 'never for this one');
  assert.deepEqual(waitingFor(null, 0), []);
});

test('a player who said they are a program is labeled', () => {
  assert.deepEqual(['Ann', 'Claude', 'Forge', 'Helper', 'Nobody'].map(name => programLabel(table, { name })), [null, 'LLM', null, 'Bot', null]);
});

test('the end screen says who won to a page that only watches', () => {
  assert.equal(endTitle('win', { winner: 'You' }, false), 'Victory');
  assert.equal(endTitle('lose', { winner: 'Forge' }, false), 'Defeat');
  assert.equal(endTitle('lose', { winner: 'Forge 2' }, true), 'Forge 2 wins', 'an all-AI game, watched from the first seat');
  assert.equal(endTitle('draw', { winner: null }, true), 'Draw');
});
