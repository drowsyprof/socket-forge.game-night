import test from 'node:test';
import assert from 'node:assert/strict';
import { aiDeck, gameOf, missing, optionGroups, placeOf, setupOf, tableLine, takes, tournamentFormats, twinsOf } from '../src/lobby/games.js';

const HORDE = { id: 'horde-commander', name: 'Horde', base: 'commander', players: { min: 1, max: 4 } };
const GARRUK = { id: 'garruk', name: 'Hunted by Garruk', seats: ['hunter', 'garruk'] };
const FEATURE = { id: 'creaturefeature', name: 'Creature Feature' };
const BANG = { id: 'bang', name: 'BANG! Magic', base: 'commander', forgeAi: false, players: { min: 5, max: 6 }, options: [{ id: 'format', default: 'commander' }] };
const modes = [HORDE, GARRUK, FEATURE, BANG];
const seats = (...who) => who.map((w, seat) => (w === 'ai' ? { seat, for: 'ai' } : w === 'closed' ? { seat, for: 'closed' } : { seat, for: 'player', ...(w ? { player: w } : {}) }));
const lobby = (setup, table = seats('p1', 'ai'), players = [{ id: 'p1', name: 'Ann', deck: { name: 'Elves' } }]) => ({ setup, seats: table, players });

test("a tile's game becomes the lobby's setup", () => {
  assert.deepEqual(setupOf({ mode: 'modern' }), {
    setup: { kind: 'game', mode: 'modern', allowIllegal: false, twoHeadedGiant: false, sharedTeamTurns: false, variants: [], games: 1, sideboarding: true }, seats: 2, teams: null,
  });
  const giant = setupOf({ mode: 'constructed', teams: true, table: '2hg' });
  assert.deepEqual([giant.setup.twoHeadedGiant, giant.setup.sharedTeamTurns, giant.seats, giant.teams], [true, true, 4, [0, 0, 1, 1]]);
  const versus = setupOf({ mode: 'commander', teams: true, table: '2v2' });
  assert.equal(versus.setup.twoHeadedGiant, false);
  const draft = setupOf({ kind: 'draft', draft: { pool: 'Block' }, seats: 8 });
  assert.deepEqual([draft.setup.kind, draft.setup.draft, draft.seats], ['draft', { pool: 'Block' }, 8]);
  assert.deepEqual(setupOf({ mode: 'constructed', variants: ['momir'], allowIllegal: true }).setup.variants, ['momir']);
});

test('a lobby says what it plays, how many can, and which decks it takes', () => {
  const modern = gameOf(lobby({ mode: 'modern' }), modes);
  assert.deepEqual([modern.title, modern.filter, modern.commander, modern.min, modern.max], ['Modern', 'modern', false, 2, 6]);
  assert.equal(gameOf(lobby({ mode: 'commander', allowIllegal: true }), modes).title, 'Kitchen Table');
  const horde = gameOf(lobby({ mode: 'horde-commander' }), modes);
  assert.deepEqual([horde.name, horde.commander, horde.min, horde.max], ['Horde', true, 1, 4]);
  assert.deepEqual([gameOf(lobby({ mode: 'garruk' }), modes).min, gameOf(lobby({ mode: 'garruk' }), modes).max], [2, 2], 'its seats are its own');
  assert.equal(gameOf(lobby({ kind: 'tournament', mode: 'constructed' }), modes).max, 16);
  assert.equal(gameOf(lobby({ mode: 'constructed', variants: ['momir'] }), modes).dealt, true);
  assert.equal(gameOf(lobby({ mode: 'bang', options: { format: 'commander' } }), modes).filter, 'commander');
});

test('the gallery shows the decks that the game takes', () => {
  const deck = (format, ...formats) => ({ format, formats, legal: formats });
  const modern = gameOf(lobby({ mode: 'modern' }), modes);
  assert.equal(takes(modern, deck('constructed', 'modern', 'legacy')), true);
  assert.equal(takes(modern, deck('constructed', 'legacy')), false);
  const open = gameOf(lobby({ mode: 'constructed' }), modes);
  assert.equal(takes(open, deck('constructed', 'constructed')), true);
  assert.equal(takes(open, deck('commander', 'commander')), false);
  const kitchen = gameOf(lobby({ mode: 'constructed', allowIllegal: true }), modes);
  assert.equal(takes(kitchen, deck('constructed')), true, 'anything of its kind');
  const horde = gameOf(lobby({ mode: 'horde-commander' }), modes);
  assert.equal(takes(horde, deck('commander', 'brawl'), ['commander']), false, 'only the formats that the player ticked');
});

