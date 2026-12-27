// Runs the controller: reads its presses, and gives each to the focus (focus.js) or to the control it
// stands for (controls.js).
import { reactive, watch } from 'vue';
import { DIRECTIONS, KEYS, Presses, scrolling } from '../../shared/src/pads/pads.js';
import { controllers, hearControllers, layoutOf } from '../../shared/src/pads/setup.js';
import { focused, move, press, scroller, settle } from './focus.js';
import { controlFor, hints } from './controls.js';

/** How often the controllers are read, in milliseconds. A timer, because a page's frames can be held back. */
const READ_MS = 16;
/** How often the focus and the bar follow the screen. */
const FOLLOW_MS = 120;
/** The right stick's speed, in pixels a second. */
const SCROLL = 1600;

/** What the bar and the focus ring show: whether a controller was seen, its buttons' controls, and the focus's box. */
export const pad = reactive({ seen: false, hints: [], box: null });

const beforePress = [];
/** Registers something to do before each press. */
export function onPress(handler) { beforePress.push(handler); return () => beforePress.splice(beforePress.indexOf(handler), 1); }

function act(button) {
  for (const handler of beforePress) handler(button);
  if (DIRECTIONS.includes(button)) move(button);
  else if (button === 'a') press();
  // As a right-click: a card, large.
  else if (button === 'y') focused.value?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
  else controlFor(button)?.click();
  // The screen redraws first.
  setTimeout(follow, 30);
}

function follow() {
  settle();
  const now = hints();
  if (JSON.stringify(now) !== JSON.stringify(pad.hints)) pad.hints = now;
  place();
}

/** Keeps the ring over what is in focus, which can move or grow. */
function place() {
  const r = focused.value?.isConnected ? focused.value.getBoundingClientRect() : null;
  const box = r && { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` };
  if (JSON.stringify(box) !== JSON.stringify(pad.box)) pad.box = box;
}

/** Whether the keyboard is typing in a box. Then only Escape is the controller's: it leaves the box. */
function typing(e) {
  const box = document.activeElement;
  if (!box?.matches('textarea, input:not([type=checkbox], [type=radio], [type=range])')) return false;
  if (e.key === 'Escape') { box.blur(); e.preventDefault(); e.stopImmediatePropagation(); }
  return true;
}

function onKey(e) {
  // Only the player's own keys: focus.js sends arrows to areas that take them.
  if (!e.isTrusted || e.ctrlKey || e.metaKey || e.altKey || typing(e)) return;
  const button = KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key];
  if (!button) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  if (!e.repeat || DIRECTIONS.includes(button)) act(button);
}

export function startController() {
  const presses = new Presses({ layoutOf });
  let before = performance.now();
  setInterval(() => {
    const now = performance.now(), passed = (now - before) / 1000;
    before = now;
    const pads = [...navigator.getGamepads()].filter(p => p?.connected);
    if (pads.length) pad.seen = true;
    // While a controller is being set up, its buttons only answer that.
    const settingUp = !!controllers.setup;
    hearControllers(pads, now);
    for (const button of presses.read(pads, now)) if (!settingUp) act(button);
    const y = settingUp ? 0 : scrolling(pads, layoutOf);
    if (y) scroller(focused.value)?.scrollBy(0, y * SCROLL * passed);
  }, READ_MS);
  setInterval(follow, FOLLOW_MS);
  window.addEventListener('keydown', onKey, true);
  watch(focused, place);
}
