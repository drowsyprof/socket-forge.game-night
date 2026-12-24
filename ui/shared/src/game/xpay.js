// A spell's X, or an ability's paid as something resolves (the server's `purpose: 'x'` question). The form offers 0 to 3 where the seat can pay
// them, a box for any number with a stepper whose >> fills in the most worth paying, and counting X
// out by tapping for a spell the player is casting themselves (`byPlayer`), with Forge's own
// actions: Forge asks X before its payment opens (601.2b, then 601.2g) and nothing can tap for mana
// while it asks, so the client cancels the cast (an empty answer: Forge rolls it back), the player
// taps for mana as they may whenever they have priority (605.3a), picks which floating mana goes to
// the spell, and "Pay N" casts it again (a click on the card), answers X with N and spends the
// picked mana (the `mana` action, as clicks on Forge's mana pool). Forge checks every point; what is
// left unpaid stays on the payment for the player. A number picked in the form pays with Forge's
// Auto once the payment opens (xCounter).

/** The open X question, or null. */
export const xQuestion = ask => ask?.purpose === 'x' ? ask : null;

/** The most amounts the X form lists; higher ones go through the number box or Manual. */
export const X_LISTED = 3;

/**
 * The amounts the X form lists: 0 to X_LISTED, only those the seat can pay (`affordable`), never
 * Forge's "Other..." (the number box does that). All of 0 to X_LISTED when the server gave no `affordable`.
 */
export function xAmounts(ask) {
  const top = typeof ask?.affordable === 'number' ? Math.min(X_LISTED, ask.affordable) : X_LISTED;
  return (ask?.options ?? []).filter(o => /^\d+$/.test(String(o.label).trim()) && Number(o.label) <= top);
}

/**
 * The answer for a number typed into the form's box, or null when it isn't one the question takes:
 * a whole number within Forge's bounds (`numbers`), or else one of the listed numbers.
 */
export function typedAnswer(ask, text) {
  const s = String(text ?? '').trim();
  if (!/^\d+$/.test(s)) return null;
  const n = Number(s);
  const b = ask?.numbers;
  if (b) return n >= b.min && n <= b.max ? { number: n } : null;
  const o = (ask?.options ?? []).find(o => String(o.label).trim() === s);
  return o ? [o.i] : null;
}

/**
 * The X form's stepper, << < [X] > >>: the box's new text after a press. `<<` (step 'min') sets
 * Forge's least X, `<` and `>` ('down', 'up') move by one within Forge's bounds (`numbers`; 0 to 99
 * without them), and `>>` ('max') sets `max`, the most worth paying (numbers.js maxPayable), when
 * there is one. A box that isn't a number counts as Forge's least.
 */
export function stepX(ask, text, step, max = null) {
  const lo = ask?.numbers?.min ?? 0, hi = ask?.numbers?.max ?? 99;
  const s = String(text ?? '').trim();
  const now = /^\d+$/.test(s) ? Number(s) : lo;
  let n = now;
  if (step === 'min') n = lo;
  else if (step === 'down') n = now - 1;
  else if (step === 'up') n = /^\d+$/.test(s) ? now + 1 : lo;
  else if (step === 'max' && typeof max === 'number') n = max;
  return String(Math.max(lo, Math.min(hi, n)));
}

/** The Pay button while counting: "Pay N", and the symbols the picked mana can't pay. */
export function manualButton(manual) {
  if (!manual) return null;
  const picked = Object.values(manual.picked).reduce((s, n) => s + n, 0);
  if (!picked) return { label: 'Pick mana to pay', enabled: false, title: `Tap lands for mana, then click the floating mana to put towards ${manual.card.name}` };
  if (!manual.missing.length) return { label: `Pay ${manual.x}`, enabled: true, title: `Cast ${manual.card.name} with X = ${manual.x}, paying with the picked mana` };
  const needs = manual.missing.join('');
  return { label: `Pay ${manual.x} · needs ${needs}`, enabled: true, title: `The picked mana can't pay ${needs}. Pay it yourself when Forge's payment opens.` };
}