test("Forge's AI gets one of the decks made for a format of ours", () => {
  const decks = [{ id: 'a', format: 'constructed', formats: ['modern'] }, { id: 'b', format: 'constructed', formats: ['creaturefeature'] }];
  assert.equal(aiDeck(gameOf(lobby({ mode: 'creaturefeature' }), modes), decks), 'b');
  assert.equal(aiDeck(gameOf(lobby({ mode: 'creaturefeature' }), modes), []), 'random');
  assert.equal(aiDeck(gameOf(lobby({ mode: 'modern' }), modes), decks), 'random', "the server knows Forge's formats");
});

test('the lobby says what the start still waits for', () => {
  const says = (setup, table, players) => { const l = lobby(setup, table, players); return missing(l, gameOf(l, modes), 'p1'); };
  assert.equal(says({ mode: 'modern' }), '');
  assert.equal(says({ mode: 'modern' }, seats('p1', 'ai'), [{ id: 'p1', name: 'Ann' }]), 'Choose your deck.');
  assert.match(says({ mode: 'modern' }, seats('p1', null)), /A seat is free: invite someone, or give it to Forge's AI/);
  const two = [{ id: 'p1', name: 'Ann', deck: {} }, { id: 'p2', name: 'Bo', deck: {} }];
  assert.equal(says({ mode: 'modern' }, seats('p1', 'p2'), two), 'Waiting for Bo to be ready.');
  assert.equal(says({ mode: 'modern' }, seats('p1', 'closed')), 'This needs at least 2 players.');
  assert.match(says({ mode: 'bang' }, seats('p1', 'ai', 'ai', 'ai', 'ai')), /Forge's AI can't play/);
  assert.equal(says({ mode: 'constructed', variants: ['momir'] }, seats('p1', 'ai'), [{ id: 'p1', name: 'Ann' }]), '', 'the game deals the decks');
});

test('only games that take either kind of deck offer the switch', () => {
  const twins = setup => twinsOf(gameOf(lobby(setup), modes), setup).map(t => t.mode);
  assert.deepEqual(twins({ mode: 'constructed', allowIllegal: true }), ['constructed', 'commander']);
  assert.deepEqual(twins({ mode: 'horde-commander' }), ['horde', 'horde-commander']);
  assert.deepEqual(twins({ mode: 'constructed' }), []);
  assert.deepEqual(twins({ mode: 'modern' }), []);
});

test("a mode's options come in their groups, without those that don't matter now", () => {
  const added = { options: [{ id: 'rules', default: 'classic' }, { id: 'life', group: 'Your own rules', when: { rules: 'custom' }, default: 60 }, { id: 'bans', group: 'Bans', default: '' }] };
  assert.deepEqual(optionGroups(added).map(g => [g.name, g.options.map(o => o.id)]), [[null, ['rules']], ['Bans', ['bans']]]);
  assert.deepEqual(optionGroups(added, { rules: 'custom', life: 40 })[1], { name: 'Your own rules', options: [{ ...added.options[1], value: 40 }] });
});

test("a tournament can be in Forge's formats and in ours, when the server has them", () => {
  const setup = { kind: 'tournament', mode: 'constructed' };
  const offered = list => tournamentFormats(gameOf(lobby(setup), list), setup, list).map(f => f.mode);
  assert.ok(offered(modes).includes('commander'));
  assert.ok(!offered(modes).includes('creaturefeature') && !offered(modes).includes('bang'));
  assert.ok(offered([{ ...FEATURE, tournaments: true }]).includes('creaturefeature'));
  assert.equal(offered([{ id: 'house', name: 'The house', tournaments: true }]).at(-1), 'house');
  assert.deepEqual(tournamentFormats(gameOf(lobby({ mode: 'modern' }), modes), { mode: 'modern' }, modes), []);
});

test("a saved tournament's places keep their decks", () => {
  const saved = { ...lobby({ kind: 'tournament', mode: 'constructed' }, seats('p1', 'ai', 'ai'), [{ id: 'p1', name: 'Cara' }]), resumes: true, tournament: { players: [{ name: 'Ann', deck: { name: 'Elves' } }] } };
  assert.equal(placeOf(saved, 0).name, 'Ann');
  assert.equal(placeOf({ ...saved, resumes: undefined }, 0), null);
  assert.equal(missing(saved, gameOf(saved, modes), 'p1'), '', 'nobody has to choose one');
});

test('one line says who plays', () => {
  assert.equal(tableLine(lobby({}, seats('p1', 'ai', null, 'closed'))), '3 players · 1 person, 1 Forge AI, 1 free seat');
});
