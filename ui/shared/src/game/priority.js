// Smart passing, inspired by how Arena handles priority (behavior only; no code or assets copied).
//
// Forge gives the seat priority at every phase stop and whenever something goes on the stack.
// This module decides, for each priority prompt, whether the player has a real choice:
//   - No playable cards or abilities: pass at once; with something on the stack, after a short
//     wait (the "stack" setting), so the player sees it before it resolves.
//   - A possible response (opponent's action, or a non-main step): pass after a countdown.
//     Any key tap or click on the board pauses the countdown.
//   - Your own main phase with plays available, and every other decision (attackers, blockers,
//     targets, questions, mulligans): wait for the player.
// Full control turns all of this off, and a page watching an LLM player's seat never passes.
// Separately, Arena's rope (rope.js) times your decisions on your own turn and your blocks: when
// it burns out the client takes the default, which is to pass, attack with nothing or block with nothing.
import { passUntilEndOfTurn as seatPassTurn, yieldUntil as seatYield } from './seatActions.js';
import { reactive, watch } from 'vue';
import { store } from '../store.js';
import { press, isWatching } from './match.js';
import { rope, startRope, stopRope, tickRope, ropeAction, turnEnded, resetRope } from './rope.js';
import { ourTurn } from './teamTurn.js';
import { canYieldTo } from './yields.js';
import { warnsManaLost } from '../app/forgePrefs.js';

// The decisions besides priority that the rope times; OK on each is the default (no attacks, no blocks).
const ROPED = new Set(['InputAttack', 'InputBlock']);

export const autopass = reactive({
  deadline: null,   // ms timestamp when the countdown passes, or null
  total: 0,         // the countdown's length in ms, for the pass button's ring
  paused: false,
  reason: '',       // why the client stopped or is counting down, for the pass button
  now: Date.now(),
  passes: 0,        // passes made automatically this game, for the status line
  held: false,      // Ctrl is down: keep priority, as full control does, until it is let go
  myTurnAt: 0,      // when your current turn began, for passTurn's guard
  manaWarned: null, // the prompt a lost-mana warning was shown for: a second press passes it
});

// A pass-the-turn press this soon after your turn begins was meant for the opponent's turn, which
// the countdown passed just before the key went in; it would otherwise give away your whole turn.
export const TURN_GUARD_MS = 1500;

let timer = null, ropeTimer = null;
// The item on top of the stack and when it got there: the stack wait counts from then, so a
// second priority prompt with the same top doesn't wait again.
let topSeen = { id: null, at: 0 };
// The prompt message this module last acted on. Each prompt from the server is a new object, even
// when its text repeats, so comparing objects tells a new decision from a state update.
let handledPrompt = null;

function clear() {
  autopass.deadline = null;
  autopass.paused = false;
  if (timer) { clearInterval(timer); timer = null; }
}

/**
 * The last press of OK on the main button, by hand or by the countdown: the prompt's seq and
 * decision, and when (teamTurn.js awaitingAnswer). The button shows it went in until the server answers.
 */
export const lastPress = reactive({ seq: null, decision: null, at: 0 });

function pass(auto, prompt = store.prompt) {
  clear();
  if (auto) autopass.passes++;
  Object.assign(lastPress, { seq: prompt?.seq ?? null, decision: prompt?.decision ?? null, at: Date.now() });
  press('ok', prompt);
}

/**
 * Cards Forge says have something to do right now. Forge already leaves out lands' mana abilities
 * and lists instants only when they can be cast, so this is the whole test for "a real choice".
 */
function realActions(g) {
  return g.selection.actionable;
}

