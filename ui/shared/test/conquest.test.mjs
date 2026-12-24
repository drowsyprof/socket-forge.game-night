import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mapRows, hereEvent, canTravel, isHere, stepText, exchangeTotal, toggleColor, deckBuilder, conquestMain, mainSize, resultButtons, variantNames, selectedCommander } from '../src/conquest/conquest.js';
import { addToDeck, poolLeft } from '../src/drafts/limited.js';
import { menuTree } from '../src/menus/menu.js';

const ev = (region, row, col, status = 'fog') => ({ region, row, col, name: `E${region}${row}${col}`, status, variants: [], tier: -1 });
const state = {
  plane: { name: 'Alara', label: 'Alara', rows: 2, cols: 2, regions: [{ name: 'Bant' }, { name: 'Esper' }] },
  location: { region: 0, row: 0, col: 0 },
  events: [ev(0, 0, 0, 'conquered'), ev(0, 1, 0, 'open'), ev(0, 0, 1, 'open'), ev(0, 1, 1), ev(1, 0, 0), ev(1, 1, 0), ev(1, 0, 1), ev(1, 1, 1)],
  commanders: [{ card: { name: 'A' } }, { card: { name: 'B' }, selected: true }],
};

test('the map is drawn top down: the last region and its top row first', () => {
  const rows = mapRows(state);
  assert.deepEqual(rows.map(r => `${r.region}/${r.row}`), ['1/1', '1/0', '0/1', '0/0']);
  assert.deepEqual(rows.map(r => r.first), [true, false, true, false]);
  assert.equal(rows[0].regionName, 'Esper');
  assert.deepEqual(rows[3].cells.map(c => c.name), ['E000', 'E001']);
  assert.deepEqual(mapRows(null), []);
});

test('the planeswalker travels to open and conquered squares, not into the fog', () => {
  assert.equal(hereEvent(state).name, 'E000');
  assert.ok(isHere(state, state.events[0]));
  assert.ok(!canTravel(state, state.events[0]), 'already there');
  assert.ok(canTravel(state, state.events[1]));
  assert.ok(!canTravel(state, state.events[3]));
  assert.equal(selectedCommander(state).card.name, 'B');
});

test('reward steps read as lines', () => {
  assert.deepEqual(stepText({ kind: 'badge', tier: 0, emblems: 1 }), { title: 'Common badge', line: 'Event conquered. 1 planeswalk emblem.' });
  assert.equal(stepText({ kind: 'commander', region: 'Bant', card: { name: 'Rafiq' } }).line, 'New commander: Rafiq.');
  assert.equal(stepText({ kind: 'commander', region: 'Bant', card: { name: 'Rafiq' }, shards: 300 }).line, 'Rafiq again: 300 shards instead.');
  assert.equal(stepText({ kind: 'wheel', outcome: 'double_booster' }).line, 'It lands on two boosters.');
  assert.equal(stepText({ kind: 'booster', n: 2, of: 2, cards: [{}, {}] }).title, 'Booster 2 of 2');
  assert.equal(stepText({ kind: 'shards', amount: 400, duplicates: true }).line, '400 shards for the cards you already had.');
});

test('the shard exchange adds up the chosen cards', () => {
  assert.deepEqual(exchangeTotal([{ value: 75 }, { value: 225 }], true), { total: 300, label: 'Exile 2 cards for 300 shards' });
  assert.deepEqual(exchangeTotal([{ cost: 150 }], false), { total: 150, label: 'Retrieve 1 card for 150 shards' });
});

test('colour filters toggle in WUBRG order', () => {
  assert.equal(toggleColor('WG', 'U'), 'WUG');
  assert.equal(toggleColor('WUG', 'W'), 'UG');
  assert.equal(toggleColor('', 'R'), 'R');
});

test("a commander's deck takes unlocked cards, keeps its commander and counts only the main deck", () => {
  const d = { kind: 'conquest', name: 'Rafiq', commander: { name: 'Rafiq', set: 'ALA' }, sections: {
    Commander: [{ name: 'Rafiq', count: 1 }], Main: [{ name: 'Plains', count: 2 }, { name: 'Akrasan Squire', count: 1 }],
    Sideboard: [{ name: 'Sigiled Paladin', count: 1 }] } };
  const b = deckBuilder(d);
  assert.equal(mainSize(b), 3);
  assert.ok(addToDeck(b, 'Sigiled Paladin'));
  assert.ok(!addToDeck(b, 'Sigiled Paladin'), 'only as many as unlocked');
  assert.ok(addToDeck(b, 'Plains'), 'basic lands freely');
  assert.ok(!poolLeft(b).some(c => c.name === 'Rafiq'), 'the commander is not in the pool');
  assert.deepEqual(conquestMain(b), [{ name: 'Plains', count: 3 }, { name: 'Akrasan Squire', count: 1 }, { name: 'Sigiled Paladin', count: 1 }]);
});

test("the end screen shows Forge's win/lose buttons", () => {
  assert.deepEqual(resultButtons({ actions: [{ code: 'retry', label: 'Retry' }, { code: 'quit', label: 'Quit' }] }),
    [{ code: 'retry', label: 'Retry', primary: false }, { code: 'quit', label: 'Quit', primary: true }]);
  assert.deepEqual(resultButtons({ done: true, actions: [{ code: 'quit' }] }), []);
  assert.deepEqual(resultButtons(null), []);
  assert.equal(resultButtons({ actions: [{ code: 'quit', label: '' }] })[0].label, 'Quit');
});

test('event variants have names', () => {
  assert.deepEqual(variantNames(['commander', 'planechase']), ['Commander', 'Planechase']);
});

test('the Campaign menu opens Planar Conquest', () => {
  const tile = menuTree().campaign.entries.find(e => e.id === 'conquest');
  assert.deepEqual(tile.go, { conquest: true });
});
