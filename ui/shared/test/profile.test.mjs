import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanName, profileOf, MAX_NAME } from '../src/app/profile.js';

test('a profile keeps a plain short name and a portrait index', () => {
  assert.equal(cleanName('  Ann\n\u0007 '), 'Ann');
  assert.equal(cleanName('x'.repeat(100)).length, MAX_NAME);
  assert.equal(cleanName(null), '');
  assert.deepEqual(profileOf({ name: ' Ann ', portrait: 3 }), { name: 'Ann', portrait: 3 });
  assert.deepEqual(profileOf({ portrait: '3' }), { name: '', portrait: -1 });
  assert.deepEqual(profileOf(undefined), { name: '', portrait: -1 });
});
