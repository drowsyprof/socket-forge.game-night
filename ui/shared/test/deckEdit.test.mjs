import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newDeck, fromHost, keyOf, setPrinting, applyImport, exportDeck, exportFileName, add, remove, move, count, copies, grouped, sectionsOf, sectionsMessage, saveMessage, snapshot, saved, checksFor, searchMessage, creatureLine, keyCardOf, setKeyCard, keyCardChoices } from '../src/decks/deckEdit.js';

const BOLT = { name: 'Lightning Bolt', set: 'M11', type: 'Instant', cost: '{R}', mv: 1, colors: 'R', group: 'instant' };
const ELF = { name: 'Llanowar Elves', set: 'M19', type: 'Creature — Elf Druid', cost: '{G}', mv: 1, colors: 'G', group: 'creature' };
const BEAR = { name: 'Grizzly Bears', set: 'M10', type: 'Creature — Bear', cost: '{1}{G}', mv: 2, colors: 'G', group: 'creature' };

test('adding, removing and moving cards keeps one row per card', () => {
  const d = newDeck();
  add(d, 'Main', BOLT);
  add(d, 'Main', BOLT, 3);
  add(d, 'Main', ELF);
  assert.equal(count(d, 'Main'), 5);
  assert.equal(d.sections.Main.length, 2);
  assert.deepEqual(remove(d, 'Main', keyOf(BOLT), 2), { ...BOLT, count: 2 });
  assert.equal(remove(d, 'Main', 'Nope||0'), null);
  move(d, 'Main', 'Sideboard', keyOf(BOLT), 5);
  assert.equal(d.sections.Main.find(c => c.name === 'Lightning Bolt'), undefined, 'moving more than there are moves them all');
  assert.equal(count(d, 'Sideboard'), 2);
  assert.equal(copies(d, 'Lightning Bolt'), 2);
});

test('a deck card added again keeps its count apart', () => {
  const d = newDeck();
  add(d, 'Main', { ...ELF, count: 4 });
  assert.equal(count(d, 'Main'), 1);
});

test('groups follow the deck list order, by mana value then name', () => {
  const d = newDeck();
  add(d, 'Main', BEAR); add(d, 'Main', BOLT); add(d, 'Main', ELF, 2);
  const g = grouped(d.sections.Main);
  assert.deepEqual(g.map(x => [x.group, x.count]), [['creature', 3], ['instant', 1]]);
  assert.deepEqual(g[0].cards.map(c => c.name), ['Llanowar Elves', 'Grizzly Bears']);
});

test('a constructed deck sends no commander section', () => {
  const d = newDeck();
  add(d, 'Commander', ELF);
  add(d, 'Main', BOLT, 4);
  assert.deepEqual(sectionsOf('constructed'), ['Main', 'Sideboard']);
  assert.deepEqual(sectionsMessage(d), { Main: [{ name: 'Lightning Bolt', set: 'M11', count: 4 }], Sideboard: [] });
  d.kind = 'commander';
  assert.deepEqual(Object.keys(sectionsMessage(d)), ['Commander', 'Main', 'Sideboard']);
});

test('an own deck is edited in place; anything else is a copy', () => {
  const host = { type: 'deck', id: 'mine:commander/Atraxa', name: 'Atraxa', kind: 'commander', editable: true, sections: { Commander: [{ ...ELF, count: 1 }], Main: [], Sideboard: [] } };
  const own = fromHost(host);
  assert.equal(own.id, 'mine:commander/Atraxa');
  assert.equal(own.from, null);
  assert.equal(own.name, 'Atraxa');
  const mineCopy = fromHost(host, { copy: true });
  assert.deepEqual([mineCopy.id, mineCopy.from, mineCopy.name], [null, 'mine:commander/Atraxa', 'Atraxa copy']);
  const precon = fromHost({ ...host, id: 'precon:Air Forces', name: 'Air Forces', kind: 'constructed', editable: false });
  assert.deepEqual([precon.id, precon.from, precon.name, precon.kind], [null, 'precon:Air Forces', 'Air Forces', 'constructed']);
  precon.sections.Commander[0].count = 9;
  assert.equal(host.sections.Commander[0].count, 1, 'the copy has its own cards');
});

