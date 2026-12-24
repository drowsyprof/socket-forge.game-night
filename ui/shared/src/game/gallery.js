// A question's cards as a gallery (AskDialog's "gallery" mode): for a choice among more cards than
// a fan can show, such as a search of the library. The cards are grouped by type, sorted by name,
// identical cards stacked with a count, and a filter narrows them by name, type or text.

/** More cards than this go in a gallery instead of a fan. */
export const FAN_MAX = 12;

/** The type groups, in the order the gallery shows them. A card goes in the first that fits. */
const GROUPS = ['Creature', 'Planeswalker', 'Battle', 'Instant', 'Sorcery', 'Artifact', 'Enchantment', 'Land'];

/** The group a card's type line puts it in, or "Other". */
export function groupOf(card) {
  const types = (card?.type ?? '').split(/\s[-—]\s/)[0];
  return GROUPS.find(g => new RegExp(`\\b${g}\\b`).test(types)) ?? 'Other';
}

/** Whether a card fits the filter's words, each found in its name, type or text. */
export function matches(card, filter) {
  const words = (filter ?? '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = [card?.name, card?.oracleName, card?.type, card?.text].filter(Boolean).join('\n').toLowerCase();
  return words.every(w => hay.includes(w));
}

/**
 * The gallery: `items` are { i, card } (an option's index and its card). Returns the groups that
 * have cards after the filter, each { label, stacks }, and a stack is { key, card, is }: the
 * option indexes of its copies. Cards stack when they look the same (name, type, text, power and
 * toughness, counters, face down); with `stack` false every card is a stack of one (putting cards
 * in order needs each copy).
 */
export function galleryGroups(items, { filter = '', stack = true } = {}) {
  const groups = new Map(GROUPS.concat('Other').map(g => [g, new Map()]));
  for (const { i, card } of items) {
    if (!card || !matches(card, filter)) continue;
    const key = stack ? sameKey(card) : `#${i}`;
    const g = groups.get(groupOf(card));
    const s = g.get(key);
    if (s) s.is.push(i); else g.set(key, { key, card, is: [i] });
  }
  const out = [];
  for (const [label, stacks] of groups) {
    if (!stacks.size) continue;
    out.push({ label, stacks: [...stacks.values()].sort((a, b) => (a.card.name ?? '').localeCompare(b.card.name ?? '')) });
  }
  return out;
}

function sameKey(c) {
  return JSON.stringify([c.name, c.type, c.text, c.power, c.toughness, c.counters ?? null, !!c.faceDown, !!c.hidden]);
}

/**
 * The picks after a click on a stack. With one card to choose, the stack's first copy is the pick
 * (or none, if it was already). Otherwise a click takes the stack's next copy while there is room
 * and a copy left, and else puts the last one taken back.
 */
export function pickFromStack(stack, picks, max, single) {
  const taken = stack.is.filter(i => picks.includes(i));
  if (single) return taken.length ? [] : [stack.is[0]];
  const free = stack.is.find(i => !picks.includes(i));
  if (free != null && picks.length < max) return [...picks, free];
  if (!taken.length) return picks;
  const last = taken[taken.length - 1];
  return picks.filter(i => i !== last);
}

/** One copy fewer taken from the stack: its last pick put back. */
export function unpickFromStack(stack, picks) {
  const taken = stack.is.filter(i => picks.includes(i));
  if (!taken.length) return picks;
  const last = taken[taken.length - 1];
  return picks.filter(i => i !== last);
}
