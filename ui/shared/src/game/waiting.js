// What the other players are deciding, from each player's `waiting` in the state: the server sends a
// code for the kind of decision and how long it has taken, never the prompt itself, so nothing
// here can show a card another player shouldn't see. Forge's AI seats have no entry; for them the
// screen falls back to who has priority.
import { PHASE_NAME } from './game.js';

const DOING = {
  mulligan: 'deciding on a mulligan',
  pay: 'paying a cost',
  targets: 'choosing targets',
  attack: 'choosing attackers',
  block: 'choosing blockers',
  choose: 'making a choice',
  confirm: 'deciding yes or no',
  order: 'ordering cards',
  assign: 'assigning amounts',
  scry: 'scrying',
  surveil: 'surveilling',
  look: 'looking at revealed cards',
  decide: 'deciding',
};

/** What a waiting code means, as "Claude is …" ends: "choosing blockers", "thinking in Main 1". */
export function doing(code, phase) {
  if (code === 'priority') return PHASE_NAME[phase] ? `thinking in ${PHASE_NAME[phase]}` : 'thinking';
  return DOING[code] ?? DOING.decide;
}

/** The other players Forge is waiting on, with what each is doing and for how many ms. */
export function deciding(game, meId) {
  return (game?.players ?? [])
    .filter(p => p.id !== meId && p.waiting && !p.lost)
    .map(p => ({ id: p.id, name: p.name, doing: doing(p.waiting.for, game.phase), ms: p.waiting.ms ?? 0, left: p.waiting.left ?? null }));
}

/** Seconds as the line shows them: nothing for the first few, then "12s", then "1m 05s". */
export function elapsed(ms) {
  const s = Math.floor(ms / 1000);
  if (s < 3) return '';
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`;
}

/** Time left before the server moves for an LLM seat: "18s left", "1:48 left"; '' with no limit. */
export function timeLeft(left, since = 0) {
  if (left == null) return '';
  const s = Math.max(0, Math.ceil((left - since) / 1000));
  return s < 60 ? `${s}s left` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} left`;
}

/**
 * The line under the pass button while others decide: "Claude is choosing blockers · 12s", or for
 * several at once (mulligans) "Waiting for Claude (deciding on a mulligan), Codex (…)". `since` is
 * how long ago the state arrived, added to the server's times. Null when no one else is deciding.
 */
export function waitingLine(game, meId, since = 0) {
  const list = deciding(game, meId);
  if (!list.length) return null;
  // How long it has taken, or with a time limit, how long it has left.
  const t = d => d.left != null ? timeLeft(d.left, since) : elapsed(d.ms + since);
  if (list.length === 1) {
    const [d] = list;
    return `${d.name} is ${d.doing}` + (t(d) ? ` · ${t(d)}` : '');
  }
  return 'Waiting for ' + list.map(d => `${d.name} (${d.doing}${t(d) ? ', ' + t(d) : ''})`).join(', ');
}

/**
 * The tags by a player's portrait: `turn`, whose turn it is when it is this player's ("Your turn",
 * "Bo's turn"), with the `step`; and `wait` when the game waits on this player, by their decision
 * (`waiting`) or by priority: "Your move" for this seat, else what they are doing ("Choosing
 * blockers", "Thinking"). A player who has lost gets neither.
 */
export function portraitTags(game, player, meId) {
  if (!game || !player || player.lost) return { turn: null, step: null, wait: null };
  const active = game.activePlayer === player.id;
  const turn = !active ? null : player.id === meId ? 'Your turn'
    : (meId != null && (game.activeTeam ?? []).includes(meId)) ? "Your team's turn" : `${player.name}'s turn`;
  const step = active ? PHASE_NAME[game.phase] ?? null : null;
  let wait = null;
  if (player.waiting || player.priority) {
    if (player.id === meId) wait = 'Your move';
    else if (player.waiting) wait = capital(doing(player.waiting.for, null));
    else wait = 'Thinking';
  }
  return { turn, step, wait };
}

const capital = s => s.charAt(0).toUpperCase() + s.slice(1);
