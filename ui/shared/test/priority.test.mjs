import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { store } from '../src/store.js';
import { autopass, evaluate } from '../src/game/priority.js';
import '../src/game/match.js';
import { fakeServer } from './fakeServer.mjs';

const server = await fakeServer();
server.say({ type: 'seated', table: 1, seat: 0 });
server.say({ type: 'started', game: 1 });
server.say({ type: 'seats', seats: [{ seat: 0, name: 'Ann', player: 'human' }, { seat: 1, name: 'Forge', player: 'ai' }] });

const board = (promptSeq, { actionable = [], phase = 'MAIN2', activePlayer = 1, stack = [] } = {}) =>
  ({ me: 1, game: 1, promptSeq, board: { activePlayer, phase, stack, selection: { actionable } } });
const priority = (seq, decision) => ({ input: 'InputPassPriority', okEnabled: true, seq, decision });
/** The player's acts of a kind that were sent since the reset. */
const acts = action => server.sent.filter(m => m.type === 'act' && m.action === action).map(({ type, action: _, ...m }) => m);
const oks = () => acts('ok');

function reset() {
  server.sent.length = 0;
  Object.assign(store, { state: null, prompt: null, asks: [], gameOver: null });
  store.settings.fullControl = false;
  store.settings.responseSeconds = 5;
  store.settings.stackSeconds = 2;
}

test('does not pass on a board older than the prompt', () => {
  reset();
  // Combat just ended. The priority prompt for main 2 is here, but the board on screen is still
  // the combat step, where nothing was playable; the new board is being held for the animation.
  store.state = board(4, { phase: 'COMBAT_DAMAGE', actionable: [] });
  store.prompt = priority(5, 3);
  evaluate();
  assert.equal(oks().length, 0, 'must wait for the matching board');

  // The matching board arrives with a playable card: it is the player's move.
  store.state = board(5, { phase: 'MAIN2', actionable: [41] });
  evaluate();
  assert.equal(oks().length, 0);
  assert.equal(autopass.reason, 'Your move');
});

test('passes at once when the matching board has nothing to play', () => {
  reset();
  store.state = board(8, { actionable: [] });
  store.prompt = priority(8, 6);
  evaluate();
  assert.deepEqual(oks(), [{ decision: 6 }]);
  evaluate(); // the same prompt is not passed twice
  assert.equal(oks().length, 1);
});

test('full control never passes', () => {
  reset();
  store.settings.fullControl = true;
  store.state = board(9);
  store.prompt = priority(9, 7);
  evaluate();
  assert.equal(oks().length, 0);
});

test('leaves every decision other than priority alone', () => {
  reset();
  store.state = board(10);
  store.prompt = { input: 'InputAttack', okEnabled: true, seq: 10, decision: 8 };
  evaluate();
  assert.equal(oks().length, 0);
  store.prompt = priority(11, 9);
  store.state = board(11);
  store.asks = [{ id: 1 }];
  evaluate();
  assert.equal(oks().length, 0, 'a question is open');
});

test('a countdown that runs out passes the prompt it was started for', async () => {
  reset();
  store.settings.responseSeconds = 0.05;
  store.settings.stackSeconds = 0; // only the response countdown here
  // An opponent's spell is on the stack and there is a response available: count down.
  store.state = board(12, { actionable: [41], activePlayer: 2, phase: 'MAIN1', stack: [{ id: 1, controller: 2 }] });
  store.prompt = priority(12, 20);
  evaluate();
  assert.ok(autopass.deadline, 'counting down');
  // Forge moves on before the countdown ends; this client has not looked at the new prompt yet.
  store.prompt = { input: 'InputAttack', okEnabled: true, seq: 13, decision: 21 };
  await sleep(300);
  assert.deepEqual(oks(), [{ decision: 20 }], 'the press is for decision 20, which the server will drop');
});

test('something on the stack is shown a moment before passing, with nothing to respond with', async () => {
  reset();
  store.settings.stackSeconds = 0.3;
  store.state = board(20, { actionable: [], stack: [{ id: 3, controller: 2 }] });
  store.prompt = priority(20, 30);
  evaluate();
  assert.equal(oks().length, 0, 'waits while the stack shows');
  assert.equal(autopass.reason, 'No responses');
  await sleep(500);
  assert.deepEqual(oks(), [{ decision: 30 }]);
});

test('the stack wait counts from when the item reached the top, not from each prompt', async () => {
  reset();
  store.settings.stackSeconds = 0.3;
  store.state = board(28, { actionable: [], stack: [{ id: 9, controller: 2 }] });
  store.prompt = priority(28, 43);
  evaluate();
  await sleep(400);
  assert.deepEqual(oks(), [{ decision: 43 }]);
  // Forge asks again with the same spell on top: it has been shown, so pass at once.
  store.state = board(29, { actionable: [], stack: [{ id: 9, controller: 2 }] });
  store.prompt = priority(29, 44);
  evaluate();
  assert.deepEqual(oks().map(o => o.decision), [43, 44]);
});

