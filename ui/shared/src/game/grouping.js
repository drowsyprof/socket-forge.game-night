// Which permanents share a tile on the battlefield.
//
// Identical permanents share one tile with a count, as Arena does. Clicking a tile acts on its
// first card, so cards only share a tile while a click on any of them would mean the same thing:
// a card the current prompt has already chosen, or can choose when its twins can't, gets a tile
// of its own. Without that, choosing two identical creatures is impossible: the second click
// lands on the first card again and undoes it.

/**
 * @param cards     permanents, in board order
 * @param options   hasAttachments(card): true if something is attached to it;
 *                  pickState(card): a string that differs between cards the prompt treats differently
 * @returns groups: [{ key, cards }]
 */
export function groupPermanents(cards, { hasAttachments = () => false, pickState = () => '' } = {}) {
  const groups = [];
  for (const c of cards) {
    const plain = !c.counters && !c.damage && !hasAttachments(c);
    const key = plain ? [c.name, c.power, c.toughness, c.tapped, c.sick, c.token, pickState(c)].join('|') : 'solo:' + c.id;
    const g = groups.find(x => x.key === key);
    if (g) g.cards.push(c); else groups.push({ key, cards: [c] });
  }
  return groups;
}

/** Lands share a strip by name and tapped state, and by how the prompt treats them. */
export function groupLands(cards, { pickState = () => '' } = {}) {
  const groups = [];
  for (const c of cards) {
    const key = [c.name, c.tapped, pickState(c)].join('|');
    const g = groups.find(x => x.key === key);
    if (g) g.cards.push(c); else groups.push({ key, cards: [c] });
  }
  return groups;
}

/** A string for pickState: whether the prompt has chosen this card, and whether it can. */
export function pickStateOf(card, targets, chosen) {
  const ref = 'card:' + card.id;
  return (chosen.has(ref) ? 'c' : '') + (targets.has(ref) ? 't' : '');
}

/**
 * The cards attached to each permanent, by the permanent's id, from every player's battlefield: an
 * Aura or Equipment shows beside what it is attached to, whoever controls it (your Earthbind on an
 * opponent's creature, their Pacifism on yours). Each list keeps the battlefields' order.
 */
export function attachmentsByHost(players) {
  const m = new Map();
  for (const p of players ?? []) {
    for (const c of p.zones?.Battlefield ?? []) {
      if (c.attachedTo == null) continue;
      if (!m.has(c.attachedTo)) m.set(c.attachedTo, []);
      m.get(c.attachedTo).push(c);
    }
  }
  return m;
}

/**
 * Whether a permanent shows in its controller's rows: everything not attached to another
 * permanent, and an attached card whose host is on no battlefield the page has (so it is never lost).
 */
export function shownInRows(card, players) {
  if (card.attachedTo == null) return true;
  return !(players ?? []).some(p => (p.zones?.Battlefield ?? []).some(c => c.id === card.attachedTo));
}
