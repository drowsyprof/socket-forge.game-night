// The deck being edited (DeckEditor.vue), and what the deck screens ask of the server: opening,
// checking, saving and deleting decks. The changes to the deck itself are in deckEdit.js.
import { reactive } from 'vue';
import { store, toast } from '../store.js';
import { attempt, fileUrl, on, ownRequest, request } from '../connection.js';
import { completeCheck } from '@game-night/formats/judge';
import * as de from './deckEdit.js';
import * as ht from './hordeTokens.js';
import * as browser from './browserDecks.js';
import { refreshDecks } from './decks.js';
import { closeAdventure } from '../adventure/actions.js';
import * as cs from '../cards/cardSearch.js';
import { pricesFor } from './prices.js';

export const editor = reactive({
  deck: null,       // deckEdit.js's deck
  savedAs: null,    // snapshot of the deck as last saved or opened; null when it isn't saved yet
  check: null,      // the server's deckCheck for the deck as it is, with our formats' checks and the prices
  busy: false,      // a save or delete is waiting on the server
  exists: false,    // another deck has the deck's name; the editor asks to replace it
  closing: false,   // Adventure is saving and closing before a campaign deck is saved
  importing: false, // the editor opens its Import dialog on arrival (the deck list's Import)
  // The deck gallery it was opened from (gallery.js), which gets the saved deck; null from Manage Decks.
  gallery: null,
  allTokens: null,  // Forge's tokens, for a Horde deck (loadTokens)
});

/** Decks are kept on the server for its admin, and in the browser for everyone else. */
export const keepsHere = () => !store.welcome?.admin;

function failed(e) { toast(e.message, 'error'); }

function opened(id) {
  if (browser.inBrowser(id)) return browser.asDeck(browser.readDecks().find(d => d.id === id) ?? missing());
  return browser.onOwnServer(id) ? ownRequest('getDeck', { id: browser.ownId(id) }) : request('getDeck', { id });
}
function missing() { throw new Error('That deck is no longer in this browser.'); }

/** Forge's tokens, which stay the same while the server runs. */
export async function loadTokens() {
  editor.allTokens ??= (await request('listTokens')).tokens;
  return editor.allTokens;
}
on('welcome', () => { editor.allTokens = null; });

/** A deck to edit from the server's `deck`. A Horde deck that has its tokens as cards gets them as its tokens. */
async function readDeck(m, options) {
  const deck = de.fromHost(m, options);
  if (deck.kind === 'hordedeck' && deck.sections.Main.some(c => c.name.startsWith('Horde '))) ht.takeTokenCards(deck, await loadTokens());
  return deck;
}

function edit(deck, saved) {
  Object.assign(editor, { deck, savedAs: saved ? de.snapshot(deck) : null, check: null, exists: false });
  store.screen = 'deckEdit';
}

/** Opens a deck in the editor: one of the player's own to edit, or any deck as a copy. */
export async function openDeck(id, { copy = false, gallery = null } = {}) {
  forgetCollections();
  try {
    const m = await opened(id);
    const own = keepsHere() ? browser.inBrowser(id) : m.editable;
    const deck = await readDeck({ ...m, editable: own }, { copy });
    // The server can keep a copy's other contents only when it makes the copy itself.
    if (keepsHere()) deck.from = null;
    editor.gallery = gallery;
    edit(deck, !!deck.id);
    showTokenArt(editor.deck);
  } catch (e) { failed(e); }
}

/** The deck's tags name its tokens' printings; their pictures are asked for. */
async function showTokenArt(deck) {
  for (const [script, art] of Object.entries(deck.tokenArt ?? {})) {
    const found = (await tokenPrintings(script))?.printings.find(p => p.set === art.set && p.number === art.number);
    if (found) art.img = found.img;
  }
}