test('saving names the deck to save over or copy from', () => {
  const d = fromHost({ id: 'precon:Air Forces', name: ' Air Forces ', kind: 'constructed', editable: false, sections: { Main: [{ ...BOLT, count: 4 }] } });
  assert.deepEqual(saveMessage(d), { name: 'Air Forces', kind: 'constructed', sections: { Main: [{ name: 'Lightning Bolt', set: 'M11', count: 4 }], Sideboard: [] }, tags: [], keyCards: [], from: 'precon:Air Forces' });
  assert.equal(saveMessage(d, { replace: true }).replace, true);
  const before = snapshot(d);
  saved(d, 'mine:constructed/Air Forces');
  assert.equal(saveMessage(d).id, 'mine:constructed/Air Forces');
  assert.equal(saveMessage(d).from, undefined);
  assert.equal(snapshot(d), before, 'saving changes no cards');
  add(d, 'Main', ELF);
  assert.notEqual(snapshot(d), before);
});

test('checks shown: the kind\'s deck rules, then card pools for constructed', () => {
  const checks = [
    { format: 'constructed', rules: 'deck', legal: true }, { format: 'commander', rules: 'deck', legal: false },
    { format: 'brawl', rules: 'deck', legal: false }, { format: 'Modern', rules: 'cards', legal: true },
  ];
  assert.deepEqual(checksFor('constructed', checks).map(c => c.format), ['constructed', 'Modern']);
  assert.deepEqual(checksFor('commander', checks).map(c => c.format), ['commander']);
  assert.deepEqual(checksFor('brawl', checks).map(c => c.format), ['brawl']);
});

test('mana costs split into symbols', async () => {
  const { costSymbols } = await import('../src/decks/deckEdit.js');
  assert.deepEqual(costSymbols('{2}{W}{U}'), ['2', 'W', 'U']);
  assert.deepEqual(costSymbols('{W/P}'), ['W/P']);
  assert.deepEqual(costSymbols(''), []);
});

const BOLT_2ED = { ...BOLT, set: '2ED', art: 1, number: '150', img: 'c:Lightning Bolt|2ED|1' };

test('a card in two printings is two rows, counted together', () => {
  const d = newDeck();
  add(d, 'Main', { ...BOLT, art: 1 }, 2);
  add(d, 'Main', BOLT_2ED, 2);
  assert.equal(d.sections.Main.length, 2);
  assert.equal(copies(d, 'Lightning Bolt'), 4);
  assert.deepEqual(sectionsMessage(d).Main, [{ name: 'Lightning Bolt', set: 'M11', art: 1, count: 2 }, { name: 'Lightning Bolt', set: '2ED', art: 1, count: 2 }]);
});

test('choosing a printing changes the row, and merges with that printing', () => {
  const d = newDeck();
  add(d, 'Main', { ...BOLT, art: 1 }, 3);
  setPrinting(d, 'Main', keyOf({ ...BOLT, art: 1 }), BOLT_2ED);
  assert.deepEqual(d.sections.Main.map(c => [c.set, c.count, c.img]), [['2ED', 3, 'c:Lightning Bolt|2ED|1']]);
  add(d, 'Main', { ...BOLT, art: 1 });
  setPrinting(d, 'Main', keyOf({ ...BOLT, art: 1 }), BOLT_2ED);
  assert.deepEqual(d.sections.Main.map(c => [c.set, c.count]), [['2ED', 4]]);
  setPrinting(d, 'Main', keyOf(BOLT_2ED), { ...ELF, set: 'M19' });
  assert.equal(d.sections.Main[0].name, 'Lightning Bolt', 'another card is not a printing');
});

