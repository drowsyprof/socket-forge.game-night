import test from 'node:test';
import assert from 'node:assert/strict';
import { keyAction, CONTROLS, stepTip, turnStep } from '../src/game/controls.js';

const key = (k, mods = {}) => ({ key: k, ctrlKey: false, metaKey: false, shiftKey: false, ...mods });

test("Arena's keys", () => {
  assert.equal(keyAction(key(' ')), 'ok');
  assert.equal(keyAction(key('Enter')), 'passTurn');
  assert.equal(keyAction(key('Enter', { shiftKey: true })), 'passTurn');
  assert.equal(keyAction(key('z')), 'undo');
  assert.equal(keyAction(key('Control', { ctrlKey: true })), 'holdPriority');
  assert.equal(keyAction(key('Shift', { ctrlKey: true, shiftKey: true })), 'toggleFull');
  assert.equal(keyAction(key('Control', { ctrlKey: true, shiftKey: true })), 'toggleFull');
});

test('Q pays mana automatically only while paying mana', () => {
  assert.equal(keyAction(key('q'), 'InputPayMana'), 'autoPay');
  assert.equal(keyAction(key('q'), 'InputPassPriority'), null);
  assert.equal(keyAction(key('q', { ctrlKey: true })), 'concede');
});

test('our own keys stay', () => {
  assert.equal(keyAction(key('z', { metaKey: true })), 'undo');
  assert.equal(keyAction(key('e', { ctrlKey: true })), 'passTurn');
  assert.equal(keyAction(key('a', { ctrlKey: true })), 'alphaStrike');
  assert.equal(keyAction(key('f')), 'toggleFull');
  assert.equal(keyAction(key('h')), 'controls');
  assert.equal(keyAction(key('v')), 'layout');
  assert.equal(keyAction(key('Escape')), 'menu');
  assert.equal(keyAction(key('x')), null);
});

test('the Controls page has a section for keys, mouse and passing', () => {
  assert.deepEqual(CONTROLS.map(s => s.title), ['Keys', 'Mouse', 'Passing']);
});

test("a step's diamond says whose turns it is for and what clicking does", () => {
  assert.equal(stepTip('Upkeep', { mine: true, stop: false }), 'Upkeep, your turns. Passed. Click to stop here.');
  assert.equal(stepTip('Main 1', { mine: false, player: 'Rustic Construct', stop: true, now: true }),
    "Main 1 (now), Rustic Construct's turns. You stop here. Click to pass it instead.");
  assert.equal(stepTip('Upkeep', { mine: true, stop: true, yieldable: true }), 'Upkeep, your turns. You stop here. Click to pass it instead. Right-click or hold to pass until here.');
  assert.equal(stepTip('End step', { mine: false, player: 'Bo', stop: false, yieldable: true, yieldHere: true }), "End step, Bo's turns. Passed. Click to stop here. Passing until here.");
});

test('turn and step line', () => {
  const name = id => ({ MAIN1: 'Main 1', COMBAT_DECLARE_BLOCKERS: 'Declare blockers' })[id];
  const players = [{ id: 1, name: 'Ana' }, { id: 2, name: 'Bo' }];
  assert.equal(turnStep(null, 1, name, null), null);
  assert.equal(turnStep({ turn: 0, players }, 1, name, null), null);
  assert.deepEqual(turnStep({ turn: 7, phase: 'MAIN1', activePlayer: 1, players }, 1, name, 'Your turn'),
    { text: 'Your turn 7 · Main 1', mine: true, tip: 'Turn 7, your turn: Main 1' });
  assert.deepEqual(turnStep({ turn: 8, phase: 'COMBAT_DECLARE_BLOCKERS', activePlayer: 2, players }, 1, name, "Bo's turn"),
    { text: "Bo's turn 8 · Declare blockers", mine: false, tip: "Turn 8, Bo's turn: Declare blockers" });
  // Shared team turns: a teammate's turn is the team's.
  assert.equal(turnStep({ turn: 3, phase: 'MAIN1', activePlayer: 2, activeTeam: [1, 2], players }, 1, name, "Your team's turn").mine, true);
  assert.equal(turnStep({ turn: 3, phase: null, activePlayer: 2, players }, 1, name, null).text, 'Turn 3');
});

test('the pass button\'s labels', async () => {
  const { passButtons } = await import('../src/game/controls.js');
  const order = ['UNTAP', 'UPKEEP', 'DRAW', 'MAIN1', 'COMBAT_BEGIN', 'COMBAT_DECLARE_ATTACKERS', 'COMBAT_DECLARE_BLOCKERS', 'COMBAT_FIRST_STRIKE_DAMAGE', 'COMBAT_DAMAGE', 'COMBAT_END', 'MAIN2', 'END_OF_TURN', 'CLEANUP'];
  const stops = { mine: ['MAIN1', 'COMBAT_DECLARE_ATTACKERS', 'MAIN2'], theirs: ['COMBAT_DECLARE_BLOCKERS', 'END_OF_TURN'] };
  const b = (prompt, game = { phase: 'MAIN1', stack: [] }, myTurn = true) => passButtons({ prompt, game, myTurn, stops, order });
  assert.deepEqual(b({ input: 'InputPassPriority', okEnabled: true }).main, { label: 'Next', sub: 'To Combat' });
  assert.equal(b({ input: 'InputPassPriority', okEnabled: true }, { phase: 'MAIN2', stack: [] }).main.sub, 'End Turn');
  assert.equal(b({ input: 'InputPassPriority', okEnabled: true }, { phase: 'MAIN1', stack: [{}, {}] }).main.label, 'Resolve');
  assert.equal(b({ input: 'InputPassPriority', okEnabled: true }, { phase: 'MAIN1', stack: [{}, {}] }).resolveAll, true);
  const atk = b({ input: 'InputAttack', okEnabled: true, cancelEnabled: true, cancel: 'Alpha Strike' }, { phase: 'COMBAT_DECLARE_ATTACKERS', stack: [], combat: { attackers: [{ blockers: [] }] } });
  assert.deepEqual([atk.main.label, atk.second, atk.allAttack], ['Attack (1)', null, true]);
  assert.equal(b({ input: 'InputBlock', okEnabled: true }, { phase: 'COMBAT_DECLARE_BLOCKERS', stack: [], combat: { attackers: [{ blockers: [] }] } }).main.label, 'No Blocks');
  const yn = b({ input: 'InputConfirm', okEnabled: true, cancelEnabled: true, ok: 'Yes', cancel: 'No' });
  assert.deepEqual([yn.main.label, yn.second], ['Take Action', 'Decline']);
  assert.equal(b({ input: 'InputPayMana', okEnabled: false, cancelEnabled: true, ok: 'Auto', cancel: 'Cancel' }).main.label, 'Auto');
  assert.equal(b(null).main.label, 'Waiting');
  assert.equal(passButtons({ prompt: { okEnabled: true }, game: {}, order, stops, teamDeciding: 'Ann and Bo' }).main.label, 'Waiting for Ann and Bo');
});