/**
 * The orbs while counting: the pool split into the mana not picked (`mana`) and the picked mana,
 * drawn as the mana being paid with (`paying`). A picked amount never shows more than the pool has.
 */
export function manualOrbs(pool, manual) {
  if (!manual) return { mana: pool ?? {}, paying: null };
  const mana = { ...(pool ?? {}) }, paying = {};
  for (const [k, n] of Object.entries(manual.picked)) {
    const p = Math.min(Math.floor(Number(n)) || 0, Math.floor(Number(mana[k])) || 0);
    if (p > 0) { paying[k] = p; mana[k] -= p; }
  }
  return { mana, paying: Object.keys(paying).length ? paying : null };
}

// ---------- Counting X out by tapping ----------

/** The mana letters, in Forge's order (ManaAtom.MANATYPES). */
export const LETTERS = ['W', 'U', 'B', 'R', 'G', 'C'];

/**
 * A cost with X, as a card's `cost` writes it ("{X}{1}{R}"): its coloured symbols, each with the
 * letters that may pay it (hybrid {R/G} either, Phyrexian {B/P} its colour, {2/W} its colour), the
 * generic part (snow {S} counted as generic) and how many X's it has. Null when it has no X.
 */
export function xCost(cost) {
  const symbols = String(cost ?? '').match(/\{[^}]+\}/g) ?? [];
  const needs = [];
  let generic = 0, xCount = 0;
  for (const sym of symbols) {
    const s = sym.slice(1, -1).toUpperCase();
    if (s === 'X') xCount++;
    else if (/^\d+$/.test(s)) generic += Number(s);
    else if (s === 'S') generic += 1;
    else {
      const letters = s.split('/').filter(p => LETTERS.includes(p));
      if (letters.length) needs.push({ letters, symbol: sym });
    }
  }
  return xCount ? { needs, generic, xCount } : null;
}

/**
 * The X that mana pays for, colours counted: `units` are the picked mana, one letter per point. The
 * cost's coloured symbols each take a point that can pay them, matched so that as many as possible
 * are paid (Kuhn's augmenting paths); the points left pay the generic part and then X, split over
 * the X's in it ({X}{X}{R} takes two for each), within Forge's bounds. A symbol no point can pay is
 * `missing`: it is left on Forge's payment for the player, and X is worked out as though it were paid.
 */
export function payableX(units, { needs, generic, xCount }, min = 0, max = 99) {
  const unitFor = needs.map(() => -1), needOf = units.map(() => -1);
  const augment = (n, seen) => {
    for (let u = 0; u < units.length; u++) {
      if (seen[u] || !needs[n].letters.includes(units[u])) continue;
      seen[u] = true;
      if (needOf[u] < 0 || augment(needOf[u], seen)) { needOf[u] = n; unitFor[n] = u; return true; }
    }
    return false;
  };
  let matched = 0;
  for (let n = 0; n < needs.length; n++) if (augment(n, units.map(() => false))) matched++;
  const missing = needs.filter((_, n) => unitFor[n] < 0).map(x => x.symbol);
  const x = Math.floor((units.length - matched - generic) / Math.max(1, xCount));
  return { x: Math.max(min, Math.min(max, x)), missing };
}

/** The pool now, by letter, with what was picked updated: new mana is picked as it arrives, and picks shrink with mana that has gone. */
export function followPool(before, picked, now) {
  const out = { ...picked };
  for (const k of LETTERS) {
    const was = Math.floor(Number(before?.[k])) || 0, is = Math.floor(Number(now?.[k])) || 0;
    if (is > was) out[k] = (out[k] ?? 0) + is - was;
    if (out[k] !== undefined) out[k] = Math.min(out[k], is);
    if (!out[k]) delete out[k];
  }
  return out;
}

/**
 * Counting X out and paying it, as the client does with Forge's own actions. `actions` are the seat's:
 * `clickCard(id)`, `ok(decision)`, `payWithMana(letter)` and `answer(id, value)` (seatActions.js). Feed
 * it every state (`state(state)`), prompt (`prompt(p)`) and question (`ask(a)`, true when it answered
 * it); `view()` is what the board and the Pay button show: the card, the picked mana by letter, the X
 * it pays for and the coloured symbols it can't pay (`missing`), or null.
 */
