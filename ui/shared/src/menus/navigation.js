// Opening what a menu entry leads to (menu.js `go`). The menus are there before Forge has loaded: what
// needs Forge shows a loading screen (ForgeLoading.vue) until then, and opens by itself.
import { store, toast } from '../store.js';
import { attempt, on } from '../connection.js';
import { openAdventure } from '../adventure/actions.js';
import { openConquest } from '../conquest/actions.js';
import { openLimited, openSealed } from '../drafts/actions.js';
import { openGauntlets } from '../gauntlet/actions.js';
import { openGame } from '../lobby/lobbies.js';
import { openPuzzles } from '../puzzles/actions.js';
import { openQuest } from '../quest/actions.js';
import { openSavedGames } from '../saved/actions.js';
import { switchUi } from '../app/uiMode.js';
import { menuTree } from './menu.js';

const OPEN = {
  menu: menu => { store.menu = menu; store.screen = 'tiles'; },
  screen: screen => { store.screen = screen; },
  game: openGame,
  sealed: openSealed,
  limited: openLimited,
  puzzles: openPuzzles,
  gauntlet: openGauntlets,
  quest: openQuest,
  conquest: openConquest,
  adventure: openAdventure,
  games: openSavedGames,
  ui: ui => switchUi(ui),
  cardImages: () => { store.screen = 'cardImages'; attempt('cardImages', { scope: store.cardImages.scope }); },
  // The desktop app shows its own dialogs for this.
  updates: () => globalThis.gameNight?.checkForUpdates?.(),
};

/** The screens that need nothing from Forge. */
const WITHOUT_FORGE = ['join', 'profile', 'accessibility', 'llmContent', 'sound', 'prompts', 'forgeEngine', 'controllers'];
const needsForge = go => !go.menu && !go.ui && !go.updates && !WITHOUT_FORGE.includes(go.screen);

/** Whether the server's Forge has loaded. */
export const forgeReady = () => !!store.connected && !store.welcome?.loading;

export function openMenu(go) {
  if (go && needsForge(go) && !(forgeReady() && (!go.game || store.decks.length))) {
    store.opening = { go, from: store.screen };
    store.screen = 'forgeLoading';
    openWaiting();
    return;
  }
  open(go);
}

function open(go) { for (const [what, value] of Object.entries(go ?? {})) OPEN[what](value); }

/** Leaves the loading screen, for where the person came from. */
export function stopOpening() {
  store.screen = store.opening?.from ?? 'menu';
  store.opening = null;
}

/** Once Forge has loaded, goes back to where the person was, and opens what they chose there. */
async function openWaiting() {
  if (!forgeReady() || store.screen !== 'forgeLoading') return;
  // The decks weren't known when they chose it, so a format's tile that is locked without one was open.
  const { go } = store.opening;
  if (go.game && !store.decks.length) await attempt('listDecks');
  if (store.screen !== 'forgeLoading' || store.opening?.go !== go) return;
  stopOpening();
  const locked = Object.values(menuTree({ decks: store.decks })).flatMap(n => n.entries).find(e => e.needsDeck && e.id === go.game?.mode);
  if (locked) toast(locked.needsDeck, 'error');
  else open(go);
}
on('forgeLoaded', openWaiting);
on('welcome', openWaiting);
