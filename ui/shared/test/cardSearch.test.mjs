// The deck editor's card search (cardSearch.js), ported from Socket Forge's SearchQueryTest and
// CardQueryTest when the search moved into the page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readSearch, matches, suggest, typeWords, parseQuery, runSearch, setCodes, PAGE } from '../src/cards/cardSearch.js';

const card = (name, type, text, colors, identity, mv, group, power = null, toughness = null, loyalty = null, keywords = [], sets = [], rarities = []) =>
  ({ name, type, colors, identity, mv, group, rarity: rarities[0] ?? 'Common', legal: [], leads: [],
    q: { text, power, toughness, loyalty, keywords, sets, rarities } });

const ELVES = card('Llanowar Elves', 'Creature — Elf Druid', '{T}: Add {G}.', 'G', 'G', 1, 'creature', 1, 1, null, [], ['M19', 'DOM'], ['Common']);
const NISSA = card('Nissa, Who Shakes the World', 'Legendary Planeswalker — Nissa', 'Whenever you tap a Forest for mana, add an additional {G}.', 'G', 'G', 5, 'planeswalker', null, null, 5, [], ['WAR'], ['MythicRare']);
const BOLT = card('Lightning Bolt', 'Instant', 'Lightning Bolt deals 3 damage to any target.', 'R', 'R', 1, 'instant', null, null, null, [], ['M10', '2XM'], ['Common', 'Uncommon']);
const CHARM = card('Boros Charm', 'Instant', 'Choose one —', 'RW', 'RW', 2, 'instant', null, null, null, [], ['GTC'], ['Uncommon']);
const STONE = card('Mind Stone', 'Artifact', '{T}: Add {C}.\n{1}, {T}, Sacrifice Mind Stone: Draw a card.', '', '', 2, 'artifact', null, null, null, [], ['WTH'], ['Common']);
const ANGEL = card('Serra Angel', 'Creature — Angel', 'Flying\nVigilance', 'W', 'W', 5, 'creature', 4, 4, null, ['flying', 'vigilance'], ['LEA'], ['Uncommon']);
const KNIGHT = card('White Knight', 'Creature — Human Knight', 'First strike\nProtection from black', 'W', 'W', 2, 'creature', 2, 2, null, ['first strike', 'protection from black'], ['LEA'], ['Uncommon']);
const GOYF = card('Tarmogoyf', 'Creature — Lhurgoyf', "Tarmogoyf's power is equal to...", 'G', 'G', 2, 'creature', 0, 1, null, [], ['FUT'], ['Rare']);
const BEARS = card('Grizzly Bears', 'Creature — Bear', '', 'G', 'G', 2, 'creature', 2, 2, null, [], ['LEA'], ['Common']);
const FOREST = card('Forest', 'Basic Land — Forest', '({T}: Add {G}.)', '', 'G', 0, 'land', null, null, null, [], ['LEA'], ['BasicLand']);
const ALL = [ELVES, NISSA, BOLT, CHARM, STONE, ANGEL, KNIGHT, GOYF, BEARS, FOREST];

const SETS = new Set(['M19', 'DOM', 'WAR', 'M10', '2XM', 'GTC', 'WTH', 'LEA', 'FUT']);
const setCode = typed => SETS.has(typed.toUpperCase()) ? typed.toUpperCase() : null;
const find = query => { const p = parseQuery(query, setCode); return ALL.filter(p).map(c => c.name); };
const refused = query => { try { parseQuery(query, setCode); } catch (e) { return e.message; } assert.fail(`${query} was read`); };

test('bare words are parts of the name', () => {
  assert.deepEqual(find('bolt'), ['Lightning Bolt']);
  assert.deepEqual(find('LLAN elves'), ['Llanowar Elves']);
  assert.deepEqual(find('"who shakes"'), ['Nissa, Who Shakes the World']);
  assert.deepEqual(find('damage'), [], 'rules text is o:');
});

test('types are whole words or a run of them', () => {
  assert.deepEqual(find('t:elf'), ['Llanowar Elves']);
  assert.deepEqual(find('t:el'), []);
  assert.deepEqual(find('type:"legendary planeswalker"'), ['Nissa, Who Shakes the World']);
  assert.deepEqual(find('t:basic t:land'), ['Forest']);
  assert.deepEqual(find('t:creature'), ['Llanowar Elves', 'Serra Angel', 'White Knight', 'Tarmogoyf', 'Grizzly Bears']);
  assert.deepEqual(find('t:creature -t:elf'), ['Serra Angel', 'White Knight', 'Tarmogoyf', 'Grizzly Bears']);
});

