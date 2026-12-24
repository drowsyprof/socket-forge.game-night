// The focus: the one thing on screen that A presses. It works on the page as drawn, so every shared screen
// can be used with a controller without knowing about it.
//
// A screen can help with attributes in its template:
//   data-pad-home               where the focus starts
//   data-pad-row                its cards are one row: left and right go along it (ROWS has the shared ones)
//   data-pad-keys="left right"  an area that takes these directions itself, as arrow keys (the menu's card
//                               fan). The focus stays on the area's data-pad-home.
import { shallowRef } from 'vue';
import { alongRows, distance, nearest } from './nearest.js';

/** What a click acts on. */
const PRESSABLE = [
  'button:not(:disabled)', 'a[href]', 'input:not([type=hidden]):not(:disabled)', 'select:not(:disabled)', 'textarea:not(:disabled)', 'summary',
  '[tabindex]:not([tabindex="-1"])', '[role=button]', '[data-card]', '[data-pile]', '[data-avatar]',
].join(', ');
const ROWS = '.creatures, .others, .row.back, .piles, [data-pad-row]';
/** Where the focus goes when it has nowhere to be, the first of these there is. */
const WISHES = ['[data-pad-home]', '.valid', '.askframe [data-card]', '.askframe .optlist button', '.actionable', '.passbtn', 'button.primary', '.cm-hand [data-card]', '[data-card]', 'button:not(.mback)'];
/** How far a control can move when its screen redraws and still be the same one, in pixels. */
const REDRAWN = 120;
const ARROWS = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' };

/** The element in focus, or null. */
export const focused = shallowRef(null);
// Where it was and what it said, for when a screen redraws it or takes it away.
let last = { box: null, label: '', card: false };
let targets = 0;   // how many cards and players the prompt can pick

const boxOf = el => el.getBoundingClientRect();
export const labelOf = el => (el.getAttribute('aria-label') || el.innerText || '').trim().replace(/\s+/g, ' ');

/** Whether some of the element shows: one of nine points over it finds it. Cards in a hand cover each other in part. */
export function shows(el) {
  const r = boxOf(el);
  if (r.width < 4 || r.height < 4) return false;
  for (const fx of [0.5, 0.15, 0.85]) for (const fy of [0.5, 0.15, 0.85]) {
    const hit = document.elementFromPoint(r.left + r.width * fx, r.top + r.height * fy);
    if (hit && el.contains(hit)) return true;
  }
  return false;
}

/** The nearest ancestor that scrolls, or null. */
export function scroller(el) {
  for (let e = el?.parentElement; e; e = e.parentElement) {
    if (e.scrollHeight > e.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(e).overflowY)) return e;
  }
  return null;
}

/** Everything the focus can go to: what shows, and what is scrolled out of view beside the focus. */
function choices() {
  const all = [...document.querySelectorAll(PRESSABLE)].filter(el => !el.closest('[data-pad-skip]'));
  const pressable = new Set(all);
  // A card inside something that is pressed as a whole isn't a choice of its own.
  const outermost = all.filter(el => { for (let e = el.parentElement; e; e = e.parentElement) if (pressable.has(e)) return false; return true; });
  const scrolls = focused.value?.isConnected ? scroller(focused.value) : null;
  return outermost.filter(el => shows(el) || (scrolls && scrolls.contains(el) && boxOf(el).height > 4));
}

/** Puts the focus on an element, and scrolls it into view. */
export function focusOn(el) {
  const area = el?.closest('[data-pad-keys]');
  el = area?.querySelector('[data-pad-home]') ?? el;
  if (!el || el === focused.value) return;
  if (document.activeElement?.matches('input, textarea, select')) document.activeElement.blur();
  focused.value = el;
  el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  remember();
  // Screens that show more about what the mouse is over do the same for the focus.
  el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
  el.dispatchEvent(new MouseEvent('mouseenter'));
}

