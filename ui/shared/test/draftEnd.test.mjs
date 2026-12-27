import test from 'node:test';
import assert from 'node:assert/strict';
import { store } from '../src/store.js';
import '../src/lobby/lobbies.js';
import '../src/drafts/actions.js';
import * as end from '../src/drafts/draftEnd.js';
import { readDecks } from '../src/decks/browserDecks.js';
import { fakeServer } from './fakeServer.mjs';

const storage = () => { const kept = new Map(); return { getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: k => kept.delete(k) }; };
globalThis.localStorage = storage();
globalThis.sessionStorage = storage();

const card = (name, count = 1) => ({ name, set: 'DOM', art: 1, count, mv: 1, colors: 'R', group: 'creature' });
const sections = { Commander: [], Main: [card('Shock', 40)], Sideboard: [card('Opt', 5)] };
const drafted = { type: 'draftedDeck', lobby: 'l1', name: "Ann's draft", mainMin: 40, sections };
/** A lobby after its draft: Ann (this page) leads, Bo has the second seat, and Forge's AI the others. */
function lobbyOf({ ready = [], ais = 1, code = 'K7QM-2XHD', mode = 'draft', leader = 'p1', ...over } = {}) {
  const person = (id, name) => ({ id, name, here: true, ready: ready.includes(id), deck: { name: `${name}'s draft` } });
  return { type: 'lobby', id: 'l1', code, leader, state: 'setup', drafted: true, setup: { kind: 'game', mode, draft: { pool: 'Block', product: 'Dominaria' } },
    players: [person('p1', 'Ann'), person('p2', 'Bo')],
    seats: [{ seat: 0, for: 'player', player: 'p1' }, { seat: 1, for: 'player', player: 'p2' }, ...Array.from({ length: ais }, (_, i) => ({ seat: i + 2, for: 'ai' }))], ...over };
}

const answers = {};
const server = await fakeServer({ answers });
function reset(admin = true, lobby = {}) {
  localStorage.removeItem('gn-own-decks');
  Object.assign(store, { screen: 'draft', lobby: null, drafted: null, toasts: [], decks: [] });
  store.welcome.admin = admin;
  for (const type of Object.keys(answers)) delete answers[type];
  answers.saveDeck = m => ({ type: 'deckSaved', id: `constructed/${m.name}` });
  server.say({ type: 'draftPack', lobby: 'l1', round: 1, rounds: 3, pick: 1, picked: { Main: [] }, pack: [] });
  server.say(lobbyOf(lobby));
  server.say(drafted);
  server.sent.length = 0;
}
const build = (name = 'Dominaria draft') => end.finishDeck({ name, main: [{ name: 'Shock', count: 40 }], commander: [] });

test('a draft is named by what was drafted and the day', () => {
  const day = new Date(2026, 11, 27);
  assert.equal(end.draftName({ draft: { pool: 'Block', product: 'Dominaria' } }, day), 'Dominaria draft, Dec 27');
  assert.equal(end.draftName({ draft: { pool: 'Full' } }, day), 'Booster draft, Dec 27');
  assert.equal(end.draftName({ draft: { pool: 'Import', product: 'thepaupercube' } }, day), 'Cube draft, Dec 27');
});

test("the admin's finished deck goes to the lobby and to Forge's decks before anyone is asked", async () => {
  reset();
  assert.equal(store.screen, 'limitedBuild', 'the builder opens after the draft');
  assert.equal(end.building(), true);
  assert.equal(await build(), true);
  assert.deepEqual(server.sent.map(m => m.type), ['chooseDeck', 'saveDeck', 'ready']);
  const saved = server.take('saveDeck')[0];
  assert.deepEqual([saved.name, saved.kind, saved.sections.Main[0].count, saved.sections.Sideboard[0].name], ['Dominaria draft', 'constructed', 40, 'Opt']);
  assert.equal(end.building(), false);
});

