import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyImages, mergeImages, sameScope, scopeOf, running, fraction, filterSets } from '../src/cards/cardImages.js';

test('a status message fills the lists and the counts for the chosen scope', () => {
  const s = mergeImages(emptyImages(), { type: 'cardImages', scope: { kind: 'all' }, formats: ['Modern'], sets: [{ code: 'M11', name: 'Magic 2011', kind: 'CORE' }], counts: { total: 10, downloaded: 4, missing: 6 } });
  assert.deepEqual(s.formats, ['Modern']);
  assert.equal(s.sets.length, 1);
  assert.deepEqual(s.counts, { total: 10, downloaded: 4, missing: 6 });
  assert.equal(s.run, null);
});

test('counts for another scope than the chosen one are stale', () => {
  const s = mergeImages(emptyImages(), { scope: { kind: 'format', format: 'Modern' }, counts: { total: 1, downloaded: 0, missing: 1 } }, { kind: 'format', format: 'Pauper' });
  assert.equal(s.counts, null);
  const t = mergeImages(emptyImages(), { scope: { kind: 'format', format: 'Pauper' }, counts: { total: 1, downloaded: 0, missing: 1 } }, { kind: 'format', format: 'Pauper' });
  assert.equal(t.counts.total, 1);
});

test('progress keeps the lists and counts', () => {
  const s = mergeImages({ ...emptyImages(), formats: ['Modern'], counts: { total: 3 } }, { scope: { kind: 'all' }, run: { state: 'downloading', done: 1, total: 3 } });
  assert.deepEqual(s.formats, ['Modern']);
  assert.deepEqual(s.counts, { total: 3 });
  assert.equal(s.run.state, 'downloading');
  assert.ok(running(s.run));
  assert.equal(fraction(s.run), 1 / 3);
  assert.ok(!running({ state: 'done' }));
  assert.ok(!running(null));
  assert.equal(fraction({ done: 0, total: 0 }), 0);
});

test('a scope is sent only when complete', () => {
  assert.deepEqual(scopeOf({ kind: 'all' }), { kind: 'all' });
  assert.equal(scopeOf({ kind: 'format', format: '' }), null);
  assert.deepEqual(scopeOf({ kind: 'format', format: 'Modern' }), { kind: 'format', format: 'Modern' });
  assert.equal(scopeOf({ kind: 'sets', sets: [] }), null);
  assert.deepEqual(scopeOf({ kind: 'sets', sets: ['M11'] }), { kind: 'sets', sets: ['M11'] });
  assert.ok(sameScope({ kind: 'sets', sets: ['A', 'B'] }, { kind: 'sets', sets: ['A', 'B'] }));
  assert.ok(!sameScope({ kind: 'sets', sets: ['A'] }, { kind: 'all' }));
});

test('sets are found by name or exact code, and by kind', () => {
  const sets = [{ code: 'M11', name: 'Magic 2011', kind: 'CORE' }, { code: 'ZEN', name: 'Zendikar', kind: 'EXPANSION' }, { code: 'MED', name: 'Masters Edition', kind: 'ONLINE' }];
  assert.deepEqual(filterSets(sets, { query: 'zen' }).map(s => s.code), ['ZEN']);
  assert.deepEqual(filterSets(sets, { query: 'm11' }).map(s => s.code), ['M11']);
  assert.deepEqual(filterSets(sets, { kind: 'ONLINE' }).map(s => s.code), ['MED']);
  assert.equal(filterSets(sets).length, 3);
});
