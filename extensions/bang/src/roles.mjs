// BANG! Magic's roles (https://www.reddit.com/r/magicTCG/comments/1w81fm/bang_magic/): a public Sheriff,
// secret Deputies and Outlaws, and one Renegade. Who has which, who may see it, and which side has won.
// A game's roles are a list by seat. Nothing here knows Socket Forge.

export const ROLES = {
  sheriff: { name: 'Sheriff', objective: 'Survive until every Outlaw and the Renegade is eliminated.' },
  deputy: { name: 'Deputy', objective: 'Keep the Sheriff alive until every Outlaw and the Renegade is eliminated. You win with the Sheriff even if you are eliminated.' },
  outlaw: { name: 'Outlaw', objective: 'Eliminate the Sheriff. The Outlaws win together, even those already eliminated, unless the Renegade is the only other player left.' },
  renegade: { name: 'Renegade', objective: 'Be the last player alive: the Sheriff must fall last, after everyone else.' },
};

/** What to say when a side has won. */
export const WON = {
  law: 'The Sheriff and the Deputies win',
  outlaws: 'The Outlaws win',
  renegade: 'The Renegade wins',
  draw: 'A draw: the Sheriff and the Renegade fell together',
  player: 'A card won the game for one player',
};

export const MIN_PLAYERS = 5, MAX_PLAYERS = 6;

/** The roles for this many players: one Sheriff, one Renegade, `deputies` Deputies, and at least two Outlaws. */
export function roles(players, deputies) {
  const outlaws = players - 2 - deputies;
  if (players < MIN_PLAYERS || players > MAX_PLAYERS) throw new RangeError(`BANG! Magic is for ${MIN_PLAYERS} or ${MAX_PLAYERS} players.`);
  if (deputies < 1 || outlaws < 2) throw new RangeError('BANG! Magic needs at least one Deputy and two Outlaws.');
  return ['sheriff', ...Array(deputies).fill('deputy'), ...Array(outlaws).fill('outlaw'), 'renegade'];
}

/** The roles shuffled, one for each seat. */
export function deal(players, deputies, random = Math.random) {
  const r = roles(players, deputies);
  for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; }
  return r;
}

const seatsOf = (dealt, ...wanted) => dealt.flatMap((r, i) => (wanted.includes(r) ? [i] : []));

/**
 * Which side has won when the seats alive went from `before` to `now`, or null while the game goes on.
 *
 * The Sheriff and the Deputies win when every Outlaw and the Renegade is out. The Renegade wins when only
 * it is left. When the Sheriff and the Renegade are the last two and fall together it is a draw
 * (CR 104.4a). Otherwise the Outlaws win when the Sheriff falls.
 */
export function outcome(dealt, before, now) {
  const sheriff = dealt.indexOf('sheriff'), renegade = dealt.indexOf('renegade');
  if (now.has(sheriff)) {
    if ([...now].some(i => dealt[i] === 'outlaw' || dealt[i] === 'renegade')) return null;
    return { side: 'law', winners: seatsOf(dealt, 'sheriff', 'deputy') };
  }
  if (now.size === 1 && now.has(renegade)) return { side: 'renegade', winners: [renegade] };
  if (now.size === 0 && before.size === 2 && before.has(sheriff) && before.has(renegade)) return { side: 'draw', winners: [] };
  return { side: 'outlaws', winners: seatsOf(dealt, 'outlaw') };
}

/** The roles a seat may know, as [{ seat, role }]: its own, the Sheriff's and those of players who are out. All of them once the game is over. */
export function known(dealt, viewer, alive, over = false) {
  return dealt.flatMap((role, seat) => (over || seat === viewer || role === 'sheriff' || !alive.has(seat) ? [{ seat, role }] : []));
}
