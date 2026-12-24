import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatGroups, familyGroups, OTHER, listedFormats, formatsLabel, sorted, fits, actionsFor, MINE, creditLine } from '../src/decks/deckList.js';

const DECKS = [
  { id: 'precon:a', name: 'Zombies', source: 'Forge precons', colors: 'B', formats: ['constructed', 'modern', 'legacy'] },
  { id: 'mine:b', name: 'frogs', source: MINE, colors: 'UG', modified: 100, editable: true, commanders: ['Grolnok, the Omnivore'], formats: ['commander', 'pendragon'] },
  { id: 'mine:c', name: 'Burn', source: MINE, colors: 'R', modified: 300, editable: true, formats: ['modern'] },
  { id: 'camp:d', name: 'Starter', source: 'Campaign', colors: 'W', campaign: { save: 's' }, formats: ['constructed'] },
  { id: 'mine:e', name: 'Artifacts', source: MINE, colors: '', editable: true, formats: ['constructed'] },
  { id: 'gnprecon:f', name: 'Knights', source: 'Game Night precons', colors: 'W', formats: ['pendragon'] },
];

test('decks are grouped by format, campaign decks first, then by source in each', () => {
  const g = formatGroups(DECKS);
  assert.deepEqual(g.map(x => x.name), ['Campaign', 'Constructed, no format', 'Modern', 'Legacy', 'Commander', 'Pendragon']);
  const modern = g.find(x => x.id === 'modern');
  assert.deepEqual(modern.sources.map(s => [s.source, s.total]), [[MINE, 1], ['Forge precons', 1]], 'my decks before precons');
  assert.equal(modern.total, 2);
  assert.deepEqual(g.find(x => x.id === 'constructed').sources[0].decks.map(d => d.name), ['Artifacts'], 'only decks for no other format');
});

test('a deck is listed under each format, less plain Constructed beside a real one', () => {
  assert.deepEqual(listedFormats(DECKS[0]), ['modern', 'legacy']);
  assert.deepEqual(listedFormats(DECKS[4]), ['constructed']);
  assert.deepEqual(listedFormats({ format: 'commander', legal: ['brawl'] }), ['commander', 'brawl'], "an older server's deck: its kind and legal formats");
  assert.equal(formatsLabel(DECKS[0]), 'Modern, Legacy');
});

test("formats are nested in the main menu's families, campaign first and unknown formats last", () => {
  const all = [...DECKS, { id: 'x', name: 'X', source: MINE, formats: ['oldschool'] }];
  const f = familyGroups(all);
  assert.deepEqual(f.map(x => [x.name, x.flat]), [['Campaign', true], ['Constructed', false], ['Commander', false], [OTHER, false]]);
  assert.deepEqual(f[1].formats.map(g => g.name), ['Constructed, no format', 'Modern', 'Legacy']);
  assert.deepEqual(f[2].formats.map(g => g.name), ['Commander', 'Pendragon']);
  assert.equal(f[1].total, 3, 'a deck for Modern and Legacy counts once in its family');
  assert.equal(f[2].total, 2);
  const red = familyGroups(all, { colors: ['R'] });
  assert.equal(red.find(x => x.id === 'constructed').count, 1);
  assert.equal(red.find(x => x.id === 'commander').count, 0);
  assert.equal(red.find(x => x.id === 'commander').total, 2, 'the total counts every deck in the family');
});

test('formats unknown to us come after ours', () => {
  assert.deepEqual(formatGroups([{ id: 'x', name: 'X', source: MINE, formats: ['oldschool'] }]).map(g => g.name), ['oldschool']);
});

test('search finds names and commanders; colours keep decks with each chosen colour', () => {
  assert.ok(fits(DECKS[1], { query: 'grol' }));
  assert.ok(!fits(DECKS[1], { query: 'zzz' }));
  assert.ok(fits(DECKS[1], { colors: ['G'] }));
  assert.ok(!fits(DECKS[1], { colors: ['G', 'R'] }));
  const g = formatGroups(DECKS, { colors: ['R'] }).find(x => x.id === 'modern');
  assert.deepEqual(g.sources[0].decks.map(d => d.name), ['Burn']);
  assert.equal(g.count, 1);
  assert.equal(g.total, 2, 'the total counts every deck for the format');
});

test('sorts by name or colours', () => {
  const mine = DECKS.filter(d => d.source === MINE);
  assert.deepEqual(sorted(mine, 'name').map(d => d.name), ['Artifacts', 'Burn', 'frogs']);
  assert.deepEqual(sorted(mine, 'colors').map(d => d.name), ['Burn', 'frogs', 'Artifacts']);
});

test('actions: own decks edit and delete, campaign decks edit, others copy', () => {
  assert.deepEqual(actionsFor(DECKS[1]), { edit: true, copy: true, remove: true });
  assert.deepEqual(actionsFor(DECKS[3]), { edit: true, copy: true, remove: false });
  assert.deepEqual(actionsFor(DECKS[0]), { edit: false, copy: true, remove: false });
  assert.deepEqual(actionsFor(null), { edit: false, copy: false, remove: false });
});

test("a deck's credit line is its sources, then its authors after by; a search finds them", () => {
  assert.equal(creditLine({ sources: ['Open Source'], authors: ['@wobbles'] }), 'Open Source · by @wobbles');
  assert.equal(creditLine({ authors: ['Ann', 'Bo'] }), 'by Ann, Bo');
  assert.equal(creditLine({ sources: ['HordeMagic.com', 'https://hordemagic.com/'] }), 'HordeMagic.com · https://hordemagic.com/');
  assert.equal(creditLine({ name: 'x' }), '');
  assert.equal(creditLine(null), '');
  const d = { name: 'Sliver Horde', authors: ['@wobbles'], sources: ['Horde Magic: An Open Source Project'] };
  assert.ok(fits(d, { query: 'wobbles' }));
  assert.ok(fits(d, { query: 'open source' }));
  assert.ok(!fits(d, { query: 'zombie' }));
});
