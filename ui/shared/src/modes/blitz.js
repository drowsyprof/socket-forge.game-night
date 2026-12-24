// Booster Blitz's piles while a player makes them (BlitzPiles.vue): lists of the cards' places in the
// opened packs.

/** Empty piles for a match: one list of card indexes per pile. */
export function emptyPiles(count) {
  return Array.from({ length: count }, () => []);
}

/** The pile a card is in, or -1. */
export function pileOf(piles, i) {
  return piles.findIndex(p => p.includes(i));
}

/**
 * Puts a card in a pile, or takes it out. A card already in a pile comes out of it. Otherwise it
 * goes into `target` if that pile has room, else into the first pile with room; with no room
 * anywhere nothing changes. Returns new piles.
 */
export function toggleCard(piles, i, size = 3, target = -1) {
  const at = pileOf(piles, i);
  if (at >= 0) return piles.map((p, k) => k === at ? p.filter(x => x !== i) : p);
  let to = target >= 0 && piles[target]?.length < size ? target : piles.findIndex(p => p.length < size);
  if (to < 0) return piles;
  return piles.map((p, k) => k === to ? [...p, i] : p);
}

/**
 * Puts a card in pile `to`, dragged there: out of the pile it was in, if any. `to` -1 takes it out
 * of its pile. A full pile takes no more, and the piles stay as they were. Returns new piles.
 */
export function placeCard(piles, i, size = 3, to = -1) {
  const at = pileOf(piles, i);
  if (to === at) return piles;
  if (to >= 0 && !(piles[to]?.length < size)) return piles;
  return piles.map((p, k) => {
    if (k === at) return p.filter(x => x !== i);
    if (k === to) return [...p, i];
    return p;
  });
}

/** Every pile is full. */
export function pilesReady(piles, size = 3) {
  return piles.length > 0 && piles.every(p => p.length === size);
}

/**
 * Fills the piles' empty places with cards not yet in a pile, chosen at random, leaving lands for
 * last. cards: the pack, each with its place `i`. random: a function returning [0, 1).
 */
export function fillPiles(piles, cards, size = 3, random = Math.random) {
  const used = new Set(piles.flat());
  const free = cards.map(c => c.i).filter(i => !used.has(i));
  for (let k = free.length - 1; k > 0; k--) {
    const j = Math.floor(random() * (k + 1));
    [free[k], free[j]] = [free[j], free[k]];
  }
  const isLand = i => cards.find(c => c.i === i)?.type?.includes('Land');
  free.sort((a, b) => isLand(a) - isLand(b));
  const out = piles.map(p => [...p]);
  for (const p of out) while (p.length < size && free.length) p.push(free.shift());
  return out;
}

/** A pile's cards, from the pack. */
export function pileCards(cards, pile) {
  return (pile ?? []).map(i => cards.find(c => c.i === i)).filter(Boolean);
}
