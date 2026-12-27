import assert from 'node:assert/strict';
import { test } from 'node:test';
import { held, scrolling } from '../src/pads/pads.js';
import { CONTROLS, describe, layoutsFrom, padName, snapshot } from '../src/pads/layouts.js';
import { Setup, controllers, hearControllers, layoutOf, startSetup } from '../src/pads/setup.js';
import { offered, pressed } from '../src/pads/offer.js';

// A GameSir G7 Pro on a Mac: the triggers are axes 3 and 4 and rest at -1, and the D-pad is axis 9.
const REST = [0, 0, 0, -1, -1, 0, 0, 0, 0, 3.29];
const pad = ({ down = [], axes = {}, rest = REST, id = 'Pad (Vendor: 1 Product: 2)' } = {}) => ({ connected: true, mapping: '', index: 0, id,
  axes: rest.map((v, i) => axes[i] ?? v), buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: down.includes(i), value: 0 })) });

/** Does each of these on the controller, and lets go of it. */
function show(setup, moves, rest = REST) {
  let now = 0;
  const hold = state => { for (let i = 0; i < 20; i++) setup.hear(snapshot(pad({ rest, ...state })), now += 20); };
  hold({});
  for (const m of moves) { hold(m); hold({}); }
}

const b = i => ({ down: [i] });
// Its A is button 2, its B button 3, and it has no L3.
const MOVES = [b(1), b(2), b(0), b(3), { axes: { 9: -1 } }, { axes: { 9: 1 / 7 } }, { axes: { 9: 5 / 7 } }, { axes: { 9: -3 / 7 } }, b(4), b(5),
  { axes: { 3: 1 } }, { axes: { 4: 1 } }, b(8), b(9), b(1), { axes: { 0: 1 } }, { axes: { 1: 1 } }, { axes: { 5: 1 } }];

test('a controller is set up by pressing each control, and is then read by that', () => {
  const setup = new Setup(pad());
  show(setup, MOVES);
  assert.ok(setup.done);
  const { layout } = setup;
  assert.deepEqual(CONTROLS.map(c => c.id).filter(id => !layout[id]), ['ls'], 'A again skipped the one it lacks');
  const now = state => [...held(pad(state), layout)];
  assert.deepEqual(now({}), []);
  assert.deepEqual(now(b(1)), ['a']);
  assert.deepEqual(now(b(2)), ['b']);
  assert.deepEqual(now({ axes: { 3: 0.2 } }), ['lt'], 'a trigger past halfway');
  assert.deepEqual(now({ axes: { 9: 1 } }), ['up', 'left'], 'a diagonal');
  assert.deepEqual(now({ axes: { 0: -0.8 } }), ['left']);
  assert.equal(scrolling([pad({ axes: { 5: -0.8 } })], () => layout), -0.8);
});

test('B again goes back one', () => {
  const setup = new Setup(pad());
  show(setup, [b(1), b(2), b(7), b(2), b(0)]);
  assert.equal(setup.control.id, 'y');
  assert.deepEqual(setup.layout.x, { button: 0 });
});

test('a trigger that a browser puts in its middle until it is pulled', () => {
  const setup = new Setup(pad());
  setup.at = CONTROLS.findIndex(c => c.id === 'lt');
  const middle = REST.map((v, i) => (i === 3 ? 0 : v));
  let now = 0;
  const hold = (axes, rest) => { for (let i = 0; i < 20; i++) setup.hear(snapshot(pad({ axes, rest })), now += 20); };
  hold({}, middle);
  hold({ 3: 1 }, middle);
  hold({}, REST);
  assert.equal(setup.control.id, 'rt');
  assert.deepEqual(setup.layout.lt, { axis: 3, dir: 1, rest: -1 });
});

test('a controller nobody knows is guessed at, and its triggers at rest press nothing', () => {
  assert.deepEqual([...held(pad())], []);
  assert.deepEqual([...held(pad({ down: [0], axes: { 9: 3 / 7, 0: 0.9 } }))], ['a', 'down', 'left', 'right']);
});

test('it is offered once for each unknown controller, and its layout is kept', () => {
  hearControllers([{ ...pad(), mapping: 'standard' }], 0);
  assert.equal(controllers.offered, null);
  hearControllers([pad()], 0);
  assert.equal(controllers.offered.name, 'Pad');
  startSetup(controllers.offered);
  let now = 0;
  const hold = state => { for (let i = 0; i < 20; i++) hearControllers([pad(state)], now += 20); };
  hold({});
  for (const m of MOVES) { hold(m); hold({}); }
  assert.equal(controllers.setup, null);
  assert.equal(controllers.offered, null);
  assert.deepEqual(layoutOf(pad()).a, { button: 1 });
});

test('what a browser kept that is no layout is left out', () => {
  assert.deepEqual(layoutsFrom({ x: { a: { button: 2 }, b: { button: 'no' }, zz: { button: 1 } }, y: null, z: 3 }), { x: { a: { button: 2 } } });
  assert.equal(padName('GameSir-G7 Pro (Vendor: 3537 Product: 1022)'), 'GameSir-G7 Pro');
  assert.equal(describe({ hat: 9, value: -1 }), 'D-pad up');
});

test('a button offers the controller UI, A goes there, and after B it is not offered again', () => {
  let went = 0;
  const on = (button, screen = 'menu') => pressed(button, { screen, go: () => went++ });
  on('left');
  on('a', 'deckEdit');
  assert.equal(offered.value, false, 'not for a stick off its middle, nor over a deck being edited');
  on('x');
  assert.equal(offered.value, true);
  assert.equal(went, 0, 'the button that asked is no answer');
  on('a');
  assert.equal(went, 1);
  on('b');
  assert.equal(offered.value, false);
  on('a');
  assert.deepEqual([offered.value, went], [false, 1]);
});