test('editing the deck saves over it; another deck with the name stays', async () => {
  reset();
  answers.saveDeck = m => (m.name === 'Dominaria draft' && !m.id ? { type: 'error', code: 'deckExists', message: 'There is one.' } : { type: 'deckSaved', id: `constructed/${m.name}` });
  await build();
  assert.deepEqual(server.take('saveDeck').map(m => m.name), ['Dominaria draft', 'Dominaria draft (2)']);
  store.decks = [{ id: 'constructed/Dominaria draft (2)' }];
  await build('Red');
  assert.deepEqual(server.take('saveDeck').map(m => [m.id, m.name]), [['constructed/Dominaria draft (2)', 'Red']]);
});

test("a guest's deck is saved in their browser, once", async () => {
  reset(false, { leader: 'p2' });
  await build();
  await build('Red');
  assert.deepEqual(readDecks().map(d => [d.name, d.sections.Main[0].count]), [['Red', 40]]);
  assert.deepEqual(server.take('saveDeck'), []);
});

test('a deck that the lobby refuses is neither saved nor finished', async () => {
  reset();
  answers.chooseDeck = () => ({ type: 'error', code: 'illegalDeck', message: 'too few cards' });
  assert.equal(await build(), false);
  assert.deepEqual(server.take('saveDeck'), []);
  assert.equal(end.building(), true);
});

test('the leader is asked once every deck is in, and only once', async () => {
  reset();
  assert.equal(end.asksLeader(), false);
  server.say(lobbyOf({ ready: ['p1'] }));
  assert.equal(end.asksLeader(), false, "Bo isn't finished");
  server.say(lobbyOf({ ready: ['p1', 'p2'] }));
  assert.equal(end.asksLeader(), true);
  end.notNow();
  assert.equal(end.asksLeader(), false);
});

test('everyone else reads that the leader chooses', () => {
  reset(false, { leader: 'p2', ready: ['p1', 'p2'] });
  assert.equal(end.asksLeader(), false);
  assert.match(end.leaderChooses(), /Bo chooses/);
});

test('a page that comes back is neither sent to the builder nor asked again', async () => {
  reset();
  await build();
  end.notNow();
  for (const k of Object.keys(end.draftEnd)) delete end.draftEnd[k];
  Object.assign(store, { screen: 'lobby', lobby: null, drafted: null });
  server.say(lobbyOf({ ready: ['p1', 'p2'] }));
  server.say(drafted);
  assert.equal(store.screen, 'lobby');
  assert.equal(end.asksLeader(), false);
});

test('another draft in the lobby starts over', async () => {
  reset();
  await build();
  server.say({ type: 'draftPack', lobby: 'l1', round: 1, rounds: 3, pick: 1, picked: { Main: [] }, pack: [] });
  assert.equal(store.screen, 'draft');
  server.say(lobbyOf());
  server.say(drafted);
  assert.equal(store.screen, 'limitedBuild');
});

test('three or more are offered an event, two a match, and a Commander table one game first', () => {
  const normal = { commander: false }, commander = { commander: true };
  assert.deepEqual(end.offers(lobbyOf({ ais: 1 }), normal), ['event']);
  assert.deepEqual(end.offers(lobbyOf({ ais: 0 }), normal), ['match']);
  assert.deepEqual(end.offers(lobbyOf({ ais: 2 }), commander), ['table', 'event']);
  assert.deepEqual(end.offers(lobbyOf({ ais: 6 }), commander), ['event'], 'a game has six seats at most');
});

test('an event is Swiss and best of three unless the leader says otherwise; two play best of three', async () => {
  reset();
  await end.playDrafted({ kind: 'event' });
  assert.deepEqual(server.sent, [{ type: 'changeLobby', setup: { kind: 'tournament', tournament: { system: 'swiss' }, games: 3 } }, { type: 'startGame' }]);
  server.sent.length = 0;
  await end.playDrafted({ kind: 'match' });
  assert.deepEqual(server.take('changeLobby'), [{ setup: { kind: 'game', games: 3 } }]);
});

test("only the admin can save the AIs' decks, one for each seat", async () => {
  reset(false);
  assert.equal(end.savesAis(), false);
  reset();
  assert.equal(end.savesAis(), true);
  answers.draftedDecks = () => ({ type: 'draftedDecks', lobby: 'l1', decks: [{ seat: 2, name: 'x', sections }] });
  await end.saveAis();
  assert.match(server.take('saveDeck')[0].name, /^Dominaria draft, .*, AI 3$/);
  assert.equal(end.draftEnd.aiSaved, true);
});