test('an import replaces or adds, and its commanders make a Commander deck', () => {
  const d = newDeck();
  add(d, 'Main', BEAR, 4);
  const imported = { name: 'Atraxa Counters', sections: { Commander: [{ ...ELF, count: 1 }], Main: [{ ...BOLT, count: 4 }], Sideboard: [] } };
  assert.equal(applyImport(d, imported), 5);
  assert.equal(count(d, 'Main'), 8);
  assert.equal(d.kind, 'commander');
  assert.equal(d.name, 'Atraxa Counters');
  d.name = 'Mine';
  applyImport(d, { name: 'Other', sections: { Main: [{ ...BOLT, count: 2 }] } }, { replace: true });
  assert.deepEqual([count(d, 'Main'), count(d, 'Commander'), d.name], [2, 0, 'Mine']);
});

test('export asks for the deck with or without printings', () => {
  const d = newDeck();
  d.name = ' Fire/Ice? ';
  add(d, 'Main', BOLT, 4);
  assert.deepEqual(exportDeck(d), { name: 'Fire/Ice?', sections: { Main: [{ name: 'Lightning Bolt', set: 'M11', count: 4 }], Sideboard: [] } });
  assert.equal(exportFileName(d), 'FireIce.txt');
  d.name = '';
  assert.equal(exportFileName(d), 'Deck.txt');
});

test('a campaign deck keeps its save and takes only owned cards, basic lands freely', async () => {
  const de = await import('../src/decks/deckEdit.js');
  const m = { type: 'deck', id: 'campaign:Shandalar/1_save_slot/0', name: 'Dwarf Gear', kind: 'constructed', editable: false,
    sections: { Main: [{ name: 'Shock', set: 'M19', count: 1 }], Sideboard: [], Commander: [] },
    campaign: { save: 'Shandalar/1_save_slot', index: 0, version: 5, character: 'Thorgi', owned: { Shock: 2 } } };
  const d = de.fromHost(m);
  assert.equal(d.id, m.id);
  assert.equal(d.campaign.character, 'Thorgi');
  assert.equal(d.kind, 'adventure', "Adventure's own deck rules");
  assert.equal(de.canTake(d, { name: 'Shock' }), true);
  de.add(d, 'Sideboard', { name: 'Shock', set: 'M19' });
  assert.equal(de.canTake(d, { name: 'Shock' }), false, 'two owned, two in the deck and sideboard');
  assert.equal(de.canTake(d, { name: 'Lightning Bolt' }), false);
  assert.equal(de.canTake(d, { name: 'Mountain', type: 'Basic Land - Mountain' }), true);
  assert.equal(de.canTake(d, { name: 'Plains', free: true }), true);
  assert.equal(de.owned(d, 'Shock'), 2);
  assert.deepEqual(de.saveCampaignMessage(d), { id: m.id, name: 'Dwarf Gear', version: 5,
    sections: { Main: [{ name: 'Shock', set: 'M19', count: 1 }], Sideboard: [{ name: 'Shock', set: 'M19', count: 1 }] } });
});

test('a campaign deck opened as a copy is an ordinary new deck', async () => {
  const de = await import('../src/decks/deckEdit.js');
  const d = de.fromHost({ id: 'campaign:S/1/0', name: 'Dwarf Gear', kind: 'constructed', editable: false, sections: {}, campaign: { save: 'S/1' } }, { copy: true });
  assert.equal(d.id, null);
  assert.equal(d.from, 'campaign:S/1/0');
  assert.equal(d.campaign, undefined);
  assert.equal(de.canTake(d, { name: 'Anything' }), true);
});

import { columns, curve, mainSize, sizeLabel, savedLayout, saveLayout } from '../src/decks/deckEdit.js';

test('columns lay the deck out by mana value, lands last', () => {
  const d = newDeck();
  const FOREST = { name: 'Forest', set: 'M19', type: 'Basic Land — Forest', cost: '', mv: 0, group: 'land' };
  const TITAN = { name: 'Primeval Titan', set: 'M12', cost: '{4}{G}{G}', mv: 6, group: 'creature' };
  const BIG = { name: 'Emrakul, the Aeons Torn', set: 'ROE', cost: '{15}', mv: 15, group: 'creature' };
  add(d, 'Main', BEAR); add(d, 'Main', BOLT, 4); add(d, 'Main', ELF, 2); add(d, 'Main', FOREST, 20); add(d, 'Main', TITAN); add(d, 'Main', BIG);
  const c = columns(d.sections.Main);
  assert.deepEqual(c.map(x => [x.label, x.count]), [['0–1', 6], ['2', 1], ['6+', 2], ['Lands', 20]]);
  assert.deepEqual(c[0].cards.map(x => x.name), ['Lightning Bolt', 'Llanowar Elves']);
  assert.deepEqual(curve(d.sections.Main), [0, 6, 1, 0, 0, 0, 1, 1]);
});

