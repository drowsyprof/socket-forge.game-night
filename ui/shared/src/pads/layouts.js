// Where a controller has each of its buttons and sticks, for one that the browser doesn't know: many
// third-party controllers on a Mac, or on Windows without their driver. The player shows us, by pressing
// each when asked (setup.js).
//
// A layout has for each control one of the controller's inputs:
//   { button: i }          a button, pressed or past halfway
//   { axis: i, dir, rest } an axis moved from where it rests, up (dir 1) or down (-1): a trigger or a stick
//   { hat: i, value }      a D-pad that is one axis: -1 is up, then clockwise in steps of 2/7. Let go, it is past 1

/** What the setup asks for, in order. */
export const CONTROLS = [
  { id: 'a', label: 'A', ask: 'Press A, the bottom one of the four buttons' },
  { id: 'b', label: 'B', ask: 'Press B, the right one of the four buttons' },
  { id: 'x', label: 'X', ask: 'Press X, the left one of the four buttons' },
  { id: 'y', label: 'Y', ask: 'Press Y, the top one of the four buttons' },
  { id: 'up', label: 'D-pad up', ask: 'Press up on the D-pad' },
  { id: 'down', label: 'D-pad down', ask: 'Press down on the D-pad' },
  { id: 'left', label: 'D-pad left', ask: 'Press left on the D-pad' },
  { id: 'right', label: 'D-pad right', ask: 'Press right on the D-pad' },
  { id: 'lb', label: 'LB', ask: 'Press the left shoulder button (LB, L1)' },
  { id: 'rb', label: 'RB', ask: 'Press the right shoulder button (RB, R1)' },
  { id: 'lt', label: 'LT', ask: 'Pull the left trigger (LT, L2)' },
  { id: 'rt', label: 'RT', ask: 'Pull the right trigger (RT, R2)' },
  { id: 'view', label: 'View', ask: 'Press View (Back, Select, Share)' },
  { id: 'menu', label: 'Menu', ask: 'Press Menu (Start, Options)' },
  { id: 'ls', label: 'L3', ask: 'Press the left stick in, like a button (L3)' },
  { id: 'lx', label: 'Left stick, left and right', ask: 'Push the left stick right, then let go', stick: true },
  { id: 'ly', label: 'Left stick, up and down', ask: 'Push the left stick down, then let go', stick: true },
  { id: 'ry', label: 'Right stick, up and down', ask: 'Push the right stick down, then let go', stick: true },
];
const BUTTONS = CONTROLS.filter(c => !c.stick).map(c => c.id);

/** How far an axis has to go to be the answer, and how near to its rest it is let go. */
const MOVED = 0.6, LET_GO = 0.3;

const STEP = 2 / 7;
const HAT = ['up', 'up and right', 'right', 'down and right', 'down', 'down and left', 'left', 'up and left'];
const hatAtRest = v => Math.abs(v) > 1.01;
const hatAt = v => ((Math.round((v + 1) / STEP) % 8) + 8) % 8;

/** A controller's state at one moment. */
export const snapshot = pad => ({ buttons: pad.buttons.map(b => b.pressed || b.value > 0.5), axes: [...pad.axes] });

/** The input that is used now and wasn't at `rest`, or null: a button, else a D-pad's axis, else the axis that moved furthest. */
export function detect(rest, now) {
  const button = now.buttons.findIndex((down, i) => down && !rest.buttons[i]);
  if (button >= 0) return { button };
  const hat = now.axes.findIndex((v, i) => hatAtRest(rest.axes[i]) && !hatAtRest(v));
  if (hat >= 0) return { hat, value: Math.round((hatAt(now.axes[hat]) * STEP - 1) * 1000) / 1000 };
  const far = now.axes.map((v, i) => (hatAtRest(rest.axes[i]) ? 0 : Math.abs(v - rest.axes[i])));
  const axis = far.indexOf(Math.max(...far));
  if (!(far[axis] > MOVED)) return null;
  return { axis, dir: Math.sign(now.axes[axis] - rest.axes[axis]), rest: Math.round(rest.axes[axis] * 100) / 100 };
}

