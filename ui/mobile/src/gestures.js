// The mobile view's touch model. A tap on a card zooms it. Holding a card lifts it, and dragging
// it acts: drop it on the table to play or activate it, on a target to target it, on an attacker
// to block with it, on a player to attack them. The zoomed card has the same action as a button.
// Mana abilities aren't in Forge's actionable list, so the server lists them apart (selection.mana):
// the zoom offers "Add mana" for those. Two exceptions, where tapping for mana is what the player is
// doing: while paying a cost, and while counting X out by hand, a tap on one of your own mana sources
// uses it at once.
import { PAY_INPUTS } from '../../shared/src/game/manaPool.js';
import { actionLabel } from '../../shared/src/game/cardAction.js';

/** A press held this long without moving lifts the card. */
export const HOLD_MS = 260;
/** A finger that moves this far first is scrolling, not pressing. */
export const SLOP = 10;

/**
 * One press, step by step. Events: { type: 'down' | 'move' | 'up' | 'cancel', x, y, t }.
 * Phases: 'pressing' (down, not yet held), 'scrolling' (moved first: the page scrolls, the card is
 * left alone), 'lifted' (held: the card follows the finger), then on 'up' 'tap', 'drop' or 'none'.
 * A card that can't do anything now (`canLift` false) is never lifted: held and let go, it is a tap
 * (it zooms); held and moved, the finger scrolls.
 */
export function pressStep(state, e, canLift = true) {
  if (e.type === 'down') return { phase: 'pressing', x0: e.x, y0: e.y, t0: e.t, x: e.x, y: e.y };
  if (!state || ['tap', 'drop', 'none'].includes(state.phase)) return state;
  if (e.type === 'cancel') return { ...state, phase: 'none' };
  const at = { ...state, x: e.x ?? state.x, y: e.y ?? state.y };
  if (state.phase === 'pressing') {
    const moved = Math.hypot(at.x - state.x0, at.y - state.y0) > SLOP;
    const held = e.t - state.t0 >= HOLD_MS;
    if (moved && !held) return { ...at, phase: e.type === 'up' ? 'none' : 'scrolling' };
    if (held && !canLift) return { ...at, phase: e.type === 'up' ? 'tap' : moved ? 'scrolling' : 'pressing' };
    if (held && e.type !== 'up') return { ...at, phase: 'lifted' };
    if (e.type === 'up') return { ...at, phase: held ? 'drop' : 'tap' };
    return at;
  }
  if (state.phase === 'scrolling') return e.type === 'up' ? { ...at, phase: 'none' } : at;
  if (state.phase === 'lifted') return e.type === 'up' ? { ...at, phase: 'drop' } : at;
  return at;
}

const key = ref => ref && (ref.kind === 'player' ? 'player:' + ref.id : ref.kind === 'stack' ? 'stack:' + ref.id : 'card:' + ref.id);

/**
 * What dropping a lifted card does. `source` is the card id; `onto` is what it was dropped on:
 * { kind: 'card' | 'player' | 'stack', id }, { kind: 'table' } for open table, or null (back in the
 * hand, or off the screen). `targets` is selection.targets as a Set of refs, `actionable` the ids
 * Forge says can be played or activated, `attackers` the ids attacking now.
 * Returns { block: [ids] } to go through blockOn in order, { clicks: [refs] } to click in order
 * (seatActions.js click: { kind: 'card' | 'player' | 'stack', id }), or {} for nothing.
 */
export function dropAction({ source, onto, input, targets = new Set(), actionable = new Set(), attackers = new Set() }) {
  if (source == null || !onto || onto.kind === 'hand') return {};
  const isTarget = onto.kind !== 'table' && targets.has(key(onto)) && !(onto.kind === 'card' && onto.id === source);
  // Blocking: one of your creatures dropped on an attacker blocks it (combat.js blockClick: pick, then attacker).
  // Forge lists the creatures that can block, and those that can attack, in `actionable` (its
  // getBlockerCandidates and getAttackerCandidates), or as targets.
  if (input === 'InputBlock') {
    if (onto.kind === 'card' && attackers.has(onto.id) && onto.id !== source) return { block: [source, onto.id] };
    return targets.has('card:' + source) || actionable.has(source) ? { block: [source] } : {};
  }
  // Attacking: dropped on a player, planeswalker or battle it may attack, choose that defender, then the attacker.
  if (input === 'InputAttack') {
    const out = [];
    if (isTarget && onto.kind !== 'stack') out.push({ kind: onto.kind, id: onto.id });
    if (targets.has('card:' + source) || actionable.has(source)) out.push({ kind: 'card', id: source });
    return out.length ? { clicks: out } : {};
  }
  // Choosing targets or cards: what it was dropped on, if that is one.
  if (isTarget) return { clicks: [{ kind: onto.kind, id: onto.id }] };
  // Anywhere on the table: play or activate it, or pick it when the prompt asks for cards.
  if (onto.kind === 'table' || onto.kind === 'card' || onto.kind === 'player' || onto.kind === 'stack') {
    if (actionable.has(source) || targets.has('card:' + source)) return { clicks: [{ kind: 'card', id: source }] };
  }
  return {};
}

/** Whether holding the card can lift it: it has an action a drop can do. Mana abilities don't lift. */
export function liftable(card, sel = {}) {
  return !!actionLabel(card, { ...sel, mana: new Set() });
}

/**
 * A tap that acts instead of zooming: paying a cost, a tap on your own permanent Forge accepts as
 * payment; counting X by hand (`counting`), a tap on any card Forge lists as a mana source now.
 */
export function tapPays(card, { input, targets = new Set(), actionable = new Set(), mana = new Set(), counting = false } = {}, meId = null) {
  if (!card) return false;
  if (counting && mana.has(card.id)) return true;
  // Paying, Forge lists the sources that can pay in `actionable` (InputPayMana's own highlights).
  return PAY_INPUTS.has(input) && card.zone === 'Battlefield' && card.controller === meId && (targets.has('card:' + card.id) || actionable.has(card.id));
}
