// Game controllers, as presses. An Xbox controller, and most others, has the browser's "standard" mapping:
// its buttons are numbered by where they are, so 0 is the bottom one of the four whatever is printed on it.
// We name the buttons as an Xbox controller does.

/** The standard mapping's buttons, by number. */
export const BUTTONS = ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'view', 'menu', 'ls', 'rs', 'up', 'down', 'left', 'right'];
export const DIRECTIONS = ['up', 'down', 'left', 'right'];

/** The keyboard's stand-ins, for a television's remote and for trying this UI without a controller. */
export const KEYS = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', Enter: 'a', Escape: 'b', Backspace: 'b',
  ' ': 'x', y: 'y', z: 'lb', e: 'rb', '[': 'lt', ']': 'rt', f: 'ls', c: 'view', m: 'menu',
};

/** How far a stick or a trigger has to go to count as pressed. */
const PRESSED = 0.5;
/** A stick this near its middle is at rest. */
const AT_REST = 0.2;

/** The buttons held on a controller. The left stick counts as the D-pad. */
export function held(pad) {
  const down = new Set();
  if (!pad?.connected) return down;
  pad.buttons.forEach((b, i) => { if (BUTTONS[i] && (b.pressed || b.value > PRESSED)) down.add(BUTTONS[i]); });
  const [x = 0, y = 0] = pad.axes;
  if (x < -PRESSED) down.add('left');
  if (x > PRESSED) down.add('right');
  if (y < -PRESSED) down.add('up');
  if (y > PRESSED) down.add('down');
  return down;
}

/** How far the right stick is pushed up (-1) or down (1), the furthest of the controllers'. */
export function scrolling(pads) {
  const y = pads.reduce((far, pad) => { const v = pad.axes?.[3] ?? 0; return Math.abs(v) > Math.abs(far) ? v : far; }, 0);
  return Math.abs(y) < AT_REST ? 0 : y;
}

/** Turns what is held into presses: a button's once, a direction's again and again while it is held. */
export class Presses {
  /** `delay` is how long a direction is held before it repeats, `every` the time between repeats, in milliseconds. */
  constructor({ delay = 350, every = 110 } = {}) {
    this.delay = delay;
    this.every = every;
    this.next = new Map();   // each held button, and when it presses again
  }

  /** The presses since the last call. All the controllers count as one. */
  read(pads, now) {
    const down = new Set(pads.flatMap(pad => [...held(pad)]));
    for (const button of this.next.keys()) if (!down.has(button)) this.next.delete(button);
    const presses = [];
    for (const button of BUTTONS) {
      if (!down.has(button)) continue;
      const next = this.next.get(button);
      if (next !== undefined && now < next) continue;
      presses.push(button);
      const wait = next === undefined ? this.delay : this.every;
      this.next.set(button, DIRECTIONS.includes(button) ? now + wait : Infinity);
    }
    return presses;
  }
}
