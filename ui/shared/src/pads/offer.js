// The main UI and a controller. It can't be played with one, so a press of a button offers the controller
// UI (ControllerOffer.vue).
import { ref } from 'vue';
import { store } from '../store.js';
import { switchUi } from '../app/uiMode.js';
import { DIRECTIONS, Presses } from './pads.js';
import { layoutOf } from './setup.js';

/** Whether it is offered now. */
export const offered = ref(false);
let declined = false;

/** Changing to another UI opens a page, which would lose a deck being built. And Adventure takes a controller itself. */
const NOT_ON = ['adventure', 'deckEdit', 'limitedBuild', 'questDeck', 'conquestDeck'];

/**
 * What a button does: the first one offers the controller UI, and then A goes there and B stays. After
 * that it isn't offered again until the page is next opened. A stick that is off its middle does nothing.
 */
export function pressed(button, { screen = store.screen, go = () => switchUi('controller') } = {}) {
  if (offered.value) {
    if (button === 'a') go();
    else if (button === 'b') stay();
  } else if (!declined && !DIRECTIONS.includes(button) && !NOT_ON.includes(screen)) offered.value = true;
}

export function stay() { offered.value = false; declined = true; }

/** A browser says nothing of a controller until one of its buttons is pressed. */
export function startOffer(win = window) {
  let timer = 0;
  const start = () => {
    if (timer) return;
    const presses = new Presses({ layoutOf });
    timer = setInterval(() => {
      const pads = [...win.navigator.getGamepads()].filter(p => p?.connected);
      for (const button of presses.read(pads, performance.now())) pressed(button);
      if (pads.length && !declined) return;
      clearInterval(timer);
      timer = 0;
    }, 16);
  };
  win.addEventListener('gamepadconnected', start);
}
