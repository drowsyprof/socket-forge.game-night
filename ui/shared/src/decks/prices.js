// Card prices in US dollars for the deck editor, from Scryfall, which updates them daily. A printing is
// asked for by its set and collector number, and by its name when Scryfall has no price for that one.
// They are kept while the page is open.

const URL = 'https://api.scryfall.com/cards/collection';
/** Scryfall takes this many cards at a time, and asks for time between requests. */
const BATCH = 75, GAP_MS = 550;
/** How long to leave Scryfall alone after it couldn't be reached, so that every change of a deck doesn't wait for it. */
const RETRY_MS = 60_000;

const known = new Map();
let queue = Promise.resolve(), last = 0, retryAfter = 0;

const byName = p => `name:${p.name.toLowerCase()}`;
const keyOf = p => (p.set && p.number ? `${p.set}|${p.number}`.toLowerCase() : byName(p));

/** A Scryfall card's price, or null when it has none. */
export function priceOf(card) {
  for (const kind of ['usd', 'usd_foil', 'usd_etched']) {
    const price = Number.parseFloat(card?.prices?.[kind]);
    if (Number.isFinite(price)) return price;
  }
  return null;
}

async function ask(identifiers, fetchImpl) {
  const wait = last + GAP_MS - Date.now();
  if (wait > 0) await new Promise(done => setTimeout(done, wait));
  last = Date.now();
  const answer = await fetchImpl(URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ identifiers }), signal: AbortSignal.timeout(20_000) });
  if (!answer.ok) throw new Error(`Scryfall answered ${answer.status}.`);
  return (await answer.json()).data ?? [];
}

/** Asks for `printings` and keeps their prices. Returns those that were asked for by their number and have no price. */
async function askAll(printings, named, fetchImpl) {
  const again = [];
  for (let i = 0; i < printings.length; i += BATCH) {
    const batch = printings.slice(i, i + BATCH);
    const cards = await ask(batch.map(p => (!named && p.set && p.number ? { set: p.set.toLowerCase(), collector_number: String(p.number) } : { name: p.name })), fetchImpl);
    const found = new Map();
    for (const card of cards) {
      found.set(`${card.set}|${card.collector_number}`.toLowerCase(), priceOf(card));
      // Forge names a card with two faces by its front.
      for (const name of [card.name, card.name.split(' // ')[0]]) if (!found.has(`name:${name.toLowerCase()}`)) found.set(`name:${name.toLowerCase()}`, priceOf(card));
    }
    for (const p of batch) {
      const price = found.get(named ? byName(p) : keyOf(p)) ?? null;
      if (price === null && !named && p.set && p.number) again.push(p); else known.set(keyOf(p), price);
    }
  }
  return again;
}

async function fetchPrices(lines, fetchImpl) {
  const wanted = [...new Map(Object.values(lines).filter(p => !known.has(keyOf(p))).map(p => [keyOf(p), p])).values()];
  if (wanted.length) {
    if (Date.now() < retryAfter) throw new Error('it was asked a moment ago');
    try { await askAll(await askAll(wanted, false, fetchImpl), true, fetchImpl); } catch (error) { retryAfter = Date.now() + RETRY_MS; throw error; }
  }
  const prices = {};
  let value = 0;
  for (const [key, p] of Object.entries(lines)) {
    const price = known.get(keyOf(p));
    if (price === null) continue;
    prices[key] = price;
    value += price * (p.count ?? 1);
  }
  return { prices, value: Math.round(value * 100) / 100 };
}

/**
 * The prices of a deck's cards, from the `printings` of the server's deck check: { prices, value },
 * by the check's own keys, or { pricesProblem } when Scryfall can't be reached.
 */
export function pricesFor(lines, fetchImpl = fetch) {
  const next = queue.then(() => fetchPrices(lines, fetchImpl)).catch(error => ({ pricesProblem: `Scryfall couldn't be reached (${error.message}).` }));
  queue = next;
  return next;
}
