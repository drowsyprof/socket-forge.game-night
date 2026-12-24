// Forge's variants on top of a game's format: Archenemy, Archenemy Rumble, Planechase, Vanguard,
// Momir Basic and MoJhoSto. The lobby ticks them as Forge's own lobby does, and adds the archenemy's
// seat and each seat's Vanguard avatar. The table shows what the server says each command zone card
// is (card.piece).

/** The variants, in the lobby's order, with their names. */
export const VARIANTS = [
  { id: 'archenemy', name: 'Archenemy', sub: 'One archenemy with a scheme deck and 40 life against everyone else' },
  { id: 'rumble', name: 'Archenemy Rumble', sub: 'Everyone is an archenemy, with a scheme deck and 40 life' },
  { id: 'planechase', name: 'Planechase', sub: 'Everyone brings a planar deck; roll the planar die to planeswalk' },
  { id: 'vanguard', name: 'Vanguard', sub: 'Each player has an avatar that changes life, hand size and more' },
  { id: 'momir', name: 'Momir Basic', sub: '60 basic lands and Momir Vig: discard a land to make a random creature' },
  { id: 'mojhosto', name: 'MoJhoSto', sub: 'Momir Basic with Jhoira and Stonehewer Giant too' },
];

/**
 * What ticking a variant unticks, as Forge's lobby does (GameLobby.applyVariant). The server refuses
 * the same pairs; this keeps the lobby from offering them.
 */
const UNTICKS = {
  archenemy: ['rumble'], rumble: ['archenemy'],
  vanguard: ['momir', 'mojhosto'], momir: ['vanguard', 'mojhosto'], mojhosto: ['vanguard', 'momir'],
};

/**
 * The variants a lobby's game (games.js) can have. An extension's mode has none, and neither has a
 * drafted deck's game. Two-Headed Giant takes only Momir Basic and MoJhoSto, which deal their own
 * decks and so aren't for commander formats. Archenemy seats its own teams.
 */
export function availableVariants(game, setup = {}) {
  if (game.added || game.drafted || (setup.kind ?? 'game') !== 'game') return [];
  return VARIANTS.filter(v => {
    const dealt = dealsDecks([v.id]);
    if (dealt && game.commander) return false;
    if (setup.twoHeadedGiant) return dealt;
    return !(game.teams && v.id === 'archenemy');
  });
}

/** The variants with one ticked or unticked, without those that Forge's lobby unticks with it. */
export function toggleVariant(variants, id) {
  const on = new Set(variants);
  if (on.has(id)) on.delete(id);
  else { on.add(id); for (const x of UNTICKS[id] ?? []) on.delete(x); }
  return VARIANTS.map(v => v.id).filter(v => on.has(v));
}

/** True when the variants deal every seat's deck (Momir Basic, MoJhoSto): no seat chooses one. */
export const dealsDecks = variants => (variants ?? []).some(v => v === 'momir' || v === 'mojhosto');

/** A seat's side in Archenemy: 'Archenemy' for the archenemy's seat, else 'Hero'. Null outside Archenemy. */
export function archenemySide(variants, archenemy, seat) {
  if (!(variants ?? []).includes('archenemy')) return null;
  return seat === (archenemy ?? 0) ? 'Archenemy' : 'Hero';
}

/** The avatars a seat may choose: every Forge avatar, without the ones Forge's AI can't play on an AI's seat. */
export function avatarChoices(vanguards = [], ai = false) {
  return vanguards.filter(v => !(ai && v.noAi)).map(v => v.name);
}

/**
 * The order command zone pieces sit in beside a portrait: the plane, schemes, the avatar, the die.
 * A format's rules cards (the Horde's) are not among them: rulesCards gives those to their own panel.
 */
const ORDER = ['plane', 'phenomenon', 'ongoingScheme', 'scheme', 'avatar', 'dungeon', 'emblem', 'planarDie'];

/**
 * A player's command zone cards other than commanders (Portrait shows those), in ORDER: planes,
 * schemes, the Vanguard avatar, dungeons, emblems and the planar die. Forge's other effects stay
 * in the command zone viewer.
 */
export function commandPieces(player) {
  const cards = (player?.zones?.Command ?? []).filter(c => ORDER.includes(c.piece));
  return cards.sort((a, b) => ORDER.indexOf(a.piece) - ORDER.indexOf(b.piece));
}

/** A player's rules cards in the command zone (a format's, such as the Horde's), in the order Forge sends them. */
export function rulesCards(player) {
  return (player?.zones?.Command ?? []).filter(c => c.piece === 'rules');
}

/** What a command zone piece is, for its tooltip. */
export function pieceLabel(card) {
  switch (card.piece) {
    case 'rules': return `${card.name}: the format's rules, which run this player's turns`;
    case 'plane': return `${card.name}: the plane you're on`;
    case 'phenomenon': return `${card.name}: a phenomenon`;
    case 'scheme': return `${card.name}: a scheme set in motion`;
    case 'ongoingScheme': return `${card.name}: an ongoing scheme`;
    case 'avatar': return `${card.name}: Vanguard avatar`;
    case 'planarDie': return 'The planar die: click to roll it. The first roll each turn is free, then each costs {1} more.';
    case 'dungeon': return `${card.name}: dungeon`;
    case 'emblem': return `${card.name}: emblem`;
    default: return card.name ?? '';
  }
}

/** The variant decks a player has left, for the portrait: [{ zone, label, n }]. */
export function variantDecks(player) {
  const out = [];
  if (player?.counts?.SchemeDeck) out.push({ zone: 'SchemeDeck', label: 'Schemes', n: player.counts.SchemeDeck });
  if (player?.counts?.PlanarDeck) out.push({ zone: 'PlanarDeck', label: 'Planes', n: player.counts.PlanarDeck });
  return out;
}
