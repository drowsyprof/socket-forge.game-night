// The seats of the game at the table (the server's `seats`): who plays each, and who only watches.

/** This player's seat in the list, or null before a game or when the seat isn't in it. */
export function mySeat(table, seat) {
  return table?.find(s => s.seat === seat) ?? null;
}

/**
 * Whether this page only watches: Forge's AI plays the seat it shows, or it has none in the game.
 */
export function watching(table, seat) {
  if (!table) return false;
  const s = mySeat(table, seat);
  return !s || s.player !== 'human';
}

/**
 * The end screen's title: Victory or Defeat for the seat this page plays, or who won when the page
 * only watches (a seat Forge's AI plays). kind: 'win', 'lose' or 'draw'.
 */
export function endTitle(kind, gameover, watchingSeat) {
  if (kind === 'draw') return 'Draw';
  if (watchingSeat) return gameover?.winner ? `${gameover.winner} wins` : 'Game over';
  return kind === 'win' ? 'Victory' : 'Defeat';
}

/** What a player on the board is besides a person: "LLM" or "Bot", or null. */
export function programLabel(table, player) {
  const s = table?.find(x => x.name === player?.name);
  return s?.llm ? 'LLM' : s?.bot ? 'Bot' : null;
}

/** The other players' seats whose player isn't connected now: { seat, name }. */
export const waitingFor = (table, seat) => (table ?? []).filter(s => s.seat !== seat && s.player !== 'ai' && !s.connected);
