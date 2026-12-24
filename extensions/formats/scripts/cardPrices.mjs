// Card prices in US dollars, from Scryfall (its card collection endpoint, prices updated daily), for our
// precon standards (../src/precons.mjs). A printing is asked for by Scryfall
// set code and collector number (`scryfall` in Socket Forge's answer), or by name when it has none or Scryfall
// doesn't know it; its price is Scryfall's `usd`, else its foil or etched price. Prices are kept a week,
// in memory and in a file.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export const URL = 'https://api.scryfall.com/cards/collection';
/** Scryfall takes at most this many identifiers a request, and asks for no more than two requests a second. */
export const BATCH = 75, GAP_MS = 550;
const KEEP_MS = 7 * 24 * 3600 * 1000, RETRY_MS = 60 * 1000;

/** A printing's key: "set|number", or "name:<name>" when it has no Scryfall printing. */
export const keyOf = p => (p.set && p.number ? `${p.set.toLowerCase()}|${String(p.number).toLowerCase()}` : `name:${p.name.toLowerCase()}`);
const nameKey = p => `name:${p.name.toLowerCase()}`;

/** A Scryfall card's price: `usd`, else `usd_foil`, else `usd_etched`; null when it has none. */
export function priceOf(card) {
  for (const k of ['usd', 'usd_foil', 'usd_etched']) {
    const v = Number.parseFloat(card?.prices?.[k]);
    if (Number.isFinite(v)) return v;
  }
  return null;
}

/** The request body: each printing by set and collector number, or by name (`byName`, or when it has no printing). */
export function identifiers(batch, byName) {
  return { identifiers: batch.map(p => (!byName && p.set && p.number ? { set: p.set.toLowerCase(), collector_number: String(p.number) } : { name: p.name })) };
}

/**
 * Puts a response's prices into `known`, by each asked printing's key, and returns the printings asked
 * by set and number that Scryfall didn't find or has no price for, to ask again by name. A card asked by
 * name and not found, or with no price, is known to have none.
 */
export function apply(known, response, batch, byName, now) {
  const bySet = new Map(), byCardName = new Map();
  for (const c of response?.data ?? []) {
    const usd = priceOf(c);
    if (c.set && c.collector_number) bySet.set(`${c.set.toLowerCase()}|${c.collector_number.toLowerCase()}`, usd);
    if (c.name) {
      byCardName.set(`name:${c.name.toLowerCase()}`, usd);
      // A card with faces is found by its front face's name, as Forge names it.
      const slash = c.name.indexOf(' // ');
      if (slash > 0 && !byCardName.has(`name:${c.name.slice(0, slash).toLowerCase()}`)) byCardName.set(`name:${c.name.slice(0, slash).toLowerCase()}`, usd);
    }
  }
  const again = [];
  for (const p of batch) {
    const asSet = !byName && p.set && p.number;
    const usd = (asSet ? bySet : byCardName).get(asSet ? keyOf(p) : nameKey(p)) ?? null;
    if (asSet && usd == null) again.push(p);
    else known.set(keyOf(p), { usd, at: now });
  }
  return again;
}

/**
 * @param {string|null} file where prices are kept between runs, or null for memory only
 * @param {typeof fetch} fetchImpl
 */
export function cardPrices(file = null, { fetchImpl = fetch, clock = Date.now, sleep = ms => new Promise(r => setTimeout(r, ms)) } = {}) {
  const known = new Map();
  let loaded = false, retryAfter = 0, lastProblem = '', lastPost = 0, queue = Promise.resolve();
  const load = () => {
    if (loaded || !file) { loaded = true; return; }
    loaded = true;
    try { for (const [k, v] of Object.entries(JSON.parse(readFileSync(file, 'utf8')))) known.set(k, v); } catch { /* none yet */ }
  };
  const save = () => {
    if (!file) return;
    try {
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file + '.tmp', JSON.stringify(Object.fromEntries(known)));
      renameSync(file + '.tmp', file);
    } catch { /* kept in memory */ }
  };
  async function post(body) {
    const wait = lastPost + GAP_MS - clock();
    if (wait > 0) await sleep(wait);
    lastPost = clock();
    const res = await fetchImpl(URL, { method: 'POST', headers: { 'User-Agent': 'ForgeGameNight/1.0', Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) });
    if (res.status !== 200) throw new Error(`Scryfall answered ${res.status}.`);
    return res.json();
  }
  async function fetchAll(asked, now) {
    const byName = [];
    for (let i = 0; i < asked.length; i += BATCH) {
      const batch = asked.slice(i, i + BATCH);
      byName.push(...apply(known, await post(identifiers(batch, false)), batch, false, now));
    }
    for (let i = 0; i < byName.length; i += BATCH) {
      const batch = byName.slice(i, i + BATCH);
      apply(known, await post(identifiers(batch, true)), batch, true, now);
    }
  }
  /** Each printing's price (null when Scryfall has none), by keyOf. Asks Scryfall for those not known this week; throws when it can't be reached. */
  async function prices(printings) {
    load();
    const now = clock();
    const wanted = new Map();
    for (const p of printings) {
      const k = known.get(keyOf(p));
      if ((!k || now - k.at > KEEP_MS) && !wanted.has(keyOf(p))) wanted.set(keyOf(p), p);
    }
    if (wanted.size) {
      // After a failure, Scryfall isn't asked again for a minute, so each deck check doesn't wait on it.
      if (now < retryAfter) throw new Error(lastProblem);
      try { await fetchAll([...wanted.values()], now); }
      catch (e) { retryAfter = now + RETRY_MS; lastProblem = e.message; throw e; }
      save();
    }
    return new Map(printings.map(p => [keyOf(p), known.get(keyOf(p))?.usd ?? null]));
  }
  // One request at a time, in order.
  return { prices: printings => (queue = queue.then(() => prices(printings), () => prices(printings))) };
}

/** Adds each card's price to a deck's lines (DeckLines), or `pricesProblem`. */
export async function priceLines(f, priced) {
  if (!f?.cards?.length) return f;
  const asked = f.cards.map(c => ({ name: c.name, ...(c.scryfall ?? {}) }));
  try {
    const usd = await priced.prices(asked);
    f.cards.forEach((c, i) => { const p = usd.get(keyOf(asked[i])); if (p != null) c.price = p; });
  } catch (e) { f.pricesProblem = `Scryfall couldn't be reached (${e.message}).`; }
  return f;
}