/** Decides what to do about the current prompt. Exported for tests. */
export function evaluate() {
  const p = store.prompt, st = store.state;
  if (!p || !st || store.gameOver || isWatching()) { clear(); endRope(); return; }
  const roped = ROPED.has(p.input);
  if ((p.input !== 'InputPassPriority' && !roped) || !p.okEnabled || store.asks.length) { clear(); endRope(); autopass.reason = ''; return; }
  if (p === handledPrompt) return;
  // The board on screen must be at least as new as the prompt. The prompt arrives first, and the
  // match screen can hold a state back to play combat; deciding now would use the playable cards
  // of the step before. The state's arrival runs this again.
  if (p.seq != null && !(st.promptSeq >= p.seq)) { clear(); return; }
  handledPrompt = p;
  clear();
  endRope();
  const g = st.board;
  const myTurn = ourTurn(g, st.me);
  if (roped) { autopass.reason = ''; ropeFor(p); return; }
  if (store.settings.fullControl) { autopass.reason = 'Full control'; if (myTurn) ropeFor(p); return; }
  if (autopass.held) { autopass.reason = 'Holding priority'; if (myTurn) ropeFor(p); return; }
  // Passing would lose floating mana (the server's manaLost), as Forge's lost-mana prompt warns: never pass it by itself.
  if (warnsManaLost(p, st, store.settings)) { autopass.reason = 'Your floating mana would be lost'; if (myTurn) ropeFor(p); return; }

  const actions = realActions(g);
  const top = g.stack[0];

  // Something on the stack stays there at least this long before the client passes, responses or
  // not, counted from when it reached the top.
  if (top && top.id !== topSeen.id) topSeen = { id: top.id, at: Date.now() };
  const minimum = top ? topSeen.at + (store.settings.stackSeconds ?? 0) * 1000 : 0;
  if (!actions.length) {
    autopass.reason = top ? 'No responses' : 'Nothing to play';
    if (minimum > Date.now()) countdown(p, minimum);
    else pass(true, p);
    return;
  }
  if (myTurn && /^MAIN/.test(g.phase) && !g.stack.length) {
    autopass.reason = 'Your move';
    ropeFor(p); // a real decision: wait, on the rope
    return;
  }
  if (top && top.controller === st.me && myTurn && /^MAIN/.test(g.phase)) {
    // Your own spell in your main phase: you'll usually let it resolve, but you might respond to your own trigger.
    autopass.reason = 'Resolve your spell';
  } else {
    autopass.reason = top ? 'You can respond' : 'You can act';
  }
  const seconds = store.settings.responseSeconds;
  if (!seconds) { if (myTurn) ropeFor(p); return; } // 0 means wait, on the rope on your own turn
  countdown(p, Math.max(Date.now() + seconds * 1000, minimum));
}

/** Passes prompt p at `until`, unless paused first. */
function countdown(p, until) {
  autopass.now = Date.now();
  autopass.deadline = until;
  autopass.total = Math.max(1, until - autopass.now);
  timer = setInterval(() => {
    autopass.now = Date.now();
    // AI annotations: while advice on this decision is on its way, and for a moment to read it once
    // it comes, the countdown waits (store.js syncAnnotation sets holdUntil).
    const a = store.annotation;
    const hold = a?.key ? a.holdUntil : 0;
    if (!autopass.paused && autopass.deadline && hold > autopass.deadline) {
      autopass.deadline = hold;
      autopass.total = Math.max(1, hold - autopass.now);
      if (a.waiting) autopass.reason = 'Waiting for the AI';
    }
    // Pass the prompt the countdown was for, even if a newer one has arrived since.
    if (!autopass.paused && autopass.deadline && autopass.now >= autopass.deadline) pass(true, p);
  }, 100);
}

/** Times prompt p on the rope (rope.js), by the "Rope after" setting; 0 turns the rope off. */
function ropeFor(p) {
  const seconds = store.settings.ropeSeconds;
  if (!seconds) return;
  startRope(rope, Date.now(), seconds * 1000);
  ropeTimer = setInterval(() => {
    autopass.now = Date.now();
    const s = tickRope(rope, autopass.now);
    if (s === 'timeout') { endRope(); autopass.reason = 'Out of time'; autopass.passes++; press('ok', p); }
    else if (s === 'none') endRope();
  }, 200);
}

function endRope() {
  stopRope(rope);
  if (ropeTimer) { clearInterval(ropeTimer); ropeTimer = null; }
}

