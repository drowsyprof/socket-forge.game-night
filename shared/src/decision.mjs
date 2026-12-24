// Whether a seat has something to decide now: wait, act at once (no real choice), or decide.
// The LLM player asks its LLM only for real decisions, and the client's annotations explain only those.
//
// The no-choice rule for priority is the pages' (ui/shared/src/game/priority.js): Forge
// lists in `actionable` every card the seat could do something with right now, leaving out lands'
// mana abilities, so an empty list means the only move is to pass.

/** A seat here is its latest messages from the server: { prompt, state, asks, gameover }. */

/**
 * True when the prompt is this seat's to answer: a button is enabled, or the board has something
 * to click for it. Choosing who starts the game (Forge's coin toss) has both buttons off and is
 * answered only by clicking a player.
 */
function promptIsOurs(prompt, state) {
  if (!prompt) return false;
  if (prompt.okEnabled || prompt.cancelEnabled) return true;
  return prompt.seq != null && state?.promptSeq >= prompt.seq && (state?.board?.selection?.targets?.length ?? 0) > 0;
}

/**
 * A key for the decision Forge is waiting on, or null when it waits on nobody here. A question
 * outranks the prompt: Forge asks it while the prompt stays on screen.
 */
export function decisionKey({ prompt, state, asks }) {
  if (asks?.length) return `ask:${asks[0].id}`;
  if (promptIsOurs(prompt, state)) return `prompt:${prompt.decision}`;
  return null;
}

/**
 * Decides what to do now. Returns one of:
 * - { kind: 'done' } the game is over
 * - { kind: 'wait', reason } nothing to do yet (another seat decides, or the board is behind the prompt)
 * - { kind: 'auto', message, reason } send `message` to the server without asking the LLM
 * - { kind: 'llm', key } the LLM decides
 */
export function classify(seat) {
  const { prompt, state, asks, gameover } = seat;
  if (gameover) return { kind: 'done' };
  const ask = asks?.[0];
  if (ask) {
    // Forge's reveal(): a list to look at, with nothing to choose.
    if (ask.kind === 'reveal') return { kind: 'auto', message: { type: 'answer', id: ask.id, value: [] }, reason: 'reveal' };
    const n = ask.options?.length ?? 0;
    // One option that must be taken: nothing to decide.
    if ((ask.kind === 'choose' || ask.kind === 'option' || ask.kind === 'confirm') && n === 1 && (ask.min ?? 1) >= 1) {
      return { kind: 'auto', message: { type: 'answer', id: ask.id, value: [0] }, reason: 'only option' };
    }
    return { kind: 'llm', key: `ask:${ask.id}` };
  }
  // The prompt arrives before the board it goes with (the state's promptSeq says which prompt a
  // board is at least as new as). Deciding earlier would use the step before's playable cards, and
  // a prompt answered only by clicking can't be told from another seat's turn until its board comes.
  if (prompt && prompt.seq != null && !(state?.promptSeq >= prompt.seq)) return { kind: 'wait', reason: 'board behind prompt' };
  if (!promptIsOurs(prompt, state)) return { kind: 'wait', reason: 'not our decision' };
  const key = `prompt:${prompt.decision}`;
  const press = button => ({ type: 'act', action: button, decision: prompt.decision });
  if (prompt.input === 'InputPassPriority' && prompt.okEnabled) {
    const actionable = state?.board?.selection?.actionable ?? [];
    if (!actionable.length) return { kind: 'auto', message: press('ok'), reason: 'no actions' };
    return { kind: 'llm', key };
  }
  // Paying a cost: Forge's Auto button pays it the way Forge's own auto-payment would.
  if ((prompt.input === 'InputPayMana' || prompt.input === 'InputPayManaOfCostPayment') && prompt.okEnabled) {
    return { kind: 'auto', message: press('ok'), reason: 'auto-pay' };
  }
  return { kind: 'llm', key };
}
