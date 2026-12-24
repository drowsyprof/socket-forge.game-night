// BANG! Magic (extensions/bang): the role each player was dealt. The mode's extension deals and keeps
// the roles, and tells each player theirs in a note whose `data` has { role, objective, roles, side,
// won }: `roles` are the ones the player knows, each with its player's id on the board. The Sheriff's
// is among them, those of players who are out, and at the end everyone's, with the `side` that won.

/** What the notes say of BANG! Magic's roles, or null in another game. */
export const bangOf = notes => notes?.find(n => n.id === 'role' && ROLES[n.data?.role])?.data ?? null;

/** Each role's name and badge. */
export const ROLES = {
  sheriff: { name: 'Sheriff', badge: '★' },
  deputy: { name: 'Deputy', badge: '☆' },
  outlaw: { name: 'Outlaw', badge: '✕' },
  renegade: { name: 'Renegade', badge: '◆' },
};

/** The role of player `id` as this player may know it, or null. */
export function roleOf(bang, id) {
  return bang?.roles?.find(r => r.player === id)?.role ?? null;
}

/** A role's name, or '' for none. */
export function roleName(role) {
  return ROLES[role]?.name ?? '';
}

/** Who won, in words. */
export function sideWords(side) {
  switch (side) {
    case 'law': return 'The Sheriff and the Deputies win';
    case 'outlaws': return 'The Outlaws win';
    case 'renegade': return 'The Renegade wins';
    case 'draw': return 'A draw: the Sheriff and the Renegade fell together';
    case 'player': return 'A card won the game for one player';
    default: return '';
  }
}

/** Every player's role for the end screen: [{ name, role }], in the game's seat order. */
export function revealed(bang, players) {
  return (players ?? []).map(p => ({ name: p.name, role: roleOf(bang, p.id) })).filter(r => r.role);
}
