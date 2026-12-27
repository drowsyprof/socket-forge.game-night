import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BUTTONS, Presses, held, scrolling } from '../src/pads/pads.js';

/** A controller with the standard mapping, with these buttons down. */
const pad = (down = [], axes = [0, 0, 0, 0]) => ({ connected: true, axes, buttons: BUTTONS.map(name => ({ pressed: down.includes(name), value: 0 })) });

test('buttons go by their place, and the left stick counts as the D-pad', () => {
  assert.deepEqual([...held(pad(['a', 'left']))], ['a', 'left']);
  assert.deepEqual([...held(pad([], [0.9, -0.8]))], ['right', 'up']);
  assert.deepEqual([...held(pad([], [0.2, 0.3]))], []);
  assert.deepEqual([...held({ ...pad(['a']), connected: false })], []);
});

test('a trigger counts from halfway', () => {
  const p = pad();
  p.buttons[BUTTONS.indexOf('lt')].value = 0.6;
  p.buttons[BUTTONS.indexOf('rt')].value = 0.3;
  assert.deepEqual([...held(p)], ['lt']);
});

test('a button presses once however long it is held, and again once it was let go', () => {
  const presses = new Presses();
  assert.deepEqual(presses.read([pad(['a'])], 0), ['a']);
  assert.deepEqual(presses.read([pad(['a'])], 5000), []);
  assert.deepEqual(presses.read([pad()], 5010), []);
  assert.deepEqual(presses.read([pad(['a'])], 5020), ['a']);
});

test('a direction repeats while it is held, after a pause', () => {
  const presses = new Presses({ delay: 300, every: 100 });
  const at = [0, 200, 299, 300, 350, 400].filter(now => presses.read([pad(['down'])], now).length);
  assert.deepEqual(at, [0, 300, 400]);
});

test('several controllers count as one', () => {
  const presses = new Presses();
  assert.deepEqual(presses.read([pad(['b']), pad(['b', 'x'])], 0), ['b', 'x']);
});

test('the right stick scrolls, but not when it is only off its middle', () => {
  assert.equal(scrolling([pad([], [0, 0, 0, 0.1])]), 0);
  assert.equal(scrolling([pad(), pad([], [0, 0, 0, -0.7])]), -0.7);
});
