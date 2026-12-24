import test from 'node:test';
import assert from 'node:assert/strict';
import { store } from '../src/store.js';
import { chooseMyDeck, allowAnyDeck, leaveLobby, openGame } from '../src/lobby/lobbies.js';
import '../src/game/match.js';
import { changeFormat, seatFor } from '../src/lobby/lobbies.js';
import { fakeServer } from './fakeServer.mjs';

const seat = (n, player) => ({ seat: n, for: 'player', ...(player ? { player } : {}) });
const lobbyOf = (over = {}) => ({ type: 'lobby', id: 'l1', leader: 'p1', state: 'setup', setup: { kind: 'game', mode: 'modern' }, seats: [seat(0, 'p1'), seat(1)], players: [{ id: 'p1', name: 'Ann', here: true }], ...over });
const refuse = (code, message) => ({ type: 'error', code, message });

const answers = {};
const server = await fakeServer({ answers });
answers.listDecks = () => ({ type: 'decks', decks: [{ id: 'd', name: 'Deck', format: 'constructed', source: 'My decks' }] });

function reset() {
  Object.assign(store, { screen: 'menu', lobby: null, lobbyProblem: null, toasts: [] });
  server.sent.length = 0;
  for (const type of ['createLobby', 'chooseDeck', 'changeLobby', 'leaveLobby']) delete answers[type];
}

test("a menu tile opens a lobby with Forge's AI in the other seat", async () => {
  reset();
  answers.createLobby = m => lobbyOf({ setup: m.setup });
  await openGame({ mode: 'modern' });
  assert.equal(store.screen, 'lobby');
  assert.equal(server.take('createLobby')[0].setup.mode, 'modern');
  assert.deepEqual(server.take('changeSeat'), [{ seat: 1, for: 'ai', deck: 'random' }]);
});

test('a leader with company changes the game of the lobby they are in', async () => {
  reset();
  server.say(lobbyOf({ seats: [seat(0, 'p1'), seat(1, 'p2')], players: [{ id: 'p1', name: 'Ann' }, { id: 'p2', name: 'Bo' }] }));
  answers.changeLobby = m => lobbyOf({ setup: m.setup, seats: store.lobby.seats, players: store.lobby.players });
  await openGame({ mode: 'legacy' });
  assert.equal(server.take('changeLobby')[0].setup.mode, 'legacy');
  assert.deepEqual([server.take('createLobby'), server.take('leaveLobby'), server.take('changeSeat')], [[], [], []]);
});

test('a refused lobby leaves the player on the menu, with the reason', async () => {
  reset();
  answers.createLobby = () => refuse('notAllowed', 'Only the admin can.');
  await openGame({ mode: 'modern' });
  assert.equal(store.screen, 'menu');
  assert.equal(store.toasts.at(-1).message, 'Only the admin can.');
});

test("a deck that breaks the rules is the lobby's problem, which its leader can allow", async () => {
  reset();
  server.say(lobbyOf());
  let allowed = false;
  answers.chooseDeck = () => (allowed ? {} : refuse('illegalDeck', 'Not legal for Modern: too few cards'));
  answers.changeLobby = m => { allowed = m.setup.allowIllegal; return {}; };
  await chooseMyDeck('d');
  assert.match(store.lobbyProblem.message, /too few cards/);
  server.sent.length = 0;
  await allowAnyDeck();
  await new Promise(done => setTimeout(done, 5));
  assert.equal(server.take('chooseDeck').length, 1, 'tried again');
  assert.equal(store.lobbyProblem, null);
  assert.equal(store.myDeck, 'd');
});

test('someone who joined is ready once they have a deck; the leader is ready by starting', async () => {
  reset();
  server.say(lobbyOf({ leader: 'p2', seats: [seat(0, 'p2'), seat(1, 'p1')], players: [{ id: 'p2', name: 'Bo' }, { id: 'p1', name: 'Ann' }] }));
  await chooseMyDeck('d');
  assert.deepEqual(server.take('ready'), [{ ready: true }]);
});

test("the lobby's screens close when it does", async () => {
  reset();
  server.say(lobbyOf());
  store.screen = 'lobby';
  server.say({ type: 'leftLobby', reason: 'closed' });
  assert.deepEqual([store.lobby, store.screen, store.toasts.at(-1).message], [null, 'menu', 'The lobby was closed.']);
  await leaveLobby();
  assert.deepEqual(server.take('leaveLobby'), [], 'there is none to leave');
});

test('a seat that changes hands during a game', () => {
  reset();
  const players = [{ id: 'p2', name: 'Bo', here: true }, { id: 'p1', name: 'Ann', here: true }];
  const playing = who => lobbyOf({ leader: 'p2', state: 'playing', players, seats: [{ ...seat(0, 'p2'), gameSeat: 0 }, { ...seat(1, who), gameSeat: 1 }] });
  // Ann comes back from a later game than the one she gets to play on in.
  Object.assign(store, { screen: 'lobby', game: 'game-9', state: null });
  server.say(playing('p3'));
  server.say({ type: 'seated', table: 41, seat: 1 });
  server.say({ type: 'state', game: 'game-3', me: 1, board: { turn: 4, players: [], stack: [] } });
  server.say(playing('p1'));
  assert.deepEqual([store.screen, store.game, store.state.board.turn], ['match', 'game-3', 4]);
  server.say({ type: 'seated', table: null, seat: null });
  server.say(playing('p2'));
  assert.deepEqual([store.screen, store.state], ['lobby', null]);
  assert.equal(store.toasts.at(-1).message, 'Bo plays on in your seat.');
});

test("a tournament's new format gives Forge's AIs decks for it, and a saved one's places keep theirs", async () => {
  reset();
  const ai = { seat: 1, for: 'ai' };
  store.welcome = { modes: [{ id: 'pendragon', name: 'Pendragon', base: 'commander', tournaments: true }] };
  store.decks = [{ id: 'k', format: 'commander', formats: ['pendragon'] }];
  server.say(lobbyOf({ seats: [seat(0, 'p1'), ai] }));
  answers.changeLobby = m => lobbyOf({ setup: { kind: 'tournament', ...m.setup }, seats: [seat(0, 'p1'), ai] });
  await changeFormat('pendragon');
  assert.deepEqual(server.take('changeSeat'), [{ seat: 1, deck: 'k' }]);
  store.lobby = { ...store.lobby, resumes: true };
  await seatFor(1, 'ai');
  assert.deepEqual(server.take('changeSeat'), [{ seat: 1, for: 'ai' }]);
});
