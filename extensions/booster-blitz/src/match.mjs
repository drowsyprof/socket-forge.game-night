// A best of three between two seats, as plain data that the server can keep: `{ first, rounds }`. `first` is
// the seat that goes first next. Each round has its `first` and, once it is over, its `winner`: a seat, or
// -1 for a draw.

/** Games to win. */
export const WINS = 2;

export const wins = (match, seat) => match.rounds.filter(r => r.winner === seat).length;

/** The match after a game that `winner` won, or nobody (-1). The loser goes first next. After a draw, whoever went second does. */
export function ended(match, winner) {
  const rounds = [...match.rounds];
  const round = { ...rounds.pop(), winner };
  return { ...match, rounds: [...rounds, round], first: winner < 0 ? 1 - round.first : 1 - winner };
}

/** Whether the match is over: someone has won two games, or `most` have been played. */
export const over = (match, most) => wins(match, 0) >= WINS || wins(match, 1) >= WINS || match.rounds.length >= most;

/** How it stands, in words. */
export function standing(match, names, isOver) {
  const a = wins(match, 0), b = wins(match, 1);
  if (a === b) return isOver ? `A draw, ${a} to ${b}` : `${a} to ${b}`;
  return `${names[a > b ? 0 : 1]} ${isOver ? 'wins' : 'leads'} ${Math.max(a, b)} to ${Math.min(a, b)}`;
}
