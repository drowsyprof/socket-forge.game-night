// Forge's yields, as the server reports and sets them (Socket Forge's protocol, Yields). Forge passes priority
// for the seat while it holds one: until the end of the turn, until the stack is empty, or until a
// step of a player's turn. Separately it always passes on abilities the seat picked (auto-yield).
// The client sets them and shows them; Forge does the passing.

/** The steps a yield can stop at: Forge gives no priority in untap, and in cleanup only rarely. */
export const YIELD_STEPS = new Set(['UPKEEP', 'DRAW', 'MAIN1', 'COMBAT_BEGIN', 'COMBAT_DECLARE_ATTACKERS', 'COMBAT_DECLARE_BLOCKERS',
  'COMBAT_FIRST_STRIKE_DAMAGE', 'COMBAT_DAMAGE', 'COMBAT_END', 'MAIN2', 'END_OF_TURN']);

/** True if a yield can stop at this step. */
export function canYieldTo(phase) {
  return YIELD_STEPS.has(phase);
}

/**
 * What the seat's yield passes until, in words for the pass button ("until the end of the turn",
 * "until your Upkeep", "until Bo's End step"); '' for none.
 * @param y the state's `yield`
 * @param players the game's players
 * @param meId this seat's player id
 * @param stepName the name of a phase id (game.js PHASE_NAME)
 */
export function yieldText(y, players, meId, stepName) {
  if (!y) return '';
  if (y.until === 'turn') return 'until the end of the turn';
  if (y.until === 'stack') return 'until the stack is empty';
  if (y.until === 'step') {
    const step = stepName(y.phase) || y.phase;
    if (y.player === meId) return `until your ${step}`;
    const who = players?.find(p => p.id === y.player)?.name;
    return who ? `until ${who}'s ${step}` : `until ${step}`;
  }
  return '';
}

/** True if the seat's yield stops at this step of this player's turn: its diamond shows it. */
export function yieldsTo(y, playerId, phase) {
  return y?.until === 'step' && y.player === playerId && y.phase === phase;
}

/**
 * The stack item's "always pass" control: null when Forge can't pass on it (a spell), else whether
 * the seat passes on it now (`on`) and its `key`, for seatActions.js alwaysPass(key, !on).
 */
export function autoYieldControl(item) {
  if (!item?.yieldKey) return null;
  const on = !!item.autoYield;
  return { on, key: item.yieldKey };
}
