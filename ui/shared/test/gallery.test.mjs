import test from 'node:test';
import assert from 'node:assert/strict';
import { galleryGroups, groupOf, matches, pickFromStack, unpickFromStack } from '../src/game/gallery.js';

const mountain = { name: 'Mountain', type: 'Basic Land - Mountain', text: '' };
const wurm = { name: 'Tempting Wurm', type: 'Creature - Wurm', text: 'When this creature enters, each opponent may put any number of artifact, creature, enchantment, and/or land cards from their hand onto the battlefield.' };
const ox = { name: 'Ox of Agonas', type: 'Creature - Ox', text: 'Escape' };
const golem = { name: 'Lesser Gargadon', type: 'Artifact Creature - Beast', text: '' };
const signet = { name: 'Golgari Signet', type: 'Artifact', text: '{1}, {T}: Add {B}{G}.' };
const cultivate = { name: 'Cultivate', type: 'Sorcery', text: 'Search your library for up to two basic land cards' };

test('a card goes in the first type group that fits it', () => {
  assert.equal(groupOf(golem), 'Creature');
  assert.equal(groupOf(signet), 'Artifact');
  assert.equal(groupOf(mountain), 'Land');
  assert.equal(groupOf({ name: 'Dryad Arbor', type: 'Land Creature - Forest Dryad' }), 'Creature');
  assert.equal(groupOf({ name: 'Ajani', type: 'Legendary Planeswalker — Ajani' }), 'Planeswalker');
  assert.equal(groupOf({ name: 'Sorcerer', type: 'Creature - Human Wizard' }), 'Creature', 'a subtype is not a card type');
  assert.equal(groupOf({ name: 'x', type: 'Conspiracy' }), 'Other');
});

test('the gallery groups by type, sorts by name and stacks identical cards', () => {
  const items = [mountain, wurm, signet, mountain, ox, cultivate, mountain, golem].map((card, i) => ({ i, card }));
  const groups = galleryGroups(items);
  assert.deepEqual(groups.map(g => g.label), ['Creature', 'Sorcery', 'Artifact', 'Land']);
  assert.deepEqual(groups[0].stacks.map(s => s.card.name), ['Lesser Gargadon', 'Ox of Agonas', 'Tempting Wurm']);
  assert.deepEqual(groups[3].stacks.map(s => s.is), [[0, 3, 6]]);
});

test('without stacking every copy stands alone', () => {
  const items = [mountain, mountain].map((card, i) => ({ i, card }));
  assert.deepEqual(galleryGroups(items, { stack: false })[0].stacks.map(s => s.is), [[0], [1]]);
});

test('the filter finds every word in a card\'s name, type or text', () => {
  assert.ok(matches(wurm, 'wurm'));
  assert.ok(matches(cultivate, 'search basic'));
  assert.ok(matches(golem, 'ARTIFACT beast'));
  assert.ok(!matches(ox, 'artifact'));
  assert.ok(matches(ox, '  '));
  const items = [mountain, wurm, ox].map((card, i) => ({ i, card }));
  assert.deepEqual(galleryGroups(items, { filter: 'creature' }).map(g => g.stacks.length), [2]);
  assert.deepEqual(galleryGroups(items, { filter: 'nothing like it' }), []);
});

test('clicking a stack takes its next copy while there is room, then puts one back', () => {
  const stack = { is: [4, 7, 9] };
  let picks = [];
  picks = pickFromStack(stack, picks, 2, false); assert.deepEqual(picks, [4]);
  picks = pickFromStack(stack, picks, 2, false); assert.deepEqual(picks, [4, 7]);
  picks = pickFromStack(stack, picks, 2, false); assert.deepEqual(picks, [4], 'no room: the last copy taken goes back');
  assert.deepEqual(unpickFromStack(stack, [1, 4, 7]), [1, 4]);
  assert.deepEqual(unpickFromStack(stack, [1]), [1]);
  assert.deepEqual(pickFromStack({ is: [2] }, [5, 6], 2, false), [5, 6], 'full and nothing of this stack taken: no change');
});

test('with one card to choose a stack\'s click picks it or clears it', () => {
  assert.deepEqual(pickFromStack({ is: [3, 5] }, [8], 1, true), [3]);
  assert.deepEqual(pickFromStack({ is: [3, 5] }, [3], 1, true), []);
});
