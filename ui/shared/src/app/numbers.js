// A question of how much mana to pay (an X cost, Well of Lost Dreams): the server says the most the
// seat can pay now (`affordable`), and the dialog offers those amounts first. The others stay a
// click away, as do Forge's own "Other..." entry and any option that isn't a number.

const isNumber = o => /^\d+$/.test(String(o?.label ?? '').trim());

/** The options to show, and how many were held back as more than the seat can pay. */
export function payableOptions(ask, showAll = false) {
  const opts = ask?.options ?? [];
  if (showAll || typeof ask?.affordable !== 'number') return { options: opts, hidden: 0 };
  const options = opts.filter(o => !isNumber(o) || Number(o.label) <= ask.affordable);
  return { options, hidden: opts.length - options.length };
}

/**
 * The most worth paying, and the answer that picks it: what the seat can pay, or less where the card
 * gains nothing from more (`useful`: Chord of Calling finds no creature above the biggest in the
 * library). The answer is the option with that number, or, past Forge's list of numbers, the number
 * itself when the server takes one (`numbers`, Forge's bounds). `capped` says the card's limit set it.
 * Null when the server gave no `affordable`, or the most is less than Forge allows.
 */
export function maxPayable(ask) {
  if (typeof ask?.affordable !== 'number') return null;
  const b = ask.numbers;
  const capped = typeof ask.useful === 'number' && ask.useful < ask.affordable;
  let n = capped ? ask.useful : ask.affordable;
  if (b) n = Math.min(n, b.max);
  if (b && n < b.min) return null;
  const o = (ask.options ?? []).find(o => isNumber(o) && Number(o.label) === n);
  if (o) return { n, answer: [o.i], capped };
  return b ? { n, answer: { number: n }, capped } : null;
}
