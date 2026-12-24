// Shared team turns (Two-Headed Giant, Horde's survivors): the team's turn is each teammate's own.
// Forge asks the teammates one after another, as Forge's own client does.

/** True when it is this player's turn, or their team's under shared team turns. */
export function ourTurn(game, meId) {
  if (!game || meId == null) return false;
  if (game.activePlayer === meId) return true;
  return (game.activeTeam ?? []).includes(meId);
}

// Inputs that are no decision: Forge shows them while a seat waits for others (InputLockUI) or
// watches the AI play (InputPlaybackControl). A prompt with no input is none either.
const NO_DECISION = new Set(['InputLockUI', 'InputPlaybackControl']);

/** True when the prompt asks this player for nothing. */
export function noDecision(prompt) {
  return !prompt?.input || NO_DECISION.has(prompt.input);
}

/**
 * The teammates the game waits on while this player has nothing to decide: after they declared
 * their attackers or blockers, kept their hand or passed, Forge asks each teammate in turn (CR
 * 805.10). From each player's `waiting` and `opponents` in the state (Socket Forge's protocol, Game state);
 * Forge's AI decides at once and has no `waiting`. Each is { id, name, for }, `for` the waiting
 * code. Empty while this player has a decision or no teammate is deciding.
 */
export function teammatesDeciding(game, meId, prompt) {
  if (!game || meId == null || !noDecision(prompt)) return [];
  const me = game.players?.find(p => p.id === meId);
  const opp = me?.opponents;
  if (!opp) return [];
  return game.players
    .filter(p => p.id !== meId && !opp.includes(p.id) && p.waiting && !p.lost)
    .map(p => ({ id: p.id, name: p.name, for: p.waiting.for }));
}

/** Names as a line ends: "Ana", "Ana and Bo", "Ana, Bo and Cy". */
export function nameList(names) {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/**
 * True while a press of the main button waits for the server's answer: the prompt on screen is still
 * the one pressed (`pressed`, its seq) and the press is under `ms` old. The server sends a new prompt
 * once Forge takes the press, or one for the next decision; a press Forge ignores frees the button
 * after `ms`.
 */
export function awaitingAnswer(prompt, pressed, now, ms = 2000) {
  if (!prompt || !pressed || prompt.seq == null) return false;
  return pressed.seq === prompt.seq && pressed.decision === prompt.decision && now - pressed.at < ms;
}

/**
 * Whose turn it is, said from this seat: "Your turn", "Your team's turn" (shared team turns) or
 * "Bo's turn". Null before the first turn.
 */
export function whoseTurn(game, meId) {
  if (!game?.turn || game.activePlayer == null) return null;
  if (game.activePlayer === meId) return 'Your turn';
  if (meId != null && (game.activeTeam ?? []).includes(meId)) return "Your team's turn";
  const name = game.players?.find(p => p.id === game.activePlayer)?.name;
  return name ? `${name}'s turn` : null;
}