export function xCounter(actions) {
  const { answer } = actions;
  let count = null;   // counting: { card, cost, min, max, pool, picked, turn, phase }
  let paying = null;  // paying a spell's X once its payment opens: { cardId, x, spend, stage }
  const units = picked => LETTERS.flatMap(k => Array(picked[k] ?? 0).fill(k));
  const me = state => state?.board?.players?.find(p => p.id === state.me) ?? null;
  return {
    view() {
      if (!count) return null;
      const { x, missing } = payableX(units(count.picked), count.cost, count.min, count.max);
      return { card: count.card, picked: { ...count.picked }, x, missing };
    },
    /** Whether the X question may be counted out by tapping: a spell the player is casting themselves, with X in its cost, and no convoke, improvise or delve, which pay during Forge's payment. */
    canCount(a) {
      return !!(a?.purpose === 'x' && a.byPlayer && a.card && xCost(a.card.cost)
        && !(a.card.keywords ?? []).some(k => /^(convoke|improvise|delve)$/i.test(String(k?.name ?? k))));
    },
    /** Starts counting: the cast is cancelled, and the mana floating now is not picked. */
    start(a, state) {
      const cost = xCost(a.card.cost);
      answer(a.id, []);
      const p = me(state);
      count = { card: { id: a.card.id, name: a.card.name }, cost, min: a.numbers?.min ?? 0, max: a.numbers?.max ?? 99,
        pool: { ...(p?.mana ?? {}) }, picked: {}, turn: state?.board?.turn, phase: state?.board?.phase };
      paying = null;
    },
    /** A number answered for X in the form: Forge's Auto pays it once the payment opens. */
    answered(a) { if (a?.purpose === 'x' && a.card) paying = { cardId: a.card.id, auto: true, stage: 'pay' }; },
    state(state) {
      if (!count) return;
      const g = state?.board;
      if (!g || g.turn !== count.turn || g.phase !== count.phase) { count = null; return; }
      const now = me(state)?.mana ?? {};
      count.picked = followPool(count.pool, count.picked, now);
      count.pool = { ...now };
    },
    pick(letter, delta) {
      if (!count || !LETTERS.includes(letter)) return;
      const n = (count.picked[letter] ?? 0) + Math.sign(delta);
      count.picked = { ...count.picked, [letter]: Math.max(0, Math.min(Math.floor(Number(count.pool[letter])) || 0, n)) };
      if (!count.picked[letter]) delete count.picked[letter];
    },
    cancel() { count = null; },
    /** Pay: casts the card again, as a click on it does; its X question and payment are answered as they come. */
    pay() {
      if (!count) return;
      const { x } = payableX(units(count.picked), count.cost, count.min, count.max);
      paying = { cardId: count.card.id, x, spend: { ...count.picked }, stage: 'cast' };
      count = null;
      actions.clickCard(paying.cardId);
    },
    ask(a) {
      if (!paying || paying.stage !== 'cast' || a?.purpose !== 'x' || a.card?.id !== paying.cardId) return false;
      paying.stage = 'pay';
      answer(a.id, a.numbers ? { number: paying.x } : [a.options.find(o => String(o.label).trim() === String(paying.x))?.i ?? 0]);
      return true;
    },
    prompt(p) {
      if (!paying || paying.stage !== 'pay') return;
      if (p?.input === 'InputPassPriority') { paying = null; return; } // cast, or cancelled
      if (!/^InputPayMana/.test(p?.input ?? '') || p.card?.id !== paying.cardId) return; // targets and the like come first
      const pay = paying;
      paying = null;
      if (pay.auto) { if (p.okEnabled) actions.ok(p.decision); return; }
      // The picked mana, as clicks on Forge's mana pool spend it; Forge checks each.
      for (const k of LETTERS) for (let i = 0; i < (pay.spend[k] ?? 0); i++) actions.payWithMana(k);
    },
  };
}
