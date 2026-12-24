import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DECK_FORMATS, formatName, formatsOfKinds, toggled, standing, passes, acceptsOf, savedAccept, saveAccept, primaryOf } from '../src/decks/deckFormats.js';

/** A storage like localStorage, in memory. */
const memory = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };

// Decks as the server lists them: their kind (`format`), the formats they are for and those they pass.
const ATRAXA = { id: 'mine:commander/Atraxa', name: 'Atraxa', format: 'commander', formats: ['commander', 'duelcommander'], valid: ['commander', 'duelcommander'] };
const KNIGHTS = { id: 'mine:commander/Knights', name: 'Knights', format: 'commander', formats: ['pendragon'], valid: ['pendragon'] };
const WIP = { id: 'mine:commander/Wip', name: 'Wip', format: 'commander', formats: ['commander'], valid: [] };
const ELVES = { id: 'mine:constructed/Elves', name: 'Elves', format: 'constructed', formats: ['constructed', 'modern'], valid: ['constructed'], legal: ['modern'] };
const BURN = { id: 'precon:Burn', name: 'Burn', format: 'constructed', formats: ['constructed', 'legacy'], valid: ['constructed', 'legacy'], legal: ['legacy'] };
const RATS = { id: 'mine:horde/Rats', name: 'Rats', format: 'hordedeck', formats: ['hordedeck'], valid: ['hordedeck'] };
const DECKS = [ATRAXA, KNIGHTS, WIP, ELVES, BURN, RATS];

test("the editor builds to a deck's first format that isn't a kind's own", () => {
  assert.equal(primaryOf(['commander', 'pendragon'], 'commander'), 'pendragon');
  assert.equal(primaryOf(['hordedeck'], 'hordedeck'), '', 'a Horde deck has no deck rules to build to');
  assert.equal(primaryOf(['brawl'], 'brawl'), '', "a Brawl deck's folder is its format");
  assert.equal(primaryOf([], 'constructed'), '');
});

const HORDE = { title: 'Horde', format: 'commander', formats: ['commander', 'constructed'], horde: true, accepts: { offer: formatsOfKinds(['commander', 'constructed']), first: ['commander'] } };

import { FAMILIES, familyOf, deckKindOf, compatible, kindForFormats, DECK_FORMATS as ALL_FORMATS } from '../src/decks/deckFormats.js';

test('every format is in exactly one family', () => {
  const listed = FAMILIES.flatMap(f => f.codes);
  assert.deepEqual([...listed].sort(), ALL_FORMATS.map(f => f.code).sort());
  assert.equal(new Set(listed).size, listed.length);
  assert.equal(familyOf('paupercommander').id, 'commander');
  assert.equal(familyOf('creaturefeature').id, 'constructed');
  assert.equal(familyOf('nope'), null);
});

test('a deck is one kind: formats of another kind are not compatible, and a Horde deck is a kind of its own', () => {
  assert.equal(deckKindOf('pauper'), 'constructed');
  assert.equal(deckKindOf('paupercommander'), 'commander');
  assert.equal(deckKindOf('brawl'), 'brawl', 'Brawl decks have a folder of their own');
  assert.equal(deckKindOf('hordedeck'), 'hordedeck');
  assert.ok(compatible('legacy', ['pauper']));
  assert.ok(!compatible('hordedeck', ['commander']));
  assert.ok(!compatible('paupercommander', ['pauper']));
  assert.ok(!compatible('brawl', ['commander']));
  assert.ok(compatible('commander', []));
});

test("the deck's kind follows its formats", () => {
  assert.equal(kindForFormats(['paupercommander'], 'constructed'), 'commander');
  assert.equal(kindForFormats(['hordedeck'], 'constructed'), 'hordedeck', 'ticking Horde deck makes a Horde deck');
  assert.equal(kindForFormats([], 'brawl'), 'brawl');
  assert.equal(kindForFormats(['brawl'], 'commander'), 'brawl');
});

test("the deck editor's families are the main menu's branches, in its order", async () => {
  const { menuTree } = await import('../src/menus/menu.js');
  const tree = menuTree([]);
  const ids = path => tree[path].entries.map(e => e.id);
  // The menu calls Constructed's own deck rules Open, and Horde's deck lives under Challenges → Horde.
  const asMenu = { constructed: 'open' };
  for (const [family, path] of [['constructed', 'play/constructed'], ['commander', 'play/commander']]) {
    const codes = FAMILIES.find(f => f.id === family).codes.map(c => asMenu[c] ?? c);
    assert.deepEqual(codes, ids(path).filter(id => codes.includes(id)), family);
    for (const c of codes) assert.ok(ids(path).includes(c), `${c} is on the ${path} menu`);
  }
  assert.ok(ids('play/challenges').includes('horde'));
  assert.deepEqual(FAMILIES.find(f => f.id === 'challenges').codes, ['hordedeck']);
});