test('oracle text, with ~ for the name', () => {
  assert.deepEqual(find('o:"draw a card"'), ['Mind Stone']);
  assert.deepEqual(find('o:"~ deals 3"'), ['Lightning Bolt']);
  assert.deepEqual(find('oracle:"sacrifice ~"'), ['Mind Stone']);
});

test('colours', () => {
  assert.deepEqual(find('c:rw'), ['Boros Charm']);
  assert.deepEqual(find('c:r'), ['Lightning Bolt', 'Boros Charm'], 'c: is at least these colours');
  assert.deepEqual(find('c=r'), ['Lightning Bolt']);
  assert.deepEqual(find('c<=boros'), ['Lightning Bolt', 'Boros Charm', 'Mind Stone', 'Serra Angel', 'White Knight', 'Forest']);
  assert.deepEqual(find('c:c'), ['Mind Stone', 'Forest']);
  assert.deepEqual(find('c:colorless'), ['Mind Stone', 'Forest']);
  assert.deepEqual(find('c:m'), ['Boros Charm']);
  assert.deepEqual(find('color:multicolor'), ['Boros Charm']);
  assert.deepEqual(find('c>r'), ['Boros Charm']);
  assert.ok(find('c:green').includes('Llanowar Elves'));
  assert.match(refused('c:x'), /WUBRG/);
});

test('identity is within the colours given', () => {
  assert.deepEqual(find('id:r'), ['Lightning Bolt', 'Mind Stone']);
  assert.deepEqual(find('id:rw'), ['Lightning Bolt', 'Boros Charm', 'Mind Stone', 'Serra Angel', 'White Knight']);
  assert.deepEqual(find('id=rw'), ['Boros Charm']);
  assert.deepEqual(find('id:c'), ['Mind Stone']);
  assert.deepEqual(find('identity>=rw'), ['Boros Charm']);
});

test('numbers', () => {
  assert.deepEqual(find('mv<=1'), ['Llanowar Elves', 'Lightning Bolt', 'Forest']);
  assert.deepEqual(find('cmc>=5'), ['Nissa, Who Shakes the World', 'Serra Angel']);
  assert.deepEqual(find('mv=2'), ['Boros Charm', 'Mind Stone', 'White Knight', 'Tarmogoyf', 'Grizzly Bears']);
  assert.deepEqual(find('mv:2'), ['Boros Charm', 'Mind Stone', 'White Knight', 'Tarmogoyf', 'Grizzly Bears']);
  assert.deepEqual(find('pow>=3'), ['Serra Angel']);
  assert.deepEqual(find('power=0'), ['Tarmogoyf'], 'a * counts as 0; a card with no power never matches');
  assert.deepEqual(find('tou<2'), ['Llanowar Elves', 'Tarmogoyf']);
  assert.deepEqual(find('loy>4'), ['Nissa, Who Shakes the World']);
  assert.deepEqual(find('mv!=2'), ['Llanowar Elves', 'Nissa, Who Shakes the World', 'Lightning Bolt', 'Serra Angel', 'Forest']);
  assert.match(refused('mv<=x'), /number/);
  assert.match(refused('mv<=2x'), /number/);
});

test("rarity is any printing's, in Scryfall's order", () => {
  assert.deepEqual(find('r:rare'), ['Tarmogoyf']);
  assert.deepEqual(find('r:u'), ['Lightning Bolt', 'Boros Charm', 'Serra Angel', 'White Knight']);
  assert.deepEqual(find('rarity>=rare'), ['Nissa, Who Shakes the World', 'Tarmogoyf']);
  assert.ok(find('r:common').includes('Forest'), 'a basic land is common');
  assert.ok(find('r:common').includes('Lightning Bolt'), 'a printing of the card at that rarity');
  assert.match(refused('r:legendary'), /rarities/);
});

test("sets by Forge's code, or Scryfall's", () => {
  assert.deepEqual(find('set:m10'), ['Lightning Bolt']);
  assert.deepEqual(find('s:LEA'), ['Serra Angel', 'White Knight', 'Grizzly Bears', 'Forest']);
  assert.deepEqual(find('e:dom'), ['Llanowar Elves']);
  assert.match(refused('set:zzz'), /no set "zzz"/);
  const code = setCodes([['LEA', 'lea'], ['PZ1', 'pz1'], ['MPS_AKH', 'mp2']]);
  assert.equal(code('lea'), 'LEA');
  assert.equal(code('mp2'), 'MPS_AKH');
  assert.equal(code('zzz'), null);
});

