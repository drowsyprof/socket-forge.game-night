// The menus while the server's Forge is still loading (menus/navigation.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { store } from '../src/store.js';
import { openMenu, forgeReady, stopOpening } from '../src/menus/navigation.js';
import { menuTree } from '../src/menus/menu.js';
import { fakeServer } from './fakeServer.mjs';

const settled = () => new Promise(done => setTimeout(done, 5));

test('Menus and settings open while Forge loads, and what needs Forge waits for it', async () => {
  const server = await fakeServer({ welcome: { loading: true }, answers: { listPuzzles: () => ({ type: 'puzzles', puzzles: [] }) } });
  assert.ok(!forgeReady());
  openMenu({ menu: 'options' });
  assert.deepEqual([store.screen, store.menu], ['tiles', 'options']);
  openMenu({ screen: 'sound' });
  assert.equal(store.screen, 'sound');
  store.screen = 'menu';
  openMenu({ puzzles: true });
  assert.equal(store.screen, 'forgeLoading');
  assert.deepEqual(server.take('listPuzzles'), []);
  server.say({ type: 'forgeLoaded', aiProfiles: ['Default'] });
  await settled();
  assert.ok(forgeReady());
  assert.deepEqual(store.welcome.aiProfiles, ['Default']);
  assert.equal(store.screen, 'puzzles');
});

test('Back from the loading screen opens nothing later', async () => {
  const server = await fakeServer({ welcome: { loading: true } });
  store.screen = 'menu';
  openMenu({ screen: 'decks' });
  stopOpening();
  assert.equal(store.screen, 'menu');
  server.say({ type: 'forgeLoaded' });
  await settled();
  assert.equal(store.screen, 'menu');
});

test("A format's tile is open until the decks are known, and says then that it needs one", async () => {
  const tile = menuTree({ decks: null })['play/constructed'].entries.find(e => e.id === 'modern');
  assert.deepEqual(tile.go, { game: { mode: 'modern' } });
  const server = await fakeServer({ welcome: { loading: true } });
  Object.assign(store, { screen: 'tiles', menu: 'play/constructed', decks: [], toasts: [] });
  openMenu(tile.go);
  assert.equal(store.screen, 'forgeLoading');
  server.say({ type: 'forgeLoaded' });
  await settled();
  assert.equal(store.screen, 'tiles');
  assert.equal(store.toasts.at(-1).message, 'You must create a Modern deck first!');
  assert.deepEqual(server.take('createLobby'), []);
});

test('What was chosen before there was a connection opens once there is one', async () => {
  Object.assign(store, { connected: false, screen: 'menu', puzzles: null });
  openMenu({ puzzles: true });
  assert.equal(store.screen, 'forgeLoading');
  await fakeServer();
  await settled();
  assert.equal(store.screen, 'puzzles');
});
