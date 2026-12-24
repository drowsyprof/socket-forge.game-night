// A player's profile: the name they play under and their portrait, one of Forge's player avatars, which
// the server lists (welcome.portraits). It is kept with this browser's settings (settings.profile), and
// goes to the server as the page connects and whenever it changes.

/** The longest name, as the server allows. */
export const MAX_NAME = 40;

/** A name as the server takes it: no control characters, trimmed, at most MAX_NAME; '' for none. */
export function cleanName(raw) {
  return String(raw ?? '').replace(/[\u0000-\u001f\u007f-\u009f]/g, '').trim().slice(0, MAX_NAME).trim();
}

/** A profile from the settings, or anything like one: { name, portrait } (portrait -1 for none). */
export function profileOf(p) {
  const portrait = Number.isInteger(p?.portrait) && p.portrait >= 0 ? p.portrait : -1;
  return { name: cleanName(p?.name), portrait };
}