test('is: and not:', () => {
  assert.deepEqual(find('is:legendary'), ['Nissa, Who Shakes the World']);
  assert.deepEqual(find('is:vanilla'), ['Grizzly Bears']);
  assert.deepEqual(find('not:permanent'), ['Lightning Bolt', 'Boros Charm']);
  assert.deepEqual(find('is:historic'), ['Nissa, Who Shakes the World', 'Mind Stone']);
  assert.ok(!find('is:spell').includes('Forest'));
  assert.deepEqual(find('is:multicolor'), ['Boros Charm']);
  assert.match(refused('is:shiny'), /is: takes/);
});

test('keywords', () => {
  assert.deepEqual(find('kw:flying'), ['Serra Angel']);
  assert.deepEqual(find('keyword:"first strike"'), ['White Knight']);
  assert.deepEqual(find('kw:protection'), ['White Knight']);
  assert.deepEqual(find('kw:fly'), [], "a keyword's whole name");
});

test('negation, or, and parentheses', () => {
  assert.deepEqual(find('bolt or angel'), ['Lightning Bolt', 'Serra Angel']);
  assert.deepEqual(find('bolt OR angel'), ['Lightning Bolt', 'Serra Angel']);
  assert.deepEqual(find('t:creature (kw:flying or kw:vigilance)'), ['Serra Angel']);
  assert.deepEqual(find('c:w (t:angel or t:knight)'), ['Serra Angel', 'White Knight']);
  assert.deepEqual(find('t:creature -(c:w)'), ['Llanowar Elves', 'Tarmogoyf', 'Grizzly Bears']);
  assert.deepEqual(find('-t:creature -t:land -t:planeswalker -t:artifact c=r'), ['Lightning Bolt']);
  assert.deepEqual(find('t:instant and c:m'), ['Boros Charm']);
  // or binds looser than and: (t:elf c:g) or (t:angel)
  assert.deepEqual(find('t:elf c:g or t:angel'), ['Llanowar Elves', 'Serra Angel']);
});

test("a search with several filters at once", () => {
  assert.deepEqual(find('t:elf c:g mv<=3 o:"draw a card" -t:legendary r:rare'), []);
  assert.deepEqual(find('t:elf c:g mv<=3 o:"add {g}" -t:legendary r:common'), ['Llanowar Elves']);
});

test("what it can't read is refused with a message", () => {
  assert.match(refused('foo:bar'), /Unknown search term "foo:bar"/);
  assert.match(refused('t:'), /needs a value/);
  assert.match(refused('t<elf'), /takes : or =/);
  assert.match(refused('(t:elf'), /no "\)"/);
  assert.match(refused('t:elf)'), /no "\("/);
  assert.match(refused('()'), /Empty parentheses/);
  assert.match(refused('o:"draw'), /closing quote/);
  assert.match(refused('or t:elf'), /before it/);
  assert.match(refused('t:elf or'), /after it/);
  assert.match(refused('t:elf -'), /needs a term/);
  assert.match(refused('x'.repeat(501)), /at most/);
});

// ---------- The search fields ----------

const q = m => readSearch(m);
const OUTCAST = card('Changeling Outcast', 'Creature — Shapeshifter', 'Changeling', 'B', 'B', 1, 'creature');
const SWORD = card('Sword of Fire and Ice', 'Artifact — Equipment', 'Equipped creature', '', '', 3, 'artifact');
const WARRIOR = card('Elvish Warrior', 'Creature — Elf Warrior', '', 'G', 'G', 2, 'creature');

test('every word matches the name, type or text', () => {
  assert.ok(matches(q({ text: 'bolt' }), BOLT));
  assert.ok(matches(q({ text: 'ELF add' }), ELVES));
  assert.ok(!matches(q({ text: 'elf damage' }), ELVES));
  assert.ok(matches(q({}), STONE));
});

test('colours, identity, groups and mana value', () => {
  assert.ok(matches(q({ colors: 'r' }), CHARM));
  assert.ok(!matches(q({ colors: 'RG' }), CHARM));
  assert.ok(matches(q({ colors: 'C' }), STONE));
  assert.ok(!matches(q({ colors: 'C' }), BOLT));
  assert.ok(matches(q({ identity: 'RWB' }), CHARM));
  assert.ok(!matches(q({ identity: 'R' }), CHARM));
  assert.ok(matches(q({ identity: '' }), STONE), 'colourless fits any commander');
  assert.ok(matches(q({ groups: ['creature', 'artifact'] }), STONE));
  assert.ok(!matches(q({ groups: ['creature'] }), BOLT));
  assert.ok(matches(q({ minMv: 2, maxMv: 2 }), CHARM));
  assert.ok(!matches(q({ minMv: 2 }), BOLT));
});