test('with an empty stack and nothing to play, the pass is at once', () => {
  reset();
  store.settings.stackSeconds = 2;
  store.state = board(27, { actionable: [] });
  store.prompt = priority(27, 42);
  evaluate();
  assert.deepEqual(oks(), [{ decision: 42 }]);
});

test('holding Ctrl keeps priority', async () => {
  const { holdPriority } = await import('../src/game/priority.js');
  reset();
  holdPriority(true);
  store.state = board(21, { actionable: [] });
  store.prompt = priority(21, 31);
  evaluate();
  assert.equal(oks().length, 0);
  assert.equal(autopass.reason, 'Holding priority');
  holdPriority(false);
});

test('your main phase waits on the rope, and a burnt-out rope passes', async () => {
  const { rope } = await import('../src/game/rope.js');
  reset();
  store.settings.ropeSeconds = 30;
  store.state = board(22, { actionable: [41], phase: 'MAIN1' });
  store.prompt = priority(22, 32);
  evaluate();
  assert.equal(autopass.reason, 'Your move');
  assert.equal(rope.active, true);
  rope.fuseAt = rope.end = Date.now(); // out of time now
  await sleep(400);
  assert.deepEqual(oks(), [{ decision: 32 }]);
  assert.equal(autopass.reason, 'Out of time');
});

test("no rope on the opponent's turn while you could respond", async () => {
  const { rope } = await import('../src/game/rope.js');
  reset();
  store.state = board(23, { actionable: [41], phase: 'MAIN1', activePlayer: 2, stack: [{ id: 5, controller: 2 }] });
  store.prompt = priority(23, 33);
  evaluate();
  assert.equal(rope.active, false);
  assert.ok(autopass.deadline);
});

test('declaring blockers is on the rope; a question is not', async () => {
  const { rope } = await import('../src/game/rope.js');
  reset();
  store.state = board(24, { activePlayer: 2, phase: 'COMBAT_DECLARE_BLOCKERS' });
  store.prompt = { input: 'InputBlock', okEnabled: true, seq: 24, decision: 34 };
  evaluate();
  assert.equal(rope.active, true);
  store.prompt = { input: 'InputConfirm', okEnabled: true, seq: 24, decision: 35 };
  evaluate();
  assert.equal(rope.active, false);
});

test('passing the turn is refused in the first moment of your own turn, and names its prompt', async () => {
  const { passTurn, TURN_GUARD_MS } = await import('../src/game/priority.js');
  reset();
  store.state = board(25, { activePlayer: 1 });
  store.prompt = priority(25, 40);
  autopass.myTurnAt = 1000;
  assert.equal(passTurn(1000 + TURN_GUARD_MS - 1), false);
  assert.equal(acts('passUntilEndOfTurn').length, 0);
  assert.equal(autopass.reason, 'Your turn just began');
  assert.equal(passTurn(1000 + TURN_GUARD_MS), true);
  assert.deepEqual(acts('passUntilEndOfTurn'), [{ decision: 40 }]);
});

test("passing the turn on the opponent's turn is never refused", async () => {
  const { passTurn } = await import('../src/game/priority.js');
  reset();
  store.state = board(26, { activePlayer: 2 });
  store.prompt = priority(26, 41);
  autopass.myTurnAt = Date.now();
  assert.equal(passTurn(), true);
});

test("Resolve All sets Forge's yield until the stack is empty", async () => {
  const { resolveAll } = await import('../src/game/priority.js');
  reset();
  store.settings.fullControl = true; // Resolve All is the player's own choice, so it works in full control too
  const a = { id: 30, controller: 2 }, b = { id: 31, controller: 2 };
  store.state = board(20, { stack: [b, a], actionable: [41] });
  store.prompt = priority(20, 10);
  assert.equal(resolveAll(), true);
  // Forge passes from here on, whatever goes on the stack; the client sends no ok of its own.
  assert.deepEqual(acts('yield'), [{ until: 'stack', decision: 10 }]);
  assert.equal(oks().length, 0);
});

test('a step yield passes the priority held now, and none is refused', async () => {
  const { yieldUntil, stopYield } = await import('../src/game/priority.js');
  reset();
  store.state = board(24, { activePlayer: 2 });
  store.prompt = priority(24, 14);
  assert.equal(yieldUntil(1, 'UPKEEP'), true);
  assert.equal(yieldUntil(1, 'UNTAP'), false);
  stopYield();
  assert.deepEqual(acts('yield'), [
    { until: 'step', player: 1, phase: 'UPKEEP', decision: 14 },
    { until: 'none' },
  ]);
});

test('Resolve All does nothing with an empty stack', async () => {
  const { resolveAll } = await import('../src/game/priority.js');
  reset();
  store.state = board(23);
  store.prompt = priority(23, 13);
  assert.equal(resolveAll(), false);
  assert.equal(oks().length, 0);
});
