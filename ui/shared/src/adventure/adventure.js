// What changes when the server runs inside Forge's Adventure (`welcome.adventure`). Adventure starts every
// game itself and takes its result back, so this app only plays the duels: no menus, no starting or
// leaving games.

/**
 * The page of Adventure's own server, which runs on the same computer as this page's (`loc` is
 * window.location). It keeps the same admin key, and playing Adventure takes an admin.
 */
export function adventureUrl(loc, port, adminKey) {
  return `${loc.protocol}//${loc.hostname}:${port}/${adminKey ? `#admin=${encodeURIComponent(adminKey)}` : ''}`;
}

/** True when the server runs inside Adventure. */
export function isAdventure(welcome) {
  return welcome?.adventure === true;
}

/** The screen to show for store.screen. Outside a duel Adventure has only the waiting screen. */
export function screenFor(welcome, screen) {
  if (!isAdventure(welcome) || screen === 'match') return screen;
  return 'adventure';
}

/** Whether the match menu offers to leave the game. Leaving a duel would leave Adventure waiting on it. */
export function canLeave(welcome) {
  return !isAdventure(welcome);
}

// ---------- Adventure's screen (welcome.adventureScreen) ----------
// Adventure's server streams Adventure's window at /adventure/screen and takes our mouse and keys back as
// adventureInput messages, in the DOM's terms (see Socket Forge's docs/protocol.md).

/** True when the server streams Adventure's screen for the client to show. */
export function showsScreen(welcome) {
  return isAdventure(welcome) && welcome.adventureScreen === true;
}

/**
 * Where a pointer is on a picture drawn with object-fit: contain, as fractions of the picture
 * (0 to 1 inside it). rect is the element's box; width and height are the picture's own size.
 */
export function pointOn(rect, width, height, clientX, clientY) {
  if (!width || !height || !rect.width || !rect.height) return { x: 0, y: 0 };
  const scale = Math.min(rect.width / width, rect.height / height);
  const left = rect.left + (rect.width - width * scale) / 2;
  const top = rect.top + (rect.height - height * scale) / 2;
  return { x: (clientX - left) / (width * scale), y: (clientY - top) / (height * scale) };
}

/** The modifier keys held during an event. */
export function modsOf(e) {
  return { shift: !!e.shiftKey, ctrl: !!e.ctrlKey, alt: !!e.altKey, meta: !!e.metaKey };
}

/** Adventure's input for a key event (forge.adventure.input); action is 'down' or 'up'. A held key's repeats are 'repeat'. */
export function keyInput(e, action) {
  return { kind: 'key', code: e.code, action: action === 'down' && e.repeat ? 'repeat' : action, mods: modsOf(e) };
}

/** The text a key press types, or '' for keys that type nothing and for shortcuts. */
export function typedText(e) {
  if (e.ctrlKey || e.metaKey || typeof e.key !== 'string') return '';
  return [...e.key].length === 1 ? e.key : '';
}

/**
 * Keys the page keeps for itself instead of sending to Adventure: the system's and the app's
 * shortcuts (Cmd+Q, Cmd+R, Ctrl+R and the like).
 */
export function keepsKey(e) {
  return e.metaKey || (e.ctrlKey && ['KeyR', 'KeyQ', 'KeyW'].includes(e.code)) || e.code === 'F11' || e.code === 'F12';
}