test('colours within the chosen ones, and multicolour', () => {
  const within = colors => q({ colors, colorMatch: 'within' });
  assert.ok(matches(within('RW'), BOLT));
  assert.ok(matches(within('RW'), CHARM));
  assert.ok(!matches(within('R'), CHARM));
  assert.ok(!matches(within('R'), STONE), 'colourless only when C is chosen');
  assert.ok(matches(within('RC'), STONE));
  assert.ok(matches(q({ multicolor: true }), CHARM));
  assert.ok(!matches(q({ multicolor: true }), BOLT));
  assert.throws(() => q({ colorMatch: 'some' }));
});

test('reads the format, commanders and page', () => {
  const s = q({ format: 'Modern', commanders: 'brawl', offset: 60 });
  assert.equal(s.format, 'Modern');
  assert.equal(s.commanders, 'brawl');
  assert.equal(s.offset, 60);
  assert.equal(s.minOwned, 0);
  assert.equal(q({ minOwned: 2 }).minOwned, 2);
  const none = q({ commanders: '' });
  assert.equal(none.commanders, null);
  assert.equal(none.identity, null);
  assert.deepEqual(none.words, []);
});

test("refuses what it can't use", () => {
  assert.throws(() => q({ colors: 'X' }));
  assert.throws(() => q({ identity: 'C' }));
  assert.throws(() => q({ groups: ['tribal'] }));
  assert.throws(() => q({ minMv: 'two' }));
  assert.throws(() => q({ offset: -1 }));
  assert.throws(() => q({ rarities: ['Mythic'] }));
  assert.throws(() => q({ text: 'a '.repeat(13) }));
});

test('types match whole words of the type line', () => {
  assert.ok(matches(q({ type: 'elf' }), ELVES));
  assert.ok(matches(q({ type: 'Elf  DRUID' }), ELVES));
  assert.ok(!matches(q({ type: 'el' }), ELVES), 'a whole word, not a part of one');
  assert.ok(!matches(q({ type: 'Elf Wizard' }), ELVES));
  assert.ok(matches(q({ type: 'equipment' }), SWORD));
  assert.ok(!matches(q({ type: 'equipment' }), ELVES));
  assert.ok(!matches(q({ type: 'creature' }), SWORD));
});

test('a changeling matches only the types printed on it', () => {
  assert.ok(!matches(q({ type: 'Goblin' }), OUTCAST));
  assert.ok(!matches(q({ type: 'Elf' }), OUTCAST));
  assert.ok(matches(q({ type: 'Shapeshifter' }), OUTCAST));
});

test('a type after an exclamation mark is left out', () => {
  assert.ok(matches(q({ type: 'Elf !Shapeshifter' }), ELVES));
  assert.ok(!matches(q({ type: '!shapeshifter' }), OUTCAST));
  assert.ok(matches(q({ type: '!shapeshifter' }), BOLT), 'only exclusions: every other card');
  assert.ok(matches(q({ type: 'Elf !Warrior' }), ELVES));
  assert.ok(!matches(q({ type: 'Elf !WARRIOR' }), WARRIOR));
  assert.ok(matches(q({ type: 'Elf !War' }), WARRIOR), 'a whole word, not a part of one');
  assert.deepEqual(q({ type: 'Elf !' }).types, ['elf']);
  assert.deepEqual(q({ type: 'Elf !' }).notTypes, [], 'a lone ! leaves nothing out');
});

test('a query is one more thing to match', () => {
  assert.ok(matches(q({ query: 't:elf mv<=1' }), ELVES));
  assert.ok(!matches(q({ query: 't:elf mv<=1', colors: 'R' }), ELVES));
  assert.ok(matches(q({ query: '  ' }), BOLT), 'a blank query is no query');
  assert.throws(() => q({ query: 'foo:bar' }));
});

test('suggests type words that finish the last one typed', () => {
  const vocab = ['Elder', 'Elemental', 'Elf', 'Equipment', 'Warrior', 'Wizard'];
  assert.deepEqual(suggest(vocab, typeWords('el'), 8), ['Elder', 'Elemental', 'Elf']);
  assert.deepEqual(suggest(vocab, typeWords('Elf w'), 8), ['Warrior', 'Wizard']);
  assert.deepEqual(suggest(vocab, typeWords('el'), 1), ['Elder']);
  assert.deepEqual(suggest(vocab, typeWords('elf'), 8), [], 'a word already whole');
  assert.deepEqual(suggest(vocab, [], 8), []);
  const shapes = ['Shade', 'Shaman', 'Shapeshifter'];
  assert.deepEqual(suggest(shapes, typeWords('Elf !shap'), 8), ['Shapeshifter'], 'an excluded word too');
  assert.deepEqual(suggest(shapes, typeWords('Elf !'), 8), []);
});

