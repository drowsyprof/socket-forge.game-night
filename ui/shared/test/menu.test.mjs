import test from 'node:test';
import assert from 'node:assert/strict';
import { mainMenu, SKINS, skinOf, artCard, menuTree, menuBack, step, fanSlots } from '../src/menus/menu.js';

const MAIN_MENU = mainMenu();
const games = (path, options) => Object.fromEntries(menuTree(options)[path].entries.map(e => [e.id, e.go?.game]));

test('an unknown skin falls back to the default', () => {
  assert.equal(skinOf('minimal'), 'minimal');
  assert.equal(skinOf('nope'), SKINS[0].id);
  assert.equal(skinOf(undefined), SKINS[0].id);
});

test('every main menu entry either opens something or says why not', () => {
  for (const e of MAIN_MENU) assert.ok(e.go || e.lock, e.id);
  assert.deepEqual(MAIN_MENU.find(e => e.id === 'join').go, { screen: 'join' });
  assert.deepEqual(MAIN_MENU.map(e => e.id), ['campaign', 'play', 'join', 'puzzles', 'decks', 'records', 'options'], 'opens on Campaign; Join a game follows Play');
});

test("a mode that the server doesn't have is locked", () => {
  const horde = modes => menuTree({ modes })['play/challenges/horde'].entries.find(e => e.id === 'horde');
  assert.ok(horde([{ id: 'horde-commander' }]).go);
  assert.deepEqual([horde([]).go, !!horde([]).lock], [null, true]);
});

test('every branch an entry opens exists, and every entry opens something or says why not', () => {
  const tree = menuTree();
  for (const e of MAIN_MENU) if (e.go?.menu) assert.ok(tree[e.go.menu], e.id);
  for (const [path, node] of Object.entries(tree)) {
    assert.ok(node.title && node.entries.length, path);
    for (const e of node.entries) {
      assert.ok(e.go || e.lock, `${path}/${e.id}`);
      if (e.go?.menu) assert.ok(tree[e.go.menu], `${path}/${e.id} opens ${e.go.menu}`);
    }
  }
});

test("Commander is a lobby of Commander; Open is Constructed's own deck rules", () => {
  assert.deepEqual(games('play/commander').commander, { mode: 'commander' });
  assert.deepEqual(games('play/constructed').open, { mode: 'constructed' });
  assert.ok(!('constructed' in games('play/constructed')), 'Open is the Constructed game; there is no other tile for it');
});

test('A format tile is locked until a deck is legal in it, then opens its lobby', () => {
  const tile = (decks, branch, id) => menuTree({ decks })[branch].entries.find(e => e.id === id);
  for (const [branch, id, lock] of [['play/commander', 'brawl', 'Make a Brawl deck in Manage Decks'],
    ['play/commander', 'oathbreaker', 'Make an Oathbreaker deck in Manage Decks'], ['play/commander', 'tinyleaders', 'Make a Tiny Leaders deck in Manage Decks'],
    ['play/commander', 'duelcommander', 'Make a Duel Commander deck in Manage Decks'], ['play/commander', 'predh', 'Make a PreDH deck in Manage Decks'],
    ['play/constructed', 'modern', 'Make a Modern deck in Manage Decks'], ['play/constructed', 'premodern', 'Make a Premodern deck in Manage Decks']]) {
    const locked = tile([{ id: 'test:swarm', format: 'constructed', legal: [] }], branch, id);
    assert.equal(locked.go, null, id);
    assert.equal(locked.lock, lock);
    assert.ok(locked.needsDeck.startsWith('You must create a'), id);
    assert.ok(!locked.soon, id);
  }
  assert.equal(tile([], 'play/commander', 'oathbreaker').needsDeck, 'You must create an Oathbreaker deck first!');
  assert.deepEqual(tile([{ id: 'brawl/Golos', format: 'commander', legal: ['brawl'] }], 'play/commander', 'brawl').go, { game: { mode: 'brawl' } });
  assert.deepEqual(tile([{ id: 'x', format: 'constructed', legal: ['modern', 'legacy'] }], 'play/constructed', 'modern').go, { game: { mode: 'modern' } });
  assert.equal(tile([{ id: 'test:swarm', legal: ['modern'] }], 'play/constructed', 'standard').go, null, 'legal in Modern is not legal in Standard');
});