/** Stops the countdown so the player can think. The prompt then waits like any other decision. Adds a little to the rope. */
export function pauseAutopass() {
  ropeAction(rope, Date.now());
  if (autopass.deadline && !autopass.paused) { autopass.paused = true; autopass.reason = 'Paused'; }
}

/** Holding Ctrl: no pass while held, and a countdown running stops. Letting go passes nothing by itself. */
export function holdPriority(on) {
  autopass.held = !!on;
  if (on) pauseAutopass();
}

/** Starts the policy. Call once. */
export function startAutopass() {
  // The server sends the prompt at once and the matching state up to 60 ms later, so decide only
  // after both have settled. Deciding on the prompt alone would use the previous step's playable cards.
  let settle = null;
  watch(() => [store.prompt, store.state, store.asks.length, store.settings.fullControl, store.gameOver], () => {
    if (store.prompt !== handledPrompt) autopass.reason = '';
    clearTimeout(settle);
    settle = setTimeout(evaluate, 200);
  });
  watch(() => store.state?.board?.turn === undefined, gone => { if (gone) { autopass.passes = 0; handledPrompt = null; endRope(); resetRope(rope); } });
  // Your turn ended: three in a row without the rope earn an hourglass.
  watch(() => ourTurn(store.state?.board, store.state?.me), (now, before) => {
    if (before && !now) turnEnded(rope);
    if (now && !before) autopass.myTurnAt = Date.now();
  });
}

/**
 * Pass until the end of the turn (Enter, Ctrl+E, »), for the prompt on screen. Refused in the first
 * moment of your own turn; returns whether it was sent.
 */
export function passTurn(now = Date.now()) {
  const st = store.state;
  if (ourTurn(st?.board, st?.me) && now - autopass.myTurnAt < TURN_GUARD_MS) {
    autopass.reason = 'Your turn just began';
    return false;
  }
  seatPassTurn(store.prompt?.decision ?? null);
  return true;
}

/**
 * Resolve All: Forge's yield until the stack is empty (yields.js), which passes now and goes on
 * passing until nothing is left on the stack, whatever is added meanwhile. Forge still asks
 * anything that needs a decision. Only with something on the stack and priority to pass.
 */
export function resolveAll() {
  const p = store.prompt, stack = store.state?.board?.stack ?? [];
  if (p?.input !== 'InputPassPriority' || !p.okEnabled || !stack.length) return false;
  handledPrompt = p;
  clear();
  Object.assign(lastPress, { seq: p.seq ?? null, decision: p.decision ?? null, at: Date.now() });
  seatYield({ stack: true }, p.decision ?? null);
  return true;
}

/** Passes until `phase` of player `playerId`'s turn (Forge's yield marker), passing the priority held now. */
export function yieldUntil(playerId, phase) {
  if (!canYieldTo(phase)) return false;
  const p = store.prompt;
  const holding = p?.input === 'InputPassPriority' && p.okEnabled;
  if (holding) { handledPrompt = p; clear(); Object.assign(lastPress, { seq: p.seq ?? null, decision: p.decision ?? null, at: Date.now() }); }
  seatYield({ player: playerId, phase }, holding ? p.decision ?? null : null);
  return true;
}

/** Ends the seat's yield, so Forge asks again at the next priority. */
export function stopYield() {
  seatYield('none');
}

/**
 * Passes the prompt on screen, as the pass button, Space and OK do. When passing would lose floating
 * mana (Options → Prompts' warning, forgePrefs.js warnsManaLost), the first press warns and a second
 * press of the same prompt passes, as Forge's own lost-mana prompt asks before passing.
 */
export function passNow() {
  const p = store.prompt;
  if (!p?.okEnabled) return;
  if (warnsManaLost(p, store.state, store.settings) && autopass.manaWarned !== p) {
    autopass.manaWarned = p;
    autopass.reason = 'Floating mana will be lost · pass again to pass';
    pauseAutopass();
    return;
  }
  pass(false);
}
