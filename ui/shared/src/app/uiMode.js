// Which of the UIs a device shows. Each is an app of its own, at a path of its own on the server, and all
// of them use this folder's state, connection and logic. The main one, at the server's address, sends
// a phone on to the mobile one, unless the player chose otherwise on that device.

/** The UIs, by the path each is served at. */
export const UIS = { main: '/', mobile: '/mobile/', controller: '/controller/' };
/** Where a device's own choice is kept. */
export const UI_KEY = 'gn-ui';
/** A phone's shorter side is under this many CSS pixels; a tablet's is not. */
export const PHONE_SIDE = 600;

/** The UI for a device: the one its player chose there, else the mobile one for a touch screen of a phone's size. */
export function chooseUi({ stored = null, coarse = false, shortSide = Infinity, desktopApp = false } = {}) {
  if (Object.hasOwn(UIS, stored ?? '')) return stored;
  return coarse && shortSide < PHONE_SIDE && !desktopApp ? 'mobile' : 'main';
}

/** The UI that a page's path is of. */
export const uiAt = path => Object.keys(UIS).find(ui => ui !== 'main' && path.startsWith(UIS[ui])) ?? 'main';

/** This page's address in another UI. What the address asks for, such as a lobby to join, stays in it. */
export function uiHref(href, ui) {
  const url = new URL(href);
  url.pathname = UIS[ui];
  return url.toString();
}

/** Reads the browser for `chooseUi`. */
export function deviceUi(win = globalThis) {
  let stored = null;
  try { stored = win.localStorage?.getItem(UI_KEY) ?? null; } catch { /* storage unavailable */ }
  const coarse = typeof win.matchMedia === 'function' && win.matchMedia('(pointer: coarse)').matches;
  const shortSide = win.screen ? Math.min(win.screen.width, win.screen.height) : Infinity;
  return chooseUi({ stored, coarse, shortSide, desktopApp: !!win.gameNight });
}

/** Opens another UI, and remembers it on this device. */
export function switchUi(ui, win = globalThis) {
  try { win.localStorage?.setItem(UI_KEY, ui); } catch { /* storage unavailable */ }
  win.location.href = uiHref(win.location.href, ui);
}
