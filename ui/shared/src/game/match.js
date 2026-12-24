// The game at the player's table: what the server says of it goes into the store, and the screens'
// answers and presses go back. seatActions.js has everything else a player can do in it.
import { store, toast } from '../store.js';
import { on, request } from '../connection.js';
import { enqueue } from './dice.js';
import { xCounter } from './xpay.js';
import { answerQuestion, clickCard, payWithMana, pressButton } from './seatActions.js';

/** The player's own seat in the game, or null. */
export const playSeat = () => store.seat;

/** Whether the player only watches: Forge's AI plays the seat they see, or they have none. */
export function isWatching() {
  return !!store.table && store.table.find(s => s.seat === store.seat)?.player !== 'human';
}

// ---------- Starting and leaving ----------

/** Shows a game that someone else began: the lobby's leader gave this player their seat. */
export function playOn() { Object.assign(store, { screen: 'match', after: { screen: 'lobby', label: 'Back to the lobby' } }); }

/** Takes the last game off the table. */
export function clearGame() {
  Object.assign(store, { state: null, prompt: null, asks: [], dice: [], gameOver: null, xManual: null, annotation: null });
}

/**
 * Asks the server for a game of the admin's own and shows its table. `after` is where the end of the
 * game goes back to: { screen, label }. When the server refuses, the screen it was asked from shows
 * again, and this rejects with the reason.
 */
export async function playGame(type, fields, after) {
  const from = store.screen;
  clearGame();
  Object.assign(store, { table: null, gauntlet: null, after, screen: 'match' });
  store.quest.result = null;
  store.conquest.result = null;
  try { await request(type, fields); } catch (error) {
    if (store.screen === 'match' && !store.state) store.screen = from === 'match' ? after.screen : from;
    throw error;
  }
}

/** As `playGame`, for when a refusal only needs to be shown. */
export async function tryGame(type, fields, after) {
  try { await playGame(type, fields, after); } catch (error) { toast(error.message, 'error'); }
}

/** Leaves the table for where the game came from. */
export function leaveTable() {
  const to = store.after?.screen ?? (store.lobby ? 'lobby' : 'menu');
  clearGame();
  store.screen = to;
}

/** Ends the game for everyone in it: the leader's lobby's, or the admin's own. */
export async function endGame() {
  try { await request(store.lobby ? 'endGame' : 'endSoloGame'); } catch (error) { toast(error.message, 'error'); }
}

// ---------- The player's part ----------

/** Presses one of the prompt's two buttons, 'ok' or 'cancel', for the decision it shows. */
export const press = (button, prompt = store.prompt) => pressButton(button, prompt?.decision ?? null);

export function answer(id, value) {
  const asked = store.asks.find(a => a.id === id);
  // Forge's own payment can take over once a number is given for a spell's X.
  if (asked && !(Array.isArray(value) && !value.length)) counter.answered(asked);
  answerQuestion(id, value);
  store.asks = store.asks.filter(a => a.id !== id);
}

const counter = xCounter({
  clickCard: id => clickCard(id), payWithMana: color => payWithMana(color), ok: decision => pressButton('ok', decision),
  answer: (id, value) => { answerQuestion(id, value); store.asks = store.asks.filter(a => a.id !== id); },
});
const counted = () => { store.xManual = counter.view(); };
/** Whether the player may tap mana to choose this question's X. */
export const canCountX = ask => counter.canCount(ask);
/** Cancels the spell, so that the player can tap the mana for its X first. */
export function countX(ask) { counter.start(ask, store.state); counted(); }
/** Takes one floating mana for the X (`delta` 1), or puts it back (-1). */
export function pickX(letter, delta) { counter.pick(letter, delta); counted(); }
/** Casts the spell again and pays its X with the mana taken. */
export function payX() { counter.pay(); counted(); }
/** Stops counting. The mana stays in the pool. */
export function stopX() { counter.cancel(); store.xManual = null; }

// ---------- What the server says ----------

let atTable = null;
on('seated', m => {
  // Another table's game may be an older one than the last, as when someone hands their seat over.
  if (m.table !== null && m.table !== atTable) { clearGame(); store.game = null; }
  if (m.table !== null) atTable = m.table;
  store.seat = m.seat;
  if (m.seat === null) store.table = null;
});

on('started', m => {
  clearGame();
  Object.assign(store, { game: m.game, table: null, screen: 'match' });
  if (store.lobby) store.after = { screen: 'lobby', label: 'Back to the lobby' };
  else store.after ??= { screen: 'menu', label: 'Back to the menu' };
});

on('seats', m => { store.table = m.seats; });

/** Registers what to do with a message about the game on the table. News of an earlier one is dropped. */
const inGame = (type, handler) => on(type, m => { if (m.game === undefined || !store.game || m.game === store.game) handler(m); });

inGame('state', m => { store.game ??= m.game; applyState(m); counter.state(m); counted(); });
inGame('prompt', m => { store.prompt = m; counter.prompt(m); });
inGame('ask', m => {
  if (counter.ask(m)) return;
  if (!store.asks.some(a => a.id === m.id)) store.asks.push(m);
});
on('answered', m => { store.asks = store.asks.filter(a => a.id !== m.id); });
inGame('notice', m => toast(m.message ?? m.title, m.kind, m.message ? m.title : null));
inGame('dice', m => { store.dice = enqueue(store.dice, m); });
inGame('gameOver', m => { store.gameOver = m; });

// Forge can refuse a game after it began, when its request was answered already.
on('error', m => { if (m.code === 'setupFailed' && m.ref === undefined && store.screen === 'match' && !store.state) leaveTable(); });

// Some changes deserve a moment before the board moves on. The match screen registers a hook that
// sees each new state before it shows, and can ask to hold it: attackers swing while they are still
// in the lane. Later states wait their turn.
const hooks = [];
const waiting = [];
let holding = false;

/** Registers a hook. It gets the state that shows and the next one, and returns how long to hold it, in milliseconds. */
export function onBeforeState(hook) { hooks.push(hook); return () => hooks.splice(hooks.indexOf(hook), 1); }

function applyState(m) { waiting.push(m); if (!holding) showStates(); }

function showStates() {
  while (waiting.length) {
    const next = waiting.shift();
    const hold = Math.max(0, ...hooks.map(hook => hook(store.state, next) || 0));
    if (hold) {
      holding = true;
      setTimeout(() => { holding = false; if (next.game === store.game) store.state = next; showStates(); }, hold);
      return;
    }
    store.state = next;
  }
}