/** Opens a new, empty deck of a kind in the editor; with `importing`, at its Import dialog. */
export function newDeck(kind, { importing = false, gallery = null, formats = [] } = {}) {
  const deck = de.newDeck(kind);
  const fit = formats.filter(c => de.formatsFor(kind).includes(c));
  if (fit.length) de.setFormats(deck, fit);
  Object.assign(editor, { importing, gallery });
  edit(deck, false);
}

/** True when the editor's deck has changes that aren't saved. */
export const unsaved = () => !!editor.deck && de.snapshot(editor.deck) !== editor.savedAs;

/**
 * Saves the editor's deck. `replace` saves over another deck with its name, once the player agrees.
 * Resolves true when it saved.
 */
export async function save({ replace = false } = {}) {
  const d = editor.deck;
  if (!d || editor.busy) return false;
  if (!d.name.trim()) { toast('Give the deck a name first.', 'error'); return false; }
  if (keepsHere()) return saveHere(d);
  editor.busy = true;
  try {
    if (d.campaign) await saveCampaign(d);
    else de.saved(d, (await request('saveDeck', de.saveMessage(d, { replace }))).id);
    editor.savedAs = de.snapshot(d);
    editor.exists = false;
    toast(d.campaign ? `Saved ${d.name.trim()} in ${d.campaign.character}'s campaign.` : `Saved ${d.name.trim()}.`);
    return true;
  } catch (e) {
    if (e.code === 'deckExists') editor.exists = true;
    // Adventure was opened after the deck was: the editor offers to save and close it.
    else { if (e.code === 'adventureOpen' && d.campaign) d.campaign.adventureOpen = true; failed(e); }
    return false;
  } finally { editor.busy = false; }
}

function saveHere(d) {
  const id = browser.saveDeck(d);
  if (!id) { toast("This browser won't keep another deck. Delete one first.", 'error'); return false; }
  de.saved(d, id);
  editor.savedAs = de.snapshot(d);
  refreshDecks();
  toast(`Saved ${d.name.trim()} in this browser.`);
  return true;
}

async function saveCampaign(d) {
  // The save holds the printings the character owns; show the deck as it was written.
  const back = de.fromHost(await request('saveCampaignDeck', de.saveCampaignMessage(d)));
  d.sections = back.sections;
  d.campaign = back.campaign;
}

/** Saves the deck if it has changes, and gives it to the gallery's opener: a lobby's seat, a gauntlet... */
export async function useDeck({ replace = false } = {}) {
  const d = editor.deck, gallery = editor.gallery;
  if (!d || !gallery || ((unsaved() || !d.id) && !await save({ replace }))) return;
  leaveEditor(gallery.back);
  store.gallery = null;
  gallery.choose(d.id);
}

/** Closes the editor: back to the gallery it was opened from, or to the deck list. */
export function leaveEditor(screen = null) {
  const { gallery } = editor;
  Object.assign(editor, { deck: null, gallery: null });
  store.screen = screen ?? (gallery ? 'picker' : 'decks');
}

/**
 * For a campaign deck while Adventure is open: Adventure saves its game and closes, the deck's save is
 * read again (its version and the cards owned), and the deck as edited is saved.
 */
export async function closeAdventureAndSave() {
  const d = editor.deck;
  if (!d?.campaign || editor.busy) return;
  editor.busy = editor.closing = true;
  try {
    await closeAdventure();
    d.campaign = { ...(await request('getDeck', { id: d.id })).campaign };
  } catch (e) { failed(e); return; } finally { editor.busy = editor.closing = false; }
  await save();
}

/** Deletes one of the player's own decks. */
export async function deleteDeck(id) {
  if (browser.inBrowser(id)) { browser.deleteDeck(id); refreshDecks(); } else if (!await attempt('deleteDeck', { id })) return false;
  toast('Deck deleted.');
  return true;
}

