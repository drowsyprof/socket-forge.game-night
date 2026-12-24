import test from 'node:test';
import assert from 'node:assert/strict';
import { tileKey, applyTileArt, parseAt, formatAt, dragAt, cleanTileArt, trimTileArt, searchIdeas } from '../src/menus/tileArt.js';
import { mainMenu, menuTree } from '../src/menus/menu.js';

test('an override replaces a tile\'s card and sets where its art is held', () => {
  const entries = [{ id: 'a', art: 'Archivist|9ED' }, { id: 'b', art: 'Riddlesmith|SOM' }];
  const out = applyTileArt('main', entries, { 'main/a': { art: 'Lore Seeker|CNS', at: '30% 50%' }, 'main/b': { at: '50% 20%' }, 'play/a': { art: 'X' } });
  assert.deepEqual(out, [{ id: 'a', art: 'Lore Seeker|CNS', artAt: '30% 50%' }, { id: 'b', art: 'Riddlesmith|SOM', artAt: '50% 20%' }]);
  assert.equal(entries[0].art, 'Archivist|9ED', 'the entries are not changed');
  assert.equal(tileKey('play/commander', 'brawl'), 'play/commander/brawl');
});

test('the menus take their overrides, by menu path and entry id', () => {
  assert.equal(mainMenu({ 'main/play': { art: 'Lightning Bolt|M11', at: '10% 50%' } }).find(e => e.id === 'play').artAt, '10% 50%');
  const brawl = menuTree({ tileArt: { 'play/commander/brawl': { art: 'Kitchen Finks|SHM' } } })['play/commander'].entries.find(e => e.id === 'brawl');
  assert.equal(brawl.art, 'Kitchen Finks|SHM');
  assert.equal(menuTree({ tileArt: {} })['play/commander'].entries.find(e => e.id === 'brawl').artAt, undefined);
});

test('a focus point reads and writes as a CSS object-position; the centre is no override', () => {
  assert.deepEqual(parseAt('30% 70%'), [30, 70]);
  assert.deepEqual(parseAt(null), [50, 50]);
  assert.deepEqual(parseAt('left top'), [50, 50]);
  assert.deepEqual(parseAt('150% 20%'), [100, 20]);
  assert.equal(formatAt([30.4, 69.6]), '30% 70%');
  assert.equal(formatAt([50.2, 49.8]), null);
});

test('dragging moves the art along the axis it overflows, the way the drag went', () => {
  // A 4:3 art crop in a 2:3 frame: scaled to 300 tall it is 400 wide, 200 past the 200-wide frame.
  const frame = { w: 200, h: 300 }, image = { w: 800, h: 600 };
  assert.deepEqual(dragAt(null, 100, 40, frame, image), [0, 50], 'dragged right by half the overflow: the left edge shows; no vertical overflow');
  assert.deepEqual(dragAt('50% 50%', -50, 0, frame, image), [75, 50]);
  assert.deepEqual(dragAt('90% 50%', -100, 0, frame, image), [100, 50], 'held at the edge');
  // The same art in a wide frame overflows vertically.
  const [x, y] = dragAt(null, 30, -30, { w: 400, h: 200 }, image);
  assert.equal(x, 50);
  assert.equal(y, 80, "scaled to 400 wide it is 300 tall, 100 past the frame");
  assert.deepEqual(dragAt('20% 20%', 10, 10, frame, { w: 0, h: 0 }), [20, 20], 'no image yet: no change');
});

test('saved tile art keeps only well-formed overrides', () => {
  assert.deepEqual(cleanTileArt({
    'main/play': { art: ' Shivan Dragon|M20 ', at: '30% 50%', extra: 1 },
    'main/centre': { at: '50% 50%' },
    'main/bad': { art: 'A|B|C', at: 'left' },
    'nopath': { art: 'X|Y' },
    'play/x': 'string',
  }), { 'main/play': { art: 'Shivan Dragon|M20', at: '30% 50%' } });
  assert.throws(() => cleanTileArt([]));
  assert.throws(() => cleanTileArt(null));
});

test('an override equal to menu.js\'s own art is dropped', () => {
  const defaults = { 'main/play': 'Shivan Dragon|M20', 'main/join': 'Diplomatic Immunity|SHM' };
  assert.deepEqual(trimTileArt({ 'main/play': { art: 'Shivan Dragon|M20', at: '20% 50%' }, 'main/join': { art: 'Diplomatic Immunity|SHM' } }, defaults),
    { 'main/play': { at: '20% 50%' } });
});

test('the editor suggests other art for the card and searches on the tile\'s name', () => {
  const ideas = searchIdeas('Commander Gauntlet', 'Command Tower|C13');
  assert.deepEqual(ideas[0], { label: 'Other art for Command Tower', q: '!"Command Tower"' });
  assert.ok(ideas.some(i => i.q === 'art:gauntlet'));
  assert.ok(ideas.some(i => i.q === 'name:commander'));
  assert.ok(!searchIdeas('Manage Decks', null).some(i => i.q.includes('decks')), 'common words are left out');
});

test("a tile's card that Forge doesn't have: Scryfall's art of that printing", async () => {
  const { scryfallArt } = await import('../src/menus/tileArt.js');
  assert.equal(scryfallArt({ name: "Adventurers' Guildhouse", set: 'DOM' }), 'https://api.scryfall.com/cards/named?exact=Adventurers%27+Guildhouse&set=dom&format=image&version=art_crop');
  assert.equal(scryfallArt({ name: 'Fire // Ice' }), 'https://api.scryfall.com/cards/named?exact=Fire+%2F%2F+Ice&format=image&version=art_crop');
});
