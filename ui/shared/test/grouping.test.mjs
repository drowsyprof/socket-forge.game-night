import test from 'node:test';
import assert from 'node:assert/strict';
import { groupPermanents, groupLands, pickStateOf } from '../src/game/grouping.js';

const bear = id => ({ id, name: 'Grizzly Bears', power: 2, toughness: 2, tapped: false, sick: false, token: false });
const pick = (targets, chosen) => c => pickStateOf(c, new Set(targets), new Set(chosen));

test('identical permanents share one tile', () => {
  const groups = groupPermanents([bear(1), bear(2), bear(3)]);
  assert.equal(groups.length, 1);
  assert.deepEqual(groups[0].cards.map(c => c.id), [1, 2, 3]);
});

test('counters, damage, attachments and tapping split a card off', () => {
  const cards = [bear(1), { ...bear(2), counters: { '+1/+1': 1 } }, { ...bear(3), damage: 1 }, { ...bear(4), tapped: true }, bear(5)];
  const groups = groupPermanents(cards, { hasAttachments: c => c.id === 5 });
  assert.deepEqual(groups.map(g => g.cards.map(c => c.id)), [[1], [2], [3], [4], [5]]);
});

test('a chosen card leaves its group, so the next click picks a different one', () => {
  const cards = [bear(1), bear(2), bear(3)];
  const targets = ['card:1', 'card:2', 'card:3'];
  // Nothing chosen: one tile, and a click acts on card 1.
  let groups = groupPermanents(cards, { pickState: pick(targets, []) });
  assert.deepEqual(groups.map(g => g.cards.map(c => c.id)), [[1, 2, 3]]);
  // Card 1 chosen: it has its own tile, and the shared tile's first card is now card 2.
  groups = groupPermanents(cards, { pickState: pick(targets, ['card:1']) });
  assert.deepEqual(groups.map(g => g.cards.map(c => c.id)), [[1], [2, 3]]);
  // Both chosen cards share a tile; clicking it unchooses one of them.
  groups = groupPermanents(cards, { pickState: pick(targets, ['card:1', 'card:2']) });
  assert.deepEqual(groups.map(g => g.cards.map(c => c.id)), [[1, 2], [3]]);
});

test('cards the prompt can pick are kept apart from twins it cannot', () => {
  const groups = groupPermanents([bear(1), bear(2)], { pickState: pick(['card:2'], []) });
  assert.deepEqual(groups.map(g => g.cards.map(c => c.id)), [[1], [2]]);
});

test('lands group by name and tapped state, and split when chosen', () => {
  const forest = (id, tapped = false) => ({ id, name: 'Forest', tapped });
  assert.deepEqual(groupLands([forest(1), forest(2), forest(3, true)]).map(g => g.cards.length), [2, 1]);
  const groups = groupLands([forest(1), forest(2)], { pickState: pick(['card:1', 'card:2'], ['card:1']) });
  assert.deepEqual(groups.map(g => g.cards.map(c => c.id)), [[1], [2]]);
});

import { attachmentsByHost, shownInRows } from '../src/game/grouping.js';

test("an aura shows beside what it enchants, whoever controls it", () => {
  const theirs = { id: 10, name: 'Hill Giant' };
  const earthbind = { id: 20, name: 'Earthbind', attachedTo: 10 };
  const pacifism = { id: 30, name: 'Pacifism', attachedTo: 40 };
  const mine = { id: 40, name: 'Grizzly Bears' };
  const players = [
    { id: 0, zones: { Battlefield: [mine, earthbind] } },
    { id: 1, zones: { Battlefield: [theirs, pacifism] } },
  ];
  const hosts = attachmentsByHost(players);
  assert.deepEqual(hosts.get(10).map(c => c.name), ['Earthbind'], 'my Earthbind on their creature (it was drawn nowhere)');
  assert.deepEqual(hosts.get(40).map(c => c.name), ['Pacifism'], 'their Pacifism on my creature');
  assert.equal(shownInRows(earthbind, players), false, 'drawn with its host, not in my rows');
  assert.equal(shownInRows(mine, players), true);
  assert.equal(shownInRows({ id: 50, attachedTo: 99 }, players), true, 'a host on no battlefield: still shown');
});
