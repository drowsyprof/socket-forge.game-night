import test from 'node:test';
import assert from 'node:assert/strict';
import { combatRoles, laneFit } from '../src/game/combat.js';
import { groupPermanents } from '../src/game/grouping.js';

const combat = { attackers: [
  { card: 5, defender: 'player:1', blockers: [124, 63] },
  { card: 8, defender: 'player:1', blockers: [125] },
  { card: 9, defender: 'player:1', blockers: [] },
] };

test('attackers go to the lane; blockers are known with what they block', () => {
  const { attackers, blockers } = combatRoles(combat);
  assert.deepEqual([...attackers], [5, 8, 9]);
  assert.deepEqual([...blockers], [[124, [5]], [63, [5]], [125, [8]]]);
  assert.equal(attackers.has(124), false, 'a blocker is not an attacker');
});

test('a creature blocking two attackers is listed with both', () => {
  const two = { attackers: [{ card: 1, blockers: [7] }, { card: 2, blockers: [7] }] };
  assert.deepEqual(combatRoles(two).blockers.get(7), [1, 2]);
});

test('no combat has no roles', () => {
  for (const c of [null, undefined, {}, { attackers: [] }]) {
    const { attackers, blockers } = combatRoles(c);
    assert.equal(attackers.size + blockers.size, 0);
  }
});

test('a token picked to block gets its own tile, apart from its twins', () => {
  // Battlefield.vue adds 'p' to the picked creature's pick state, so the aiming line starts at it.
  const goblin = id => ({ id, name: 'Goblin Token', power: 1, toughness: 1, tapped: false, sick: false, token: true });
  const groups = groupPermanents([goblin(123), goblin(124), goblin(125)], { pickState: c => c.id === 124 ? 'p' : '' });
  assert.deepEqual(groups.map(g => g.cards.map(c => c.id)), [[123, 125], [124]]);
});

test('blockers widen their pair box, and the lane shrinks to fit them', () => {
  assert.deepEqual(laneFit(1800, [0, 0, 0], 170), laneFit(1800, 3, 170), 'no blockers: as before');
  const wide = laneFit(800, [4, 0, 0], 170);
  assert.ok(wide.ch < 170);
  assert.ok(wide.ch * (4 * 0.62 + 1.15 * 2) + 3 * 16 + 3 * 6 + 2 * wide.gap <= 800);
  assert.ok(laneFit(400, [5], 170).ch < 170, 'one attacker with many blockers shrinks too');
});

test('the lane keeps full-size tiles while they fit', () => {
  assert.deepEqual(laneFit(1800, 3, 170), { ch: 170, gap: 26 });
});

test('many attackers shrink to fit the lane', () => {
  const { ch, gap } = laneFit(1500, 13, 170);
  assert.ok(ch < 170 && ch >= 170 * 0.55);
  assert.ok(13 * (ch * 1.15 + 16) + 12 * gap <= 1500);
});

test('past the smallest size, attackers overlap and still fit', () => {
  const { ch, gap } = laneFit(1000, 30, 170);
  assert.equal(ch, Math.max(40, 170 * 0.55));
  assert.ok(gap < 0);
  assert.ok(30 * (ch * 1.15 + 16) + 29 * gap <= 1000);
});

test('blocking: a creature, then its attacker', async () => {
  const { blockClick } = await import('../src/game/combat.js');
  const base = { attackers: [5, 8], blockers: new Map(), own: id => id >= 100 };
  let r = blockClick(base, 124);
  assert.deepEqual(r, { send: [], picking: 124, attacker: null }, 'two attackers: the creature waits for one');
  r = blockClick({ ...base, picking: 124 }, 8);
  assert.deepEqual(r, { send: [8, 124], picking: null, attacker: null }, "Forge's order: the attacker, then the blocker");
  r = blockClick({ ...base, picking: 124 }, 124);
  assert.deepEqual(r.send, [], 'clicking the picked creature again puts it down');
  assert.equal(r.picking, null);
});

test('blocking: one attacker takes a block in one click', async () => {
  const { blockClick } = await import('../src/game/combat.js');
  assert.deepEqual(blockClick({ attackers: [5], blockers: new Map(), own: () => true }, 124).send, [5, 124]);
});

test('blocking: a blocker clicked again comes off its attacker', async () => {
  const { blockClick } = await import('../src/game/combat.js');
  const r = blockClick({ attackers: [5, 8], blockers: new Map([[124, [8]]]), own: id => id >= 100, picking: 125 }, 124);
  assert.deepEqual(r.send, [8, 124]);
  assert.equal(r.picking, null);
});

test("blocking: Forge's order still works, an attacker and then its blockers", async () => {
  const { blockClick } = await import('../src/game/combat.js');
  const base = { attackers: [5, 8], blockers: new Map(), own: id => id >= 100 };
  let r = blockClick(base, 8);
  assert.deepEqual(r, { send: [8], picking: null, attacker: 8 });
  r = blockClick({ ...base, attacker: 8 }, 124);
  assert.deepEqual(r, { send: [8, 124], picking: null, attacker: 8 });
  assert.deepEqual(blockClick({ ...base, attacker: 8 }, 7).send, [7], "another player's card is passed on");
});
