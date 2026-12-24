// Our formats' deck rules (rules.mjs) and judging decks by them (judge.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as r from '../src/rules.mjs';

// ---------- Formats ----------

test('our own formats and the others', () => {
  assert.equal(r.formatOf('commander'), null, 'Commander itself is a deck kind, not a filter');
  assert.ok(r.ours(r.formatOf('paupercommander')) && r.formatOf('paupercommander').ownRules);
  assert.ok(r.ours(r.formatOf('creaturefeature')) && !r.formatOf('creaturefeature').ownRules, "on top of Constructed's rules");
  assert.ok(!r.ours(r.formatOf('predh')), 'Forge checks PreDH');
  assert.equal(r.formatOf('creaturefeature').kind, 'constructed');
});

test('Socket Forge checks the kinds and every format whose rules are Forge\'s', () => {
  assert.deepEqual(r.FORGE_CHECKS, ['constructed', 'commander', 'brawl', 'oathbreaker', 'tinyleaders', 'duelcommander', 'predh',
    'standard', 'pioneer', 'historic', 'modern', 'premodern', 'legacy', 'vintage', 'pauper']);
});

test('every format of ours can be declared, and a message\'s list is checked code by code', () => {
  for (const f of r.FORMATS) assert.equal(r.declaredOf(f.code).kind, f.kind, f.code);
  assert.deepEqual(r.parseFormats(['Commander', 'pendragon', 'commander']), ['commander', 'pendragon']);
  assert.deepEqual(r.parseFormats(null), []);
  assert.throws(() => r.parseFormats(['nope']));
  assert.throws(() => r.parseFormats('commander'));
  assert.throws(() => r.declaredProblem('horde', { kind: 'constructed', forge: {} }, () => null), /Unknown format/);
});

test('with no tags a deck is for the formats of its kind it passes', () => {
  const legal = new Set(['constructed', 'legacy', 'vintage', 'hordedeck', 'commander']);
  assert.deepEqual(r.defaults('constructed', 'constructed', c => legal.has(c)), ['constructed', 'legacy', 'vintage']);
  assert.deepEqual(r.defaults('hordedeck', 'hordedeck', () => true), ['hordedeck']);
  assert.deepEqual(r.defaults('constructed', 'constructed', () => false), ['constructed'], "a deck in progress: its folder's");
  assert.deepEqual(r.defaults('brawl', 'commander', () => false), ['brawl']);
  assert.deepEqual(r.defaults('commander', 'commander', c => c === 'pendragon'), ['pendragon']);
});

// ---------- A deck's verdict ----------

const forgeAll = (problems = {}) => problems;
const CHECKED = { checked: r.FORGE_CHECKS };
const elves = { creatureTypes: ['Elf'], identity: 'G' };
const facts = name => ({ 'Llanowar Elves': elves, Forest: { identity: '', basic: true, land: true } })[name] ?? null;

test('a constructed deck: legal in Open, in Forge\'s formats without a problem, and in Creature Feature by our rule', () => {
  const deck = { kind: 'constructed', folder: 'constructed', named: [], ...CHECKED, forge: forgeAll({ standard: 'Not legal in Standard', pioneer: 'x' }),
    cards: { Main: [{ name: 'Llanowar Elves', count: 30 }, { name: 'Forest', count: 30 }] } };
  const v = r.verdict(deck, facts);
  assert.deepEqual(v.legal, ['constructed', 'historic', 'modern', 'premodern', 'legacy', 'vintage', 'pauper', 'creaturefeature']);
  assert.deepEqual(v.formats, v.legal, 'no tags: the formats it passes');
  assert.equal(v.declared, false);
  const fewer = { ...deck, cards: { Main: [{ name: 'Llanowar Elves', count: 20 }, { name: 'Forest', count: 40 }] } };
  assert.ok(!r.legalIn(fewer, facts).includes('creaturefeature'));
  assert.match(r.declaredProblem('creaturefeature', fewer, facts), /Needs at least 30 creature cards/);
  const notConstructed = { ...deck, ...CHECKED, forge: forgeAll({ constructed: 'Too few cards' }) };
  assert.ok(!r.legalIn(notConstructed, facts).includes('constructed'));
  assert.equal(r.declaredProblem('creaturefeature', notConstructed, facts), 'Too few cards', "Constructed's rules come first");
});

