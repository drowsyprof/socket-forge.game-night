// The decks on the server, as every screen lists them. The server knows Forge's formats. The marks of
// our own formats, a deck's authors and its token art are tags that our formats extension defines.
import { store } from '../store.js';
import { watch } from 'vue';
import { attempt, on, ownRequest } from '../connection.js';
import { SOURCE, asListed, readDecks } from './browserDecks.js';
import { listedTokens } from './hordeTokens.js';
import { forPage, formatsOf } from '@game-night/formats/tags';

/** The formats that Forge doesn't know. */
const OURS = ['creaturefeature', 'paupercommander', 'pendragon', 'hordedeck'];

/**
 * A listed deck as the screens use it. `formats` are the formats it is for: those its tags name, or
 * else those it is legal in. `valid` are the ones of them that it is legal in. The server can't tell
 * that for a format of ours from its list, so those are in `unknown`, and the game's own check decides.
 * A Horde deck's `cards` count its tokens too, which are in its tags.
 */
export function listed(deck) {
  const named = formatsOf(deck.tags ?? []);
  const formats = named.length ? named : deck.legal?.length ? deck.legal : [deck.format];
  return { ...forPage(deck), cards: (deck.cards ?? 0) + listedTokens(deck.tags), formats, valid: formats.filter(c => deck.legal?.includes(c)), unknown: formats.filter(c => deck.unchecked || OURS.includes(c)) };
}

// The menu needs the decks too: a format of ours opens once there is a deck for it.
on('welcome', () => attempt('listDecks'));

// On someone else's server, the decks saved on the player's own are there to play too.
let fromOwn = [];
watch(() => store.ownServer, async there => {
  if (!there) return;
  const { decks } = await ownRequest('listDecks').catch(() => ({ decks: [] }));
  fromOwn = decks.filter(d => d.editable).map(d => ({ ...d, id: `own:${d.id}`, source: SOURCE, editable: false, unchecked: true }));
  refreshDecks();
});

let sent = [];
on('decks', m => { sent = m.decks; refreshDecks(); });

/** Lists the server's decks again, with those that this browser keeps for a player who isn't its admin. */
export function refreshDecks() {
  const admin = store.welcome?.admin;
  store.decks = [
    ...(admin ? [] : [...readDecks().map(asListed), ...fromOwn]),
    ...sent.map(d => (!admin && d.source === 'My decks' ? { ...d, source: "Host's decks", editable: false } : d)),
  ].map(listed);
}

/** A deck of the list, by its id. */
export const deckById = id => store.decks.find(d => d.id === id) ?? null;
/** The card whose art stands for a deck: { name, set }, or null. */
export const artOf = deck => (deck?.keyCard ? { name: deck.keyCard.name, set: deck.keyCard.set } : null);
/** The colors of a deck as symbols, with C for none. */
export const pipsOf = deck => (deck?.colors || 'C').split('');
/** A listed deck by the name and colors that a lobby shows of it, for its art. */
export const deckNamed = shown => store.decks.find(d => d.name === shown?.name && d.colors === (shown.colors ?? d.colors)) ?? null;
