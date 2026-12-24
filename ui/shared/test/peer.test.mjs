import test from 'node:test';
import assert from 'node:assert/strict';
import { invitation, readCode } from '../src/lobby/peer.js';

test('a typed code is a lobby\'s, a server\'s, or an invitation with both', () => {
  assert.deepEqual(readCode('K7QM-2XHD'), { lobby: 'K7QM-2XHD' });
  assert.deepEqual(readCode(' k7qm 2xhd 9trw 4bnc '), { server: 'k7qm 2xhd 9trw 4bnc' });
  assert.deepEqual(readCode(invitation('K7QM-2XHD-9TRW-4BNC', 'AXAM-4KNN')), { server: 'K7QM-2XHD-9TRW-4BNC', lobby: 'AXAM-4KNN' });
  assert.deepEqual(readCode('  '), {});
});
