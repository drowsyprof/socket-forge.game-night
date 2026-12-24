// The lobby's chat: short lines from everyone in it, before, during and after its games. The server
// stamps each line with who said it, and sends the lines so far again after a reconnect.

/** The most lines the page keeps. */
export const CHAT_KEEP = 200;
/** The longest line the server takes, in characters. */
export const CHAT_MAX = 300;

/** The lines with `more` added, once each by id, oldest first, the latest CHAT_KEEP. */
export function mergeChat(lines, more) {
  const byId = new Map(lines.map(l => [l.id, l]));
  for (const m of more ?? []) if (m && m.id != null && !byId.has(m.id)) byId.set(m.id, { id: m.id, from: m.from, text: m.text, at: m.at });
  return [...byId.values()].sort((a, b) => a.id - b.id).slice(-CHAT_KEEP);
}

/** What a typed line sends: trimmed, one line, at most CHAT_MAX characters; null for nothing. */
export function chatText(v) {
  if (typeof v !== 'string') return null;
  const t = v.replace(/\s+/g, ' ').trim();
  return t ? t.slice(0, CHAT_MAX) : null;
}

/** How many lines came after `seenId` from anyone but the player with this id. */
export function unread(lines, seenId, player) {
  return lines.filter(l => l.id > (seenId ?? 0) && l.from?.id !== player).length;
}

/** A line's time as the chat shows it: hours and minutes. */
export function chatTime(at, locale) {
  if (!at) return '';
  return new Date(at).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
}