test('tags win over defaults, and valid is those it passes', () => {
  const deck = { kind: 'commander', folder: 'commander', named: ['commander', 'pendragon'], ...CHECKED, forge: forgeAll(), cards: { Main: [] } };
  const v = r.verdict(deck, facts);
  assert.deepEqual(v.formats, ['commander', 'pendragon']);
  assert.deepEqual(v.valid, ['commander']);
  assert.equal(v.declared, true);
  assert.deepEqual(r.verdict({ ...deck, named: ['hordedeck'] }, facts).valid, ['hordedeck'], 'a Horde deck has no deck rules');
});

test("a format Forge didn't check isn't passed", () => {
  const deck = { kind: 'constructed', named: [], forge: {}, cards: { Main: [] } };
  assert.equal(r.declaredProblem('modern', deck, facts), "Forge didn't check it.");
  assert.deepEqual(r.legalIn(deck, facts), []);
});

test('card facts come from the card list', () => {
  const f = r.cardFacts({ cards: [{ name: 'Llanowar Elves', identity: 'G', f: { creatureTypes: ['Elf', 'Druid'], common: true } }] });
  assert.deepEqual(f('Llanowar Elves'), { identity: 'G', creatureTypes: ['Elf', 'Druid'], common: true });
  assert.equal(f('Nothing'), null);
  const deck = { cards: { Main: [{ name: 'Llanowar Elves', count: 2 }, { name: 'Nothing', count: 1 }] } };
  assert.deepEqual(r.creatureCards(deck, f), [{ creature: true, types: ['Elf', 'Druid'] }, { creature: true, types: ['Elf', 'Druid'] }, { creature: false, types: [] }]);
});

// ---------- Creature Feature ----------

function cfDeck(elves, goblins, elfWarriors, changelings, others) {
  const d = [];
  const add = (n, c) => { for (let i = 0; i < n; i++) d.push(c); };
  add(elves, { creature: true, types: ['Elf'] });
  add(goblins, { creature: true, types: ['Goblin'] });
  add(elfWarriors, { creature: true, types: ['Elf', 'Warrior'] });
  add(changelings, { creature: true, types: ['Shapeshifter'] });
  add(others, { creature: false, types: [] });
  return d;
}

test('Creature Feature rounds half and two thirds up', () => {
  assert.equal(r.half(60), 30);
  assert.equal(r.half(61), 31);
  assert.equal(r.twoThirds(30), 20);
  assert.equal(r.twoThirds(31), 21);
  assert.equal(r.twoThirds(32), 22);
});

test('Creature Feature: sixty cards with thirty creatures, twenty of a type', () => {
  const c = r.creatureFeature(cfDeck(20, 10, 0, 0, 30));
  assert.ok(c.legal);
  assert.equal(c.type, 'Elf');
  assert.equal(c.shared, 20);
  assert.equal(c.problem, null);
});

test('Creature Feature: half of an odd deck rounds up', () => {
  const c = r.creatureFeature(cfDeck(30, 0, 0, 0, 31));
  assert.equal(c.needCreatures, 31);
  assert.equal(c.problem, 'Needs at least 31 creature cards, half of its 61 cards (has 30).');
});

test('Creature Feature: a creature with several types counts for each, a changeling for its printed types', () => {
  const c = r.creatureFeature(cfDeck(12, 10, 8, 0, 30));
  assert.ok(c.legal);
  assert.equal(c.shared, 20);
  const g = r.creatureFeature(cfDeck(10, 16, 0, 4, 30));
  assert.ok(!g.legal);
  assert.equal(g.problem, 'Needs 20 of its 30 creatures to share a creature type; the most is 16 Goblin (4 short).');
});

