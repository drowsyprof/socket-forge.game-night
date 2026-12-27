// The lobby's tournament (lobby.tournament) as its page shows it: the standings and each round's
// matches. Socket Forge pairs the players and plays the matches, every one of a round at once.

export const SYSTEMS = [
  { id: 'swiss', label: 'Swiss', sub: 'A few rounds, each against someone on your score. Nobody is knocked out.' },
  { id: 'elimination', label: 'Single elimination', sub: 'A bracket: lose a match and you are out.' },
  { id: 'roundRobin', label: 'Round robin', sub: 'Everyone plays everyone once.' },
];
export const systemLabel = id => SYSTEMS.find(s => s.id === id)?.label ?? id;

export function ordinal(n) {
  const s = ['th', 'st', 'nd', 'rd'], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

/** A round's name: a bracket's last ones are the final, the semifinals and the quarterfinals. */
export function roundTitle(t, round) {
  const left = t.rounds - round;
  return (t.system === 'elimination' && ['Final', 'Semifinals', 'Quarterfinals'][left - 1]) || `Round ${round + 1}`;
}

/** A round's matches as rows: the two names (a bye has one), the score, who won, and whether it is this player's and still played. */
export function roundRows(t, round, player) {
  return (t.matches[round] ?? []).map(m => {
    const [a, b] = m.players.map(i => t.players[i]);
    return {
      a: a.name, b: b?.name ?? null, bye: !b, done: m.state === 'over', live: m.state !== 'over',
      score: b && (m.wins[0] || m.wins[1] || m.draws || m.state === 'over') ? `${m.wins[0]}–${m.wins[1]}${m.draws ? `–${m.draws}` : ''}` : null,
      winner: m.winner === undefined ? null : t.players[m.winner].name,
      how: m.state === 'over' ? (b && m.winner === undefined ? 'draw' : '') : m.state === 'between' ? 'between games' : m.game ? 'playing now' : "playing now: Forge's AIs, off-screen",
      yours: !!player && [a, b].some(p => p?.player === player),
    };
  });
}

/** The standings as rows, best first. */
export function standingRows(t, player) {
  return t.standings.map(s => {
    const p = t.players[s.player];
    return { ...s, name: p.name, deck: p.deck?.name ?? null, left: !!p.left, you: !!player && p.player === player, record: `${s.wins}–${s.losses}${s.draws ? `–${s.draws}` : ''}` };
  });
}

/** A saved tournament in one line. */
export function savedLine({ tournament: t }, mode) {
  const people = t.players.map(p => p.name).join(', ');
  return `${mode ? `${mode} · ` : ''}${systemLabel(t.system)} · round ${t.round} of ${t.rounds} · ${people}`;
}

/** Where the tournament is, in words. */
export function progress(t) {
  if (t.over) return t.champion === undefined ? 'The event is over' : `${t.players[t.champion].name} won the event`;
  const left = (t.matches[t.round - 1] ?? []).filter(m => m.state !== 'over').length;
  return left ? `Round ${t.round}: ${left} ${left === 1 ? 'match' : 'matches'} still playing` : `Round ${t.round} is over`;
}

/** This player's match of the round being played, or null. */
export const myMatch = (t, player) => t?.matches[t.round - 1]?.find(m => m.players.some(i => t.players[i].player === player)) ?? null;

/** Whether this player's match waits for its next game, which starts once its players are ready. */
export const nextGameWaits = (t, player) => myMatch(t, player)?.state === 'between';

/** Their match's result, once it has one: "You won 2–1 against Bob". */
export function matchResult(t, player) {
  const m = myMatch(t, player);
  if (m?.state !== 'over' || m.players.length < 2) return null;
  const me = t.players[m.players[0]].player === player ? 0 : 1;
  const verb = m.winner === undefined ? 'drew' : m.winner === m.players[me] ? 'won' : 'lost';
  return `You ${verb} ${m.wins[me]}–${m.wins[1 - me]}${m.draws ? `–${m.draws}` : ''} against ${t.players[m.players[1 - me]].name}`;
}
