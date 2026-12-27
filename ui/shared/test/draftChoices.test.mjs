import test from 'node:test';
import assert from 'node:assert/strict';
import { enterChoice, readChoices, choiceItems, groupsOf, filterChoices, byYear, iconUrl, hasPackChoice, defaultPacks, packsAllowed, setName, seconds, setupFor, remember, recentItems, savedOptions, saveOptions, setRuleText, needsProduct, listed, DEFAULT_OPTIONS } from '../src/drafts/draftChoices.js';

const innistrad = { name: 'Innistrad', packs: 3, kind: 'EXPANSION', date: '2012-05-04', icon: 'isd', sets: [{ code: 'AVR', name: 'Avacyn Restored', icon: 'avr' }, { code: 'DKA', name: 'Dark Ascension', icon: 'dka' }, { code: 'ISD', name: 'Innistrad', icon: 'isd' }], combos: ['AVR/AVR/AVR', 'AVR/DKA/ISD', 'ISD/DKA/AVR'] };
const bloomburrow = { name: 'Bloomburrow', packs: 3, kind: 'EXPANSION', date: '2024-08-02', icon: 'blb', sets: [{ code: 'BLB', name: 'Bloomburrow', icon: 'blb' }], setPicks: 'NEVER' };
const m21 = { name: 'Core Set 2021', packs: 3, kind: 'CORE', date: '2020-07-03', icon: 'm21', sets: [{ code: 'M21', name: 'Core Set 2021' }] };
const masters = { name: 'Double Masters', packs: 3, kind: 'DRAFT', date: '2020-08-07', sets: [{ code: '2XM', name: 'Double Masters' }] };
const big = { name: 'Big block', packs: 3, sets: [{ code: 'A', name: 'A' }, { code: 'B', name: 'B' }, { code: 'C', name: 'C' }, { code: 'D', name: 'D' }] };
const choices = readChoices({ type: 'draftChoices', blocks: [innistrad, m21, bloomburrow, masters, big], cubes: [{ name: 'Vintage Cube', packs: 3, singleton: true }], chaos: [{ name: 'Ravnica', tag: 'RAV' }], lastCube: 'pauper' });

test('the server\'s lists, with nothing missing', () => {
  assert.deepEqual(readChoices({}), { blocks: [], fantasy: [], cubes: [], chaos: [], lastCube: '' });
  assert.equal(choices.lastCube, 'pauper');
});

test('sets come newest first, grouped by kind, with their symbols', () => {
  const items = choiceItems(choices, 'Block');
  assert.deepEqual(items.map(i => i.id), ['Bloomburrow', 'Double Masters', 'Core Set 2021', 'Innistrad', 'Big block']);
  assert.equal(items[0].icon, 'blb');
  assert.equal(items[0].year, '2024');
  assert.equal(items.find(i => i.id === 'Innistrad').sub, 'AVR · DKA · ISD');
  assert.deepEqual(groupsOf(items).map(g => [g.id, g.count]), [['EXPANSION', 2], ['CORE', 1], ['DRAFT', 1], ['OTHER', 1]]);
  assert.equal(iconUrl('BLB'), 'https://svgs.scryfall.io/sets/blb.svg');
  assert.equal(iconUrl(null), null);
});

test('cubes and themes are their names', () => {
  assert.deepEqual(choiceItems(choices, 'Custom'), [{ id: 'Vintage Cube', name: 'Vintage Cube', sub: 'Singleton · 3 packs' }]);
  assert.deepEqual(choiceItems(choices, 'Chaos').map(i => i.id), ['Ravnica']);
  assert.deepEqual(groupsOf(choiceItems(choices, 'Custom')), []);
  assert.deepEqual(choiceItems(null, 'Block'), []);
});

test('a search finds a set by name or by code, in any group', () => {
  const items = choiceItems(choices, 'Block');
  assert.deepEqual(filterChoices(items, { group: 'CORE' }).map(i => i.id), ['Core Set 2021']);
  assert.deepEqual(filterChoices(items, { query: 'bloom', group: 'CORE' }).map(i => i.id), ['Bloomburrow']);
  assert.deepEqual(filterChoices(items, { query: 'dka' }).map(i => i.id), ['Innistrad'], 'a block by one of its set codes');
  assert.deepEqual(filterChoices(items, { query: '  ' }).length, items.length);
});

