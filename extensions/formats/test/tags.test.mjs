// Our deck tags (tags.mjs), ported from Socket Forge's DeclaredFormatsTest, DeckCreditsTest and
// TokenArtTest when Socket Forge stopped reading them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as t from '../src/tags.mjs';

test('a deck\'s format tags name its formats, in our order; other tags are left alone', () => {
  assert.deepEqual(t.formatsOf(['format:Pendragon', 'format:modern', 'format:nonsense', 'colour:red']), ['modern', 'pendragon']);
  assert.deepEqual(t.withFormats(['format:modern', 'format:horde', 'format:nonsense', 'x'], ['creaturefeature']), ['format:nonsense', 'x', 'format:creaturefeature'],
    'known format tags and the retired survivor mark go; an unknown one stays');
  assert.deepEqual(t.withFormats(['format:modern'], []), [], 'none: back to its defaults');
  assert.throws(() => t.withFormats([], ['nope']), /Unknown format/);
});

test('authors and sources are numbered in order, with commas escaped', () => {
  const tags = t.withCredits(['source:1:old'], ['@wobbles', 'Ann, Bo'], ['HordeMagic.com']);
  assert.deepEqual(tags, ['author:1:@wobbles', 'author:2:Ann%2C Bo', 'source:1:HordeMagic.com']);
  assert.deepEqual(t.creditsOf([...tags].sort().reverse()), { authors: ['@wobbles', 'Ann, Bo'], sources: ['HordeMagic.com'] }, 'read by number, whatever the order');
  assert.deepEqual(t.withCredits(['author:1:a'], null, []), ['author:1:a'], 'left out: kept');
  assert.throws(() => t.withCredits([], Array(21).fill('x'), null), /at most 20/);
  assert.throws(() => t.withCredits([], ['x'.repeat(201)], null), /at most 200/);
});

test('token art is a tag per token; a bad printing is refused', () => {
  const tags = t.withTokenArt(['token:old=M11|1', 'x'], { b_2_2_zombie: 'M11|20', c_a_treasure_sac: null });
  assert.deepEqual(tags, ['x', 'token:b_2_2_zombie=M11|20']);
  assert.deepEqual(t.tokenArtOf([...tags, 'token:bad=no printing']), { b_2_2_zombie: 'M11|20' });
  assert.throws(() => t.withTokenArt([], { b_2_2_zombie: 'M11' }), /Not a token printing/);
  assert.throws(() => t.withTokenArt([], { 'Bad Script': 'M11|1' }), /Not a token script/);
});

test('a Creature Feature precon\'s featured type is its comment line', () => {
  assert.equal(t.featuredOf('Notes\nFeatured type: Elf\n'), 'Elf');
  assert.equal(t.featuredOf(null), null);
  assert.equal(t.commentFor(['creaturefeature'], ' Elf '), 'Featured type: Elf');
  assert.equal(t.commentFor(['modern'], 'Elf'), undefined, 'only a Creature Feature deck has one');
});

test('pages see a deck\'s tags as fields, and Socket Forge gets fields back as tags', () => {
  assert.deepEqual(t.forPage({ id: 'a', tags: ['author:1:Jo', 'format:modern'], comment: 'Featured type: Elf' }), { id: 'a', authors: ['Jo'], featured: 'Elf' });
  const m = t.forServer({ t: 'saveDeck', id: 'a', formats: ['creaturefeature'], authors: ['Jo'], tokenArt: { b_2_2_zombie: 'M11|20' }, featured: 'Elf' }, ['source:1:S', 'format:modern']);
  assert.deepEqual(m, { t: 'saveDeck', id: 'a', tags: ['source:1:S', 'format:creaturefeature', 'author:1:Jo', 'token:b_2_2_zombie=M11|20'], comment: 'Featured type: Elf' });
  assert.deepEqual(t.forServer({ t: 'saveDeck', id: 'a' }, ['format:modern']).tags, ['format:modern'], 'fields left out keep the deck\'s tags');
});
