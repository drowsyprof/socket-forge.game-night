// Scryfall lookups for the tile art editor: the art crop of a 'Name|SET' printing, and searches
// for other art. The editor shows Scryfall's images, the same art crops Forge's fetcher downloads.
// Lookups go in batches through /cards/collection (75 a request), so a menu of tiles is one request
// and Scryfall's rate limit is never hit; results are kept in browser storage.

const API = 'https://api.scryfall.com';
const STORE = 'gn-tile-art-scryfall';
let cache = {};
try { cache = JSON.parse(localStorage.getItem(STORE) || '{}'); } catch { /* storage unavailable */ }
const save = () => { try { localStorage.setItem(STORE, JSON.stringify(cache)); } catch { /* full */ } };

const front = name => name.split(' // ')[0].toLowerCase();
const artOf = c => (c.image_uris ?? c.card_faces?.[0]?.image_uris)?.art_crop ?? null;

/** What a card from Scryfall shows in the editor. */
export const pick = c => ({ art: `${c.name.split(' // ')[0]}|${c.set.toUpperCase()}`, url: artOf(c), name: c.name, set: c.set.toUpperCase(), setName: c.set_name, artist: c.artist ?? '' });

/** The lookup for 'Name|SET': { url, set, exact }, where exact is false when Scryfall has no such printing and shows another; null if unknown. */
export const known = art => cache[art];

async function collection(identifiers) {
  const r = await fetch(`${API}/cards/collection`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ identifiers }) });
  const j = await r.json();
  if (!j.data) throw new Error(j.details || 'Scryfall lookup failed');
  return j;
}
const pause = ms => new Promise(r => setTimeout(r, ms));

/** Looks up every art not looked up yet; resolves when all are known. */
export async function resolveArts(arts) {
  const todo = [...new Set(arts.filter(a => a && !(a in cache)))];
  const misses = [];
  for (let i = 0; i < todo.length; i += 75) {
    const chunk = todo.slice(i, i + 75);
    const j = await collection(chunk.map(a => { const [name, set] = a.split('|'); return set ? { name, set: set.toLowerCase() } : { name }; }));
    for (const a of chunk) {
      const [name, set] = a.split('|');
      const c = j.data.find(c => front(c.name) === name.toLowerCase() && (!set || c.set === set.toLowerCase()));
      if (c) cache[a] = { url: artOf(c), set: c.set.toUpperCase(), exact: true };
      else misses.push(a);
    }
    await pause(150);
  }
  // A printing Scryfall doesn't have: show the card's default printing, marked.
  for (let i = 0; i < misses.length; i += 75) {
    const chunk = misses.slice(i, i + 75);
    const j = await collection(chunk.map(a => ({ name: a.split('|')[0] })));
    for (const a of chunk) {
      const c = j.data.find(c => front(c.name) === a.split('|')[0].toLowerCase());
      cache[a] = c ? { url: artOf(c), set: c.set.toUpperCase(), exact: false } : { url: null, set: null, exact: false };
    }
    await pause(150);
  }
  if (todo.length) save();
}

/** Remembers a printing picked from a search, so it needs no lookup. */
export function remember(p) { cache[p.art] = { url: p.url, set: p.set, exact: true }; save(); }

/**
 * A search: one entry per distinct art (Scryfall's unique=art), paper cards only. Returns
 * { cards, next, total }; next() fetches the following page, or is null.
 */
export async function search(q, url = null) {
  const r = await fetch(url ?? `${API}/cards/search?unique=art&order=edhrec&q=${encodeURIComponent(`(${q}) -is:digital`)}`);
  const j = await r.json();
  if (!j.data) return { cards: [], next: null, total: 0, error: r.status === 404 ? 'Nothing found' : (j.details || 'Search failed') };
  return { cards: j.data.filter(artOf).map(pick), total: j.total_cards, next: j.has_more ? () => search(q, j.next_page) : null };
}
