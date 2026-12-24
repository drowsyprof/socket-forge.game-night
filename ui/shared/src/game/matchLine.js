// A match's score, as the end of a game and the lobby say it.

/**
 * The end screen's line for a match of several games (gameover.match: games, played, won, over):
 * "Game 2 of a best of 3 · you've won 1, lost 1", or the match's result once it's over. Draws
 * count as played but neither won nor lost. Null for a single game.
 */
export function matchLine(match) {
  if (!match || !(match.games > 1)) return null;
  const lost = match.lost ?? Math.max(0, match.played - match.won - (match.draws ?? 0));
  if (match.over) return match.won > lost ? `You won the match ${match.won}–${lost}` : match.won < lost ? `You lost the match ${match.won}–${lost}` : `The match is drawn ${match.won}–${lost}`;
  return `Game ${match.played} of a best of ${match.games} · you've won ${match.won}, lost ${lost}`;
}
