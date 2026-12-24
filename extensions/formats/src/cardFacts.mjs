// What our deck rules read of a card's printings (rules.mjs): whether it was printed at common or
// uncommon in paper or on Magic Online, or at common in an MTG Arena set (not Alchemy's). Socket Forge
// gives each card's printings as Forge's editions have them (CardFacts: [set, rarity, online]); the
// card list's `f` and a deck's facts carry them. The UI's card search uses it too.

/** Forge's online sets that are Magic Online's; Forge's other online sets are MTG Arena's. Checked by hand against each set's name. */
export const MTGO_SETS = new Set(['ME1', 'ME2', 'ME3', 'ME4', 'VMA', 'TPR', 'PZ1', 'PZ2', 'TD0', 'TD1', 'PRM', 'MBP']);
/** 30th Anniversary Edition: not a traditional card back, so its downshifts don't count in either format. */
export const EXCLUDED_SETS = new Set(['30A']);

/** Where a printing comes from: 'paper', 'mtgo', 'arena', 'alchemy' or 'excluded'. */
export function source(set, online) {
  if (EXCLUDED_SETS.has(set)) return 'excluded';
  if (!online) return 'paper';
  if (MTGO_SETS.has(set)) return 'mtgo';
  // Alchemy's sets (YNEO, YDMU...) and Alchemy Horizons: Baldur's Gate hold digital-only cards.
  if (set.startsWith('Y') || set === 'HBG') return 'alchemy';
  return 'arena';
}

/**
 * Whether a printing at Forge's rarity "L" counts as common. Forge's edition files give that rarity to
 * basic lands and also to the nonbasic lands of a set's land slot (Secrets of Strixhaven's campus lands,
 * Foundations' gain lands), which Wizards prints at common.
 */
export const landSlotCommon = (rarity, basic) => rarity === 'L' && !basic;

/** A card's facts for our rules: Socket Forge's (CardFacts) with common, uncommon and arenaCommon worked out from its printings. */
export function ruleFacts(f) {
  if (!f) return {};
  const { printings, ...out } = f;
  if (!Array.isArray(printings)) return out;
  for (const [set, rarity, online] of printings) {
    const src = source(set, !!online);
    const paperOrMtgo = src === 'paper' || src === 'mtgo';
    if (rarity === 'C' || landSlotCommon(rarity, !!f.basic)) {
      if (paperOrMtgo) out.common = true;
      else if (src === 'arena') out.arenaCommon = true;
    }
    if (rarity === 'U' && paperOrMtgo) out.uncommon = true;
  }
  return out;
}
