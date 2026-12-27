// The end of a lobby's draft. Everyone builds their deck, and finishing it saves it to their own decks
// and says so to the lobby (`ready`). Once every deck is in, the leader is asked whether to play an event
// with them (DraftEnd.vue). The lobby then still has the decks, for one table or for an event later.
import { reactive } from 'vue';
import { store, toast } from '../store.js';
import { attempt, on, request } from '../connection.js';
import { leads, me, mySeat, startLobby } from '../lobby/lobbies.js';
import * as browser from '../decks/browserDecks.js';
import { newDeck, saveMessage } from '../decks/deckEdit.js';
import { keepsHere } from '../decks/deckScreens.js';
import { refreshDecks } from '../decks/decks.js';
import { EVENT_LENGTH, POOLS } from './limited.js';

/**
 * What this page has done about the draft: { lobby: the lobby's code, deck: the id of the saved deck, name,
 * finished, asked, aiSaved }. It outlives a reload, so nobody is asked twice and no deck is saved twice.
 */
export const draftEnd = reactive({});
const KEY = 'gn-draft-end';

function remember(change) {
  Object.assign(draftEnd, { lobby: store.lobby.code }, change);
  try { sessionStorage.setItem(KEY, JSON.stringify(draftEnd)); } catch { /* it is asked again after a reload */ }
}

function forget() {
  for (const k of Object.keys(draftEnd)) delete draftEnd[k];
  try { sessionStorage.removeItem(KEY); } catch { /* nothing is kept */ }
}

/** Takes up what a page that was reloaded had done, if it is about this lobby's draft. */
function recall() {
  if (draftEnd.lobby === store.lobby?.code) return;
  let kept = null;
  try { kept = JSON.parse(sessionStorage.getItem(KEY) ?? 'null'); } catch { /* nothing is kept */ }
  if (kept?.lobby === store.lobby?.code) Object.assign(draftEnd, kept);
  else forget();
}

