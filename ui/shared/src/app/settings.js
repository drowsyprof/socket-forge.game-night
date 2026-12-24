// The person's own settings, kept in this browser. Forge's settings are in forgePrefs.js.
import { DEFAULT_PROMPTS, promptsFrom } from './forgePrefs.js';

const KEY = 'gn-settings';

/** The steps at which Forge stops for the player, on their own turns and on others'. */
export const DEFAULT_STOPS = { mine: ['MAIN1', 'COMBAT_DECLARE_ATTACKERS', 'MAIN2'], theirs: ['COMBAT_DECLARE_BLOCKERS', 'END_OF_TURN'] };

const DEFAULTS = {
  profile: { name: '', portrait: -1 },  // the name and picture they play with (profile.js)
  menuSkin: 'fan',         // how the menus look (menus/menu.js)
  hover: 1.08,             // how much a card under the mouse grows
  motion: 1,               // how long cards take to move
  turnMarkers: false,      // marks whose turn it is and who the game waits on
  sound: false, volume: 0.5, musicVolume: 0.4,
  layouts: {},             // the table layout chosen for each number of players (game/layout.js)
  stops: DEFAULT_STOPS,
  fullControl: false,      // never pass by itself
  responseSeconds: 5,      // how long to wait before passing when there is something to play
  stackSeconds: 2,         // how long a spell stays on the stack at least
  ropeSeconds: 30,         // when the rope starts to burn (game/rope.js)
  prompts: DEFAULT_PROMPTS, manaWarning: true,
  llmContent: false,       // LLM players and AI annotations (llmContent.js)
  aiAnnotations: false, aiDriver: '', aiModel: '', aiEffort: '',  // annotations/
};

/** Saved settings over the defaults. A setting that was added later starts at its default. */
export function settingsFrom(saved) {
  const own = saved && typeof saved === 'object' ? { ...saved } : {};
  if (!own.layouts || typeof own.layouts !== 'object' || Array.isArray(own.layouts)) delete own.layouts;
  const all = structuredClone({ ...DEFAULTS, ...own });
  all.prompts = promptsFrom(all.prompts);
  return all;
}

export function loadSettings(storage = globalThis.localStorage) {
  try { return settingsFrom(JSON.parse(storage?.getItem(KEY) ?? '{}')); } catch { return settingsFrom({}); }
}

export function keepSettings(settings, storage = globalThis.localStorage) {
  try { storage?.setItem(KEY, JSON.stringify(settings)); } catch { /* this browser keeps nothing */ }
}