test('Creature Feature: ties go to the first type by name; no creatures', () => {
  assert.equal(r.creatureFeature(cfDeck(15, 15, 0, 0, 30)).type, 'Elf');
  assert.equal(r.creatureFeature(cfDeck(17, 13, 0, 0, 30)).problem, 'Needs 20 of its 30 creatures to share a creature type; the most is 17 Elf (3 short).');
  const none = r.creatureFeature(cfDeck(0, 0, 0, 0, 60));
  assert.equal(none.type, null);
  assert.equal(none.problem, 'Needs at least 30 creature cards, half of its 60 cards (has 0).');
});

// ---------- Pauper Commander and Pendragon ----------

const card = (name, more = {}) => ({ name, count: 1, identity: '', common: true, legalInCommander: true, ...more });
const creature = (name, more = {}) => card(name, { creature: true, ...more });
const deck = (total, forests) => {
  const main = [card('Forest', { identity: 'G', count: forests, basic: true })];
  for (let i = 0; i < total - forests; i++) main.push(card('Common ' + i, { identity: 'G' }));
  return main;
};
const ninetyNine = forests => deck(99, forests);
const uncommonElf = () => creature('Elf Uncommon', { identity: 'G', uncommon: true, common: false });

test('a Pauper Commander deck', () => {
  assert.equal(r.pauperCommander([uncommonElf()], ninetyNine(40)), null);
});

