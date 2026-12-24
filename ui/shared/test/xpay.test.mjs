import test from 'node:test';
import assert from 'node:assert/strict';
/** The seat's actions, kept as the messages they send. */
const recordInto = sent => ({ clickCard: id => sent.push({ t: 'card', id }), ok: decision => sent.push({ t: 'ok', decision }), payWithMana: color => sent.push({ t: 'mana', color }) });
import { xQuestion, typedAnswer, manualButton, manualOrbs, xAmounts, stepX, xCost, payableX, followPool, xCounter } from '../src/game/xpay.js';

const readManual = m => m;

const options = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'Other...'].map((label, i) => ({ i, label }));
const xAsk = { id: 4, purpose: 'x', options, numbers: { min: 0, max: 99 }, byPlayer: true };

test('only an X question is one', () => {
  assert.equal(xQuestion(xAsk), xAsk);
  assert.equal(xQuestion({ id: 5, purpose: 'scry' }), null);
  assert.equal(xQuestion(undefined), null);
});

test('a typed amount is answered as a number within Forge\'s bounds', () => {
  assert.deepEqual(typedAnswer(xAsk, ' 14 '), { number: 14 });
  assert.equal(typedAnswer(xAsk, '100'), null, 'above the bounds');
  assert.equal(typedAnswer(xAsk, '2.5'), null);
  assert.equal(typedAnswer(xAsk, ''), null);
  // A question without bounds takes only the numbers it lists.
  const listed = { ...xAsk, numbers: undefined };
  assert.deepEqual(typedAnswer(listed, '3'), [3]);
  assert.equal(typedAnswer(listed, '14'), null);
});

test('counting: nothing picked yet, then Pay N with the picked mana', () => {
  const fresh = readManual({ card: { id: 9, name: 'Fireball' }, picked: {}, x: 0, missing: ['{R}'] });
  assert.equal(manualButton(fresh).enabled, false);
  const m = readManual({ card: { id: 9, name: 'Fireball' }, picked: { R: 1, B: 3, C: 2 }, x: 5, missing: [] });
  assert.deepEqual({ ...manualButton(m), title: undefined }, { label: 'Pay 5', enabled: true, title: undefined });
  assert.equal(manualButton(null), null);
});