test('the main deck size comes from Forge and reads as Arena shows it', () => {
  const checks = [{ format: 'constructed', rules: 'deck', main: { min: 60 } }, { format: 'brawl', rules: 'deck', main: { min: 99, max: 99 } }];
  assert.deepEqual(mainSize('brawl', checks), { min: 99, max: 99 });
  assert.equal(mainSize('commander', checks), null);
  assert.equal(sizeLabel(57, { min: 60 }), '57/60');
  assert.equal(sizeLabel(61, { min: 60 }), '61/60+');
  assert.equal(sizeLabel(98, { min: 99, max: 99 }), '98/99');
  assert.equal(sizeLabel(12, null), '12');
});

test('the search sends colour matching, rarities and owned counts', () => {
  assert.deepEqual(searchMessage({ colors: ['U', 'G'], colorMatch: 'within', multicolor: true, rarities: ['Rare'] }),
    { t: 'searchCards', colors: 'UG', colorMatch: 'within', multicolor: true, rarities: ['Rare'] });
  assert.deepEqual(searchMessage({ colorMatch: 'within', minOwned: 2 }), { t: 'searchCards' }, 'owned counts only for a campaign');
  assert.deepEqual(searchMessage({ minOwned: 2, campaign: 's' }), { t: 'searchCards', minOwned: 2, campaign: 's' });
});

test('the editor layout is remembered', () => {
  const store = new Map();
  const s = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  assert.equal(savedLayout(s), 'columns');
  saveLayout('list', s);
  assert.equal(savedLayout(s), 'list');
  saveLayout('nonsense', s);
  assert.equal(savedLayout(s), 'list');
  assert.equal(savedLayout({ getItem() { throw new Error('no'); } }), 'columns');
});

test('A Constructed deck shows our formats after its deck rules; the type search sends whole words', () => {
  const checks = [{ format: 'constructed', rules: 'deck' }, { format: 'Modern', rules: 'cards' }, { format: 'creaturefeature', rules: 'format' }, { format: 'brawl', rules: 'deck' }];
  assert.deepEqual(checksFor('constructed', checks).map(c => c.format), ['constructed', 'creaturefeature', 'Modern']);
  assert.deepEqual(checksFor('brawl', checks).map(c => c.format), ['brawl'], 'Creature Feature is a Constructed format');
  assert.deepEqual(searchMessage({ type: ' Human Wizard ' }), { t: 'searchCards', type: 'Human Wizard' });
  assert.deepEqual(searchMessage({ type: '  ' }), { t: 'searchCards' });
});

test('The deck bar counts creatures and the best shared type against what Creature Feature needs', () => {
  assert.deepEqual(creatureLine({ creatures: 31, needCreatures: 30, type: 'Elf', shared: 19, needShared: 21 }),
    { creatures: '31/30 creatures', shared: '19/21 Elf', ok: false });
  assert.equal(creatureLine({ creatures: 30, needCreatures: 30, type: 'Goblin', shared: 20, needShared: 20 }).ok, true);
  assert.equal(creatureLine({ creatures: 0, needCreatures: 30, shared: 0, needShared: 0 }).shared, '0/0 no shared type');
  assert.equal(creatureLine({ creatures: 0, needCreatures: 0, shared: 0, needShared: 0 }).ok, false, 'an empty deck');
  assert.equal(creatureLine(undefined), null);
});

import { typeOptions, savedSearchMode, saveSearchMode } from '../src/decks/deckEdit.js';