test("Creature Feature is our format: locked until a deck is legal in it, which the server's extension plays", () => {
  const tile = decks => menuTree({ decks })['play/constructed'].entries.find(e => e.id === 'creaturefeature');
  const locked = tile([{ id: 'test:swarm', format: 'constructed', legal: ['modern'] }]);
  assert.equal(locked.tag, 'Our format');
  assert.equal(locked.needsDeck, 'You must create a Creature Feature deck first!');
  assert.ok(!locked.soon);
  assert.deepEqual(tile([{ id: 'constructed/Elves', format: 'constructed', formats: ['creaturefeature'] }]).go, { game: { mode: 'creaturefeature' } });
});

test('Back goes up a branch, else to the main menu', () => {
  assert.equal(menuBack('play/commander'), 'play');
  assert.equal(menuBack('play/limited/boxes'), 'play/limited');
  assert.equal(menuBack('play'), null);
  assert.equal(menuTree().online, undefined);
  assert.equal(menuTree().play.title, 'Play');
});

test('Adventure opens where the server can start it', () => {
  const browser = menuTree().campaign.entries.find(e => e.id === 'adventure');
  assert.equal(browser.go, null);
  assert.ok(browser.lock);
  assert.deepEqual(menuTree({ startsAdventure: true }).campaign.entries.find(e => e.id === 'adventure').go, { adventure: true });
});

test('step wraps both ways', () => {
  assert.equal(step(0, -1, 5), 4);
  assert.equal(step(4, 1, 5), 0);
  assert.equal(step(2, 7, 5), 4);
  assert.equal(step(0, 1, 0), 0);
});

test('the fan centres the focus and never shows an entry twice', () => {
  assert.deepEqual(fanSlots(5, 0), [
    { index: 3, offset: -2 }, { index: 4, offset: -1 }, { index: 0, offset: 0 }, { index: 1, offset: 1 }, { index: 2, offset: 2 },
  ]);
  for (const n of [1, 2, 3, 4, 6, 9]) {
    const slots = fanSlots(n, 1);
    assert.equal(new Set(slots.map(s => s.index)).size, slots.length, `n=${n}`);
    assert.equal(slots.find(s => s.offset === 0).index, 1 % n);
    assert.ok(slots.length <= 5);
  }
  assert.equal(fanSlots(4, 0).length, 4);
  assert.deepEqual(fanSlots(0, 0), []);
});

test('art names a card and, after a bar, its printing', () => {
  assert.deepEqual(artCard({ art: 'Lightning Bolt|M11' }), { name: 'Lightning Bolt', set: 'M11' });
  assert.deepEqual(artCard({ art: 'Archivist' }), { name: 'Archivist' });
  assert.equal(artCard({}), null);
});

test('Puzzles is on the main menu; Play has no puzzles', () => {
  assert.deepEqual(MAIN_MENU.find(e => e.id === 'puzzles').go, { puzzles: true });
  for (const node of Object.values(menuTree())) assert.ok(!node.entries.some(e => e.go?.puzzles));
});

