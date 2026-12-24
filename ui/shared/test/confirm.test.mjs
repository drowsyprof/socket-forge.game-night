import assert from 'node:assert/strict';
import { test } from 'node:test';
import { asking, confirmed } from '../src/app/confirm.js';

test('a question waits for its answer, and goes when it has one', async () => {
  const deleting = confirmed('Delete it?');
  assert.equal(asking.value.text, 'Delete it?');
  asking.value.answer(true);
  assert.equal(await deleting, true);
  assert.equal(asking.value, null);
});

test('a question that another takes the place of is a no', async () => {
  const first = confirmed('First?'), second = confirmed('Second?');
  assert.equal(await first, false);
  assert.equal(asking.value.text, 'Second?');
  asking.value.answer(false);
  assert.equal(await second, false);
});
