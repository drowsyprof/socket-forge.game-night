// Our precon standards (precons.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as p from '../src/precons.mjs';
const unnamed = text => p.unnamedPrintings(text);
import { FORGE_CHECKS } from '../src/rules.mjs';

const TYPES = { 'Goblin Guide': ['Goblin', 'Scout'], 'Village Supporter': ['Human'] };
const main = (name, count, set, price = 1.0) => ({ name, count, section: 'Main', set, basicLand: false, aiPlays: true, price });
const basic = (name, count, set) => ({ name, count, section: 'Main', set, basicLand: true, aiPlays: true, price: 0.1 });

/** A precon's facts as Socket Forge sends them, its deck's facts made from its cards. */
function precon({ file = 'K', folder = 'pendragon', name = file, named = ['pendragon'], comment = null, cards = [], pricesProblem } = {}) {
  const byName = new Map();
  for (const c of cards) if (c.section === 'Main') byName.set(c.name, (byName.get(c.name) ?? 0) + c.count);
  const facts = {};
  for (const n of byName.keys()) facts[n] = TYPES[n] ? { identity: 'R', creatureTypes: TYPES[n] } : { identity: '' };
  const deck = { kind: 'constructed', named, checked: FORGE_CHECKS, forge: {},
    cards: { Commander: [], Main: [...byName].map(([name, count]) => ({ name, count })) }, facts };
  return { ...(file != null ? { file } : {}), ...(folder != null ? { folder } : {}), name, comment, cards, deck, ...(pricesProblem ? { pricesProblem } : {}) };
}
const legal = { problem: () => null };
const check = (f, o = legal) => p.check(f, o);
const rules = fs => fs.map(f => f.rule);

/** A Creature Feature precon featuring Goblins: `goblins` Goblins, Human supporters to make 36 creatures, and 24 Mountains. */
function goblins(comment, extra = [], n = 20) {
  const cards = [main('Goblin Guide', n, 'ZEN')];
  if (n < 36) cards.push(main('Village Supporter', 36 - n, 'ZEN'));
  cards.push(basic('Mountain', 24, 'ZEN'), ...extra);
  return precon({ file: 'Mogg Squad', folder: 'creature-feature', named: ['creaturefeature'], comment, cards });
}

test('a Creature Feature precon that keeps to the standards has no findings', () => {
  assert.deepEqual(check(goblins('Featured type: Goblin')), []);
});

test('the featured type must be named and shared', () => {
  assert.deepEqual(rules(check(goblins(null))), ['featured']);
  const wrong = check(goblins('Featured type: Elf'));
  assert.deepEqual(rules(wrong), ['featured']);
  assert.match(wrong[0].text, /exactly 20 creatures of their featured type \(Elf\); this one has 0/);
  assert.deepEqual(check(goblins('featured type: goblin')), [], 'the type is matched without regard to case');
});

test('Creature Feature precons have exactly twenty featured creatures', () => {
  const more = check(goblins('Featured type: Goblin', [], 24));
  assert.deepEqual(rules(more), ['featured'], 'more than 20 is too many, though the format allows it');
  assert.ok(more[0].text.endsWith('this one has 24.'));
  assert.deepEqual(rules(check(goblins('Featured type: Goblin', [], 19))), ['featured']);
});

