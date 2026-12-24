// What the player does in a game, through the library's seat. Someone who only watches does nothing
// here, but the questions before a game are for everyone.
import { store } from '../store.js';
import { attempt, connection } from '../connection.js';
import { isWatching } from './match.js';
import { promptsFrom } from '../app/forgePrefs.js';

/** Does something with the seat, unless the player only watches it. */
function act(what) {
  const seat = connection()?.seat;
  if (!seat || isWatching()) return;
  // Forge ignores what isn't possible. When the connection is down, it comes back with the game as it is.
  Promise.resolve(what(seat)).catch(() => {});
}

/** The prompt's button 'ok' or 'cancel', for the prompt with this decision. */
export const pressButton = (button, decision = null) => act(s => (button === 'cancel' ? s.cancel(decision) : s.ok(decision)));
export const clickCard = id => act(s => s.clickCard(id));
export const clickPlayer = id => act(s => s.clickPlayer(id));
export const clickStackItem = id => act(s => s.clickStackItem(id));
/** Clicks what this names: { kind: 'card' | 'player' | 'stack', id }. */
export const click = ref => ({ card: clickCard, player: clickPlayer, stack: clickStackItem })[ref?.kind]?.(ref.id);
export const payWithMana = color => act(s => s.payWithMana(color));
export const attackWithEverything = () => act(s => s.attackWithEverything());
export const undo = () => act(s => s.undo());
export const concede = () => act(s => s.concede());
export const passUntilEndOfTurn = (decision = null) => act(s => s.passUntilEndOfTurn(decision));
/** Passes until the stack is empty ({ stack: true }) or a step comes ({ player, phase }). 'none' stops. */
export const yieldUntil = (until, decision = null) => act(s => (until === 'none' ? s.stopYielding() : s.yieldUntil(until.stack ? 'stack' : until, decision)));
/** Always passes on an ability, or stops doing so. */
export const alwaysPass = (key, on = true) => act(s => s.alwaysPass(key, on));

export function answerQuestion(id, value) {
  attempt('answer', { id, value });
}

/** Tells the server how the player likes to play: where to stop, and what ends a yield. It keeps them for the connection. */
export function sendPersonal() {
  const { stops, prompts } = store.settings;
  attempt('personal', { stops: { mine: stops?.mine ?? [], theirs: stops?.theirs ?? [] }, ...promptsFrom(prompts) });
}
