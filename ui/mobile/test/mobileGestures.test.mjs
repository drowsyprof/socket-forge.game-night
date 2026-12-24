import test from 'node:test';
import assert from 'node:assert/strict';
import { pressStep, dropAction, tapPays, HOLD_MS, SLOP } from '../src/gestures.js';
import { actionLabel } from '../../shared/src/game/cardAction.js';

const run = events => events.reduce((s, e) => pressStep(s, e), null);

test('a quick press is a tap; a held press lifts the card and drops it where it is let go', () => {
  assert.equal(run([{ type: 'down', x: 0, y: 0, t: 0 }, { type: 'up', x: 2, y: 1, t: 120 }]).phase, 'tap');
  const lifted = run([{ type: 'down', x: 0, y: 0, t: 0 }, { type: 'move', x: 1, y: 1, t: HOLD_MS + 5 }]);
  assert.equal(lifted.phase, 'lifted');
  const dropped = run([{ type: 'down', x: 0, y: 0, t: 0 }, { type: 'move', x: 1, y: 1, t: HOLD_MS + 5 }, { type: 'move', x: 80, y: -200, t: 600 }, { type: 'up', x: 80, y: -200, t: 650 }]);
  assert.deepEqual([dropped.phase, dropped.x, dropped.y], ['drop', 80, -200]);
  assert.equal(run([{ type: 'down', x: 0, y: 0, t: 0 }, { type: 'up', x: 0, y: 0, t: HOLD_MS + 40 }]).phase, 'drop', 'held and let go without moving');
});

test('moving before the hold scrolls the page and does nothing to the card', () => {
  const s = run([{ type: 'down', x: 0, y: 0, t: 0 }, { type: 'move', x: 0, y: SLOP + 5, t: 60 }, { type: 'move', x: 0, y: 90, t: HOLD_MS + 100 }]);
  assert.equal(s.phase, 'scrolling', 'staying still later does not lift it');
  assert.equal(pressStep(s, { type: 'up', x: 0, y: 90, t: 900 }).phase, 'none');
  assert.equal(run([{ type: 'down', x: 0, y: 0, t: 0 }, { type: 'move', x: 1, y: 1, t: HOLD_MS + 5 }, { type: 'cancel', t: 400 }]).phase, 'none');
});

test('dropping a card plays it, targets with it, attacks or blocks', () => {
  const actionable = new Set([5]);
  assert.deepEqual(dropAction({ source: 5, onto: { kind: 'table' }, input: 'InputPassPriority', actionable }), { clicks: [{ kind: 'card', id: 5 }] });
  assert.deepEqual(dropAction({ source: 5, onto: { kind: 'hand' }, input: 'InputPassPriority', actionable }), {}, 'back in the hand');
  assert.deepEqual(dropAction({ source: 5, onto: null, input: 'InputPassPriority', actionable }), {});
  assert.deepEqual(dropAction({ source: 6, onto: { kind: 'table' }, input: 'InputPassPriority', actionable }), {}, 'nothing to do with it');

  const targets = new Set(['card:9', 'player:2', 'stack:4']);
  assert.deepEqual(dropAction({ source: 5, onto: { kind: 'card', id: 9 }, input: 'InputSelectTargets', targets }), { clicks: [{ kind: 'card', id: 9 }] });
  assert.deepEqual(dropAction({ source: 5, onto: { kind: 'player', id: 2 }, input: 'InputSelectTargets', targets }), { clicks: [{ kind: 'player', id: 2 }] });
  assert.deepEqual(dropAction({ source: 5, onto: { kind: 'stack', id: 4 }, input: 'InputSelectTargets', targets }), { clicks: [{ kind: 'stack', id: 4 }] });
  assert.deepEqual(dropAction({ source: 5, onto: { kind: 'card', id: 8 }, input: 'InputSelectTargets', targets }), {}, 'not a target');

  const atk = new Set(['card:20', 'card:21', 'player:2', 'card:30']);
  assert.deepEqual(dropAction({ source: 20, onto: { kind: 'player', id: 2 }, input: 'InputAttack', targets: atk }), { clicks: [{ kind: 'player', id: 2 }, { kind: 'card', id: 20 }] });
  assert.deepEqual(dropAction({ source: 20, onto: { kind: 'card', id: 30 }, input: 'InputAttack', targets: atk }), { clicks: [{ kind: 'card', id: 30 }, { kind: 'card', id: 20 }] }, 'a planeswalker');
  assert.deepEqual(dropAction({ source: 20, onto: { kind: 'table' }, input: 'InputAttack', targets: atk }), { clicks: [{ kind: 'card', id: 20 }] });

  const blk = new Set(['card:40', 'card:41']);
  assert.deepEqual(dropAction({ source: 40, onto: { kind: 'card', id: 20 }, input: 'InputBlock', targets: blk, attackers: new Set([20]) }), { block: [40, 20] });
  assert.deepEqual(dropAction({ source: 40, onto: { kind: 'table' }, input: 'InputBlock', targets: blk, attackers: new Set([20]) }), { block: [40] }, 'picked, waiting for its attacker');
});