let checkNo = 0;
/** Checks the editor's deck: Forge its own rules, and our formats' rules on top. A later check replaces an earlier one's answer. */
export async function recheck() {
  const d = editor.deck;
  if (!d) return;
  const no = ++checkNo;
  try {
    const m = completeCheck(await request('checkDeck', { sections: de.sectionsMessage(d) }), d.formats ?? []);
    if (no !== checkNo) return;
    editor.check = { ...m, prices: editor.check?.prices ?? {}, value: editor.check?.value };
    if (d.campaign) return;
    const prices = await pricesFor(m.printings ?? {});
    if (no === checkNo && editor.check) Object.assign(editor.check, { pricesProblem: undefined, ...prices });
  } catch (e) { if (no === checkNo) { editor.check = null; failed(e); } }
}

let searchNo = 0;
let cardList = null;
/** Forge's card list, which the page keeps. The search in it is cardSearch.js. */
function loadCardList() {
  cardList ??= fetch(fileUrl('/cards.json')).then(r => {
    if (!r.ok) throw new Error(`The card list didn't load (${r.status}).`);
    return r.json();
  }).then(list => ({ ...list, setCode: cs.setCodes(list.editions) }))
    .catch(e => { cardList = null; throw e; });
  return cardList;
}
// What an Adventure character owns, for a campaign deck's search, by save.
const collections = new Map();
/** Forgets the collections fetched, so a deck opened again searches what its character owns now. */
export function forgetCollections() { collections.clear(); }
function collectionOf(campaign) {
  if (!collections.has(campaign)) collections.set(campaign, request('campaignCards', { campaign }).catch(e => { collections.delete(campaign); throw e; }));
  return collections.get(campaign);
}

/**
 * Searches Forge's cards in the page; resolves with what cardSearch.js found, or null when a later
 * search replaced it. Throws an Error with a message for the player when the search can't be read.
 */
export async function search(fields, offset = 0) {
  const no = ++searchNo;
  const m = de.searchMessage({ ...fields, kind: editor.deck?.kind, target: de.targetOf(editor.deck), campaign: editor.deck?.campaign?.save }, { identity: editor.check?.identity ?? null, offset });
  const list = await loadCardList();
  const collection = m.campaign ? await collectionOf(m.campaign) : null;
  if (no !== searchNo) return null;
  return cs.runSearch(list, cs.readSearch(m, list.setCode), collection);
}

/** Every printing Forge has of a token, or null when it has none. */
export const tokenPrintings = script => attempt('tokenPrintings', { script });

/** Every printing Forge has of a card, or null when it has none. */
export const printings = async name => (await attempt('cardPrintings', { name }))?.cards ?? null;

/**
 * Reads a decklist with Forge's importer and puts it into the editor's deck. Resolves with
 * { cards, problems }: the cards put in, and the lines Forge didn't use as written.
 */
export async function importText(text, { replace = false } = {}) {
  const d = editor.deck, horde = d.kind === 'hordedeck';
  // Forge has no cards for a Horde's tokens, so their lines are read here.
  const list = horde ? ht.readTokenLines(text, await loadTokens()) : { text, tokens: [] };
  const m = list.tokens.length && !list.text.trim() ? {} : await request('importDeck', { text: list.text, kind: horde ? 'constructed' : d.kind });
  let cards = de.applyImport(d, m, { replace });
  if (horde) {
    cards += ht.applyTokenLines(d, list.tokens, { replace });
    showTokenArt(d);
  }
  return { cards, problems: m.problems ?? [] };
}

async function textOf(deck, printings) {
  const { text } = await request('exportDeck', { ...de.exportDeck(deck), printings });
  return ht.tokenCount(deck) ? ht.withTokenLines(text, ht.tokenLines(deck, await loadTokens(), { printings })) : text;
}

/** The editor's deck as text, by Forge: with each card's printing, or by name only. */
export const exportText = ({ printings = false } = {}) => textOf(editor.deck, printings);

/** Any listed deck's decklist, for the deck list's Export: { name, text, file }, or null when it can't be read. */
export async function deckText(id) {
  try {
    const d = await readDeck(await opened(id));
    return { name: d.name, text: await textOf(d, false), file: de.exportFileName(d) };
  } catch (e) { failed(e); return null; }
}
