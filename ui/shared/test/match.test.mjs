import test from 'node:test';
import assert from 'node:assert/strict';
import { store } from '../src/store.js';
import { answer, isWatching, leaveTable, playGame, press } from '../src/game/match.js';
import { fakeServer } from './fakeServer.mjs';

const answers = {};
const server = await fakeServer({ answers });
const begin = (game = 1, player = 'human') => {
  server.say({ type: 'seated', table: 1, seat: 0 });
  server.say({ type: 'started', game });
  server.say({ type: 'seats', seats: [{ seat: 0, name: 'Ann', player }, { seat: 1, name: 'Forge', player: 'ai' }] });
};
const state = (game, turn = 1) => ({ type: 'state', game, me: 0, board: { turn, players: [], stack: [] } });

test('a game that starts clears the last one and shows the table', () => {
  Object.assign(store, { screen: 'lobby', gameOver: { winner: 'x' }, asks: [{ id: 1 }] });
  begin(1);
  assert.deepEqual([store.screen, store.game, store.gameOver, store.asks.length], ['match', 1, null, 0]);
  server.say(state(1));
  assert.equal(store.state.board.turn, 1);
});

test('what still comes of an earlier game is dropped', () => {
  begin(2);
  server.say(state(2, 3));
  server.say(state(1, 9));
  server.say({ type: 'gameOver', game: 1, winner: 'Forge' });
  assert.equal(store.state.board.turn, 3);
  assert.equal(store.gameOver, null);
});

test('a question is kept once, and leaves when it is answered anywhere', () => {
  begin(3);
  const ask = { type: 'ask', game: 3, id: 7, kind: 'choose', options: [] };
  server.say(ask);
  server.say(ask);
  assert.equal(store.asks.length, 1);
  server.say({ type: 'answered', id: 7 });
  assert.equal(store.asks.length, 0);
  server.say(ask);
  server.sent.length = 0;
  answer(7, [0]);
  assert.deepEqual([store.asks.length, server.take('answer')], [0, [{ id: 7, value: [0] }]]);
});

test('a button press names the decision it is for', () => {
  begin(4);
  store.prompt = { decision: 12, okEnabled: true };
  server.sent.length = 0;
  press('ok');
  press('cancel');
  assert.deepEqual(server.take('act'), [{ action: 'ok', decision: 12 }, { action: 'cancel', decision: 12 }]);
});

test("someone who watches Forge's AI does nothing in the game", () => {
  begin(5, 'ai');
  assert.equal(isWatching(), true);
  server.sent.length = 0;
  press('ok');
  assert.deepEqual(server.take('act'), []);
});

test('a game the server refuses goes back to the screen it was asked from', async () => {
  answers.startQuestDuel = () => ({ type: 'error', code: 'illegalDeck', message: 'Too few cards.' });
  Object.assign(store, { screen: 'quest', state: null });
  await assert.rejects(playGame('startQuestDuel', {}, { screen: 'quest', label: 'Back to the quest' }), /Too few cards/);
  assert.equal(store.screen, 'quest');
});

test('the end of a game goes back to where it came from', () => {
  store.lobby = { id: 'l1' };
  begin(6);
  assert.equal(store.after.screen, 'lobby');
  leaveTable();
  assert.deepEqual([store.screen, store.state], ['lobby', null]);
  store.lobby = null;
});
