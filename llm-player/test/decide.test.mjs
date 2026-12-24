import test from 'node:test';
import assert from 'node:assert/strict';
import { classify, decisionKey } from '@game-night/shared/decision.mjs';
import { fallback } from '../src/decide.mjs';

const prompt = (input, extra = {}) => ({ input, seq: 5, decision: 9, ok: 'OK', cancel: 'Cancel', okEnabled: true, cancelEnabled: false, ...extra });
const state = (actionable = [], promptSeq = 5) => ({ promptSeq, board: { selection: { actionable } } });
const seat = (fields = {}) => ({ prompt: null, state: null, asks: [], gameover: null, ...fields });

test('priority with nothing to play passes without the LLM', () => {
  const c = classify(seat({ prompt: prompt('InputPassPriority'), state: state([]) }));
  assert.deepEqual(c, { kind: 'auto', message: { type: 'act', action: 'ok', decision: 9 }, reason: 'no actions' });
});

test('priority with something to play wakes the LLM', () => {
  assert.deepEqual(classify(seat({ prompt: prompt('InputPassPriority'), state: state([12]) })), { kind: 'llm', key: 'prompt:9' });
});

test('a prompt waits until its board has arrived', () => {
  const c = classify(seat({ prompt: prompt('InputPassPriority'), state: state([], 4) }));
  assert.equal(c.kind, 'wait', 'the board is from the prompt before: its playable cards are out of date');
});

test('a prompt with no buttons is another seat\'s decision', () => {
  assert.equal(classify(seat({ prompt: prompt(null, { okEnabled: false }), state: state() })).kind, 'wait');
  assert.equal(classify(seat()).kind, 'wait');
});

test('mana is paid with Forge\'s automatic payment', () => {
  const c = classify(seat({ prompt: prompt('InputPayManaOfCostPayment', { ok: 'Auto' }), state: state([3, 4]) }));
  assert.deepEqual(c, { kind: 'auto', message: { type: 'act', action: 'ok', decision: 9 }, reason: 'auto-pay' });
});

test('attacking, blocking, targets and mulligans go to the LLM', () => {
  for (const input of ['InputAttack', 'InputBlock', 'InputSelectTargets', 'InputConfirmMulligan', 'InputConfirm']) {
    assert.equal(classify(seat({ prompt: prompt(input), state: state() })).kind, 'llm', input);
  }
});

test('a question with one forced option, or a reveal, is answered without the LLM', () => {
  const only = { id: 3, kind: 'choose', min: 1, max: 1, options: [{ i: 0, label: 'X' }] };
  assert.deepEqual(classify(seat({ asks: [only] })).message, { type: 'answer', id: 3, value: [0] });
  assert.deepEqual(classify(seat({ asks: [{ id: 4, kind: 'reveal', options: [{ i: 0 }] }] })).message, { type: 'answer', id: 4, value: [] });
});

test('an optional single choice, or several options, go to the LLM', () => {
  assert.equal(classify(seat({ asks: [{ id: 3, kind: 'choose', min: 0, max: 1, options: [{ i: 0 }] }] })).kind, 'llm');
  assert.equal(classify(seat({ asks: [{ id: 3, kind: 'choose', min: 1, max: 1, options: [{ i: 0 }, { i: 1 }] }] })).kind, 'llm');
});

test('a question outranks the prompt behind it', () => {
  const s = seat({ prompt: prompt('InputPassPriority'), state: state([]), asks: [{ id: 7, kind: 'confirm', options: [{ i: 0 }, { i: 1 }] }] });
  assert.deepEqual(classify(s), { kind: 'llm', key: 'ask:7' });
  assert.equal(decisionKey(s), 'ask:7');
});

test('the game being over stops everything', () => {
  assert.equal(classify(seat({ gameover: { winner: 'Ada' }, prompt: prompt('InputPassPriority'), state: state([]) })).kind, 'done');
});

test('the fallback is the smallest legal move', () => {
  assert.deepEqual(fallback(seat({ prompt: prompt('InputAttack') })), { type: 'act', action: 'ok', decision: 9 });
  assert.deepEqual(fallback(seat({ prompt: prompt('InputConfirm', { okEnabled: false, cancelEnabled: true }) })), { type: 'act', action: 'cancel', decision: 9 });
  assert.deepEqual(fallback(seat({ asks: [{ id: 1, kind: 'order', options: [{ i: 0 }, { i: 1 }] }] })), { type: 'answer', id: 1, value: 'default' }, 'Forge\'s own answer');
});

test('choosing who starts, answered only by clicking a player, is the seat\'s decision', () => {
  // Forge's coin toss: both buttons off, every player a target. Without this the table waited for good.
  const toss = prompt('InputSelectEntitiesFromList', { okEnabled: false, cancelEnabled: false });
  const tossed = { promptSeq: 5, me: 4, board: { selection: { targets: ['player:0', 'player:4', 'player:5'], actionable: [] } } };
  const s = seat({ prompt: toss, state: tossed });
  assert.deepEqual(classify(s), { kind: 'llm', key: 'prompt:9' });
  assert.equal(decisionKey(s), 'prompt:9');
  assert.deepEqual(fallback(s), { type: 'act', action: 'player', id: 4 }, 'with no answer, the seat starts itself');
  const notMe = seat({ prompt: toss, state: { ...tossed, board: { selection: { targets: ['card:12'] } } } });
  assert.deepEqual(fallback(notMe), { type: 'act', action: 'card', id: 12 }, 'otherwise the first target');
  assert.equal(classify(seat({ prompt: toss, state: { ...tossed, promptSeq: 4 } })).kind, 'wait', 'not before its board, whose targets say it is ours');
  assert.equal(decisionKey(seat({ prompt: toss, state: { promptSeq: 5, board: { selection: { targets: [] } } } })), null, 'no buttons and nothing to click: another seat decides');
});
