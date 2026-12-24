// What the controller's other buttons do: each presses a control that is on the screen, as a click would.
// So a button does nothing where its control isn't, and the bar at the bottom (PadBar.vue) can say what
// each would press now.
import { labelOf, shows } from './focus.js';

/** The control each button presses: the first of its selectors that shows and isn't disabled. */
const CONTROLS = {
  x: ['.askfoot .passbtn', '.passbtn', 'button.primary'],
  b: ['[data-pad="b"]', '.ctxbtn.second', '.mback'],
  rb: ['.skipturn'],
  ls: ['.fullctl'],
  lb: ['[data-pad="lb"]'],
  lt: ['[data-pad="lt"]'],
  rt: ['[data-pad="rt"]'],
  view: ['[data-pad="view"]'],
  menu: ['[data-pad="menu"]'],
};
/** The shared screens' buttons that B presses, by what they say, in this order. */
const BACK = ['×', 'close', 'cancel', 'keep playing', 'resume', 'done', 'back', 'stop passing', 'stop counting', 'view battlefield'];
/** What the bar says for a control whose own label doesn't say enough. */
const WORDS = { rb: 'End turn', ls: 'Full control', b: { '×': 'Close' } };

/** The control that a button presses now, or null. */
export function controlFor(button) {
  for (const selector of CONTROLS[button] ?? []) {
    const el = [...document.querySelectorAll(selector)].find(e => !e.disabled && shows(e));
    if (el) return el;
  }
  if (button !== 'b') return null;
  const byLabel = new Map([...document.querySelectorAll('button:enabled')].filter(shows).reverse().map(el => [labelOf(el).toLowerCase(), el]));
  return BACK.map(word => byLabel.get(word)).find(Boolean) ?? null;
}

/** The buttons that do something now, with what: [[button, words]]. */
export function hints() {
  return ['x', 'b', 'lb', 'rb', 'ls', 'lt', 'rt', 'view', 'menu'].flatMap(button => {
    const el = controlFor(button);
    if (!el) return [];
    const words = WORDS[button];
    const label = labelOf(el.querySelector('.lbl') ?? el);
    return [[button, typeof words === 'string' ? words : words?.[label] ?? label]];
  });
}
