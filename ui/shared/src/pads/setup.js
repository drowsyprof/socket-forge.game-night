// Setting up a controller that the browser doesn't know: the player presses each control when asked, and
// this browser remembers the layout. The controller UI reads controllers and draws this
// (PadSetup.vue, ControllersScreen.vue); the main UI only reads the layouts (offer.js).
import { reactive } from 'vue';
import { CONTROLS, detect, layoutsFrom, padName, released, sameInput, snapshot } from './layouts.js';

const KEY = 'gn-controllers';
/** How long everything has to be still to count as let go, in milliseconds. */
const STILL = 250;

function kept() {
  try { return layoutsFrom(JSON.parse(globalThis.localStorage?.getItem(KEY) ?? '{}')); } catch { return {}; }
}

/** The controllers here, as [{ index, id, name, known }]; the saved layouts by id; the one we offer to set up; and the setup going on. */
export const controllers = reactive({ here: [], layouts: kept(), offered: null, setup: null });

function save(id, layout) {
  if (layout) controllers.layouts[id] = layout; else delete controllers.layouts[id];
  try { localStorage.setItem(KEY, JSON.stringify(controllers.layouts)); } catch { /* this browser keeps nothing */ }
}

/** The player's own layout of a controller, or null. */
export const layoutOf = pad => controllers.layouts[pad.id] ?? null;
export const forget = id => save(id, null);

/**
 * One go at setting up a controller. `hear` is told its state again and again.
 *
 * It can be done with the controller alone: after A and B are set, A again skips a control that it doesn't
 * have, and B again goes back one.
 */
export class Setup {
  constructor({ index, id }) {
    this.index = index;
    this.id = id;
    this.name = padName(id);
    this.at = 0;
    this.layout = {};
    /** 'still' until everything is let go, then 'wait' for the control, then 'release' until it is let go. */
    this.phase = 'still';
    this.heard = null;
    this.rest = null;
    this.last = null;
    this.since = 0;
    this.done = false;
  }

  get control() { return CONTROLS[this.at]; }

  hear(state, now) {
    if (this.done) return;
    if (!this.last || state.buttons.some(Boolean) || state.axes.some((v, i) => Math.abs(v - this.last.axes[i]) > 0.05)) { this.last = state; this.since = now; }
    const still = now - this.since >= STILL;
    if (this.phase === 'still') {
      if (still) { this.rest = state; this.phase = 'wait'; }
    } else if (this.phase === 'wait') {
      const input = detect(this.rest, state);
      if (!input) return;
      this.heard = input;
      this.phase = 'release';
    } else if (released(this.rest, state)) this.take();
    else if (still && 'axis' in this.heard && Math.sign(state.axes[this.heard.axis] - this.rest.axes[this.heard.axis]) === -this.heard.dir) {
      // Until a trigger is first pulled, a browser can say that it is in its middle. Now we know where it rests.
      this.rest = state;
      this.heard = { ...this.heard, rest: Math.round(state.axes[this.heard.axis] * 100) / 100 };
      this.take();
    }
  }

  take() {
    const { heard, layout, control } = this;
    if (control.id !== 'a' && sameInput(heard, layout.a)) { this.skip(); return; }
    if (control.id !== 'b' && sameInput(heard, layout.b)) { this.back(); return; }
    layout[control.id] = heard;
    this.next();
  }

  next() {
    this.heard = null;
    if (this.at + 1 === CONTROLS.length) { this.done = true; return; }
    this.at++;
    if (this.phase !== 'still') this.phase = 'wait';
  }

  skip() { delete this.layout[this.control.id]; this.next(); }

  back() {
    this.heard = null;
    if (this.at) this.at--;
    delete this.layout[this.control.id];
    if (this.phase !== 'still') this.phase = 'wait';
  }
}

const declined = new Set();

/** Takes in the connected controllers, read again and again. Offers to set up one that nobody knows. */
export function hearControllers(pads, now) {
  const here = pads.map(p => ({ index: p.index, id: p.id, name: padName(p.id), known: p.mapping !== '' }));
  if (JSON.stringify(here) !== JSON.stringify(controllers.here)) controllers.here = here;
  const { setup } = controllers;
  if (setup) {
    const pad = pads.find(p => p.index === setup.index && p.id === setup.id);
    setup.lost = !pad;
    if (pad) setup.hear(snapshot(pad), now);
    finish();
    return;
  }
  controllers.offered = here.find(p => !p.known && !controllers.layouts[p.id] && !declined.has(p.id)) ?? null;
}

export function startSetup(pad) { controllers.offered = null; controllers.setup = new Setup(pad); }
/** Not now. It is offered again when the page is next opened. */
export function decline() { declined.add(controllers.offered?.id); controllers.offered = null; }
export function skipControl() { controllers.setup.skip(); finish(); }
export function stopSetup() { declined.add(controllers.setup?.id); controllers.setup = null; }

function finish() {
  const { setup } = controllers;
  if (!setup?.done) return;
  // Nothing was shown, so the guess is better.
  if (Object.keys(setup.layout).length) save(setup.id, { ...setup.layout }); else declined.add(setup.id);
  controllers.setup = null;
}