test("a Creature Feature precon's key card is a creature of its featured type that it plays", () => {
  const withKey = (...keyCards) => ({ ...goblins('Featured type: Goblin'), keyCards });
  assert.deepEqual(check(withKey('Goblin Guide')), []);
  assert.deepEqual(check(withKey('goblin guide')), [], 'the name is matched without regard to case');
  assert.deepEqual(check(goblins('Featured type: Goblin')), [], 'not judged when the lines carry no key cards (an older server)');
  const none = check(withKey());
  assert.deepEqual(rules(none), ['keyCard']);
  assert.match(none[0].text, /Name the deck's key card, a Goblin it plays/);
  assert.match(check(withKey('Village Supporter'))[0].text, /key card is a Goblin it plays; Village Supporter isn't/, 'a supporting creature');
  assert.deepEqual(rules(check(withKey('Mountain'))), ['keyCard'], 'not a creature');
  assert.deepEqual(rules(check(withKey('Goblin Rabblemaster'))), ['keyCard'], 'a card the deck does not play');
});

test("guidance is every precon's, then the format's", () => {
  assert.deepEqual(p.guidance('modern'), p.GUIDANCE);
  assert.equal(p.guidance('creaturefeature').length, p.GUIDANCE.length + 5);
  assert.match(p.guidance('creaturefeature')[1], /cool thematic approach/);
  assert.ok(p.guidance('creaturefeature').some(g => /at most 4 removal/.test(g)));
});

test('Creature Feature precons are sixty cards with no sideboard', () => {
  const f = goblins('Featured type: Goblin', [{ name: 'Pyroblast', count: 2, section: 'Sideboard', set: 'ICE', basicLand: false, aiPlays: true, price: 1 }]);
  assert.deepEqual(rules(check(f)), ['size']);
  const small = precon({ file: 'Mogg Squad', folder: 'creature-feature', named: ['creaturefeature'], comment: 'Featured type: Goblin',
    cards: [main('Goblin Guide', 36, 'ZEN'), basic('Mountain', 20, 'ZEN')] });
  assert.match(check(small)[0].text, /this one is 56/);
});

test('every precon names one of our precon formats and sits in its folder', () => {
  assert.deepEqual(rules(check(precon({ file: 'A', named: [] }))), ['format']);
  assert.deepEqual(rules(check(precon({ file: 'A', named: ['pendragon', 'commander'] }))), ['format']);
  assert.match(check(precon({ file: 'A', named: ['modern'] }))[0].text, /names Modern/);
  assert.deepEqual(rules(check(precon({ file: 'A', folder: 'creature-feature', named: ['pendragon'] }))), ['folder']);
});

test('a precon is named as its file and legal in its format', () => {
  const f = precon({ file: 'Mouse in a Mech', name: 'Mouse in the Mech' });
  assert.deepEqual(rules(check(f, { problem: () => 'Needs 100 cards.' })), ['name', 'legal']);
  assert.deepEqual(check(precon({ file: null, folder: null, name: 'Anything' })), [], 'a deck not saved yet has no file to match');
  // Without a problem given, Game Night's own rules judge it: an empty Pendragon deck isn't legal.
  assert.deepEqual(rules(p.check(precon({ file: 'K' }))), ['legal']);
});

test("every card is one Forge's AI plays", () => {
  const hard = { name: 'Mindslaver', count: 1, section: 'Main', set: 'MRD', basicLand: false, aiPlays: false, price: 1 };
  const fs = check(goblins('Featured type: Goblin', [hard]));
  assert.ok(rules(fs).includes('ai'));
  assert.match(fs.find(x => x.rule === 'ai').text, /Mindslaver/);
  assert.ok(p.breaks(fs));
});

test('Pendragon precons keep to three sets as a rule, an exception to one', () => {
  const cards = [main('A', 1, 'MID'), main('B', 1, 'VOW'), main('C', 1, 'SOI'), basic('Plains', 30, 'M21'),
    { name: 'Lunarch Veteran', count: 1, section: 'Commander', set: 'EMN', basicLand: false, aiPlays: true, price: 0.2 }];
  assert.deepEqual(check(precon({ cards })), [], "basic lands and commanders don't count");
  const fs = check(precon({ cards: [...cards, main('Izzet Guildgate', 1, 'GRN')] }));
  assert.deepEqual(rules(fs), ['sets']);
  assert.ok(!fs[0].advice, 'a rule, not advice');
  assert.ok(fs[0].text.startsWith('Pendragon precons draw their cards, basic lands aside, from 3 sets'), fs[0].text);
  assert.ok(p.breaks(fs), 'a fourth set stops a save');
});

test('Pauper, Pauper Commander and Tiny Leaders precons keep to three sets as a rule; the other Commander formats keep to one', () => {
  const pauper = cards => precon({ file: 'K', folder: 'pauper', named: ['pauper'], cards });
  const three = [main('A', 4, 'MH2'), main('B', 4, 'DMU'), main('C', 4, 'BLB'), basic('Island', 48, 'M21')];
  assert.deepEqual(check(pauper(three)), []);
  const fs = check(pauper([...three, main('D', 4, 'FDN')]));
  assert.deepEqual(rules(fs), ['sets']);
  assert.ok(!fs[0].advice, 'a rule, not advice');
  for (const code of ['paupercommander', 'tinyleaders']) assert.deepEqual(p.standards(code).sets, { value: 3, advice: false }, code);
  for (const code of ['duelcommander', 'brawl', 'oathbreaker', 'tinyleaders', 'predh', 'paupercommander']) {
    if (!['paupercommander', 'tinyleaders'].includes(code)) assert.deepEqual(p.standards(code), p.GENERAL, code);
    assert.ok(p.folderFor(code), `${code} has a precons folder`);
    assert.ok(p.guidance(code).length > 1, `${code} has guidance of its own`);
  }
});

test('the general limit is one set, and Creature Feature has none', () => {
  assert.deepEqual(p.standards('modern').sets, { value: 1, advice: false });
  assert.deepEqual(p.standards(null), p.GENERAL);
  assert.equal(p.standards('creaturefeature').sets.value, null);
  assert.deepEqual(p.standards('creaturefeature').cardPrice, { value: 100, advice: false }, 'an exception replaces only the limits it names');
  const spread = [];
  for (let i = 0; i < 20; i++) spread.push(main('Goblin Guide', 1, 'S' + i));
  for (let i = 0; i < 16; i++) spread.push(main('Village Supporter', 1, 'T' + i));
  spread.push(basic('Mountain', 24, 'ZEN'));
  const f = precon({ file: 'Mogg Squad', folder: 'creature-feature', named: ['creaturefeature'], comment: 'Featured type: Goblin', cards: spread });
  assert.deepEqual(check(f), [], '36 sets is fine for Creature Feature');
});

test('no card over a hundred dollars and no deck over three hundred fifty', () => {
  const fs = check(precon({ cards: [main('Mana Crypt', 1, 'MID', 180), main('Sol Ring', 1, 'MID', 2), basic('Plains', 60, 'MID')] }));
  assert.deepEqual(rules(fs), ['cardPrice']);
  assert.match(fs[0].text, /Mana Crypt \(\$180\.00\)/);
  assert.ok(p.breaks(fs));
  const pricey = precon({ cards: [main('A', 4, 'MID', 60), main('B', 4, 'MID', 30), basic('Plains', 52, 'MID')] });
  const deck = check(pricey);
  assert.deepEqual(rules(deck), ['deckPrice']);
  assert.match(deck[0].text, /worth \$365\.20/);
  assert.ok(Math.abs(p.value(pricey) - 365.2) < 1e-9);
});

test('unknown prices are advice', () => {
  const cards = [{ ...main('Digital Card', 1, 'MID'), price: null }, basic('Plains', 59, 'MID'), { ...basic('Mountain', 1, 'MID'), price: null }];
  const fs = check(precon({ cards }));
  assert.deepEqual(rules(fs), ['prices']);
  assert.ok(fs[0].advice);
  assert.ok(!fs[0].text.includes('Mountain'), "a basic land with no price isn't named");
  const off = check(precon({ cards, pricesProblem: "Scryfall couldn't be reached." }));
  assert.deepEqual(rules(off), ['prices']);
  assert.ok(!p.breaks(off), "a save isn't held up when prices can't be read");
});

test('featured reads the comment line', () => {
  assert.equal(p.featured('Featured type: Goblin'), 'Goblin');
  assert.equal(p.featured('A swarm.\nFeatured type:  Sliver '), 'Sliver');
  assert.equal(p.featured('Goblins'), null);
  assert.equal(p.featured(null), null);
  assert.equal(p.folderFor('creaturefeature'), 'creature-feature');
  assert.equal(p.folderFor('modern'), null);
});

test('Horde precons have no set limit, and their prices and AI cards are advice', () => {
  assert.equal(p.folderFor('hordedeck'), 'horde');
  const cards = [];
  for (let i = 0; i < 40; i++) cards.push(main('Card ' + i, 5, 'S' + i, 10));
  cards.push(main('Grave Titan', 1, 'M11', 150));
  const f = precon({ file: 'Big Horde', folder: 'horde', named: ['hordedeck'], comment: 'A Horde', cards });
  const fs = check(f);
  assert.deepEqual(rules(fs), ['cardPrice', 'deckPrice'], 'forty sets is fine; the prices are advice');
  assert.ok(fs.every(x => x.advice));
  const ai = check({ ...f, cards: [...cards, { name: 'Gravepurge', count: 8, section: 'Main', set: 'TOR', basicLand: false, aiPlays: false, price: 0.5 }] }).filter(x => x.rule === 'ai');
  assert.equal(ai.length, 1);
  assert.ok(ai[0].advice, "the Horde's rules play its deck: a card the AI doesn't play is advice");
  assert.ok(!check(goblins('Featured type: Goblin', [{ name: 'Gravepurge', count: 1, section: 'Main', set: 'ZEN', basicLand: false, aiPlays: false, price: 0.5 }]))
    .find(x => x.rule === 'ai').advice, 'for other formats it stays a rule');
});

test('with our set data, a Commander product counts as its set, and crossover printings are refused', () => {
  const sets = { commanderOf: { LTC: 'LTR', HOC: 'HOB' }, universesBeyond: ['PIP'], mixed: ['SLD'], allowed: ['LTR', 'LTC'] };
  const cards = [main('A', 1, 'LTR'), main('B', 1, 'LTC'), main('C', 1, 'HOB'), main('D', 1, 'HOC'), main('E', 1, 'WOE'), basic('Forest', 36, 'LTR'),
    { name: 'Brandywine Farmer', count: 1, section: 'Commander', set: 'LTR', basicLand: false, aiPlays: true, price: 0.2 }];
  const f = precon({ cards });
  assert.deepEqual(rules(p.check(f, { ...legal, sets })), [], 'LTR with LTC and HOB with HOC: three sets');
  assert.deepEqual(rules(check(f)), ['sets'], 'without the data each code is a set');
  const withPrintings = (f, printings) => { for (const [n, pr] of Object.entries(printings)) f.deck.facts[n].printings = pr; return f; };
  const ub = withPrintings(precon({ cards: [...cards.slice(0, 2), main('Sol Ring', 1, 'PIP'), main('Vault Boy', 1, 'PIP'), main('Lair Only', 1, 'SLD'), main('Frodo', 1, 'LTR')] }),
    { 'Sol Ring': [['PIP', 'U'], ['C21', 'U']], 'Vault Boy': [['PIP', 'R']], 'Lair Only': [['SLD', 'R']], Frodo: [['LTR', 'C'], ['LTC', 'C']] });
  const fs = p.check(ub, { ...legal, sets });
  assert.deepEqual(rules(fs), ['universesBeyond', 'printing'], "and Sol Ring's Fallout printing is named");
  assert.ok(fs[0].text.endsWith('this one has Lair Only, Vault Boy.'), "Sol Ring has a printing of Magic's own, and Lord of the Rings is allowed: " + fs[0].text);
  assert.ok(p.breaks(fs));
});

test('our set data names only codes it pairs or lists once', async () => {
  const { readFileSync } = await import('node:fs');
  const data = JSON.parse(readFileSync(new URL('../scripts/precon-sets.json', import.meta.url), 'utf8'));
  for (const [product, set] of Object.entries(data.commanderOf)) assert.notEqual(product, set);
  const listed = [...data.universesBeyond, ...data.mixed, ...data.allowed];
  assert.equal(new Set(listed).size, listed.length, 'each code in one list');
  assert.equal(data.commanderOf.LTC, 'LTR');
  assert.equal(data.commanderOf.HOC, 'HOB');
});

test('a precon names every printing, and none from a crossover set or Secret Lair', () => {
  const text = '[metadata]\nName=K\n[Commander]\n1 Lunarch Veteran|EMN\n[Main]\n1 Bonesplitter\n1 Journey to Nowhere|ZEN\n20 Plains\n12 Horde Zombie\n';
  assert.deepEqual(unnamed(text), ['Bonesplitter', 'Plains', 'Horde Zombie']);
  assert.deepEqual(p.unnamedPrintings(text, n => n !== 'Horde Zombie'), ['Bonesplitter', 'Plains'], 'our own cards have no printings to name');
  const f = precon({ cards: [main('A', 1, 'MID')] });
  assert.deepEqual(rules(check({ ...f, unnamed: ['Bonesplitter'] })), ['printing']);
  const sets = { commanderOf: {}, universesBeyond: ['PIP'], mixed: ['SLD'], allowed: [] };
  const g = precon({ cards: [main('Sol Ring', 1, 'PIP'), main('Swords to Plowshares', 1, 'SLD')] });
  g.deck.facts['Sol Ring'].printings = [['PIP', 'U'], ['C21', 'U']];
  g.deck.facts['Swords to Plowshares'].printings = [['SLD', 'R'], ['ICE', 'U']];
  const fs = p.check(g, { ...legal, sets });
  assert.deepEqual(rules(fs), ['printing']);
  assert.ok(fs[0].text.includes('Sol Ring (PIP), Swords to Plowshares (SLD)'), fs[0].text);
});
