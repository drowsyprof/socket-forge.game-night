import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startCounts, moveCard, totals, changed, rows } from '../src/game/sideboard.js';

const cards = [
  { name: 'Mountain', count: 20, main: 20, group: 'land' },
  { name: 'Lightning Bolt', count: 4, main: 4, group: 'instant' },
  { name: 'Pyroblast', count: 3, main: 0, group: 'instant' },
];

test('sideboarding starts from the main deck and moves copies within what the player has', () => {
  let n = startCounts(cards);
  assert.deepEqual(n, [20, 4, 0]);
  assert.deepEqual(totals(n, cards), { main: 24, side: 3 });
  assert.ok(!changed(n, cards));
  n = moveCard(n, cards, 1, -2);
  n = moveCard(n, cards, 2, 2);
  assert.deepEqual(n, [20, 2, 2]);
  assert.ok(changed(n, cards));
  assert.deepEqual(moveCard(n, cards, 2, 5), [20, 2, 3], 'no more than the copies the player has');
  assert.deepEqual(moveCard(n, cards, 1, -9), [20, 0, 2], 'no fewer than none');
});

test('each side lists its cards, lands last', () => {
  const n = [20, 2, 2];
  assert.deepEqual(rows(n, cards, 'main').map(r => [r.card.name, r.n]), [['Lightning Bolt', 2], ['Pyroblast', 2], ['Mountain', 20]]);
  assert.deepEqual(rows(n, cards, 'side').map(r => [r.card.name, r.n]), [['Lightning Bolt', 2], ['Pyroblast', 1]]);
});