test('the zoomed card names what it would do', () => {
  assert.equal(actionLabel({ id: 1, zone: 'Hand', type: 'Basic Land — Forest' }, { actionable: new Set([1]) }), 'Play land');
  assert.equal(actionLabel({ id: 1, zone: 'Hand', type: 'Instant' }, { actionable: new Set([1]) }), 'Cast');
  assert.equal(actionLabel({ id: 1, zone: 'Battlefield', type: 'Artifact' }, { actionable: new Set([1]) }), 'Activate');
  assert.equal(actionLabel({ id: 1, zone: 'Graveyard', type: 'Sorcery' }, { actionable: new Set([1]) }), 'Play');
  assert.equal(actionLabel({ id: 1, zone: 'Battlefield' }, {}), null);
  assert.equal(actionLabel({ id: 1, hidden: true }, { actionable: new Set([1]) }), null);
  assert.equal(actionLabel({ id: 9 }, { input: 'InputSelectTargets', targets: new Set(['card:9']) }), 'Target this');
  assert.equal(actionLabel({ id: 9 }, { input: 'InputSelectCardsFromList', targets: new Set(['card:9']), chosen: new Set(['card:9']) }), 'Unchoose');
  assert.equal(actionLabel({ id: 20 }, { input: 'InputAttack', targets: new Set(['card:20']) }), 'Attack');
  assert.equal(actionLabel({ id: 20 }, { input: 'InputAttack', targets: new Set(['card:20']), attackers: new Set([20]) }), 'Don\'t attack');
  assert.equal(actionLabel({ id: 40 }, { input: 'InputBlock', targets: new Set(['card:40']) }), 'Block with this');
  assert.equal(actionLabel({ id: 40 }, { input: 'InputBlock', targets: new Set(['card:40']), picking: 40 }), 'Put back');
  assert.equal(actionLabel({ id: 20 }, { input: 'InputBlock', attackers: new Set([20]), picking: 40 }), 'Block this attacker');
  assert.equal(actionLabel({ id: 20 }, { input: 'InputBlock', attackers: new Set([20]) }), null);
});

test('a card with nothing to do is never lifted: held it zooms, held and moved it scrolls', () => {
  const runNo = events => events.reduce((s, e) => pressStep(s, e, false), null);
  assert.equal(runNo([{ type: 'down', x: 0, y: 0, t: 0 }, { type: 'move', x: 0, y: 0, t: HOLD_MS + 5 }]).phase, 'pressing');
  assert.equal(runNo([{ type: 'down', x: 0, y: 0, t: 0 }, { type: 'move', x: 0, y: 0, t: HOLD_MS + 5 }, { type: 'up', x: 0, y: 0, t: 500 }]).phase, 'tap');
  assert.equal(runNo([{ type: 'down', x: 0, y: 0, t: 0 }, { type: 'move', x: 0, y: 80, t: HOLD_MS + 50 }]).phase, 'scrolling');
});

test('while paying, a tap on your own land taps it instead of zooming it', () => {
  const land = { id: 7, zone: 'Battlefield', controller: 1 };
  const targets = new Set(['card:7']);
  assert.equal(tapPays(land, { input: 'InputPayManaOfCostPayment', targets }, 1), true);
  assert.equal(tapPays(land, { input: 'InputPassPriority', targets }, 1), false);
  assert.equal(tapPays(land, { input: 'InputPayMana', targets: new Set() }, 1), false, 'not one Forge accepts');
  assert.equal(tapPays({ ...land, controller: 2 }, { input: 'InputPayMana', targets }, 1), false);
  assert.equal(tapPays({ ...land, zone: 'Hand' }, { input: 'InputPayMana', targets }, 1), false);
});

