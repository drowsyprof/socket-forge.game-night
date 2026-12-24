import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mergeChat, chatText, unread, CHAT_KEEP, CHAT_MAX } from '../src/chat/chat.js';

const line = (id, player, text = 'x') => ({ id, from: { id: `p${player}`, name: `P${player}` }, text, at: id });

test('lines come in once each, in order, the latest kept', () => {
  const a = mergeChat([], [line(2, 0), line(1, 1)]);
  assert.deepEqual(a.map(l => l.id), [1, 2]);
  assert.deepEqual(mergeChat(a, [line(2, 0), line(3, 1)]).map(l => l.id), [1, 2, 3], 'a repeat is dropped');
  let many = [];
  for (let i = 1; i <= CHAT_KEEP + 3; i++) many = mergeChat(many, [line(i, 0)]);
  assert.equal(many.length, CHAT_KEEP);
  assert.equal(many[0].id, 4);
});

test('a typed line is trimmed to one line and cut', () => {
  assert.equal(chatText('  nice\n  block '), 'nice block');
  assert.equal(chatText('   '), null);
  assert.equal(chatText('x'.repeat(500)).length, CHAT_MAX);
});

test('unread counts other people\'s lines since the last seen', () => {
  const lines = [line(1, 0), line(2, 1), line(3, 0), line(4, 2)];
  assert.equal(unread(lines, 0, 'p0'), 2, 'my own lines are never unread');
  assert.equal(unread(lines, 2, 'p0'), 1);
  assert.equal(unread(lines, 4, 'p0'), 0);
});
