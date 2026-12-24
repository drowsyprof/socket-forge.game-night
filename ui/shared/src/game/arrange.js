// Putting every option of a question in order (cards going on top of a library after scry or
// surveil, a library to rearrange, triggers to stack): a row the player drags into order, left
// first. The answer is the options' indexes in that order, as for any order question.

/**
 * True for an order question that orders all of its options, rather than picking some of them, and
 * has no more than `most` (past that a row's cards are too small to read; the gallery takes them).
 */
export function isFullOrder(ask, most = Infinity) {
  const n = ask?.options?.length ?? 0;
  return ask?.kind === 'order' && n > 1 && n <= most && ask.min === n && ask.max === n;
}

/** The order the row starts in: the order Forge listed the options. */
export function startOrder(ask) {
  return (ask?.options ?? []).map(o => o.i);
}

/** The list with the item at `from` moved to `to` (an index in the list as it ends up). */
export function moveItem(list, from, to) {
  const out = list.slice();
  if (from < 0 || from >= out.length) return out;
  const [item] = out.splice(from, 1);
  out.splice(Math.max(0, Math.min(out.length, to)), 0, item);
  return out;
}

/** One step left (dir -1) or right (dir 1); the ends stay put. */
export function nudge(list, from, dir) {
  const to = from + dir;
  return to < 0 || to >= list.length ? list.slice() : moveItem(list, from, to);
}

/**
 * Where a dragged item lands: the number of the other items whose centre is left of the pointer.
 * `centres` are the x centres of the other items, in their order.
 */
export function dropIndex(centres, x) {
  return centres.filter(c => c < x).length;
}

/** The badge over the card at position k (from 0): its place in the order, and "Top" for the top card. */
export function placeLabel(k, libraryTop) {
  return libraryTop && k === 0 ? '1 · Top' : String(k + 1);
}
