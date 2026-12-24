// A booster draft for an LLM: what it sees of a `draftPack` message, and its pick. Pure.

/** A key for the pick the player has to make, or null while no pack waits for it. */
export function draftKey(draft) {
  return draft?.pack.length ? `draft:${draft.round}:${draft.pick}:${draft.pack.length}` : null;
}

/** A card in a pack, as the LLM reads it. */
export function draftCard(c) {
  const o = { name: c.name };
  for (const field of ['cost', 'type', 'pt', 'rarity', 'text']) if (c[field]) o[field] = c[field];
  return o;
}

/** The picks so far, one line for each card: [{ name, cost, type, count }]. */
export function picksSoFar(picked) {
  const by = new Map();
  for (const c of Object.values(picked ?? {}).flat()) {
    const e = by.get(c.name) ?? { name: c.name, ...(c.cost ? { cost: c.cost } : {}), ...(c.type ? { type: c.type } : {}), count: 0 };
    e.count += c.count ?? 1;
    by.set(c.name, e);
  }
  return [...by.values()];
}

/** The pick as the LLM reads it: the draft, the pack with each card's index, and the picks so far. */
export function draftView(d) {
  return {
    draft: d.product ?? 'Booster draft', round: d.round, rounds: d.rounds, pick: d.pick, passing: d.pass,
    ...(d.seconds != null ? { secondsLeft: d.seconds } : {}),
    ...(d.pack.length ? { pack: d.pack.map((c, i) => ({ i, ...draftCard(c) })) } : { waiting: true }),
    picks: picksSoFar(d.picked),
  };
}

/** The request for picking the pack's card `index`. */
export const pick = (d, index) => ({ type: 'pickCard', round: d.round, pick: d.pick, index });

/** The LLM's pick ({ action: 'pick', id }) as { request } or { error }. */
export function draftMove(d, { action, id } = {}) {
  if (action !== 'pick') return { error: 'In a draft the only action is "pick", with the id of a card in the pack (its "i").' };
  if (!d.pack.length) return { error: 'No pack has reached you yet.' };
  if (!Number.isInteger(id) || id < 0 || id >= d.pack.length) return { error: `Give the "i" of one of the pack's cards, from 0 to ${d.pack.length - 1}.` };
  return { request: pick(d, id) };
}