test('sets run in years for headings', () => {
  const items = choiceItems(choices, 'Block');
  assert.deepEqual(byYear(items).map(r => [r.year, r.items.length]), [['2024', 1], ['2020', 2], ['2012', 1], ['', 1]]);
});

test('a block\'s packs: Forge\'s first combination, or its first set each time', () => {
  assert.equal(hasPackChoice(bloomburrow), false);
  assert.deepEqual(defaultPacks(bloomburrow), []);
  assert.deepEqual(defaultPacks(innistrad), ['AVR', 'AVR', 'AVR']);
  assert.deepEqual(defaultPacks(big), ['A', 'A', 'A']);
  assert.ok(packsAllowed(innistrad, ['ISD', 'DKA', 'AVR']));
  assert.ok(!packsAllowed(innistrad, ['ISD', 'ISD', 'AVR']), 'not a combination Forge offers');
  assert.ok(packsAllowed(big, ['D', 'B', 'A']));
  assert.ok(!packsAllowed(big, ['D', 'B']), 'three packs');
  assert.ok(!packsAllowed(big, ['D', 'B', 'Z']));
  assert.equal(setName(innistrad, 'DKA'), 'Dark Ascension');
  assert.equal(setName(innistrad, 'XYZ'), 'XYZ');
});

test('the set\'s own rule in words', () => {
  assert.equal(setRuleText('NEVER'), 'one card from each pack');
  assert.match(setRuleText('WHEN_POD_SIZE_IS_4'), /four/);
  assert.equal(setRuleText(undefined), null);
});

test('timer fields', () => {
  assert.equal(seconds('', 60), 60);
  assert.equal(seconds(-3, 60), 60);
  assert.equal(seconds(0, 60), 0);
  assert.equal(seconds(45.7, 60), 45);
  assert.equal(seconds(99999, 60), 3600);
  assert.equal(seconds('abc', 120), 120);
});

test('the setup sent: nothing until the pool\'s product is chosen', () => {
  const o = structuredClone(DEFAULT_OPTIONS);
  assert.ok(needsProduct('Block') && needsProduct('Import') && !needsProduct('Full'));
  assert.ok(listed('Chaos') && !listed('Import'));
  assert.equal(setupFor('Block', o), null);
  assert.equal(setupFor('Import', o), null);
  assert.deepEqual(setupFor('Full', o, { others: false }), { picks: 'SET' });
  o.products.Block = 'Bloomburrow';
  o.picks = 'ALWAYS';
  o.pickSeconds = '';
  o.graceSeconds = 0;
  assert.deepEqual(setupFor('Block', o, { block: bloomburrow }), { product: 'Bloomburrow', picks: 'ALWAYS', pickSeconds: 60, graceSeconds: 0 });
  o.picks = 'TWELVE';
  assert.equal(setupFor('Block', o, { block: bloomburrow, others: false }).picks, 'SET');
});

test('a block with packs to choose sends them, and only ones Forge offers', () => {
  const o = { ...structuredClone(DEFAULT_OPTIONS), products: { Block: 'Innistrad' } };
  assert.deepEqual(setupFor('Block', o, { block: innistrad, others: false }), { product: 'Innistrad', packs: ['AVR', 'AVR', 'AVR'], picks: 'SET' });
  o.packs.Innistrad = ['ISD', 'DKA', 'AVR'];
  assert.deepEqual(setupFor('Block', o, { block: innistrad, others: false }).packs, ['ISD', 'DKA', 'AVR']);
  o.packs.Innistrad = ['ISD', 'ISD', 'AVR'];
  assert.equal(setupFor('Block', o, { block: innistrad }), null);
});

