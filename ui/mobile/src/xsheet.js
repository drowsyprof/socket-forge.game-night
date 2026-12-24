// The mobile view's X sheet: a spell's X (the server's `purpose: 'x'` question, xpay.js) chosen with
// the thumb. A big X, − and +, a slider from Forge's least X to the most worth paying, a chip for
// every amount the seat can pay, and Pay. Typing is there, behind a tap on the number, so the
// keyboard never opens by itself. The desktop keeps AskDialog's X form.
import { maxPayable } from '../../shared/src/app/numbers.js';

/** The most chips the sheet lists; past it the slider and − + reach the rest. */
export const CHIPS_MAX = 12;

const isNumber = o => /^\d+$/.test(String(o?.label ?? '').trim());

/**
 * The X the sheet works in: `lo` Forge's least X, `hi` the top of the slider (the most worth paying,
 * else what the seat can pay, else Forge's top, at most 20 past `lo`), `most` maxPayable (or null)
 * and `capped` when the card's own limit set it.
 */
export function xRange(ask) {
  const nums = (ask?.options ?? []).filter(isNumber).map(o => Number(o.label));
  const lo = ask?.numbers?.min ?? (nums.length ? Math.min(...nums) : 0);
  const top = ask?.numbers?.max ?? (nums.length ? Math.max(...nums) : lo + 20);
  const most = maxPayable(ask);
  let hi = most ? most.n : typeof ask?.affordable === 'number' ? ask.affordable : Math.min(top, lo + 20);
  hi = Math.max(lo, Math.min(hi, top));
  return { lo, hi, most: most?.n ?? null, capped: !!most?.capped };
}

/** The X the sheet starts on: the most worth paying when known, else Forge's least. */
export function startX(ask) {
  const r = xRange(ask);
  return r.most ?? r.lo;
}

/** X moved by `delta`, kept within Forge's bounds (not the slider's: more than is worth paying is still allowed). */
export function nudgeX(ask, x, delta) {
  const lo = ask?.numbers?.min ?? xRange(ask).lo;
  const hi = ask?.numbers?.max ?? Math.max(xRange(ask).hi, x + delta);
  return Math.max(lo, Math.min(hi, x + delta));
}

/** The chips: every amount from `lo` the seat can pay, up to CHIPS_MAX of them, the last always the most worth paying. */
export function xChips(ask) {
  const { lo, hi } = xRange(ask);
  const out = [];
  for (let n = lo; n <= hi && out.length < CHIPS_MAX; n++) out.push(n);
  if (out.length && out[out.length - 1] !== hi) out[out.length - 1] = hi;
  return out;
}

/** The answer that pays X = n: its option where Forge lists one, else the number where the server takes one, else null. */
export function answerFor(ask, n) {
  const o = (ask?.options ?? []).find(o => isNumber(o) && Number(o.label) === n);
  if (o) return [o.i];
  const b = ask?.numbers;
  return b && n >= b.min && n <= b.max ? { number: n } : null;
}

/** The cost with X filled in: "{X}{R}" and 3 → "{3}{R}"; "{X}{X}{G}" and 2 → "{4}{G}". '' without a cost. */
export function costWithX(cost, n) {
  if (!cost) return '';
  const xs = (cost.match(/\{X\}/g) ?? []).length;
  if (!xs) return cost;
  const generic = (cost.match(/^\{(\d+)\}/)?.[1] ?? null);
  const rest = cost.replace(/\{X\}/g, '').replace(/^\{\d+\}/, '');
  const total = n * xs + (generic ? Number(generic) : 0);
  return (total || !rest ? `{${total}}` : '') + rest;
}

/** What Max means, in words: "Max 6: more gains this card nothing", or "Max 4: all you can pay". */
export function maxNote(ask) {
  const r = xRange(ask);
  if (r.most == null) return '';
  if (r.capped) return `Max ${r.most}: the most worth paying. You can pay ${ask.affordable}, but more gains this card nothing.`;
  return `Max ${r.most}: the most you can pay now, with your untapped mana and the mana floating.`;
}