function remember() {
  const el = focused.value;
  last = { box: boxOf(el), label: labelOf(el), card: el.matches('[data-card]') };
}

/** Moves the focus one way. */
export function move(direction) {
  const from = focused.value;
  if (!from?.isConnected || !shows(from)) { settle(); return; }
  const area = from.closest('[data-pad-keys]');
  if (area?.dataset.padKeys.split(' ').includes(direction)) { window.dispatchEvent(new KeyboardEvent('keydown', { key: ARROWS[direction], bubbles: true })); return; }
  if (from.matches('input[type=range]') && (direction === 'left' || direction === 'right')) { slide(from, direction === 'right' ? 1 : -1); return; }
  const all = choices();
  const rows = [...Map.groupBy(all.filter(el => el.closest(ROWS)), el => el.closest(ROWS)).values()];
  const row = rows.findIndex(r => r.includes(from));
  const at = row < 0 ? null : alongRows(rows.map(r => r.map(boxOf)), [row, rows[row].indexOf(from)], direction);
  if (at) { focusOn(rows[at[0]][at[1]]); return; }
  const others = all.filter(el => el !== from);
  focusOn(others[nearest(boxOf(from), others.map(boxOf), direction)]);
}

function slide(input, steps) {
  if (steps > 0) input.stepUp(); else input.stepDown();
  changed(input);
}

function changed(input) {
  for (const type of ['input', 'change']) input.dispatchEvent(new Event(type, { bubbles: true }));
}

/** Presses what is in focus. A list goes to its next choice, and a text box takes the keyboard. */
export function press() {
  const el = focused.value;
  if (!el?.isConnected) { settle(); return; }
  if (el.matches('select')) { el.selectedIndex = (el.selectedIndex + 1) % el.options.length; changed(el); }
  else if (el.matches('textarea, input:not([type=checkbox], [type=radio], [type=range], [type=file], [type=color])')) el.focus();
  else el.click();
}

/**
 * Keeps the focus somewhere sensible while the screen changes. A prompt that starts asking for a target
 * takes it to one. When what was in focus is gone or covered, it goes to what says the same, or for a card
 * to the card nearest to where it was, or else to WISHES.
 */
export function settle() {
  const now = document.querySelectorAll('.valid').length;
  const asked = now > 0 && targets === 0;
  targets = now;
  const el = focused.value;
  if (el?.isConnected && shows(el) && !(asked && !el.closest('.valid'))) {
    // The card fan moves its middle card from one element to another.
    const home = el.closest('[data-pad-keys]')?.querySelector('[data-pad-home]');
    if (home && home !== el) focusOn(home); else remember();
    return;
  }
  const all = choices();
  const target = asked && all.find(e => e.matches('.valid'));
  if (target) { focusOn(target); return; }
  focused.value = null;
  focusOn(sameAsBefore(all) ?? wished(all));
}

/** Puts the focus on the first control a selector finds, or else where a new screen would have it: on something to do. */
export function refocus(selector) {
  const all = choices();
  targets = document.querySelectorAll('.valid').length;
  const el = all.find(e => selector && e.matches(selector)) ?? wished(all);
  focused.value = null;
  focusOn(el);
}

function sameAsBefore(all) {
  if (last.card) {
    const near = all.filter(el => el.matches('[data-card]')).map(el => ({ el, far: distance(boxOf(el), last.box) })).sort((a, b) => a.far - b.far)[0];
    return near && near.far < (last.box.right - last.box.left) * 1.5 ? near.el : null;
  }
  // Near where it was: another screen's button of the same name isn't the same.
  return last.label ? all.find(el => labelOf(el) === last.label && distance(boxOf(el), last.box) < REDRAWN) : null;
}

function wished(all) {
  for (const wish of WISHES) {
    const el = all.find(e => e.matches(wish));
    if (el) return el;
  }
  return all[0] ?? null;
}
