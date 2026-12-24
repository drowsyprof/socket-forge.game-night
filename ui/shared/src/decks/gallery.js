// The deck gallery (DeckPicker.vue): what it shows and where the chosen deck goes. The lobby opens it
// for the player's own deck or a seat of Forge's AI, a gauntlet for its decks, and a mode for a deck
// among its options.
//
// A gallery is { title, sub, takes(deck, accept), accepts, source, chosen, extra, note, kind, formats,
// choose(id), back }. `accepts` lets the player tick formats (deckFormats.js), `extra` are choices
// that aren't a listed deck, as [id, label, about], and `back` is the screen it goes back to.
import { store } from '../store.js';
import { attempt } from '../connection.js';
import { formatName } from './deckFormats.js';
import { takes } from '../lobby/games.js';
import { changeOption, chooseMyDeck, chooseSeatDeck, leads, lobbyGame } from '../lobby/lobbies.js';
import { FORGE_RANDOM } from '../app/forgePrefs.js';

export function openGallery(gallery) {
  store.gallery = { sub: '', accepts: null, source: 'My decks', chosen: null, extra: [], note: '', formats: [], ...gallery };
  store.screen = 'picker';
  attempt('listDecks');
}

/** Gives the gallery's opener the deck, and goes back to it. */
export function choose(id) {
  const { choose: done, back } = store.gallery;
  store.gallery = null;
  store.screen = back;
  done(id);
}

export function closeGallery() {
  store.screen = store.gallery.back;
  store.gallery = null;
}

/** The lobby's gallery: for this player's deck, or with `seat` for the deck of a seat of Forge's AI. */
export function openLobbyGallery(seat = null) {
  const game = lobbyGame();
  const admin = !!store.welcome.admin;
  // Forge makes or picks these itself, for a game without a format's own deck rules.
  const forges = admin && (game.legal || game.any) ? FORGE_RANDOM : [];
  openGallery({
    title: seat === null ? 'Your deck' : `Seat ${seat + 1}'s deck`,
    sub: game.title, back: 'lobby',
    takes: (d, accept) => takes(game, d, accept), accepts: game.accepts,
    chosen: seat === null ? store.myDeck : null,
    source: store.decks.find(d => d.id === store.myDeck)?.source ?? (game.commander ? 'Forge Commander precons' : 'My decks'),
    kind: game.filter && ['brawl', 'oathbreaker', 'tinyleaders'].includes(game.filter) ? game.filter : game.commander ? 'commander' : 'constructed',
    formats: game.filter ? [game.filter] : [],
    // Random is one of Forge's precons that is legal in the game. Forge has none for a format of ours.
    extra: [...(game.added && game.filter ? [] : [['random', 'Random precon', "One of Forge's precons that is legal here"]]), ...forges],
    note: game.filter && !leads() ? `This game takes ${formatName(game.filter)} decks.` : '',
    choose: id => (seat === null ? chooseMyDeck(id) : chooseSeatDeck(seat, id)),
  });
}

/** The gallery for an option of a mode that takes a deck. */
export function openOptionGallery(option, back = 'lobby') {
  const horde = option.id === 'deck' && lobbyGame().added?.id.startsWith('horde');
  openGallery({
    title: option.label, back, chosen: option.value,
    takes: horde ? d => (d.formats ?? []).includes('hordedeck') : () => true,
    source: horde ? store.decks.find(d => d.id === option.value)?.source : 'My decks',
    kind: horde ? 'hordedeck' : 'constructed', formats: horde ? ['hordedeck'] : [],
    choose: id => changeOption(option.id, id),
  });
}