test('Pauper Commander needs an uncommon creature commander', () => {
  assert.match(r.pauperCommander([creature('Llanowar Elves', { identity: 'G' })], ninetyNine(40)), /never printed at uncommon/);
  assert.match(r.pauperCommander([creature('Dryad Arbor', { identity: 'G', land: true, uncommon: true })], ninetyNine(40)), /isn't a nonland creature/);
  assert.match(r.pauperCommander([], ninetyNine(40)), /Needs a commander/);
});

test('Pauper Commander partners and Backgrounds', () => {
  const main = deck(98, 39);
  const a = creature('A', { identity: 'G', uncommon: true, partner: true });
  const b = creature('B', { identity: 'G', uncommon: true, partner: true });
  assert.equal(r.pauperCommander([a, b], main), null);
  assert.match(r.pauperCommander([a, { ...b, partner: false }], main), /can't be commanders together/);
  const chooser = creature('Chooser', { identity: 'G', uncommon: true, chooseBackground: true });
  const bg = card('Background', { identity: 'G', uncommon: true, background: true });
  assert.equal(r.pauperCommander([chooser, bg], main), null);
  const pir = creature('Pir', { identity: 'G', uncommon: true, partnerWith: 'Toothy' });
  const toothy = creature('Toothy', { identity: 'G', uncommon: true, partnerWith: 'Pir' });
  assert.equal(r.pauperCommander([pir, toothy], main), null);
});

test("Pauper Commander's 99", () => {
  const main = ninetyNine(40);
  main[1] = card('Rare Thing', { identity: 'G', common: false });
  main[2] = card('Arena Common', { identity: 'G', common: false, arenaCommon: true });
  main[3] = card('Rhystic Study', { identity: 'G' });
  main[4] = card('Island', { identity: 'U' });
  main[5] = card('Common 6', { identity: 'G' });
  const p = r.pauperCommander([uncommonElf()], main);
  assert.ok(p.includes('Not printed at common (paper or Magic Online): Rare Thing, Arena Common.'), p);
  assert.ok(p.includes('Banned: Rhystic Study.'), p);
  assert.ok(p.includes("Outside the commanders' colour identity: Island."), p);
  assert.ok(p.includes('Singleton: more than one of 2 Common 6.'), p);
});

test('size is exactly 100, and cards that allow any number may repeat', () => {
  assert.match(r.pauperCommander([uncommonElf()], deck(98, 40)), /needs exactly 100/);
  const main = ninetyNine(40);
  main[1] = card('Rat Colony', { identity: 'G', count: 2, anyNumber: true });
  main.splice(2, 1);
  assert.equal(r.pauperCommander([uncommonElf()], main), null);
});

test('banned everywhere', () => {
  const main = ninetyNine(40);
  main[1] = card('Stone-Throwing Devils', { identity: 'G' });
  main[2] = card('Conspiracy Card', { identity: 'G', conspiracy: true });
  main[3] = card('Ante Card', { identity: 'G', ante: true });
  assert.match(r.pauperCommander([uncommonElf()], main), /Banned: Stone-Throwing Devils, Conspiracy Card, Ante Card\./);
});

const commoner = () => creature('Squire', { identity: 'W' });
const sword = () => card('Sword', { identity: 'G', legendary: true, equipment: true, common: false });
const ninetyEight = () => deck(98, 39);

test('a Pendragon deck, counting Arena downshifts but not other rarities', () => {
  assert.equal(r.pendragon([commoner(), sword()], ninetyEight()), null);
  const main = ninetyEight();
  main[1] = card('Arena Common', { identity: 'G', common: false, arenaCommon: true });
  assert.equal(r.pendragon([commoner(), sword()], main), null);
  main[2] = card('Rare Thing', { identity: 'G', common: false });
  assert.match(r.pendragon([commoner(), sword()], main), /Not printed at common: Rare Thing\./);
  main[2] = card('Commander Banned', { identity: 'G', legalInCommander: false });
  assert.match(r.pendragon([commoner(), sword()], main), /Not legal in Commander: Commander Banned\./);
});

test("Pendragon's commanders", () => {
  assert.match(r.pendragon([commoner()], ninetyNine(40)), /Needs a legendary Equipment/);
  assert.match(r.pendragon([creature('Rare Knight', { identity: 'W', common: false }), sword()], ninetyEight()), /never printed at common/);
  const chip = card('The Reality Chip', { identity: 'G', legendary: true, creature: true, reconfigure: true, common: false });
  assert.equal(r.pendragon([commoner(), chip], ninetyEight()), null);
  assert.match(r.pendragon([commoner(), card('Plain Sword', { equipment: true })], ninetyEight()), /neither a creature nor a legendary Equipment/);
});

test("Pendragon's Faceless One with a Background", () => {
  const faceless = creature('Faceless One', { common: false });
  const bg = card('Some Background', { identity: 'W', background: true });
  assert.equal(r.pendragon([faceless, bg, sword()], deck(97, 40)), null);
  assert.match(r.pendragon([commoner(), bg, sword()], deck(97, 40)), /only beside Faceless One/);
  assert.match(r.pendragon([faceless, { ...bg, name: 'Rare Background', common: false }, sword()], deck(97, 40)), /Rare Background can't be a commander: it was never printed at common/);
});

test("the search's pools and commanders", () => {
  assert.ok(r.inPool('paupercommander', card('Common')));
  assert.ok(r.inPool('pendragon', card('Common')));
  const arena = card('Arena Common', { common: false, arenaCommon: true });
  assert.ok(!r.inPool('paupercommander', arena));
  assert.ok(r.inPool('pendragon', arena));
  assert.ok(!r.inPool('paupercommander', card('Mystic Remora')));
  assert.ok(r.canLead('paupercommander', uncommonElf()));
  assert.ok(!r.canLead('paupercommander', commoner()));
  assert.ok(r.canLead('pendragon', commoner()));
  assert.ok(r.canLead('pendragon', sword()));
  assert.ok(!r.canLead('pendragon', uncommonElf()));
  assert.ok(r.canLead('pendragon', card('Common Background', { background: true })));
  assert.ok(!r.canLead('pendragon', card('Common Background', { background: true, common: false })), 'a Background is a common too');
});

test('a Pauper Commander deck judged from the card list', () => {
  const list = { cards: [
    { name: 'Elf Uncommon', identity: 'G', f: { creature: true, uncommon: true, legalInCommander: true, creatureTypes: ['Elf'] } },
    { name: 'Forest', identity: 'G', f: { basic: true, land: true, legalInCommander: true } },
    { name: 'Grizzly Bears', identity: 'G', f: { creature: true, common: true, legalInCommander: true, creatureTypes: ['Bear'] } },
  ] };
  const f = r.cardFacts(list);
  const d = { kind: 'commander', named: [], ...CHECKED, forge: forgeAll(), cards: { Commander: [{ name: 'Elf Uncommon', count: 1 }], Main: [{ name: 'Forest', count: 98 }, { name: 'Grizzly Bears', count: 1 }] } };
  assert.ok(r.legalIn(d, f).includes('paupercommander'));
  assert.ok(!r.legalIn(d, f).includes('pendragon'));
});

// ---------- Judging what Socket Forge says of a deck (judge.mjs) ----------

import * as judge from '../src/judge.mjs';

test("the editor's check gets our formats, its targets and Creature Feature's count", () => {
  const rules = { kind: 'constructed', named: [], ...CHECKED, forge: forgeAll(),
    cards: { Commander: [], Main: [{ name: 'Llanowar Elves', count: 30 }, { name: 'Forest', count: 30 }] },
    facts: { 'Llanowar Elves': elves, Forest: { identity: '', basic: true } } };
  const m = judge.completeCheck({ type: 'deckCheck', checks: [{ format: 'constructed', legal: true }], rules }, ['creaturefeature', 'modern', 'nope']);
  assert.deepEqual(m.checks.slice(1).map(c => [c.format, c.rules, c.legal]),
    [['paupercommander', 'format', false], ['pendragon', 'format', false], ['creaturefeature', 'format', true]]);
  assert.deepEqual(m.targets.map(t => [t.format, t.legal]), [['creaturefeature', true], ['modern', true]], 'an unknown code is left out');
  assert.deepEqual(m.creatureFeature, { creatures: 30, needCreatures: 30, type: 'Elf', shared: 30, needShared: 20 });
  assert.equal(m.rules, undefined);
  const pdh = judge.completeCheck({ checks: [], rules: { ...rules, kind: 'commander', cards: { Commander: [{ name: 'X', count: 1 }], Main: [] } } }, ['paupercommander']);
  assert.deepEqual(pdh.targets[0].main, { min: 99, max: 99 });
});

test("a verdict says each of our formats' problem, for the messages that refuse a deck", () => {
  const deck = { kind: 'constructed', named: [], ...CHECKED, forge: {}, cards: { Main: [{ name: 'Llanowar Elves', count: 20 }, { name: 'Forest', count: 40 }] } };
  assert.deepEqual(r.verdict(deck, facts).problems, { creaturefeature: 'Needs at least 30 creature cards, half of its 60 cards (has 20).' });
  assert.equal(r.declaredProblem('modern', { ...deck, checked: ['constructed'] }, facts), "Forge didn't check it.", 'a code Forge checked is listed; a pass has no problem');
});

test('a mode asks Socket Forge about a deck and judges it by its own rules, or by Forge\'s for a format of Forge\'s', async () => {
  const asked = [];
  const forge = { request: async (type, m) => { asked.push(type); return { rules: { kind: 'commander', tags: [], ...CHECKED, forge: { commander: 'Too small.' }, cards: { Commander: [], Main: [] }, facts: {} } }; } };
  const deck = { sections: { Main: [] } };
  assert.match(await judge.formatProblem(forge, 'pendragon', deck), /commander/);
  assert.equal(await judge.formatProblem(forge, 'commander', deck), 'Too small.');
  assert.deepEqual(asked, ['checkDeck', 'checkDeck']);
});