// ---------- A search of the card list ----------

const listed = (c, extra = {}) => ({ ...c, ...extra });
const LIST = {
  types: ['Druid', 'Elf', 'Elder'],
  cards: [
    listed(ELVES, { legal: ['constructed', 'commander', 'Modern'], leads: [], f: { creature: true, common: true, legalInCommander: true } }),
    listed(NISSA, { legal: ['constructed', 'commander', 'Modern'], leads: [], f: { legendary: true, uncommon: false, legalInCommander: true } }),
    listed(GOYF, { rarity: 'Rare', legal: ['constructed', 'commander', 'Modern'], leads: [], f: { creature: true, legalInCommander: true } }),
    listed(FOREST, { rarity: 'BasicLand', legal: ['constructed', 'commander', 'Modern'], leads: [], f: { basic: true, land: true, legalInCommander: true } }),
    listed(card('Ezuri, Renegade Leader', 'Legendary Creature — Elf Warrior', '', 'G', 'G', 3, 'creature'),
      { rarity: 'Rare', legal: ['constructed', 'commander', 'Modern'], leads: ['commander'], f: { creature: true, legendary: true, uncommon: true, legalInCommander: true } }),
    listed(card('A-Elvish Visionary', 'Creature — Elf Shaman', '', 'G', 'G', 2, 'creature'), { alchemy: true, legal: ['constructed'], leads: [] }),
  ],
};
const names = r => r.cards.map(c => c.name);
const run = (m, collection = null) => runSearch(LIST, readSearch(m), collection);

test("a search keeps to a format's cards and to what can lead a deck; Pauper Commander's are our rules'", () => {
  assert.deepEqual(names(run({ format: 'paupercommander' })), ['Llanowar Elves', 'Forest']);
  assert.deepEqual(names(run({ commanders: 'commander' })), ['Ezuri, Renegade Leader']);
  // Pauper Commander's commanders needn't be in its pool of commons.
  assert.deepEqual(names(run({ format: 'paupercommander', commanders: 'paupercommander' })), ['Ezuri, Renegade Leader']);
  assert.deepEqual(names(run({ rarities: ['Rare'] })), ['Tarmogoyf', 'Ezuri, Renegade Leader']);
});

test("Alchemy's cards only when asked for, and the list's own fields stay out of the results", () => {
  assert.ok(!names(run({ type: 'elf' })).includes('A-Elvish Visionary'));
  assert.ok(names(run({ type: 'elf', alchemy: true })).includes('A-Elvish Visionary'));
  const r = run({ text: 'llanowar' });
  assert.equal(r.total, 1);
  assert.equal(r.cards[0].q, undefined);
  assert.equal(r.cards[0].legal, undefined);
  assert.equal(r.cards[0].r, undefined);
});

test('a campaign deck searches what the character owns, and basic lands freely', () => {
  const collection = { owned: { 'Llanowar Elves': 3, Tarmogoyf: 1 }, printings: { Tarmogoyf: { set: 'MM3', art: 1, rarity: 'Mythic' } } };
  const r = run({ campaign: 'save1' }, collection);
  assert.deepEqual(names(r), ['Llanowar Elves', 'Tarmogoyf', 'Forest']);
  assert.equal(r.cards[1].set, 'MM3', 'the printing the character owns');
  assert.equal(r.cards[1].owned, 1);
  assert.equal(r.cards[2].free, true);
  assert.deepEqual(names(run({ campaign: 'save1', minOwned: 2 }, collection)), ['Llanowar Elves']);
  assert.throws(() => run({ campaign: 'save1' }), /no Adventure saves/);
});

test('results come a page at a time, with the type suggestions', () => {
  const many = { ...LIST, cards: Array.from({ length: PAGE + 5 }, (_, i) => listed(BEARS, { name: `Bears ${i}` })) };
  const first = runSearch(many, readSearch({}));
  assert.equal(first.cards.length, PAGE);
  assert.equal(first.total, PAGE + 5);
  const second = runSearch(many, readSearch({ offset: PAGE }));
  assert.equal(second.cards.length, 5);
  assert.equal(second.offset, PAGE);
  assert.deepEqual(run({ type: 'el' }).typeSuggestions, ['Elf', 'Elder']);
  assert.equal(run({}).typeSuggestions, undefined);
});
