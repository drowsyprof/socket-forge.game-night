// Arena's turn timer (behavior only, as players describe it): each decision of yours on your own
// turn, and each block, gets a quiet allowance; then a fuse (the rope) burns for 30 seconds, and
// when it is out the game takes the default (pass, no attacks, no blocks). Each action you take
// adds a little to it. Every three of your turns finished without the rope showing earns an
// hourglass (at most three); a rope that burns out spends one for 30 seconds more first.
// Arena also concedes for a player who times out twice in a row; we don't, against Forge's AI.
import { reactive } from 'vue';

export const FUSE_MS = 30000, ACTION_MS = 5000, HOURGLASS_MS = 30000, TURNS_PER_HOURGLASS = 3, MAX_HOURGLASSES = 3;

export const rope = newRope();

export function newRope() {
  return reactive({ active: false, fuseAt: 0, end: 0, hourglasses: 0, cleanTurns: 0, ropedThisTurn: false });
}

/** Starts the allowance for a decision: the rope shows after `allowMs` and burns for FUSE_MS. */
export function startRope(r, now, allowMs) {
  r.active = true;
  r.fuseAt = now + allowMs;
  r.end = r.fuseAt + FUSE_MS;
}

export function stopRope(r) { r.active = false; }

/** An action: a little more time, but never a fuse longer than a fresh one. */
export function ropeAction(r, now) {
  if (!r.active) return;
  if (now < r.fuseAt) { r.fuseAt += ACTION_MS; r.end += ACTION_MS; return; }
  r.end = Math.min(r.end + ACTION_MS, now + FUSE_MS);
}

/**
 * Moves the clock to `now`: 'waiting' (allowance), 'burning' (rope showing), 'hourglass' (one
 * just spent), 'timeout' (take the default now) or 'none' (not running).
 */
export function tickRope(r, now) {
  if (!r.active) return 'none';
  if (now < r.fuseAt) return 'waiting';
  r.ropedThisTurn = true;
  if (now < r.end) return 'burning';
  if (r.hourglasses > 0) { r.hourglasses--; r.end = now + HOURGLASS_MS; return 'hourglass'; }
  r.active = false;
  return 'timeout';
}

/** One of your turns ended: three in a row without the rope earn an hourglass. */
export function turnEnded(r) {
  if (r.ropedThisTurn) r.cleanTurns = 0;
  else if (++r.cleanTurns >= TURNS_PER_HOURGLASS) { r.cleanTurns = 0; r.hourglasses = Math.min(MAX_HOURGLASSES, r.hourglasses + 1); }
  r.ropedThisTurn = false;
}

/** A new game: no hourglasses, no streak. */
export function resetRope(r) {
  Object.assign(r, { active: false, fuseAt: 0, end: 0, hourglasses: 0, cleanTurns: 0, ropedThisTurn: false });
}

/** The share of the rope left, 1 to 0, while it shows. */
export function ropeLeft(r, now) {
  if (!r.active || now < r.fuseAt) return 1;
  return Math.max(0, Math.min(1, (r.end - now) / FUSE_MS));
}
