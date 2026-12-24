import assert from 'node:assert/strict';
import { test } from 'node:test';
import { roleOf, roleName, sideWords, revealed } from '../src/modes/bang.js';

const bang = { you: 'outlaw', objective: 'Eliminate the Sheriff.', roles: [{ seat: 0, player: 10, role: 'sheriff' }, { seat: 2, player: 12, role: 'outlaw' }] };

test('a player shows the role this seat may see, and no other', () => {
  assert.equal(roleOf(bang, 10), 'sheriff');
  assert.equal(roleOf(bang, 11), null);
  assert.equal(roleOf(null, 10), null);
  assert.equal(roleName('renegade'), 'Renegade');
});

test('the end screen names the winning side and every role', () => {
  assert.equal(sideWords('outlaws'), 'The Outlaws win');
  assert.match(sideWords('draw'), /draw/);
  assert.deepEqual(revealed(bang, [{ id: 10, name: 'Ann' }, { id: 11, name: 'Bo' }, { id: 12, name: 'Claude' }]),
    [{ name: 'Ann', role: 'sheriff' }, { name: 'Claude', role: 'outlaw' }]);
});

