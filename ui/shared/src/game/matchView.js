// What the match screen shows for a cast, the stack and a hovered card, worked out from the
// host's prompt and state. Arena is the reference for behavior only; no code or assets copied.

// Inputs where Forge is putting a spell or ability on the stack: choosing its targets, then paying
// for it. The prompt's card is the spell; the screen holds it where the stack is, as Arena does.
const CASTING = new Set(['InputSelectTargets', 'InputPayMana', 'InputPayManaOfCostPayment']);

/** The card being cast for this prompt, shown at the top of the stack; null when there is none. */
export function castingCard(prompt) {
  if (!prompt || !CASTING.has(prompt.input)) return null;
  const c = prompt.card;
  return c && !c.hidden ? c : null;
}

// A card's place on the board, which stays when a face-down card is shown by the face it hides.
const BOARD = ['id', 'hidden', 'tapped', 'controller', 'zone', 'attachedTo', 'damage', 'sick', 'counters', 'token', 'faceDown'];

/**
 * A card as its player looks at it on hover or right-click. A face-down card the server sent with
 * `face` (only to a player Forge lets look at it, as its controller) shows that face, with its own
 * tapped state, damage and counters; `lookingUnder` marks it. Any other card is itself.
 */
export function lookUnder(c) {
  if (!c?.faceDown || !c.face) return c;
  const board = {};
  for (const k of BOARD) if (k in c) board[k] = c[k];
  return { ...c.face, ...board, lookingUnder: true };
}

/** Whether the prompt is choosing targets, so the client draws an arrow from the spell to the pointer. */
export function aiming(prompt) {
  return prompt?.input === 'InputSelectTargets' && !!castingCard(prompt);
}

/**
 * The prompt's caption: a short main line and Forge's own text above it. Forge's text for targets
 * is long ("Select any target to distribute damage to (2 more can be targeted)"), so the main line
 * comes from the input code and the selection's limits, as the combat captions do.
 */
export function caption(input, message, selection) {
  const parts = (message || '').split(/\n\s*\n/).map(t => t.trim()).filter(Boolean);
  const short = { InputAttack: 'Choose attackers.', InputBlock: 'Choose blockers.' }[input];
  if (short) return { main: short, sub: parts.join(' · ') };
  if (input === 'InputSelectTargets') {
    const max = selection?.max ?? 1, chosen = selection?.chosen?.length ?? 0;
    const main = max > 1 ? (chosen ? `Choose targets (${chosen} of up to ${max}).` : `Choose up to ${max} targets.`) : 'Choose a target.';
    return { main, sub: parts.join(' · ') };
  }
  return { main: parts[parts.length - 1] ?? '', sub: parts.slice(0, -1).join(' · ') };
}

/**
 * A curved arrow from (x1, y1) to (x2, y2) as an SVG path, bowed upward by `lift` pixels above the
 * higher end, so arrows from the right edge arc over the board.
 */
export function arcPath(x1, y1, x2, y2, lift = 60) {
  const r = n => Math.round(n * 10) / 10;
  const cx = (x1 + x2) / 2, cy = Math.min(y1, y2) - lift;
  return `M${r(x1)},${r(y1)} Q${r(cx)},${r(cy)} ${r(x2)},${r(y2)}`;
}

/**
 * The stack as drawn at the right edge: the top object in front, older ones fanned behind it up
 * and to the left, at most `shown` of them; the rest are counted.
 */
export function stackFan(stack, shown = 5) {
  const items = (stack ?? []).slice(0, shown).map((s, k) => ({ item: s, depth: k }));
  return { items, more: Math.max(0, (stack?.length ?? 0) - shown) };
}

/** Reminder panels for a card: one per counter type, one per keyword with Forge's reminder text. */
export function reminders(card) {
  if (!card) return [];
  const out = Object.entries(card.counters || {}).map(([name, n]) => ({ name: `${n} ${name} Counter${n > 1 ? 's' : ''}`, text: '' }));
  for (const k of card.keywords || []) out.push({ name: k.name, text: (k.reminder || '').replaceAll('{T}', '↻') });
  return out;
}

/**
 * Where the reminder panels for a raised hand card go, inside a box `boxWidth` wide: beside the
 * card on its right, or on its left when they would run off the edge. `rect` is the card's box
 * relative to the table.
 */
export function tipSide(rect, boxWidth, width = 240, gap = 10) {
  // The raised card is scaled 1.4 about its middle (style.css), so it reaches 20% past each side.
  const right = rect.left + rect.width * 1.2 + gap;
  if (right + width <= boxWidth) return { left: right };
  return { left: Math.max(0, rect.left - rect.width * 0.2 - gap - width) };
}

/**
 * The keep button on the opening hand: "Keep 6". The server says what keeping leaves (`mulligan` on
 * the prompt): Forge's London mulligan has already put cards on the bottom by the time it asks
 * again, so the hand on screen is usually the hand kept. Other buttons keep Forge's own label.
 */
export function keepLabel(prompt, handSize) {
  const ok = prompt?.ok || 'Keep';
  if (!/^keep$/i.test(ok)) return ok;
  return `Keep ${prompt?.mulligan?.keep ?? handSize}`;
}

/** The line under the keep button when keeping puts cards on the bottom (Forge's Houston rule). */
export function keepNote(prompt) {
  const n = prompt?.mulligan?.bottom ?? 0;
  return n > 0 ? `If you keep, you will put ${n} card${n > 1 ? 's' : ''} on the bottom of your library.` : '';
}

/**
 * The card a right-click in a question (AskDialog) is on, by its id: one of the question's own
 * cards (its options, through cardOf, which prefers the board's face-up copy), the cards it reveals,
 * or its source. Null for an id it hasn't, or a face-down card.
 */
export function askCard(id, ask, cardOf = o => o.card ?? null, source = null) {
  if (id == null || !ask) return null;
  const all = [...(ask.options ?? []).map(cardOf), ...(ask.revealed ?? []), source];
  const c = all.find(x => x && x.id === id);
  return c && !c.hidden ? c : null;
}