test('a card Forge lists as a mana source offers Add mana, but holding it never lifts it', async () => {
  const { liftable } = await import('../src/gestures.js');
  const mana = new Set([3, 4]);
  assert.equal(actionLabel({ id: 3, zone: 'Battlefield', type: 'Basic Land — Mountain' }, { input: 'InputPassPriority', mana }), 'Add mana');
  assert.equal(actionLabel({ id: 4, zone: 'Hand', type: 'Creature — Elf Spirit' }, { input: 'InputPassPriority', mana }), 'Add mana', 'Elvish Spirit Guide');
  assert.equal(actionLabel({ id: 4, zone: 'Hand', type: 'Creature — Elf Spirit' }, { input: 'InputPassPriority', mana, actionable: new Set([4]) }), 'Cast', 'castable too: Forge asks which');
  assert.equal(actionLabel({ id: 5, zone: 'Battlefield' }, { input: 'InputPassPriority', mana }), null);
  assert.equal(liftable({ id: 3, zone: 'Battlefield' }, { input: 'InputPassPriority', mana }), false);
  assert.equal(liftable({ id: 4, zone: 'Hand' }, { input: 'InputPassPriority', mana, actionable: new Set([4]) }), true);
});

test('counting X by hand, a tap on a mana source uses it; otherwise only paying a cost does', () => {
  const mana = new Set([3]);
  const land = { id: 3, zone: 'Battlefield', controller: 1 };
  assert.equal(tapPays(land, { input: 'InputPassPriority', mana }, 1), false, 'a tap only zooms');
  assert.equal(tapPays(land, { input: 'InputPassPriority', mana, counting: true }, 1), true);
  assert.equal(tapPays({ id: 8, zone: 'Battlefield', controller: 1 }, { input: 'InputPassPriority', mana, counting: true }, 1), false);
  assert.equal(tapPays(land, { input: 'InputPayManaOfCostPayment', targets: new Set(['card:3']) }, 1), true);
});

test('your own face-down card: the button acts on the face-down card itself', async () => {
  const { actingCard } = await import('../../shared/src/game/cardAction.js');
  const morph = { id: 7, zone: 'Battlefield', faceDown: true, face: { name: 'Exalted Angel' } };
  assert.equal(actionLabel(actingCard(morph), { actionable: new Set([7]) }), 'Turn face up');
  const foretold = { id: 8, zone: 'Exile', faceDown: true, hidden: true, face: { name: 'Doomskar' } };
  assert.equal(actionLabel(actingCard(foretold), { actionable: new Set([8]) }), 'Cast');
  assert.equal(actionLabel(actingCard({ id: 9, zone: 'Exile', faceDown: true, hidden: true }), { actionable: new Set([9]) }), null, "someone else's");
});

test('paying a cost, a tap on a source Forge lists as able to pay pays with it', () => {
  const land = { id: 35, zone: 'Battlefield', controller: 1 };
  assert.equal(tapPays(land, { input: 'InputPayManaOfCostPayment', actionable: new Set([35]) }, 1), true);
  assert.equal(tapPays(land, { input: 'InputPayManaOfCostPayment', actionable: new Set([36]) }, 1), false);
  assert.equal(tapPays({ ...land, controller: 2 }, { input: 'InputPayManaOfCostPayment', actionable: new Set([35]) }, 1), false);
  assert.equal(actionLabel(land, { input: 'InputPayManaOfCostPayment', actionable: new Set([35]) }), 'Pay with this');
});

test('the planar die rolls; a land from the library plays as a land', () => {
  assert.equal(actionLabel({ id: 2, zone: 'Command', piece: 'planarDie' }, { actionable: new Set([2]) }), 'Roll the planar die');
  assert.equal(actionLabel({ id: 3, zone: 'Library', type: 'Basic Land — Forest' }, { actionable: new Set([3]) }), 'Play land');
});

test('combat: Forge lists blockers and attackers in actionable, and they lift, block and attack', async () => {
  const { liftable } = await import('../src/gestures.js');
  const sel = { input: 'InputBlock', actionable: new Set([11]), attackers: new Set([36]) };
  assert.equal(actionLabel({ id: 11, zone: 'Battlefield' }, sel), 'Block with this');
  assert.equal(liftable({ id: 11, zone: 'Battlefield' }, sel), true);
  assert.deepEqual(dropAction({ source: 11, onto: { kind: 'card', id: 36 }, ...sel }), { block: [11, 36] });
  assert.deepEqual(dropAction({ source: 11, onto: { kind: 'table' }, ...sel }), { block: [11] });
  const atk = { input: 'InputAttack', actionable: new Set([20]), attackers: new Set([21]) };
  assert.equal(actionLabel({ id: 20, zone: 'Battlefield' }, atk), 'Attack');
  assert.equal(actionLabel({ id: 21, zone: 'Battlefield' }, atk), "Don't attack");
});

test("the click a tap sends after opening a card's zoom doesn't close it; a later tap does", async () => {
  const { isGhostClick, GHOST_CLICK_MS } = await import('../src/lift.js');
  assert.equal(isGhostClick(1000, 1080), true, "the opening tap's own click");
  assert.equal(isGhostClick(1000, 1000 + GHOST_CLICK_MS + 1), false);
  assert.equal(isGhostClick(null, 5), false);
});
