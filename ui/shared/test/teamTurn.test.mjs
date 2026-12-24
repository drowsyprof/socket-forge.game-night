import test from 'node:test';
import assert from 'node:assert/strict';
import { ourTurn, teammatesDeciding, nameList, awaitingAnswer, whoseTurn } from '../src/game/teamTurn.js';

test("a shared team turn is each teammate's own", () => {
  const g = { activePlayer: 1, activeTeam: [1, 2] };
  assert.equal(ourTurn(g, 1), true);
  assert.equal(ourTurn(g, 2), true, 'the teammate who is not the lead');
  assert.equal(ourTurn(g, 3), false);
});

test('without shared turns only the active player', () => {
  assert.equal(ourTurn({ activePlayer: 1, activeTeam: [1] }, 2), false);
  assert.equal(ourTurn({ activePlayer: 1 }, 1), true, 'a server that sends no activeTeam');
  assert.equal(ourTurn(null, 1), false);
});

test('teammates the game waits on once you have answered', () => {
  const game = { phase: 'COMBAT_DECLARE_ATTACKERS', players: [
    { id: 1, name: 'Ana', opponents: [3, 4] },
    { id: 2, name: 'Bo', opponents: [3, 4], waiting: { for: 'attack', ms: 0 } },
    { id: 3, name: 'Cy', opponents: [1, 2], waiting: { for: 'priority', ms: 0 } },
    { id: 4, name: 'Di', opponents: [1, 2] },
  ] };
  // After Ana declared her attackers: Forge asks Bo, and Ana's seat has no input.
  assert.deepEqual(teammatesDeciding(game, 1, { input: null, okEnabled: false }), [{ id: 2, name: 'Bo', for: 'attack' }]);
  assert.deepEqual(teammatesDeciding(game, 1, { input: 'InputLockUI' }).map(t => t.id), [2]);
  // Forge's buttons can still read enabled for a moment after the input has gone.
  assert.deepEqual(teammatesDeciding(game, 1, { input: null, okEnabled: true }).map(t => t.id), [2]);
  // Cy, deciding too, is an opponent of Ana's and left out; Di waits on Cy, his teammate, not on Bo.
  assert.deepEqual(teammatesDeciding(game, 4, { input: null }).map(t => t.id), [3]);
  // While Ana has a decision of her own, it is hers.
  assert.deepEqual(teammatesDeciding(game, 1, { input: 'InputAttack', okEnabled: true }), []);
  assert.deepEqual(teammatesDeciding(game, 1, { input: 'InputPassPriority', okEnabled: true }), []);
  // A teammate who has lost, and a game without teams.
  assert.deepEqual(teammatesDeciding({ players: [game.players[0], { ...game.players[1], lost: true }] }, 1, null), []);
  assert.deepEqual(teammatesDeciding({ players: [{ id: 1 }, { id: 2, waiting: { for: 'attack' } }] }, 1, null), []);
  assert.deepEqual(teammatesDeciding(null, 1, null), []);
});

test('names as a line ends', () => {
  assert.equal(nameList([]), '');
  assert.equal(nameList(['Bo']), 'Bo');
  assert.equal(nameList(['Bo', 'Cy', 'Di']), 'Bo, Cy and Di');
});

test('a press shows it went in until the server answers', () => {
  const p = { seq: 7, decision: 3 };
  const pressed = { seq: 7, decision: 3, at: 1000 };
  assert.equal(awaitingAnswer(p, pressed, 1200), true);
  assert.equal(awaitingAnswer({ seq: 8, decision: 3 }, pressed, 1200), false, 'the server sent the prompt again');
  assert.equal(awaitingAnswer({ seq: 8, decision: 4 }, pressed, 1200), false, 'the next decision');
  assert.equal(awaitingAnswer(p, pressed, 3100), false, 'a press Forge ignored frees the button');
  assert.equal(awaitingAnswer(p, { seq: null, decision: null, at: 0 }, 1200), false, 'nothing pressed');
  assert.equal(awaitingAnswer(null, pressed, 1200), false);
});

test('whose turn, said from this seat', () => {
  const players = [{ id: 1, name: 'Ana' }, { id: 2, name: 'Bo' }, { id: 3, name: 'Cy' }];
  assert.equal(whoseTurn(null, 1), null);
  assert.equal(whoseTurn({ turn: 0, activePlayer: 1, players }, 1), null);
  assert.equal(whoseTurn({ turn: 4, activePlayer: 1, players }, 1), 'Your turn');
  assert.equal(whoseTurn({ turn: 4, activePlayer: 3, players }, 1), "Cy's turn");
  assert.equal(whoseTurn({ turn: 4, activePlayer: 2, activeTeam: [1, 2], players }, 1), "Your team's turn");
  // Watching with no seat of one's own.
  assert.equal(whoseTurn({ turn: 4, activePlayer: 2, players }, null), "Bo's turn");
});
