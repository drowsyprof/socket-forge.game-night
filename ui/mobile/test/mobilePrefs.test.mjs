import test from 'node:test';
import assert from 'node:assert/strict';
import { prefsFrom, stepSize, CARD_SIZES } from '../src/prefs.js';

test('card size steps between the sizes and falls back to the default', () => {
  assert.equal(prefsFrom(null).cardH, CARD_SIZES[1]);
  assert.equal(prefsFrom({ cardH: 999 }).cardH, CARD_SIZES[1]);
  assert.equal(prefsFrom({ cardH: CARD_SIZES[3] }).cardH, CARD_SIZES[3]);
  assert.equal(stepSize(CARD_SIZES[0], -1), CARD_SIZES[0]);
  assert.equal(stepSize(CARD_SIZES[0], 1), CARD_SIZES[1]);
  assert.equal(stepSize(CARD_SIZES[3], 1), CARD_SIZES[3]);
});
