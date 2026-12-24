import test from 'node:test';
import assert from 'node:assert/strict';
import { archenemySide, availableVariants, avatarChoices, commandPieces, dealsDecks, pieceLabel, rulesCards, toggleVariant, variantDecks } from '../src/lobby/variants.js';

test('Momir Basic and MoJhoSto deal the decks; Archenemy splits the table', () => {
  assert.equal(dealsDecks(['momir']), true);
  assert.equal(dealsDecks(['mojhosto', 'planechase']), true);
  assert.equal(dealsDecks(['vanguard']), false);
  assert.equal(dealsDecks(undefined), false);
  assert.equal(archenemySide(['archenemy'], 1, 1), 'Archenemy');
  assert.equal(archenemySide(['archenemy'], 1, 0), 'Hero');
  assert.equal(archenemySide(['rumble'], 1, 0), null);
});

test("an AI's seat isn't offered the avatars Forge's AI can't play", () => {
  const all = [{ name: 'A Avatar' }, { name: 'B Avatar', noAi: true }];
  assert.deepEqual(avatarChoices(all, false), ['A Avatar', 'B Avatar']);
  assert.deepEqual(avatarChoices(all, true), ['A Avatar']);
});

test('the command zone shows the plane, schemes, avatar and die, and leaves commanders and effects out', () => {
  const player = { zones: { Command: [
    { id: 1, name: 'Planar Dice', piece: 'planarDie' }, { id: 2, name: 'Atraxa', piece: 'commander' },
    { id: 3, name: 'Krosa', piece: 'plane' }, { id: 4, name: 'Mishra Avatar', piece: 'avatar' },
    { id: 5, name: 'Effect', piece: 'effect' }, { id: 6, name: 'Rotted Ones', piece: 'ongoingScheme' },
  ] }, counts: { SchemeDeck: 0, PlanarDeck: 9 } };
  assert.deepEqual(commandPieces(player).map(c => c.id), [3, 6, 4, 1]);
  assert.deepEqual(commandPieces({}), []);
  assert.match(pieceLabel({ piece: 'planarDie' }), /roll/);
  assert.deepEqual(variantDecks(player), [{ zone: 'PlanarDeck', label: 'Planes', n: 9 }]);
});

test('an added mode takes none of Forge\'s variants, and its rules cards go to their own panel, not beside the portrait', () => {
  assert.deepEqual(availableVariants({ added: { id: 'horde' }, commander: true }), []);
  const player = { zones: { Command: [{ id: 1, piece: 'emblem' }, { id: 2, piece: 'rules', name: 'Classic Horde Rules' }, { id: 3, piece: 'effect' }, { id: 4, piece: 'rules', name: 'Horde Setup' }] } };
  assert.deepEqual(commandPieces(player).map(c => c.id), [1]);
  assert.deepEqual(rulesCards(player).map(c => c.id), [2, 4]);
  assert.deepEqual(rulesCards({}), []);
  assert.match(pieceLabel({ piece: 'rules', name: 'Classic Horde Rules' }), /^Classic Horde Rules: /);
});
