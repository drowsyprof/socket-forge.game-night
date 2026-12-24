import test from 'node:test';
import assert from 'node:assert/strict';
import { asDecklist, asListed, deleteDeck, inBrowser, MAX_DECKS, readDecks, saveDeck, SOURCE } from '../src/decks/browserDecks.js';

function memory() {
  const kept = new Map();
  return { getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)) };
}
const elf = { name: 'Llanowar Elves', set: 'M19', art: 1, count: 4, colors: 'G', group: 'creature', mv: 1 };
const forest = { name: 'Forest', count: 20, colors: '', group: 'land', mv: 0 };

test('decks are saved, saved over, listed and deleted in the browser', () => {
  const storage = memory();
  const deck = { id: null, name: 'Elves ', kind: 'constructed', sections: { Commander: [], Main: [elf, forest], Sideboard: [] } };
  assert.equal(saveDeck(deck, { storage, now: 5 }), 'browser:1');
  assert.equal(saveDeck({ ...deck, name: 'Two' }, { storage }), 'browser:2');
  assert.equal(saveDeck({ ...deck, id: 'browser:1', sections: { Main: [elf], Sideboard: [] } }, { storage, now: 6 }), 'browser:1', 'saved over');
  const list = readDecks(storage);
  assert.deepEqual(list.map(d => [d.id, d.name]), [['browser:1', 'Elves'], ['browser:2', 'Two']]);
  assert.equal(list[0].sections.Main.length, 1);
  deleteDeck('browser:1', storage);
  assert.deepEqual(readDecks(storage).map(d => d.id), ['browser:2']);
  assert.equal(saveDeck({ ...deck, id: 'constructed/Elves' }, { storage }), 'browser:3', "the server's deck is copied");
  assert.ok(inBrowser('browser:3') && !inBrowser('constructed/Elves') && !inBrowser(null));
});

test('a full or broken storage keeps no more decks', () => {
  const storage = memory();
  storage.setItem('gn-own-decks', JSON.stringify(Array.from({ length: MAX_DECKS }, (_, i) => ({ id: `browser:${i + 1}`, name: 'x', kind: 'constructed', sections: {} }))));
  assert.equal(saveDeck({ name: 'One more', kind: 'constructed', sections: { Main: [], Sideboard: [] } }, { storage }), null);
  storage.setItem('gn-own-decks', '{not json');
  assert.deepEqual(readDecks(storage), []);
  const blocked = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
  assert.deepEqual(readDecks(blocked), []);
  assert.equal(saveDeck({ name: 'x', kind: 'constructed', sections: { Main: [], Sideboard: [] } }, { storage: blocked }), null);
});

test('a deck goes to a lobby by its cards', () => {
  const { name, sections } = asDecklist({ name: 'Elves', kind: 'constructed', sections: { Commander: [], Main: [elf, forest], Sideboard: [] } });
  assert.equal(name, 'Elves');
  assert.deepEqual(sections.Main, [{ name: 'Llanowar Elves', set: 'M19', art: 1, count: 4 }, { name: 'Forest', count: 20 }]);
});

test("it is listed with its format, colors, size and key card, as the server's are", () => {
  const listed = asListed({ id: 'browser:1', name: 'Elves', kind: 'constructed', modified: 5, sections: { Main: [forest, elf, { name: 'Craterhoof Behemoth', set: 'AVR', count: 1, colors: 'G', group: 'creature', mv: 8 }] } });
  assert.deepEqual([listed.format, listed.colors, listed.cards, listed.source], ['constructed', 'G', 25, SOURCE]);
  assert.deepEqual(listed.keyCard, { name: 'Craterhoof Behemoth', set: 'AVR' });
  const brawl = asListed({ id: 'browser:2', name: '', kind: 'brawl', sections: { Commander: [{ name: 'Golos, Tireless Pilgrim', set: 'M20', count: 1, colors: '', group: 'creature' }], Main: [forest] } });
  assert.deepEqual([brawl.name, brawl.format, brawl.legal, brawl.commanders, brawl.keyCard.name], ['Untitled deck', 'commander', ['brawl'], ['Golos, Tireless Pilgrim'], 'Golos, Tireless Pilgrim']);
});