/** Whether everything is back where it rests. */
export const released = (rest, now) => !now.buttons.some((down, i) => down && !rest.buttons[i])
  && now.axes.every((v, i) => (hatAtRest(rest.axes[i]) ? hatAtRest(v) : Math.abs(v - rest.axes[i]) < LET_GO));

/** Whether two inputs are the same one. */
export const sameInput = (a, b) => !!a && !!b && a.button === b.button && a.axis === b.axis && a.dir === b.dir && a.hat === b.hat && a.value === b.value;

/** How far an input is pressed, from 0 to 1. A stick's goes from -1. */
function amount(input, pad) {
  if (!input) return 0;
  if ('button' in input) { const b = pad.buttons[input.button]; return !b ? 0 : b.pressed ? 1 : b.value; }
  const v = pad.axes[input.axis ?? input.hat];
  if (v === undefined) return 0;
  if ('hat' in input) {
    const off = (hatAt(v) - hatAt(input.value) + 8) % 8;
    return !hatAtRest(v) && [0, 1, 7].includes(off) ? 1 : 0;   // or a diagonal beside it
  }
  // A trigger can rest at the end of its axis, and then goes twice as far as a stick.
  const way = input.dir > 0 ? 1 - input.rest : 1 + input.rest;
  return Math.max(-1, Math.min(1, (v - input.rest) * input.dir / (way || 1)));
}

/** What a controller says by its layout, as pads.js reads any other. */
export function readLayout(pad, layout, pressed) {
  return { down: new Set(BUTTONS.filter(id => amount(layout[id], pad) > pressed)), x: amount(layout.lx, pad), y: amount(layout.ly, pad), scroll: amount(layout.ry, pad) };
}

const rests = new Map();   // where the axes of each unknown controller were when it was first read

/**
 * What an unknown controller without a layout probably says. `down` is its buttons as if it had the
 * standard mapping, which is right for many. Its first axes that rest in the middle are the sticks, and one
 * that rests past 1 is the D-pad.
 */
export function guess(pad, down) {
  const key = `${pad.index} ${pad.id}`;
  if (rests.get(key)?.length !== pad.axes.length) rests.set(key, [...pad.axes]);
  const rest = rests.get(key);
  const [x, y, , scroll] = rest.flatMap((v, i) => (Math.abs(v) < LET_GO ? [pad.axes[i]] : []));
  const hat = pad.axes[rest.findIndex(hatAtRest)];
  if (hat !== undefined && !hatAtRest(hat)) for (const way of HAT[hatAt(hat)].split(' and ')) down.add(way);
  return { down, x: x ?? 0, y: y ?? 0, scroll: scroll ?? 0 };
}

/** An input in words. */
export function describe(input) {
  if (!input) return 'Not set';
  if ('button' in input) return `Button ${input.button + 1}`;
  if ('hat' in input) return `D-pad ${HAT[hatAt(input.value)]}`;
  return `Axis ${input.axis + 1}, ${input.dir > 0 ? 'up' : 'down'}`;
}

/** A controller's name, without the numbers that the browser adds. */
export const padName = id => String(id ?? '').replace(/\s*\((?:Vendor|STANDARD GAMEPAD)[^)]*\)\s*/gi, ' ').replace(/\s+/g, ' ').trim() || 'Controller';

/** The layouts in what a browser kept, by the controller's id. Anything that isn't one is left out. */
export function layoutsFrom(kept) {
  const input = v => (Number.isInteger(v?.button) ? { button: v.button }
    : Number.isInteger(v?.hat) && Number.isFinite(v.value) ? { hat: v.hat, value: v.value }
    : Number.isInteger(v?.axis) && Math.abs(v.dir) === 1 && Number.isFinite(v.rest) ? { axis: v.axis, dir: v.dir, rest: v.rest } : null);
  return Object.fromEntries(Object.entries(kept ?? {}).flatMap(([id, layout]) => {
    const inputs = CONTROLS.flatMap(c => { const i = input(layout?.[c.id]); return i ? [[c.id, i]] : []; });
    return inputs.length ? [[id, Object.fromEntries(inputs)]] : [];
  }));
}