test('Play groups every game by the rules in docs/menus.md', () => {
  const tree = menuTree();
  const ids = path => tree[path].entries.map(e => e.id);
  assert.deepEqual(ids('play'), ['constructed', 'limited', 'commander', 'variants', 'challenges', 'events', 'kitchentable']);
  assert.deepEqual(games('play').kitchentable, { mode: 'constructed', allowIllegal: true }, 'any deck, unchecked');
  assert.deepEqual(ids('play/limited'), ['draft', 'sealed', 'winston', 'jumpstart', 'minigames', 'pools'], 'what to draft is chosen in the lobby');
  assert.equal(games('play/limited').draft.kind, 'draft');
  // Formats that only add deck rules sit under their family; who made them is a tag.
  for (const id of ['open', 'standard', 'premodern', 'pauper', 'creaturefeature']) assert.ok(ids('play/constructed').includes(id), id);
  for (const id of ['duelcommander', 'brawl', 'predh', 'paupercommander', 'pendragon']) assert.ok(ids('play/commander').includes(id), id);
  // A variant that only accepts Commander decks keeps its Commander version in its own branch.
  assert.deepEqual(ids('play/variants/planechase'), ['planechase', 'planechasecommander']);
  assert.deepEqual(ids('play/variants/archenemy'), ['archenemy', 'archenemycommander', 'rumble', 'rumblecommander']);
  for (const id of ['planechasecommander', 'archenemycommander']) assert.ok(!ids('play/commander').includes(id), id);
  // Ways of seating that change the rules are variants.
  for (const id of ['twoheadedgiant', 'teamvsteam', 'emperor', 'grandmelee']) assert.ok(ids('play/variants').includes(id), id);
  for (const id of ['emperor', 'grandmelee']) assert.ok(tree['play/variants'].entries.find(e => e.id === id).soon, id);
  for (const id of ['momir', 'mojhosto']) assert.ok(ids('play/variants/momir').includes(id), id);
  // Challenges: decks that play themselves.
  assert.deepEqual(games('play/challenges/horde').horde, { mode: 'horde-commander', seats: 2 });
  assert.deepEqual(games('play/challenges').garruk, { mode: 'garruk' });
  assert.deepEqual(games('play/variants/party/bang').bang, { mode: 'bang', seats: 5 });
});

test('Team tiles set their table; the Commander versions play as Commander', () => {
  const giant = games('play/variants/twoheadedgiant'), versus = games('play/variants/teamvsteam');
  assert.deepEqual(giant.twoheadedgiant, { mode: 'constructed', teams: true, table: '2hg' });
  assert.deepEqual(giant.twoheadedgiantcommander, { mode: 'commander', teams: true, table: '2hg' });
  assert.deepEqual([versus.teamvsteam.table, versus.teamvsteamcommander.mode], ['2v2', 'commander']);
});

test('Campaign opens the Gauntlet and Commander Gauntlet screens; an event is a lobby, from Play', () => {
  const entries = menuTree().campaign.entries;
  assert.deepEqual(entries.find(e => e.id === 'gauntlet').go, { gauntlet: 'gauntlet' });
  assert.deepEqual(entries.find(e => e.id === 'commandergauntlet').go, { gauntlet: 'commander' });
  const t = menuTree().play.entries.find(e => e.id === 'events');
  assert.equal(t.go.game.kind, 'tournament');
  assert.ok(!t.lock);
  assert.ok(!t.soon);
});

test('every game mode says who it is for and how it plays', () => {
  const tree = menuTree();
  for (const [path, node] of Object.entries(tree)) {
    if (path === 'options') continue;
    for (const e of node.entries) {
      if (e.id === 'pools') continue;
      assert.ok(e.players, `${path}/${e.id}: players`);
      assert.ok(e.about, `${path}/${e.id}: about`);
    }
  }
  const draft = tree['play/limited'].entries.find(e => e.id === 'winston');
  assert.match(draft.players, /Exactly 2/);
});

test('Options opens Check for Updates only in the desktop app', () => {
  assert.ok(MAIN_MENU.find(e => e.id === 'options').go.menu === 'options');
  assert.equal(menuTree().options.entries.find(e => e.id === 'updates').go, null);
  assert.deepEqual(menuTree({ updates: true }).options.entries.find(e => e.id === 'updates').go, { updates: true });
});

test('Options offers the controller UI, and in it the way back', () => {
  const ui = (id, options) => menuTree(options).options.entries.find(e => e.id === id)?.go;
  assert.deepEqual(ui('controller'), { ui: 'controller' });
  assert.equal(ui('mouse'), undefined);
  assert.deepEqual(ui('mouse', { ui: 'controller' }), { ui: 'main' });
  assert.equal(ui('controllers'), undefined);
  assert.deepEqual(ui('controllers', { ui: 'controller' }), { screen: 'controllers' });
});
