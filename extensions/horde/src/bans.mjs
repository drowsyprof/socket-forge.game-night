// The cards that a leader bans by typing them. The published lists are files (ban-lists/), which the server checks.

/** A list typed by a person: one card a line. Blank lines and lines that start with # are skipped. */
export const parseList = text => [...new Set(text.split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith('#')))];

/** The banned cards among these names, compared without case. */
export function banned(bans, names) {
  const have = new Set(names.map(n => n.toLowerCase()));
  return bans.filter(c => have.has(c.toLowerCase()));
}
