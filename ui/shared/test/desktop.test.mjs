import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reactive, watch, nextTick } from 'vue';
import { inGame, reportInGame } from '../src/app/desktop.js';

test('a game is in progress on the match screen until it is over', () => {
  assert.equal(inGame({ screen: 'match', gameOver: null }), true);
  assert.equal(inGame({ screen: 'match', gameOver: { winner: 0 } }), false);
  assert.equal(inGame({ screen: 'lobby', gameOver: null }), false);
});

test('the desktop app hears when a game starts and ends', async () => {
  const store = reactive({ screen: 'menu', gameOver: null });
  const heard = [];
  reportInGame(store, watch, { setInGame: v => heard.push(v) });
  store.screen = 'match';
  await nextTick();
  store.gameOver = { winner: 1 };
  await nextTick();
  assert.deepEqual(heard, [false, true, false]);
  // In a browser there is nothing to tell.
  assert.doesNotThrow(() => reportInGame(store, watch, undefined));
});