test('query mode sends the query in place of the fields, and keeps the format and collection', () => {
  const f = { mode: 'query', query: '  t:elf c:g ', text: 'bolt', type: 'Goblin', colors: ['R'], groups: ['instant'], mv: '1', rarities: ['Rare'],
    format: 'Modern', campaign: 's', minOwned: 2 };
  assert.deepEqual(searchMessage(f, { offset: 60 }), { t: 'searchCards', query: 't:elf c:g', format: 'Modern', campaign: 's', minOwned: 2, offset: 60 });
  assert.deepEqual(searchMessage({ mode: 'query', query: '  ' }), { t: 'searchCards' });
  assert.deepEqual(searchMessage({ mode: 'fields', query: 't:elf', type: 'Elf !Shapeshifter' }), { t: 'searchCards', type: 'Elf !Shapeshifter' });
});

test('type suggestions replace the word being typed and keep its "!"', () => {
  assert.deepEqual(typeOptions('el', ['Elder', 'Elf']), ['Elder', 'Elf']);
  assert.deepEqual(typeOptions('Elf w', ['Warrior']), ['Elf Warrior']);
  assert.deepEqual(typeOptions('Elf !sha', ['Shapeshifter']), ['Elf !Shapeshifter']);
  assert.deepEqual(typeOptions('', []), []);
});

test('the search mode is remembered', () => {
  const kept = new Map();
  const storage = { getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) };
  assert.equal(savedSearchMode(storage), 'fields');
  saveSearchMode('query', storage);
  assert.equal(savedSearchMode(storage), 'query');
  saveSearchMode('nonsense', storage);
  assert.equal(savedSearchMode(storage), 'query');
  assert.equal(savedSearchMode({ getItem: () => { throw new Error('no'); } }), 'fields');
});

import { savedAlchemy, saveAlchemy } from '../src/decks/deckEdit.js';

test('Alchemy cards are asked for only when the switch is on, in either mode, and the switch is remembered', () => {
  assert.deepEqual(searchMessage({ text: 'bolt' }), { t: 'searchCards', text: 'bolt' });
  assert.deepEqual(searchMessage({ text: 'bolt', alchemy: true }), { t: 'searchCards', text: 'bolt', alchemy: true });
  assert.deepEqual(searchMessage({ mode: 'query', query: 't:elf', alchemy: true }), { t: 'searchCards', query: 't:elf', alchemy: true });
  const kept = new Map();
  const storage = { getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) };
  assert.equal(savedAlchemy(storage), false);
  saveAlchemy(true, storage);
  assert.equal(savedAlchemy(storage), true);
  saveAlchemy(false, storage);
  assert.equal(savedAlchemy(storage), false);
  assert.equal(savedAlchemy({ getItem: () => { throw new Error('no'); } }), false);
});

import { targetsFor, targetOf, targetPool, formatsFor, formatsAfterKind, setFormats, primaryCheck } from '../src/decks/deckEdit.js';

test('a deck keeps one printing per token, in its tags', async () => {
  const { chooseTokenArt, tokenRows, tokenArtMessage } = await import('../src/decks/deckEdit.js');
  const deck = fromHost({ id: 'constructed/Zombies', editable: true, name: 'Zombies', kind: 'constructed', sections: { Main: [] }, tags: ['token:b_2_2_zombie=M11|1'] });
  assert.deepEqual(deck.tokenArt, { b_2_2_zombie: { set: 'M11', number: '1' } });
  chooseTokenArt(deck, 'w_1_1_soldier', { set: 'M21', number: 'T5', img: 't:w_1_1_soldier|M21|T5|1' });
  assert.deepEqual(tokenArtMessage(deck), { b_2_2_zombie: 'M11|1', w_1_1_soldier: 'M21|T5' });
  assert.deepEqual(saveMessage(deck).tags, ['token:b_2_2_zombie=M11|1', 'token:w_1_1_soldier=M21|T5']);
  const before = snapshot(deck);
  chooseTokenArt(deck, 'b_2_2_zombie', null);
  assert.notEqual(snapshot(deck), before, 'a token art change is a change to save');
  const tokens = [{ script: 'b_2_2_zombie', name: 'Zombie', img: 't:b_2_2_zombie|M11|1|1' }, { script: 'w_1_1_soldier', name: 'Soldier', img: 't:w_1_1_soldier|M21|2|1' }];
  assert.deepEqual(tokenRows(tokens, deck).map(r => [r.name, r.set, r.img]), [['Zombie', null, 't:b_2_2_zombie|M11|1|1'], ['Soldier', 'M21', 't:w_1_1_soldier|M21|T5|1']]);
  assert.deepEqual(newDeck().tokenArt, {});
});

