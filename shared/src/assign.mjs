// Rules for "assign" questions: dividing combat damage or another amount among targets, as Forge's own
// dialogs enforce them (VAssignCombatDamage, VAssignGenericAmount). The checks are ours: the server only
// checks an answer's shape (Answers.java), so the dialog and the LLM app (llm-player/src/seat.mjs) check
// the rules here, say what's wrong and offer a split that keeps to them.
//
// An assign question has `amount`, one option per target, and `rules`:
//   combat damage: { combat: true, defender, ordered, free }, and each option has `lethal`.
//     defender: the last option is the defending player, planeswalker or battle.
//     ordered:  each blocker needs lethal damage before the next gets any.
//     free:     any split is allowed.
//   another amount: { atLeastOne }, and each option has `max`.

/** Why these amounts aren't allowed, or '' if they are. */
export function problem(ask, amounts) {
  const opts = ask.options ?? [];
  const total = amounts.reduce((s, n) => s + n, 0);
  if (amounts.length !== opts.length || amounts.some(n => !Number.isInteger(n) || n < 0)) return 'Give one amount for each target.';
  const rules = ask.rules ?? {};
  if (!rules.combat) {
    for (let i = 0; i < opts.length; i++) {
      if (opts[i].max != null && amounts[i] > opts[i].max) return `${opts[i].label} can get at most ${opts[i].max}.`;
      if (rules.atLeastOne && amounts[i] < 1) return 'Every target must get at least 1.';
    }
    return total === ask.amount ? '' : `${ask.amount - total} left to assign.`;
  }
  if (total !== ask.amount) return `${ask.amount - total} left to assign.`;
  if (rules.free) return '';
  let leftAlive = false;
  for (let i = 0; i < opts.length; i++) {
    const defender = rules.defender && i === opts.length - 1;
    if (leftAlive && (rules.ordered || defender)) {
      if (amounts[i] > 0) return defender ? 'Assign lethal damage to every blocker before any goes past them.' : 'Assign lethal damage to each blocker before the next one.';
    } else if (amounts[i] < (opts[i].lethal ?? 0)) {
      leftAlive = true;
    }
  }
  return '';
}

/** A split the server accepts: lethal damage to each target in order with the rest to the last, or an even division. */
export function suggest(ask) {
  const opts = ask.options ?? [];
  const out = opts.map(() => 0);
  let left = ask.amount;
  if (ask.rules?.combat) {
    for (let i = 0; i < opts.length && left > 0; i++) {
      const d = Math.min(Math.max(0, opts[i].lethal ?? 0), left);
      out[i] = d;
      left -= d;
    }
    if (left > 0 && out.length) out[out.length - 1] += left;
    return out;
  }
  if (ask.rules?.atLeastOne) for (let i = 0; i < out.length && left > 0; i++) { out[i] = 1; left--; }
  // Deal the rest round the targets one at a time, skipping any that are full.
  for (let moved = true; left > 0 && moved;) {
    moved = false;
    for (let i = 0; i < out.length && left > 0; i++) {
      if (opts[i].max != null && out[i] >= opts[i].max) continue;
      out[i]++; left--; moved = true;
    }
  }
  return out;
}

/** True if one more may go to target k without breaking a limit (not the order rules, which `problem` reports). */
export function canAdd(ask, amounts, k) {
  const total = amounts.reduce((s, n) => s + n, 0);
  if (total >= ask.amount) return false;
  const max = ask.options[k].max;
  return max == null || amounts[k] < max;
}
