import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isAdventure, screenFor, canLeave, adventureUrl } from '../src/adventure/adventure.js';

test("Adventure's page is on the same machine name, at the port the server started it on, with the admin key", () => {
  assert.equal(adventureUrl({ protocol: 'http:', hostname: 'localhost' }, 7181), 'http://localhost:7181/');
  assert.equal(adventureUrl({ protocol: 'http:', hostname: '192.168.1.20' }, 7183, 'a b'), 'http://192.168.1.20:7183/#admin=a%20b');
});

const adventure = { type: 'welcome', protocol: 1, adventure: true };
const ours = { type: 'welcome', protocol: 1 };

test('the welcome says whether the server is Adventure', () => {
  assert.equal(isAdventure(adventure), true);
  assert.equal(isAdventure(ours), false);
  assert.equal(isAdventure(null), false);
});

test('Adventure has only the match and the waiting screen', () => {
  for (const s of ['menu', 'singleplayer', 'picker', 'lobby', 'sealed', 'dealing']) {
    assert.equal(screenFor(adventure, s), 'adventure', s);
    assert.equal(screenFor(ours, s), s, s);
  }
  assert.equal(screenFor(adventure, 'match'), 'match');
  // Before the welcome arrives, nothing changes.
  assert.equal(screenFor(null, 'menu'), 'menu');
});

test('a duel cannot be left, only conceded', () => {
  assert.equal(canLeave(adventure), false);
  assert.equal(canLeave(ours), true);
});

test('the screen shows only when an Adventure server streams it', async () => {
  const { showsScreen } = await import('../src/adventure/adventure.js');
  assert.equal(showsScreen({ ...adventure, adventureScreen: true }), true);
  assert.equal(showsScreen(adventure), false);
  assert.equal(showsScreen({ ...ours, adventureScreen: true }), false);
});

test('a pointer is placed on the letterboxed picture', async () => {
  const { pointOn } = await import('../src/adventure/adventure.js');
  // A 1280x720 picture in a 1000x1000 box: 1000x562.5, with 218.75 above and below.
  const rect = { left: 0, top: 0, width: 1000, height: 1000 };
  assert.deepEqual(pointOn(rect, 1280, 720, 500, 500), { x: 0.5, y: 0.5 });
  assert.deepEqual(pointOn(rect, 1280, 720, 0, 218.75), { x: 0, y: 0 });
  assert.ok(pointOn(rect, 1280, 720, 500, 100).y < 0);
  // Box offset on the page.
  assert.deepEqual(pointOn({ left: 100, top: 50, width: 1280, height: 720 }, 1280, 720, 740, 410), { x: 0.5, y: 0.5 });
  // Before the first frame there is no size yet.
  assert.deepEqual(pointOn(rect, 0, 0, 10, 10), { x: 0, y: 0 });
});

test('keys go to Adventure by code, with repeats and modifiers', async () => {
  const { keyInput, typedText, keepsKey } = await import('../src/adventure/adventure.js');
  const w = { code: 'KeyW', key: 'w', repeat: false, shiftKey: true };
  assert.deepEqual(keyInput(w, 'down'), { kind: 'key', code: 'KeyW', action: 'down', mods: { shift: true, ctrl: false, alt: false, meta: false } });
  assert.equal(keyInput({ ...w, repeat: true }, 'down').action, 'repeat');
  assert.equal(keyInput({ ...w, repeat: true }, 'up').action, 'up');
  assert.equal(typedText(w), 'w');
  assert.equal(typedText({ code: 'Enter', key: 'Enter' }), '');
  assert.equal(typedText({ code: 'KeyC', key: 'c', ctrlKey: true }), '');
  assert.equal(keepsKey({ code: 'KeyQ', metaKey: true }), true);
  assert.equal(keepsKey({ code: 'KeyR', ctrlKey: true }), true);
  assert.equal(keepsKey(w), false);
});
