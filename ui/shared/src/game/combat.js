// Who is attacking and who is blocking, from the state's `combat`.
//
// Attackers leave their board for the combat lane. A blocker leaves its board too and sits in the
// lane with the attacker it blocks, on its own side of it, as Arena draws blocks: each blocker a
// tile of its own, so nothing needs an arrow.

/**
 * @param combat the state's `combat` ({ attackers: [{ card, defender, blockers }] }), or null
 * @returns { attackers: Set of attacking card ids, blockers: Map of blocking card id → ids of the attackers it blocks }
 */
export function combatRoles(combat) {
  const attackers = new Set();
  const blockers = new Map();
  for (const a of combat?.attackers ?? []) {
    attackers.add(a.card);
    for (const b of a.blockers ?? []) {
      if (!blockers.has(b)) blockers.set(b, []);
      blockers.get(b).push(a.card);
    }
  }
  return { attackers, blockers };
}

/**
 * Declaring blockers, as Arena does it: pick one of your creatures, then the attacker it blocks.
 * Forge's own input (InputBlock) works the other way round: a click on an attacker makes it the
 * one blockers are being chosen for, and a click on a creature then blocks it, or takes it off if
 * it already blocks that attacker. So each block is sent as the attacker's click, then the
 * creature's; Forge still decides whether the block is allowed.
 *
 * @param s { attackers: attacking ids in lane order, blockers: Map blocker id → attacker ids,
 *            own(id): true for a creature of this seat's, picking: the creature picked, or null,
 *            attacker: the attacker clicked first (Forge's order), or null }
 * @param id the card clicked
 * @returns { send: card ids to click in Forge, in order; picking; attacker }
 */
export function blockClick(s, id) {
  const { attackers, blockers, own, picking = null, attacker = null } = s;
  if (attackers.includes(id)) {
    if (picking != null) return { send: [id, picking], picking: null, attacker: null };
    return { send: [id], picking: null, attacker: id };
  }
  if (!own(id)) return { send: [id], picking, attacker };
  const blocks = blockers.get(id);
  if (blocks?.length) return { send: [blocks[0], id], picking: null, attacker };   // take it off
  if (picking === id) return { send: [], picking: null, attacker };
  const to = attacker ?? (attackers.length === 1 ? attackers[0] : null);
  if (to != null) return { send: [to, id], picking: null, attacker };
  return { send: [], picking: id, attacker: null };
}

// How the combat lane fits its attackers. Each attacker sits in a red pair box (8px padding a
// side) as a tapped tile, which is ch wide, .82 ch tall and turned 12°: about 1.15 ch across. Its
// blockers sit in a row beside it at BLOCKER_SCALE of the size, 6px apart, so a box is as wide as
// the wider of the two. Past what fits at full size, tiles shrink down to a floor, and past that
// the boxes overlap.
const PAIR_PAD = 16;
const TILE_SPAN = 1.15;
export const BLOCKER_SCALE = 0.62;
const BLOCKER_GAP = 6;

/**
 * @param width the lane's usable width in px
 * @param pairs how many attackers, or each attacker's number of blockers in lane order
 * @param ch the board's card height
 * @returns { ch: card height for the lane's tiles, gap: px between pair boxes, negative to overlap }
 */
export function laneFit(width, pairs, ch) {
  const counts = Array.isArray(pairs) ? pairs : Array(pairs).fill(0);
  const n = counts.length;
  const gap = n <= 4 ? 26 : n <= 8 ? 14 : 6;
  const spans = counts.map(b => Math.max(TILE_SPAN, b * BLOCKER_SCALE));
  const between = counts.reduce((t, b) => t + Math.max(0, b - 1) * BLOCKER_GAP, 0);
  const span = spans.reduce((t, x) => t + x, 0);
  if (!(width > 0) || (n <= 1 && span <= TILE_SPAN)) return { ch, gap };
  const fits = (width - gap * (n - 1) - n * PAIR_PAD - between) / span;
  if (fits >= ch) return { ch, gap };
  const floor = Math.min(ch, Math.max(40, ch * 0.55));
  if (fits >= floor || n <= 1) return { ch: Math.max(Math.floor(fits), n <= 1 ? Math.floor(Math.min(fits, ch)) : 0), gap };
  const boxes = floor * span + n * PAIR_PAD + between;
  return { ch: floor, gap: Math.floor((width - boxes) / (n - 1)) };
}