test('a Horde deck keeps its own rules, the defaults when new, in its tags', () => {
  const deck = newDeck('hordedeck');
  assert.deepEqual(deck.horde, { library: [0, 0, 0, 0], wave: 'tokens', block: 'none', noHand: false, tokenType: 'Creature' });
  assert.deepEqual(sectionsMessage(deck), { Main: [], Sideboard: [] }, 'no commanders');
  const rules = { library: [45, 60, 75, 100], wave: 'uncommon', block: 'defenders', noHand: true, tokenType: 'Sorcery' };
  Object.assign(deck, { name: 'Rats', horde: rules });
  const { kind, tags } = saveMessage(deck);
  assert.equal(kind, 'constructed', 'the server knows no other kind for it');
  const again = fromHost({ id: 'constructed/Rats', name: 'Rats', kind, tags, editable: true, sections: {} });
  assert.deepEqual([again.kind, again.horde], ['hordedeck', rules]);
  const before = snapshot(again);
  again.horde.wave = 'tokens';
  assert.notEqual(snapshot(again), before, 'changing a rule is a change to save');
  assert.equal(newDeck('constructed').horde, null);
});

test("a deck's authors and sources are kept in its tags, edited as lines, and saved cleaned", () => {
  const deck = fromHost({ id: 'constructed/Rats', name: 'Rats', kind: 'constructed', editable: true, sections: {}, tags: ['author:1:@wobbles', 'source:1:Open Source', 'mine'] });
  assert.deepEqual([deck.authors, deck.sources], [['@wobbles'], ['Open Source']]);
  const before = snapshot(deck);
  deck.authors = ['  @wobbles ', '', 'Peter   Knudson'];
  deck.sources = [];
  assert.notEqual(snapshot(deck), before, 'a change to save');
  assert.deepEqual(saveMessage(deck).tags.toSorted(), ['author:1:@wobbles', 'author:2:Peter Knudson', 'mine'], "blank lines dropped, spaces tidied, and other apps' tags kept");
  assert.deepEqual([newDeck().authors, newDeck().sources], [[], []]);
});

test("a deck's key card is one it plays, kept from its file and sent with a save", () => {
  const d = fromHost({ id: 'mine:constructed/Elves', name: 'Elves', kind: 'constructed', editable: true, keyCards: ['Llanowar Elves'],
    sections: { Main: [{ ...ELF, count: 4 }, { ...BOLT, count: 4 }, { name: 'Forest', set: 'M10', type: 'Basic Land — Forest', count: 20 }] } });
  assert.equal(keyCardOf(d), 'Llanowar Elves');
  assert.deepEqual(saveMessage(d).keyCards, ['Llanowar Elves']);
  assert.deepEqual(keyCardChoices(d).map(c => c.name), ['Llanowar Elves', 'Lightning Bolt'], 'creatures first, no basic lands');
  const before = snapshot(d);
  setKeyCard(d, 'Lightning Bolt');
  assert.notEqual(snapshot(d), before, 'choosing another key card is a change to save');
  assert.deepEqual(saveMessage(d).keyCards, ['Lightning Bolt']);
  remove(d, 'Main', keyOf(d.sections.Main.find(c => c.name === 'Lightning Bolt')));
  while (d.sections.Main.some(c => c.name === 'Lightning Bolt')) remove(d, 'Main', keyOf(d.sections.Main.find(c => c.name === 'Lightning Bolt')));
  assert.equal(keyCardOf(d), null, 'a card the deck no longer plays is no key card');
  assert.deepEqual(saveMessage(d).keyCards, [], 'and the save clears it');
  setKeyCard(d, null);
  assert.deepEqual(fromHost({ name: 'X', kind: 'constructed', sections: {} }).keyCards, [], 'a deck with none');
});