test('recent choices, most recent first, and only ones still offered', () => {
  let o = structuredClone(DEFAULT_OPTIONS);
  o = remember(o, 'Block', 'Innistrad');
  o = remember(o, 'Block', 'Bloomburrow');
  o = remember(o, 'Block', 'Innistrad');
  o = remember(o, 'Block', 'Gone');
  assert.deepEqual(o.recent.Block, ['Gone', 'Innistrad', 'Bloomburrow']);
  assert.deepEqual(recentItems(choiceItems(choices, 'Block'), o, 'Block').map(i => i.id), ['Innistrad', 'Bloomburrow']);
  assert.equal(remember(o, 'Block', '', 2), o);
  assert.equal(remember(o, 'Custom', 'a', 2).recent.Block.length, 3);
});

test('the options are kept in the browser', () => {
  const box = new Map();
  const storage = { getItem: k => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) };
  assert.deepEqual(savedOptions(storage), DEFAULT_OPTIONS);
  saveOptions({ ...DEFAULT_OPTIONS, products: { Chaos: 'Ravnica' }, pickSeconds: 30 }, storage);
  const back = savedOptions(storage);
  assert.equal(back.products.Chaos, 'Ravnica');
  assert.equal(back.pickSeconds, 30);
  box.set('gn-draft-options', '{"products":[1],"recent":null}');
  assert.deepEqual(savedOptions(storage).products, {});
  box.set('gn-draft-options', 'not json');
  assert.deepEqual(savedOptions(storage), DEFAULT_OPTIONS);
});

test('Enter chooses the only match, or the one named as typed', () => {
  const items = [{ id: 'a', name: 'Alchemy: Bloomburrow', codes: ['YBLB'] }, { id: 'b', name: 'Bloomburrow', codes: ['BLB'] }];
  assert.equal(enterChoice(items, 'bloomburrow ').id, 'b');
  assert.equal(enterChoice(items, 'blb').id, 'b');
  assert.equal(enterChoice(items, 'bloom'), null);
  assert.equal(enterChoice(items.slice(0, 1), 'bloom').id, 'a');
  assert.equal(enterChoice([], 'x'), null);
});

test("a block's item carries its booster picture, else its first set's", () => {
  const withPack = { ...bloomburrow, pack: '/img?key=b%3ABLB_1.jpg' };
  assert.equal(choiceItems({ blocks: [withPack] }, 'Block')[0].pack, '/img?key=b%3ABLB_1.jpg');
  const fromSet = { ...m21, sets: [{ code: 'M21', name: 'Core Set 2021', pack: '/img?key=b%3AM21_1.jpg' }] };
  assert.equal(choiceItems({ blocks: [fromSet] }, 'Block')[0].pack, '/img?key=b%3AM21_1.jpg');
  assert.equal(choiceItems({ blocks: [innistrad] }, 'Block')[0].pack, null);
});

test("a new draft lobby starts with the tile's product, else the last one drafted, else the first", async () => {
  const { firstDraft, DEFAULT_OPTIONS } = await import('../src/drafts/draftChoices.js');
  const options = { ...DEFAULT_OPTIONS, products: { Block: 'Innistrad' } };
  assert.equal(firstDraft(choices, { pool: 'Block', product: 'Core Set 2021' }, options).product, 'Core Set 2021');
  assert.equal(firstDraft(choices, { pool: 'Block' }, options).product, 'Innistrad');
  assert.equal(firstDraft(choices, { pool: 'Block' }, DEFAULT_OPTIONS).product, 'Bloomburrow');
  assert.equal(firstDraft(choices, { pool: 'Full' }, options).product, undefined, 'the full card pool has none');
  assert.equal(firstDraft(choices, {}, options).pool, 'Block', 'a set, until they drafted something else');
  assert.equal(firstDraft(choices, {}, { ...options, pool: 'Full' }).pool, 'Full');
  assert.deepEqual(firstDraft(choices, {}, { ...options, pool: 'Import', products: { Import: 'thepaupercube' } }).product, 'thepaupercube');
  assert.equal(firstDraft(choices, {}, { ...options, pool: 'Import' }).pool, 'Block', "a cube without its id can't be drafted");
});
