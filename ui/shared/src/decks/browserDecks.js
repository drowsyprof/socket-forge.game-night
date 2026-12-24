// The decks of a player who isn't the server's admin. The server keeps decks only for its admin, so
// the ones that anyone else makes are kept in their browser, and are sent to a lobby by their cards.
// The deck list, the gallery and the editor show them beside the server's, by ids like `browser:3`.
import { kindOf, sectionsMessage, saveMessage, SECTIONS } from './deckEdit.js';

const KEY = 'gn-own-decks';
export const MAX_DECKS = 50;
export const SOURCE = 'Your decks';

/** A deck on the player's own server, while they play on someone else's (`own:<its id there>`). */
export const onOwnServer = id => typeof id === 'string' && id.startsWith('own:');
export const ownId = id => id.slice('own:'.length);

export const inBrowser = id => typeof id === 'string' && id.startsWith('browser:');

/** The decks kept here: [{ id, name, kind, sections, tags, keyCards, modified }]. */
export function readDecks(storage = globalThis.localStorage) {
  try {
    const list = JSON.parse(storage?.getItem(KEY) ?? '[]');
    return Array.isArray(list) ? list.filter(d => d && inBrowser(d.id) && d.sections) : [];
  } catch { return []; }
}

function write(list, storage) {
  try { storage?.setItem(KEY, JSON.stringify(list)); return true; } catch { return false; }
}

/** Saves the editor's deck, over its own when it has one. Returns its id, or null when the browser won't keep it. */
export function saveDeck(deck, { storage = globalThis.localStorage, now = Date.now() } = {}) {
  const list = readDecks(storage);
  let id = list.some(d => d.id === deck.id) ? deck.id : null;
  if (!id) {
    if (list.length >= MAX_DECKS) return null;
    id = `browser:${Math.max(0, ...list.map(d => Number(d.id.slice('browser:'.length)) || 0)) + 1}`;
  }
  const { name, kind, tags, keyCards } = saveMessage(deck);
  const sections = Object.fromEntries(SECTIONS.map(s => [s, (deck.sections?.[s] ?? []).map(c => ({ ...c }))]));
  const entry = { id, name, kind, sections, tags, keyCards, modified: now };
  return write(list.some(d => d.id === id) ? list.map(d => (d.id === id ? entry : d)) : [...list, entry], storage) ? id : null;
}

export const deleteDeck = (id, storage = globalThis.localStorage) => write(readDecks(storage).filter(d => d.id !== id), storage);

/** A deck as the server's `deck` describes one, for the editor. */
export const asDeck = d => ({ ...d, editable: true });

/** A deck by its cards, as a lobby takes one. */
export const asDecklist = d => ({ name: d.name, sections: sectionsMessage(d), tags: d.tags ?? [], keyCards: d.keyCards ?? [] });

/**
 * A deck as the server lists one: its colors and key card come from the cards the editor put in it.
 * Whether it is legal is the server's to say, when the lobby gets it.
 */
export function asListed(d) {
  const commander = kindOf(d.kind).commander;
  const commanders = commander ? d.sections.Commander ?? [] : [];
  const cards = [...commanders, ...(d.sections.Main ?? [])];
  const byName = name => cards.find(c => c.name === name);
  const key = byName(d.keyCards?.[0]) ?? commanders[0] ?? cards.filter(c => c.group === 'creature').sort((a, b) => (b.mv ?? 0) - (a.mv ?? 0))[0]
    ?? cards.find(c => c.group !== 'land') ?? cards[0];
  return {
    id: d.id, name: d.name || 'Untitled deck', source: SOURCE, format: commander ? 'commander' : 'constructed', editable: true, modified: d.modified,
    tags: d.tags ?? [], legal: [d.kind], unchecked: true,
    colors: 'WUBRG'.split('').filter(c => cards.some(x => (x.colors ?? '').includes(c))).join(''),
    cards: cards.reduce((n, c) => n + (c.count ?? 1), 0),
    ...(commanders.length ? { commanders: commanders.map(c => c.name) } : {}),
    ...(key ? { keyCard: { name: key.name, set: key.set } } : {}),
  };
}
