// What the screens show, in one reactive object, and the short messages over them. Everything here is
// plain data: what the server sent last, and where the person is. The connection itself is in
// connection.js, and each feature's folder has the code that fills in its part.
import { reactive } from 'vue';
import { loadSettings } from './app/settings.js';
import { newGauntletSetup } from './gauntlet/gauntlet.js';
import { emptyImages } from './cards/cardImages.js';

export const store = reactive({
  screen: 'menu',      // which screen shows (menus/MenuScreens.vue lists them); 'match' is the game
  opening: null,       // what the person chose that waits for Forge to load: { go, from } (menus/navigation.js)
  menu: 'play',        // the branch of the menu the tiles screen shows (menus/menu.js)

  // ---------- The connection (connection.js) ----------
  connected: false,
  refused: null,       // why the server doesn't let this page in: { code, message }
  welcome: null,       // the server's `welcome`: who the player is and what the server has
  player: null,        // the player's id
  joined: null,        // on another person's server through a join code: { code } (lobby/peer.js)
  ownServer: false,    // while `joined`: the player's own server is connected too, for its pictures
  hosting: null,       // while peer to peer is on: { code, state, problem, guests } (lobby/peer.js)

  // ---------- Lobbies (lobby/) ----------
  lobbies: null,       // the open lobbies, while the player is in none
  lobby: null,         // the player's lobby, as the server's `lobby` describes it
  chat: [],            // what was said in it, oldest first
  chatSeenId: 0,       // the newest line the player has seen
  mode: { notes: [], questions: [] },  // what the lobby's extension mode shows and asks the player
  lobbyProblem: null,  // why the lobby refused a deck: { message, again } (again: what the leader can try after allowing it)
  myDeck: null,        // the deck this page chose last in the lobby: a listed deck's id
  scene: { background: 'random', music: 'match', shown: null, tracks: [] },  // the backdrop and music of the player's games (game/scene.js)

  // ---------- Decks (decks/) ----------
  decks: [],
  gallery: null,       // the deck gallery that is open: decks/gallery.js

  // ---------- The game (game/) ----------
  game: null,          // the id of the game at the player's table
  seat: null,          // the player's seat there, or null
  table: null,         // who plays which seat of it: the server's `seats`
  state: null,         // the latest `state`
  prompt: null,        // the latest `prompt`
  asks: [],            // open questions, oldest first
  dice: [],            // rolls of the dice waiting to be shown, oldest first (dice.js)
  gameOver: null,
  xManual: null,       // a spell whose X the player counts out by tapping (xpay.js)
  annotation: null,    // the AI's advice on the player's decision (annotations/)
  after: null,         // where the end of the game goes back to: { screen, label } (match.js)

  // ---------- Drafts and Limited (drafts/) ----------
  draft: null,         // the pack to pick from: `draftPack` in a lobby, `draft` against Forge's AI
  drafted: null,       // the deck the player has from their lobby's draft: `draftedDeck`
  draftChoices: null,
  boosterSets: null,
  blocks: [],          // the Jumpstart blocks
  limited: { kind: null, events: [], event: null, run: null, making: false, illegal: null, side: {}, returnTo: null },

  // ---------- The admin's own games ----------
  puzzles: null,
  gauntlets: null,     // the saved gauntlets and Forge's contests
  gauntlet: null,      // the gauntlet this game is part of
  gauntletSetup: newGauntletSetup(),
  quest: { list: null, options: null, hub: null, deck: null, shop: null, bazaar: null, drafts: null, result: null, shown: [], tab: 'duels', drafting: false, illegal: null },
  conquest: { list: null, state: null, planes: null, commanders: null, planeswalkers: null, tab: 'map',
    aether: null, collection: null, deck: null, stats: null, result: null, rewards: null, path: null },
  adventureStart: null, // Adventure, while it starts: { state, message }

  // ---------- Saved games (saved/) ----------
  savedGames: null,
  review: null,        // the saved game being looked at: { info, log, boards }
  reviewPos: 0,

  // ---------- The server's settings, for the admin ----------
  serverSettings: null, // what `settings` said
  players: [],         // who is on the server
  forgePrefs: null,
  cardImages: emptyImages(),
  extensions: null,

  settings: loadSettings(),
  toasts: [],
});

let toastId = 0;
/** Shows a short message over the screen. `kind` is 'info' or 'error'. */
export function toast(message, kind = 'info', title = null) {
  const id = ++toastId;
  store.toasts.push({ id, message, kind, title });
  setTimeout(() => { store.toasts = store.toasts.filter(t => t.id !== id); }, kind === 'error' ? 8000 : 3500);
}
