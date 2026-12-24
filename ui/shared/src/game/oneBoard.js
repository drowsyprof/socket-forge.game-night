// For the UIs that show one other player's board at a time, the mobile and the controller one, as in a
// 1v1 game. Chips switch boards. The board follows the game until the player picks one by hand: it
// moves to an opponent when their turn starts and to whoever is attacking you.

/** The players whose boards the chips switch between: opponents in seat order, then teammates. */
export function boardOrder(others, teammateIds = new Set()) {
  const opps = others.filter(p => !teammateIds.has(p.id));
  const mates = others.filter(p => teammateIds.has(p.id));
  return [...opps, ...mates];
}

/** Whose board to show at the start: the first opponent still in the game. */
export function firstBoard(order) {
  return (order.find(p => !p.lost) ?? order[0])?.id ?? null;
}

/**
 * The board to show after a new state. `focus` is { id, pinned }: pinned once the player picks a
 * chip, until the next turn. Returns the new focus.
 */
export function followBoard(focus, order, prevGame, game, meId) {
  const ids = new Set(order.map(p => p.id));
  let f = focus && ids.has(focus.id) ? focus : { id: firstBoard(order), pinned: false };
  if (!game) return f;
  const newTurn = prevGame && prevGame.turn !== game.turn;
  if (newTurn) f = { ...f, pinned: false };
  if (f.pinned) return f;
  // Attacked: show the attacker's controller.
  const attackers = game.combat?.attackers ?? [];
  const atMe = attackers.find(a => a.defender === 'player:' + meId);
  const controllers = new Map(game.players.flatMap(p => (p.zones?.Battlefield ?? []).map(c => [c.id, p.id])));
  const attacker = atMe && controllers.get(atMe.card);
  if (attacker != null && ids.has(attacker)) return { id: attacker, pinned: false };
  // Another player's turn starting: show them.
  if (newTurn && game.activePlayer !== meId && ids.has(game.activePlayer)) return { id: game.activePlayer, pinned: false };
  return f;
}

/** A chip's state: the board shown, a target or defender the prompt can pick, whose turn it is. */
export function chipState(p, { focusId, targets = new Set(), activePlayer = null }) {
  return { shown: p.id === focusId, target: targets.has('player:' + p.id), turn: p.id === activePlayer, lost: !!p.lost };
}

/** A player's counters (poison, energy, experience…) for their chip: [{ name, n, poison }]. */
export function playerCounters(p) {
  return Object.entries(p?.counters ?? {}).filter(([, n]) => n > 0).map(([name, n]) => ({ name, n, poison: /poison/i.test(name) }));
}

/**
 * What a player's chip shows in place of life: { n, kind, tag, title }. The Horde has no life total
 * (damage mills it), so it shows the cards left in its library; Garruk's player shows his loyalty.
 */
export function badge(p) {
  if (p?.garruk) return { n: p.loyalty ?? 0, kind: 'garruk', tag: 'Garruk', title: "Garruk the Slayer's loyalty: bring it to 0 to win" };
  if (p?.horde) return { n: p.counts?.Library ?? 0, kind: 'horde', tag: 'Horde', title: 'The Horde has no life: damage mills its library' };
  return { n: p?.life ?? 0, kind: 'life', tag: null, title: 'Life' };
}

/**
 * The names of what a stack item targets, from its `targets` refs ("card:41", "player:2",
 * "stack:7"): "you" for your own player.
 */
export function stackTargets(item, { cards = new Map(), players = [], stack = [], meId = null } = {}) {
  return (item?.targets ?? []).map(ref => {
    const [kind, raw] = String(ref).split(':');
    const id = +raw;
    if (kind === 'player') return id === meId ? 'you' : players.find(p => p.id === id)?.name ?? 'a player';
    if (kind === 'stack') { const s = stack.find(x => x.id === id); return s?.source?.name ?? 'a spell'; }
    const c = cards.get(id);
    return c ? (c.hidden ? 'a face-down card' : c.name) : 'a card';
  });
}

/**
 * Land groups (grouping.js groupLands) in a steady order for tapping one after another: by name in
 * the order the names first appear, untapped before tapped. A tap on a pile of untapped lands then
 * leaves the rest of that pile where the finger is.
 */
export function steadyLands(groups) {
  const names = [];
  for (const g of groups) { const n = g.cards[0]?.name; if (!names.includes(n)) names.push(n); }
  return groups.map((g, i) => ({ g, i })).sort((a, b) =>
    names.indexOf(a.g.cards[0]?.name) - names.indexOf(b.g.cards[0]?.name)
    || (!!a.g.cards[0]?.tapped - !!b.g.cards[0]?.tapped) || a.i - b.i).map(x => x.g);
}

const PIECE_KIND = { plane: 'Plane', phenomenon: 'Phenomenon', scheme: 'Scheme', ongoingScheme: 'Ongoing', avatar: 'Avatar', dungeon: 'Dungeon', emblem: 'Emblem' };

/** A command zone piece's chip (variants.js commandPieces): what it is and its name; the planar die is its own button. */
export function pieceChip(card) {
  if (card?.piece === 'planarDie') return { kind: '🎲', name: 'Planar die' };
  return { kind: PIECE_KIND[card?.piece] ?? '', name: card?.name ?? '' };
}

/**
 * The combat lane's pairs grouped: attackers with the same name, power and toughness, going at the
 * same defender, with no blockers and nothing attached, share one pair with a count. Each pair is
 * { attacker, blockers, defender, ours } as the match screens build it; a group adds `count` and `ids`.
 */
export function laneGroups(pairs, attached = new Map()) {
  const out = [];
  for (const p of pairs) {
    const a = p.attacker;
    const plain = !p.blockers.length && !(attached.get(a.id)?.length);
    const key = plain ? [a.name, a.power, a.toughness, a.tapped, p.defender, p.ours].join('|') : null;
    const g = key && out.find(x => x.key === key);
    if (g) { g.count++; g.ids.push(a.id); } else out.push({ ...p, key, count: 1, ids: [a.id] });
  }
  return out;
}