test('a colour the picked mana can\'t pay is named on the button', () => {
  const b = manualButton(readManual({ card: { id: 9, name: 'Fireball' }, picked: { B: 3, C: 2 }, x: 5, missing: ['{R}'] }));
  assert.equal(b.label, 'Pay 5 · needs {R}');
  assert.equal(b.enabled, true, 'the player may still pay {R} in Forge\'s payment');
  assert.match(b.title, /can't pay \{R\}/);
});

test('picked mana is drawn as mana being paid with, split from the rest of the pool', () => {
  const m = { card: { id: 9, name: 'Fireball' }, picked: { B: 2, R: 5 }, x: 0 };
  assert.deepEqual(manualOrbs({ B: 3, R: 1 }, m), { mana: { B: 1, R: 0 }, paying: { B: 2, R: 1 } }, 'never more than the pool has');
  assert.deepEqual(manualOrbs({ B: 3 }, { card: { id: 9, name: 'X' }, picked: {} }), { mana: { B: 3 }, paying: null });
  assert.deepEqual(manualOrbs({ B: 3 }, null), { mana: { B: 3 }, paying: null });
});

test('the form lists 0 to 3, only those the seat can pay, and never Other', () => {
  const labels = a => xAmounts(a).map(o => o.label);
  assert.deepEqual(labels({ ...xAsk, affordable: 12 }), ['0', '1', '2', '3']);
  assert.deepEqual(labels({ ...xAsk, affordable: 1 }), ['0', '1']);
  assert.deepEqual(labels({ ...xAsk, affordable: 0 }), ['0']);
  assert.deepEqual(labels(xAsk), ['0', '1', '2', '3'], 'no affordable from the server');
});

test('the stepper moves X within Forge\'s bounds, and >> fills in the most worth paying', () => {
  assert.equal(stepX(xAsk, '', 'up'), '0', 'an empty box starts at the least');
  assert.equal(stepX(xAsk, '4', 'up'), '5');
  assert.equal(stepX(xAsk, '4', 'down'), '3');
  assert.equal(stepX(xAsk, '0', 'down'), '0');
  assert.equal(stepX(xAsk, '7', 'min'), '0');
  assert.equal(stepX({ ...xAsk, numbers: { min: 1, max: 99 } }, '7', 'min'), '1');
  assert.equal(stepX(xAsk, '2', 'max', 12), '12');
  assert.equal(stepX(xAsk, '2', 'max', null), '2', 'no max known: unchanged');
  assert.equal(stepX({ ...xAsk, numbers: { min: 0, max: 5 } }, '5', 'up'), '5');
});

test('the X a picked pool pays for, colours matched so that as many as possible are paid', () => {
  const cost = xCost('{X}{1}{R}{R/G}');
  assert.deepEqual(cost, { needs: [{ letters: ['R'], symbol: '{R}' }, { letters: ['R', 'G'], symbol: '{R/G}' }], generic: 1, xCount: 1 });
  // G must go to {R/G} so that R can pay {R}.
  assert.deepEqual(payableX(['R', 'G', 'B', 'B', 'B'], cost), { x: 2, missing: [] });
  assert.deepEqual(payableX(['B', 'B', 'B'], cost), { x: 2, missing: ['{R}', '{R/G}'] }, 'missing symbols are worked out as though paid');
  assert.equal(payableX(['C', 'C', 'C', 'C', 'C'], xCost('{X}{X}{R}')).x, 2, 'two points for each X');
  assert.equal(payableX(Array(20).fill('C'), xCost('{X}'), 0, 7).x, 7, "within Forge's bounds");
  assert.equal(xCost('{2}{R}'), null, 'no X');
});

test('mana floating when counting starts is not picked; mana added is, and picks shrink with the pool', () => {
  assert.deepEqual(followPool({ R: 1 }, {}, { R: 3, B: 1 }), { R: 2, B: 1 });
  assert.deepEqual(followPool({ R: 3, B: 1 }, { R: 2, B: 1 }, { R: 1 }), { R: 1 });
});

test('counting: the cast is cancelled, Pay casts it again, answers X and spends the picked mana', () => {
  const sent = [], answers = [];
  const x = xCounter({ ...recordInto(sent), answer: (id, v) => answers.push([id, v]) });
  const card = { id: 9, name: 'Fireball', cost: '{X}{R}' };
  const state = (mana, phase = 'MAIN1') => ({ me: 1, board: { turn: 3, phase, players: [{ id: 1, mana }] } });
  assert.equal(x.canCount({ ...xAsk, card }), true);
  assert.equal(x.canCount({ ...xAsk, card, byPlayer: false }), false, 'cast by an effect');
  assert.equal(x.canCount({ ...xAsk, card: { ...card, keywords: [{ name: 'Convoke' }] } }), false);
  x.start({ ...xAsk, card }, state({ C: 1 }));
  assert.deepEqual(answers.pop(), [4, []], 'no X: Forge cancels the cast');
  x.state(state({ C: 1, R: 4 }));
  assert.deepEqual(x.view(), { card: { id: 9, name: 'Fireball' }, picked: { R: 4 }, x: 3, missing: [] });
  x.pick('C', 1);
  assert.equal(x.view().x, 4);
  x.pay();
  assert.deepEqual(sent.pop(), { t: 'card', id: 9 });
  assert.equal(x.view(), null);
  assert.equal(x.ask({ ...xAsk, id: 7, card }), true);
  assert.deepEqual(answers.pop(), [7, { number: 4 }]);
  x.prompt({ input: 'InputPayMana', card: { id: 9 }, decision: 3 });
  assert.deepEqual(sent.splice(0), [{ t: 'mana', color: 'R' }, { t: 'mana', color: 'R' }, { t: 'mana', color: 'R' }, { t: 'mana', color: 'R' }, { t: 'mana', color: 'C' }]);
  // Counting stops when the step changes.
  x.start({ ...xAsk, card }, state({}));
  x.state(state({}, 'MAIN2'));
  assert.equal(x.view(), null);
});

test("a number picked for X is paid with Forge's Auto once the payment opens", () => {
  const sent = [];
  const x = xCounter({ ...recordInto(sent), answer: () => {} });
  x.answered({ purpose: 'x', card: { id: 9 } });
  x.prompt({ input: 'InputSelectTargets', card: { id: 9 } });
  x.prompt({ input: 'InputPayMana', card: { id: 9 }, okEnabled: true, decision: 5 });
  assert.deepEqual(sent, [{ t: 'ok', decision: 5 }]);
});
