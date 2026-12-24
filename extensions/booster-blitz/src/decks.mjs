// Decks made of opened cards.

const BASICS = ['Plains', 'Island', 'Swamp', 'Mountain', 'Forest'];
/** Basic lands of each kind in a Pack Wars deck. */
const PACK_WARS_BASICS = 3;

/** Opened cards as a deck's lines: each printing once, with its count. */
export function lines(cards) {
  const by = new Map();
  for (const { name, set, art } of cards) {
    const key = `${name}|${set}|${art ?? 0}`, line = by.get(key);
    if (line) line.count++; else by.set(key, { name, set, ...(art ? { art } : {}), count: 1 });
  }
  return [...by.values()];
}

/** A pack with three of each basic land, from the same set where it has them. */
export const packWarsDeck = (name, cards, set) => ({ name, sections: { Main: [...lines(cards), ...BASICS.map(b => ({ name: b, set, count: PACK_WARS_BASICS }))] } });
