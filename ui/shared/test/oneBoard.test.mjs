import test from 'node:test';
import assert from 'node:assert/strict';
import { boardOrder, firstBoard, followBoard, chipState, playerCounters } from '../src/game/oneBoard.js';

const P = (id, extra = {}) => ({ id, zones: { Battlefield: [] }, ...extra });

test('opponents come before teammates, and the first board is an opponent still playing', () => {
  const order = boardOrder([P(2), P(3), P(4)], new Set([3]));
  assert.deepEqual(order.map(p => p.id), [2, 4, 3]);
  assert.equal(firstBoard([P(2, { lost: true }), P(4)]), 4);
  assert.equal(firstBoard([]), null);
});

test('the board follows the turn and attacks until a chip is picked; a picked board stays until the next turn', () => {
  const order = [P(2), P(4)];
  const g = (turn, active, combat = null) => ({ turn, activePlayer: active, combat,
    players: [P(1), P(2, { zones: { Battlefield: [{ id: 20 }] } }), P(4, { zones: { Battlefield: [{ id: 40 }] } })] });
  let f = followBoard(null, order, null, g(1, 1), 1);
  assert.deepEqual(f, { id: 2, pinned: false });
  f = followBoard(f, order, g(1, 1), g(2, 4), 1);
  assert.equal(f.id, 4, "player 4's turn");
  f = followBoard(f, order, g(2, 4), g(2, 4, { attackers: [{ card: 20, defender: 'player:1' }] }), 1);
  assert.equal(f.id, 2, 'player 2 attacks you');

  const picked = { id: 4, pinned: true };
  assert.deepEqual(followBoard(picked, order, g(2, 4), g(2, 4, { attackers: [{ card: 20, defender: 'player:1' }] }), 1), picked);
  assert.deepEqual(followBoard(picked, order, g(2, 4), g(3, 2), 1), { id: 2, pinned: false }, 'unpinned by the next turn');
  assert.equal(followBoard({ id: 9, pinned: true }, order, null, g(1, 1), 1).id, 2, 'a board that is gone');
});

test('a chip says whether it is shown, a target, or on turn', () => {
  assert.deepEqual(chipState(P(2), { focusId: 2, targets: new Set(['player:2']), activePlayer: 4 }), { shown: true, target: true, turn: false, lost: false });
});

test("a player's counters show on their chip, poison marked", () => {
  assert.deepEqual(playerCounters({ counters: { Poison: 3, Energy: 0, Experience: 2 } }), [{ name: 'Poison', n: 3, poison: true }, { name: 'Experience', n: 2, poison: false }]);
  assert.deepEqual(playerCounters({}), []);
});

test("a chip's badge: life, the Horde's library, Garruk's loyalty", async () => {
  const { badge } = await import('../src/game/oneBoard.js');
  assert.deepEqual([badge({ life: 20 }).n, badge({ life: 20 }).kind], [20, 'life']);
  assert.deepEqual([badge({ life: 60, horde: true, counts: { Library: 41 } }).n, badge({ horde: true, counts: { Library: 41 } }).tag], [41, 'Horde']);
  assert.deepEqual([badge({ life: 20, garruk: true, loyalty: 7 }).n, badge({ garruk: true }).kind], [7, 'garruk']);
});

test("a stack item's targets by name", async () => {
  const { stackTargets } = await import('../src/game/oneBoard.js');
  const cards = new Map([[41, { id: 41, name: 'Grizzly Bears' }], [42, { id: 42, hidden: true }]]);
  const players = [{ id: 1, name: 'Me' }, { id: 2, name: 'Bo' }];
  const stack = [{ id: 7, source: { name: 'Shock' } }];
  assert.deepEqual(stackTargets({ targets: ['card:41', 'player:1', 'player:2', 'stack:7', 'card:42'] }, { cards, players, stack, meId: 1 }), ['Grizzly Bears', 'you', 'Bo', 'Shock', 'a face-down card']);
  assert.deepEqual(stackTargets({}, {}), []);
});

test('lands keep still while tapped one after another: untapped first within each name', async () => {
  const { steadyLands } = await import('../src/game/oneBoard.js');
  const G = (name, tapped) => ({ cards: [{ name, tapped }] });
  const order = steadyLands([G('Mountain', true), G('Forest', false), G('Mountain', false), G('Plains', false)]);
  assert.deepEqual(order.map(g => [g.cards[0].name, g.cards[0].tapped]), [['Mountain', false], ['Mountain', true], ['Forest', false], ['Plains', false]]);
});

test("a command zone piece's chip", async () => {
  const { pieceChip } = await import('../src/game/oneBoard.js');
  assert.deepEqual(pieceChip({ piece: 'plane', name: 'Tazeem' }), { kind: 'Plane', name: 'Tazeem' });
  assert.deepEqual(pieceChip({ piece: 'planarDie', name: 'Planechase' }), { kind: '🎲', name: 'Planar die' });
  assert.deepEqual(pieceChip({ piece: 'ongoingScheme', name: 'Nothing Can Stop Me Now' }), { kind: 'Ongoing', name: 'Nothing Can Stop Me Now' });
});

test('the combat lane groups identical unblocked attackers at the same defender', async () => {
  const { laneGroups } = await import('../src/game/oneBoard.js');
  const bear = id => ({ id, name: 'Grizzly Bears', power: 2, toughness: 2 });
  const pairs = [
    { attacker: bear(1), blockers: [], defender: 'player:2', ours: true },
    { attacker: bear(2), blockers: [], defender: 'player:2', ours: true },
    { attacker: bear(3), blockers: [{ id: 9 }], defender: 'player:2', ours: true },
    { attacker: bear(4), blockers: [], defender: 'player:3', ours: true },
    { attacker: bear(5), blockers: [], defender: 'player:2', ours: true },
  ];
  const g = laneGroups(pairs);
  assert.deepEqual(g.map(x => [x.count, x.ids]), [[3, [1, 2, 5]], [1, [3]], [1, [4]]]);
  assert.equal(laneGroups(pairs.slice(0, 2), new Map([[1, [{ id: 7 }]]])).length, 2, 'an enchanted attacker stands alone');
});