/** What the draft is called, by what was drafted and the day: "Dominaria draft, Dec 27". */
export function draftName(setup, now = new Date()) {
  const { product, pool } = setup?.draft ?? {};
  const of = pool === 'Import' ? 'Cube' : product || (pool && pool !== 'Full' ? POOLS[pool]?.name : null) || 'Booster';
  return `${of} draft, ${now.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
}

/** The seats that play, and whether each one's deck is finished. Forge's AIs' always are. */
const playing = lobby => lobby.seats.filter(s => s.for !== 'closed');
export function decksIn(lobby) {
  return playing(lobby).every(s => {
    if (s.for === 'ai') return true;
    const p = lobby.players.find(x => x.id === s.player);
    return !!p?.here && !!p.deck && p.ready;
  });
}

/** Whether everyone's drafted deck is in and nothing has been started with them yet. */
const waiting = lobby => !!lobby?.drafted && lobby.state === 'setup' && !lobby.tournament && decksIn(lobby);
/** Whether to ask the leader now what to play. */
export const asksLeader = () => leads() && !draftEnd.asked && waiting(store.lobby);
/** Whether this player has a drafted deck that they haven't finished. */
export const building = () => !!store.lobby?.drafted && store.lobby.state === 'setup' && !!mySeat() && !!store.drafted && !draftEnd.finished;
/** What everyone else reads meanwhile, or ''. */
export function leaderChooses() {
  const { lobby } = store;
  return waiting(lobby) && !leads() ? `Every deck is in. ${lobby.players.find(p => p.id === lobby.leader)?.name ?? 'The leader'} chooses what to play.` : '';
}

/**
 * What the leader is offered: `event` with three or more, and `table` for one game, which comes first after
 * a Commander draft. Two play a match against each other.
 */
export function offers(lobby, game) {
  const n = playing(lobby).length;
  if (n < 3) return ['match'];
  return game.commander && n <= 6 ? ['table', 'event'] : ['event'];
}

/** Starts what the leader chose: { kind: 'event' | 'match' | 'table', system, games }. */
export async function playDrafted({ kind, system = 'swiss', games = EVENT_LENGTH }) {
  const setup = kind === 'event' ? { kind: 'tournament', tournament: { system }, games } : { kind: 'game', games: kind === 'match' ? EVENT_LENGTH : 1 };
  if (!await attempt('changeLobby', { setup })) return;
  notNow();
  await startLobby();
}

/** Back to the lobby with the decks. */
export const notNow = () => remember({ asked: true });

/**
 * Saves a drafted deck among the player's own: with Forge's decks for the admin, else in this browser.
 * `id` is the deck to save over. Another deck keeps its name, and this one gets a number. Resolves with its id.
 */
async function saveOwn({ id = null, name, sections }) {
  const deck = { ...newDeck(store.lobby.setup.mode === 'commanderDraft' ? 'commander' : 'constructed'), id };
  deck.sections = Object.fromEntries(Object.keys(deck.sections).map(s => [s, sections[s] ?? []]));
  for (let n = 1; ; n++) {
    deck.name = n > 1 ? `${name} (${n})` : name;
    if (keepsHere()) {
      if (browser.readDecks().some(d => d.name === deck.name && d.id !== id)) continue;
      const saved = browser.saveDeck(deck);
      if (!saved) throw new Error("This browser won't keep another deck. Delete one first.");
      refreshDecks();
      return { id: saved, name: deck.name };
    }
    try { return { id: (await request('saveDeck', saveMessage(deck))).id, name: deck.name }; } catch (error) {
      if (error.code !== 'deckExists' || n > 50) throw error;
    }
  }
}

/** Finishes this player's deck: the lobby gets it, it is saved among their own, and they are ready. Resolves with whether the lobby has it. */
export async function finishDeck({ name, main, commander }) {
  const title = name?.trim() || draftName(store.lobby.setup);
  try {
    await request('chooseDeck', { deck: { name: title, sections: { Main: main, ...(commander?.length ? { Commander: commander } : {}) } } });
  } catch (error) { toast(error.message, 'error'); return false; }
  try {
    const saved = await saveOwn({ id: savedDeck(), name: title, sections: store.drafted.sections });
    remember({ deck: saved.id, name: saved.name });
    toast(`Saved ${saved.name} ${keepsHere() ? 'in this browser' : 'in your decks'}.`);
  } catch (error) { toast(`Your deck wasn't saved: ${error.message}`, 'error'); }
  remember({ finished: true });
  if (mySeat() && !me()?.ready) await attempt('ready', { ready: true });
  return true;
}

/** The id of the deck this draft was saved as, unless it is gone since. */
function savedDeck() {
  const { deck } = draftEnd;
  return deck && (keepsHere() ? browser.readDecks() : store.decks).some(d => d.id === deck) ? deck : null;
}

/** Whether the admin can save the decks that Forge's AIs drafted. */
export const savesAis = () => !!store.welcome?.admin && !!store.lobby?.drafted && store.lobby.state === 'setup' && store.lobby.seats.some(s => s.for === 'ai');

/** Saves the decks that Forge's AIs drafted. */
export async function saveAis() {
  let saved = 0;
  try {
    const { decks } = await request('draftedDecks');
    for (const d of decks) {
      await saveOwn({ name: `${draftName(store.lobby.setup)}, ${store.lobby.seats[d.seat]?.name || `AI ${d.seat + 1}`}`, sections: d.sections });
      saved++;
    }
    remember({ aiSaved: true });
    toast(`Saved ${saved} AI ${saved === 1 ? 'deck' : 'decks'} in your decks.`);
  } catch (error) { toast(saved ? `Saved ${saved} AI decks, then: ${error.message}` : error.message, 'error'); }
}

/** Opens the deck builder on what the player drafted in the lobby. */
export function buildDrafted() {
  store.limited.event = { ...store.drafted, name: draftEnd.name ?? draftName(store.lobby.setup), lobby: true };
  store.screen = 'limitedBuild';
}

// A draft begins: what was drafted before it is over.
on('draftPack', () => { store.drafted = null; if (draftEnd.lobby) forget(); });
on('lobby', m => { if (m.drafted) recall(); });
on('draftedDeck', m => {
  recall();
  const first = !store.drafted && !draftEnd.finished;
  store.drafted = { ...m, new: first };
  store.draft = null;
  if (first && ['draft', 'lobby'].includes(store.screen)) buildDrafted();
});
