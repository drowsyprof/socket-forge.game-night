import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseFork, forkRows, buildFraction, building, runningLine } from '../src/app/forks.js';

test('a fork is typed as owner/name, with a branch after @ or a space, or in the branch box', () => {
  assert.deepEqual(parseFork('drowsyprof/forge'), { repo: 'drowsyprof/forge', ref: 'master' });
  assert.deepEqual(parseFork('Rensen3/forge@augment'), { repo: 'Rensen3/forge', ref: 'augment' });
  assert.deepEqual(parseFork('Rensen3/forge augment'), { repo: 'Rensen3/forge', ref: 'augment' });
  assert.deepEqual(parseFork('Rensen3/forge', 'augment'), { repo: 'Rensen3/forge', ref: 'augment' });
  assert.deepEqual(parseFork('a/b.git'), { repo: 'a/b', ref: 'master' });
});

test("a GitHub address gives the fork, and its branch or commit", () => {
  assert.deepEqual(parseFork('https://github.com/Rensen3/forge'), { repo: 'Rensen3/forge', ref: 'master' });
  assert.deepEqual(parseFork('https://github.com/Rensen3/forge/tree/feature/augment'), { repo: 'Rensen3/forge', ref: 'feature/augment' });
  assert.deepEqual(parseFork('github.com/a/b/commit/ec18350c3bca261ec73bf619fce657dda6ca733e'), { repo: 'a/b', ref: 'ec18350c3bca261ec73bf619fce657dda6ca733e' });
  assert.deepEqual(parseFork('https://github.com/a/b/tree/x', 'y'), { repo: 'a/b', ref: 'y' }, 'the branch box wins');
});

test('anything else says what is wrong', () => {
  assert.match(parseFork('').error, /owner\/name/);
  assert.match(parseFork('forge').error, /isn't a GitHub repository/);
  assert.match(parseFork('a/b/c').error, /isn't a GitHub repository/);
  assert.match(parseFork('a/b', 'x..y').error, /isn't a branch/);
  assert.match(parseFork('a/b', '-x').error, /isn't a branch/);
});

const message = {
  type: 'forks', available: true, pinned: '2.0.16', running: 'drowsyprof__forge__7a259519f49f', selected: 'drowsyprof',
  forks: [
    { key: 'drowsyprof', repo: 'drowsyprof/forge', ref: '7a259519f49f3a8890c259ea2a4f80fcbc67f994', label: "drowsyprof's Forge", about: 'The default', default: true, build: { id: 'drowsyprof__forge__7a259519f49f', commit: '7a259519f49f3a8890c259ea2a4f80fcbc67f994', builtAt: '2026-12-06T12:00:00Z' } },
    { key: 'main', repo: 'Card-Forge/forge', ref: '2e249914d01919ad60cd379fcfa5ebd266979f35', label: 'Main Forge', default: true },
    { key: 'ann/forge@master', repo: 'ann/forge', ref: 'master', build: { id: 'ann__forge__3325dfa1c3b8', commit: '3325dfa1c3b8db5e', version: '2.0.17-3325dfa1c3b8', builtAt: '2026-12-06T12:00:00Z' } },
    { key: 'Rensen3/forge@augment', repo: 'Rensen3/forge', ref: 'augment' },
  ],
};

test('the default comes first, in use when the server runs on it', () => {
  const rows = forkRows(message);
  assert.deepEqual(rows.map(r => r.label), ["drowsyprof's Forge", 'Main Forge', 'ann/forge', 'Rensen3/forge']);
  assert.ok(rows[0].inUse && rows[0].chosen && !rows[0].canUse && !rows[0].canBuild && !rows[0].canRemove);
});

test('a built fork can be used and updated; one not built can be built; only typed ones can be removed', () => {
  const [, main, built, typed] = forkRows(message);
  assert.ok(!main.built && !main.canUse && main.canBuild && !main.canRemove);
  assert.ok(built.built && built.canUse && built.canBuild && built.canRemove);
  assert.match(built.detail, /master · 3325dfa1c3 · built 2026-12-06/);
  assert.ok(typed.canRemove);
});

test('the build the server runs on is in use, and the default can then be used', () => {
  const rows = forkRows({ ...message, running: 'ann__forge__3325dfa1c3b8', selected: 'ann/forge@master' });
  assert.ok(rows[2].inUse && rows[2].chosen && !rows[2].canUse && !rows[2].canRemove);
  assert.ok(!rows[0].inUse && rows[0].canUse);
});

test('while a fork builds, its row shows the build and nothing else can start one', () => {
  const m = { ...message, build: { repo: 'Rensen3/forge', ref: 'augment', state: 'building', step: 3, steps: 9, label: 'Checking out' } };
  assert.ok(building(m));
  const rows = forkRows(m);
  assert.equal(rows[3].build.label, 'Checking out');
  assert.ok(!rows[3].canRemove);
  assert.equal(rows[2].build, null);
  assert.ok(rows.every(r => !r.canBuild));
  assert.equal(buildFraction(m.build), 2 / 9);
  assert.equal(buildFraction({ ...m.build, state: 'done' }), 1);
});

test('a server that cannot switch offers nothing', () => {
  const rows = forkRows({ ...message, available: false });
  assert.ok(rows.every(r => !r.canUse && !r.canBuild && !r.canRemove));
  assert.ok(forkRows({ ...message, restarting: true }).every(r => !r.canUse && !r.canBuild));
});

test("the fork that the server runs on is named by its branch and commit", () => {
  assert.equal(runningLine({ running: 'x', forks: [{ repo: 'someone/forge', ref: 'fix', build: { id: 'x', commit: '583714b8bfbd9cb0' } }] }), 'someone/forge fix · 583714b8bf');
  assert.equal(runningLine(message), "drowsyprof's Forge · 7a259519f4");
  assert.equal(runningLine({}), null);
});

test('a fork at a commit is named by it once, and has nothing to update when it is built', () => {
  const ref = '2e249914d01919ad60cd379fcfa5ebd266979f35';
  const row = build => forkRows({ ...message, forks: [{ key: 'main', repo: 'Card-Forge/forge', ref, default: true, ...(build && { build }) }] })[0];
  assert.equal(row().detail, '2e249914d0 · not built yet');
  assert.ok(row().canBuild);
  const built = row({ id: 'x', commit: ref, builtAt: '2026-12-23T12:00:00Z' });
  assert.equal(built.detail, '2e249914d0 · built 2026-12-23');
  assert.ok(built.canUse && !built.canBuild);
});
