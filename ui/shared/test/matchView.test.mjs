import test from 'node:test';
import assert from 'node:assert/strict';
import { castingCard, aiming, caption, arcPath, stackFan, reminders, tipSide, lookUnder } from '../src/game/matchView.js';

const bolt = { id: 19, name: 'Forked Bolt' };

test('the spell being cast is held at the stack while choosing targets and paying', () => {
  assert.equal(castingCard({ input: 'InputSelectTargets', card: bolt }), bolt);
  assert.equal(castingCard({ input: 'InputPayMana', card: bolt }), bolt);
  assert.equal(castingCard({ input: 'InputPassPriority', card: bolt }), null);
  assert.equal(castingCard({ input: 'InputSelectTargets', card: { ...bolt, hidden: true } }), null);
  assert.equal(castingCard({ input: 'InputSelectTargets' }), null);
  assert.equal(aiming({ input: 'InputSelectTargets', card: bolt }), true);
  assert.equal(aiming({ input: 'InputPayMana', card: bolt }), false);
});

test("target captions come from the input and the selection, with Forge's text above", () => {
  const msg = 'Forked Bolt (19) - Forked Bolt deals 2 damage divided as you choose\n\nSelect any target to distribute damage to (2 more can be targeted)';
  assert.deepEqual(caption('InputSelectTargets', 'Select target creature', { max: 1, chosen: [] }), { main: 'Choose a target.', sub: 'Select target creature' });
  assert.equal(caption('InputSelectTargets', msg, { max: 2, chosen: [] }).main, 'Choose up to 2 targets.');
  assert.equal(caption('InputSelectTargets', msg, { max: 2, chosen: ['player:2'] }).main, 'Choose targets (1 of up to 2).');
  assert.match(caption('InputSelectTargets', msg, { max: 2, chosen: [] }).sub, /^Forked Bolt .* · Select any target/);
  assert.equal(caption('InputBlock', 'Declare blockers', {}).main, 'Choose blockers.');
  assert.deepEqual(caption('InputPayMana', 'Forked Bolt\n\nPay Mana Cost: {R}', {}), { main: 'Pay Mana Cost: {R}', sub: 'Forked Bolt' });
});

test('arrows bow above the higher end', () => {
  assert.equal(arcPath(100, 300, 500, 100, 50), 'M100,300 Q300,50 500,100');
});

test('the stack fans its first five objects and counts the rest', () => {
  const stack = [1, 2, 3, 4, 5, 6, 7].map(id => ({ id }));
  const fan = stackFan(stack);
  assert.deepEqual(fan.items.map(x => [x.item.id, x.depth]), [[1, 0], [2, 1], [3, 2], [4, 3], [5, 4]]);
  assert.equal(fan.more, 2);
  assert.deepEqual(stackFan([]), { items: [], more: 0 });
});

test('reminders list counters, then keywords', () => {
  const card = { counters: { '+1/+1': 2 }, keywords: [{ name: 'Vigilance', reminder: 'Attacking doesn’t cause this creature to tap.' }, { name: 'Crew', reminder: 'Tap creatures: {T}' }] };
  assert.deepEqual(reminders(card).map(r => r.name), ['2 +1/+1 Counters', 'Vigilance', 'Crew']);
  assert.equal(reminders(card)[2].text, 'Tap creatures: ↻');
  assert.deepEqual(reminders(null), []);
});

test("a hand card's reminders go right of it, or left near the right edge", () => {
  assert.deepEqual(tipSide({ left: 100, width: 100 }, 1000), { left: 230 });
  assert.deepEqual(tipSide({ left: 800, width: 100 }, 1000), { left: 530 });
});

test('keep counts the hand the server says is kept, not mulligans the page counted', async () => {
  const { keepLabel, keepNote } = await import('../src/game/matchView.js');
  // London: after one mulligan Forge has already put a card on the bottom; six on screen, keep six.
  assert.equal(keepLabel({ ok: 'Keep', mulligan: { keep: 6, bottom: 0 } }, 6), 'Keep 6');
  assert.equal(keepNote({ ok: 'Keep', mulligan: { keep: 6, bottom: 0 } }), '');
  // Houston: ten in hand, three go back after keeping.
  assert.equal(keepLabel({ ok: 'Keep', mulligan: { keep: 7, bottom: 3 } }, 10), 'Keep 7');
  assert.equal(keepNote({ mulligan: { keep: 7, bottom: 3 } }), 'If you keep, you will put 3 cards on the bottom of your library.');
  // A server that sends no count: the hand on screen.
  assert.equal(keepLabel({ ok: 'Keep' }, 7), 'Keep 7');
  assert.equal(keepLabel({ ok: 'OK' }, 7), 'OK');
});

import { askCard } from '../src/game/matchView.js';

test("a right-click in a question finds the card it's on: an option, a revealed card or the source", () => {
  const ask = { options: [{ i: 0, ref: 'card:5', card: { id: 5, name: 'Llanowar Elves' } }, { i: 1, label: 'Done' }], revealed: [{ id: 9, name: 'Forest' }] };
  assert.equal(askCard(5, ask)?.name, 'Llanowar Elves', 'a card being searched for (Time of Need)');
  assert.equal(askCard(9, ask)?.name, 'Forest');
  assert.equal(askCard(7, ask, undefined, { id: 7, name: 'Time of Need' })?.name, 'Time of Need');
  assert.equal(askCard(8, ask), null);
  assert.equal(askCard(5, { options: [{ card: { id: 5, hidden: true } }] }), null, 'never a face-down card');
  // The board's face-up copy wins over the question's (cardOf, as AskDialog's optCard does).
  assert.equal(askCard(5, ask, () => ({ id: 5, name: 'board copy' }))?.name, 'board copy');
});

test('a face-down card its player may look at shows the face it hides, keeping its place on the board', () => {
  const morph = { id: 5, hidden: false, tapped: true, controller: 1, zone: 'Battlefield', name: '', type: 'Creature', power: 2, toughness: 2,
    damage: 1, sick: false, counters: { '+1/+1': 1 }, faceDown: true, img: 't:morph',
    face: { name: 'Exalted Angel', cost: '{4}{W}{W}', type: 'Creature - Angel', text: 'Flying, lifelink\nMorph {2}{W}{W}', img: 'c:Exalted Angel|ONS',
      power: 4, toughness: 5, keywords: [{ name: 'Flying' }] } };
  const seen = lookUnder(morph);
  assert.equal(seen.name, 'Exalted Angel');
  assert.equal(seen.img, 'c:Exalted Angel|ONS');
  assert.equal(seen.power, 4);
  assert.deepEqual(seen.keywords, [{ name: 'Flying' }]);
  assert.equal(seen.id, 5);
  assert.equal(seen.tapped, true);
  assert.equal(seen.damage, 1);
  assert.deepEqual(seen.counters, { '+1/+1': 1 });
  assert.equal(seen.faceDown, true);
  assert.equal(seen.lookingUnder, true);
  assert.equal('face' in seen, false);
});

test("a face-down card without its face (an opponent's) and a face-up card stay as they are", () => {
  const theirs = { id: 6, faceDown: true, name: '', power: 2, toughness: 2 };
  assert.equal(lookUnder(theirs), theirs);
  assert.equal(lookUnder(bolt), bolt);
  assert.equal(lookUnder(null), null);
});
