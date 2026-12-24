// The move a player makes when its LLM made none: the smallest one that lets the game go on. Pure.

/** The request to send for `seat` ({ prompt, state, asks }), or null when there is nothing to do. */
export function fallback(seat) {
  const ask = seat.asks?.[0];
  // Forge's own answer.
  if (ask) return { type: 'answer', id: ask.id, value: 'default' };
  const p = seat.prompt;
  if (!p) return null;
  if (p.okEnabled) return { type: 'act', action: 'ok', decision: p.decision };
  if (p.cancelEnabled) return { type: 'act', action: 'cancel', decision: p.decision };
  // Only a click answers it, such as who starts: the player itself if it may, else the first target
  // that isn't chosen yet.
  const { targets = [], chosen = [] } = seat.state?.board.selection ?? {};
  const me = `player:${seat.state?.me}`;
  const target = targets.includes(me) ? me : targets.find(t => !chosen.includes(t));
  if (!target) return null;
  const [action, id] = target.split(':');
  return { type: 'act', action, id: Number(id) };
}
