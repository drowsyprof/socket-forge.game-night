// A player's mana pool as orbs for the board's lands row. The server sends the pool as amounts by
// mana letter (`player.mana`: W, U, B, R, G, C; see the protocol's Player). Each point of mana is
// an orb in its colour. A colour with more than PER_COLOR points, or a pool with more than MAX_ORBS
// orbs in all, shows one orb per colour with its amount on it instead, so the row stays narrow.
//
// Keys stay the same while a colour's amount changes (the first orb of a colour is always `W0`),
// so the board animates only the orbs that appear or go.
//
// While a seat pays a cost, the server sends the mana it has put towards it (`paying`, by letter):
// taken from the pool but not spent until the spell is done, and back in the pool if the payment is
// cancelled. Those orbs stay on the board, marked `paying`, so cancelling leaves the same orbs and
// spending takes them away.

export const ORDER = ['W', 'U', 'B', 'R', 'G', 'C'];
export const PER_COLOR = 3;
export const MAX_ORBS = 6;

const NAMES = { W: 'white', U: 'blue', B: 'black', R: 'red', G: 'green', C: 'colorless' };

/** The pool's colours with mana, in WUBRG order then colourless, then any letters the server adds later. */
function amounts(mana) {
  const out = [];
  if (!mana || typeof mana !== 'object') return out;
  const keys = [...ORDER.filter(k => k in mana), ...Object.keys(mana).filter(k => !ORDER.includes(k)).sort()];
  for (const k of keys) {
    const n = Math.floor(Number(mana[k]));
    if (n > 0) out.push([k, n]);
  }
  return out;
}

/** The mana in a pool, in all. */
export function poolTotal(mana) {
  return amounts(mana).reduce((s, [, n]) => s + n, 0);
}

/** Forge's inputs for paying mana, during which a click on the pool pays with it (Forge's useMana). */
export const PAY_INPUTS = new Set(['InputPayMana', 'InputPayManaOfCostPayment']);

/**
 * The orbs to draw for a pool: [{ key, color, count, paying }]. `color` is the mana letter; `count`
 * is how much mana the orb stands for, shown on it when more than 1; `paying` is true for mana put
 * towards the cost being paid (from `paying`, which is counted in with the pool).
 */
export function poolOrbs(mana, { paying = null, perColor = PER_COLOR, maxOrbs = MAX_ORBS } = {}) {
  const pay = new Map(amounts(paying));
  const total = { ...(mana || {}) };
  for (const [k, n] of pay) total[k] = (Math.floor(Number(total[k])) || 0) + n;
  const list = amounts(total);
  const single = list.reduce((s, [, n]) => s + n, 0) <= maxOrbs;
  const orbs = [];
  for (const [color, n] of list) {
    const p = Math.min(pay.get(color) ?? 0, n);
    if (single && n <= perColor) for (let i = 0; i < n; i++) orbs.push({ key: color + i, color, count: 1, paying: i < p });
    else if (p > 0 && p < n) orbs.push({ key: color + '0', color, count: p, paying: true }, { key: color + '1', color, count: n - p, paying: false });
    else orbs.push({ key: color + '0', color, count: n, paying: p > 0 });
  }
  return orbs;
}

/** The pool in words, for a title and screen readers: "Floating mana: 2 black, 1 red". Empty for none. */
export function poolLabel(mana, paying = null) {
  const words = list => list.map(([k, n]) => `${n} ${NAMES[k] ?? k}`).join(', ');
  const list = amounts(mana), pay = amounts(paying);
  if (!list.length && !pay.length) return '';
  return 'Floating mana: ' + (list.length ? words(list) : 'none') + (pay.length ? `; paying with ${words(pay)}` : '');
}
