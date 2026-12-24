// Options → Card Images: Forge's Download Card Images, run by the server (the cardImages message,
// protocol.md "Card images"). The screen chooses every set, a format or some sets, shows how many
// printings have a picture, and downloads the missing ones into Forge's own image cache.

/** The screen's state before the server has answered. */
export function emptyImages() {
  return { formats: [], sets: [], scope: { kind: 'all' }, counts: null, run: null };
}

/**
 * Merges a cardImages message into the screen's state. A message with counts is the answer for
 * its scope; one with only a run is progress. Counts for another scope than the one chosen now
 * are stale and left out.
 */
export function mergeImages(state, m, chosen = state.scope) {
  const next = { ...state };
  if (m.formats) next.formats = m.formats;
  if (m.sets) next.sets = m.sets;
  if (m.counts && sameScope(m.scope, chosen)) { next.counts = m.counts; next.scope = m.scope; }
  if (m.run !== undefined) next.run = m.run ?? null;
  return next;
}

export function sameScope(a, b) {
  if (!a || !b || a.kind !== b.kind) return false;
  if (a.kind === 'format') return a.format === b.format;
  if (a.kind === 'sets') return (a.sets ?? []).join(',') === (b.sets ?? []).join(',');
  return true;
}

/** The scope to send for the screen's choices, or null when it isn't complete (no format or no set chosen). */
export function scopeOf({ kind, format, sets }) {
  if (kind === 'format') return format ? { kind, format } : null;
  if (kind === 'sets') return sets?.length ? { kind, sets: [...sets] } : null;
  return { kind: 'all' };
}

/** True while the server's run is finding or downloading images. */
export function running(run) {
  return !!run && (run.state === 'preparing' || run.state === 'downloading');
}

/** How far a run is, 0 to 1. */
export function fraction(run) {
  return run?.total ? Math.min(1, run.done / run.total) : 0;
}

/** Forge's edition types, as the set list groups them (CardEdition.Type). */
export const SET_KINDS = [
  ['EXPANSION', 'Expansions'], ['CORE', 'Core sets'], ['COMMANDER', 'Commander'], ['DRAFT', 'Draft innovation'],
  ['MULTIPLAYER', 'Multiplayer'], ['DUEL_DECK', 'Duel decks'], ['BOXED_SET', 'Boxed sets'], ['STARTER', 'Starter sets'],
  ['REPRINT', 'Reprints'], ['COLLECTOR_EDITION', "Collector's editions"], ['PROMO', 'Promos'], ['ONLINE', 'Digital'],
  ['FUNNY', 'Un-sets and funny'], ['OTHER', 'Other'], ['UNKNOWN', 'Unknown'],
];

/** The sets matching a search (name or code) and a kind ('' for any), in the server's order (newest first). */
export function filterSets(sets, { query = '', kind = '' } = {}) {
  const q = query.trim().toLowerCase();
  return sets.filter(s => (!kind || s.kind === kind)
    && (!q || s.name.toLowerCase().includes(q) || s.code.toLowerCase() === q));
}
