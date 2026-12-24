// Booster Blitz's piles. A player splits their packs into face-down piles of three, and Forge's AI does the
// same with the cards it likes best. Cards are told apart by their place in the player's packs.

/** Cards in a pile. */
export const PILE = 3;

/** How many piles each player makes: four from one pack, three from two (Beyond Booster Blitz). */
export const pileCount = packs => (packs === 1 ? 4 : 3);

/** A player's choice of cards, in order, as piles. */
export const asPiles = chosen => Array.from({ length: chosen.length / PILE }, (_, i) => chosen.slice(i * PILE, (i + 1) * PILE));

/** How much the AI wants a card. Lands go last: with unlimited mana they do nothing. */
export function score(card) {
  const type = card.type ?? '', creature = /\bCreature\b/.test(type);
  if (/\bLand\b/.test(type) && !creature) return -10;
  const rarity = { MythicRare: 8, Rare: 6, Uncommon: 4, Common: 2 }[card.rarity] ?? 1;
  // Mana is unlimited, so a card that costs more is only a bigger threat.
  const size = creature ? (card.pt ?? '').split('/').reduce((n, x) => n + Math.max(0, Number.parseInt(x, 10) || 0), 0) : 0;
  return rarity + Math.min(card.mv ?? 0, 8) * 0.5 + size * 0.5;
}

/** The AI's piles: its best cards dealt out there and back (first to fourth, then fourth to first), so the piles come out even. */
export function aiPiles(cards, count) {
  const best = cards.map((_, i) => i).sort((a, b) => score(cards[b]) - score(cards[a]) || a - b);
  const piles = Array.from({ length: count }, () => []);
  for (let n = 0; n < count * PILE; n++) {
    const row = Math.floor(n / count), column = n % count;
    piles[row % 2 ? count - 1 - column : column].push(best[n]);
  }
  return piles;
}
