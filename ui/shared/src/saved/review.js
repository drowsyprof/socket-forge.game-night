// Saved games as the review pages show them: the list, one game's boards beside what happened, and the
// decks. Plain functions, for tests.

/** Who played a seat, for labels. */
export const seatPlayer = s => (s.player === 'ai' ? 'Forge AI' : 'Player');

/** The name of a seat, also of one whose player had none. */
export const seatName = s => s.name ?? `Seat ${s.seat + 1}`;

/** A game's result in a few words. */
export function resultLabel(g) {
  const { draw, winner, turn } = g.result ?? {};
  if (draw) return 'Draw';
  return winner ? `${winner} won${turn ? ` on turn ${turn}` : ''}` : 'Not finished';
}

/** True for a game that ended with a result (a win or a draw). */
export const finished = g => !!(g.result?.winner || g.result?.draw);

/** A duration in words: "12 min", "45 s". */
export function duration(ms) {
  if (!Number.isFinite(ms) || ms < 0) return '';
  if (ms < 60_000) return `${Math.round(ms / 1000)} s`;
  return `${Math.round(ms / 60_000)} min`;
}

/** The games the list shows. `status` is 'all', 'finished' or 'unfinished'; `query` matches a player's name or deck. */
export function filterGames(games, { query = '', status = 'all' } = {}) {
  const q = query.trim().toLowerCase();
  return games.filter(g => (status === 'all' || finished(g) === (status === 'finished'))
    && (!q || g.seats.some(s => [seatName(s), s.deck, seatPlayer(s)].some(v => v?.toLowerCase().includes(q)))));
}

/** A turn's label: "Turn 3 · Ana", or "Before the first turn" for the mulligans. */
export function turnLabel(turn, active) {
  if (!turn) return 'Before the first turn';
  return `Turn ${turn}${active ? ` · ${active}` : ''}`;
}

/** What happened, in order, each at the board it belongs to: { pos, kind: 'turn' | 'log', text }. */
export function timeline(boards) {
  const items = [];
  let turn = null, seen = 0;
  boards.forEach((board, pos) => {
    if (board.turn !== undefined && board.turn !== turn) {
      turn = board.turn;
      items.push({ pos, kind: 'turn', text: turnLabel(turn, board.players?.find(p => p.id === board.activePlayer)?.name) });
    }
    // A board has the log's latest lines and how long the log is by then.
    const log = board.log ?? [], added = Math.max(0, Math.min((board.logLength ?? 0) - seen, log.length));
    for (const text of log.slice(log.length - added)) items.push({ pos, kind: 'log', text });
    seen = Math.max(seen, board.logLength ?? 0);
  });
  return items;
}

/** Where each turn starts, for jumping to one: [{ pos, label }]. */
export const turnStarts = boards => timeline(boards).filter(i => i.kind === 'turn').map(({ pos, text }) => ({ pos, label: text }));

/**
 * A seat's deck list for the decks tab: sections in order (Commander first), each card once with
 * its count, printings of one card counted together.
 */
export function deckSections(seat) {
  const cards = seat?.cards ?? {};
  const order = ['Commander', 'Main', 'Sideboard'];
  return Object.keys(cards)
    .sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99))
    .map(name => {
      const byName = new Map();
      for (const c of cards[name]) {
        const had = byName.get(c.name);
        byName.set(c.name, { name: c.name, set: had?.set ?? c.set, count: (had?.count ?? 0) + (c.count ?? 1) });
      }
      const list = [...byName.values()].sort((a, b) => a.name.localeCompare(b.name));
      return { name, total: list.reduce((n, c) => n + c.count, 0), cards: list };
    });
}
