// Sideboarding between a match's games (the server's `sideboard` question, protocol.md): the
// player's cards, each with how many copies they have (`count`) and how many are in the main deck
// (`main`). The answer is how many of each go in the next game's main deck.

/** The counts to start from: the main deck as it was. */
export function startCounts(cards) {
  return (cards ?? []).map(c => c.main ?? 0);
}

/** Moves `delta` copies of card i into (positive) or out of (negative) the main deck, within what the player has. */
export function moveCard(counts, cards, i, delta) {
  const next = [...counts];
  next[i] = Math.max(0, Math.min(cards[i].count, next[i] + delta));
  return next;
}

/** How many cards are in the main deck and the sideboard. */
export function totals(counts, cards) {
  const main = counts.reduce((a, b) => a + b, 0);
  const all = (cards ?? []).reduce((a, c) => a + c.count, 0);
  return { main, side: all - main };
}

/** True when the counts differ from the main deck the player started with. */
export function changed(counts, cards) {
  return counts.some((n, i) => n !== (cards[i].main ?? 0));
}

/**
 * The rows of one side: 'main' lists the cards with copies in the main deck, 'side' those with
 * copies in the sideboard, each { i, card, n }, lands last and then by name.
 */
export function rows(counts, cards, side) {
  const out = [];
  cards.forEach((card, i) => {
    const n = side === 'main' ? counts[i] : card.count - counts[i];
    if (n > 0) out.push({ i, card, n });
  });
  const land = r => (r.card.group === 'land' ? 1 : 0);
  return out.sort((a, b) => land(a) - land(b) || a.card.name.localeCompare(b.card.name));
}
