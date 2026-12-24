// The picture behind a game and its music. Each player chooses their own, from the files of Forge's
// that the server offers (welcome.scenes). A game in Adventure or a conquest brings its own picture.
import { store } from '../store.js';
import { fileUrl, on } from '../connection.js';
import { isAdventure } from '../adventure/adventure.js';

const KEY = 'gn-scene';
const NAMES = { common: 'Arena', waste: 'Wastes', colorless: 'Wastes', white: 'Plains', blue: 'Island', black: 'Swamp', red: 'Mountain', green: 'Forest', match: 'Battle', menus: 'Menu' };
const named = id => NAMES[id] ?? id[0].toUpperCase() + id.slice(1);

try { Object.assign(store.scene, JSON.parse(localStorage.getItem(KEY) ?? '{}')); } catch { /* this browser keeps nothing */ }

/** Chooses the `background` or the `music`, and keeps the choice in this browser. */
export function chooseScene(change) {
  Object.assign(store.scene, change);
  if (change.background) store.scene.shown = pick(change.background, scenes().backdrops);
  if (change.music) store.scene.tracks = tracks();
  try { localStorage.setItem(KEY, JSON.stringify({ background: store.scene.background, music: store.scene.music })); } catch { /* this browser keeps nothing */ }
}

const scenes = () => ({ backdrops: store.welcome?.scenes?.backdrops ?? [], music: store.welcome?.scenes?.music ?? {} });
const pick = (choice, names) => (choice === 'random' ? names[Math.floor(Math.random() * names.length)] ?? null : names.includes(choice) ? choice : null);

/** The backdrops to choose from: [[id, label]]. */
export const backdropChoices = () => [['random', 'Random'], ['none', 'None'], ...scenes().backdrops.map(n => [n, named(n)])];

/** The music to choose from, in groups: whole playlists first, then each one's tracks. */
export function musicChoices() {
  const lists = Object.entries(scenes().music);
  return [
    { label: '', options: [['none', 'None'], ['random', 'Everything, shuffled'], ...lists.map(([list]) => [list, named(list)])] },
    ...lists.map(([list, tracks]) => ({ label: `${named(list)} tracks`, options: tracks.map((t, i) => [t, `${named(list)} ${i + 1}`]) })),
  ];
}

/** The address of the picture behind the game, or null for the plain table. */
export function backdrop() {
  const own = store.state?.board?.background;
  if (own) return fileUrl(own);
  return store.scene.shown ? fileUrl(`/backdrop?name=${encodeURIComponent(store.scene.shown)}`) : null;
}

/** The addresses of the music to play, in order. Adventure plays its own. */
export function tracks(music = store.scene.music) {
  if (isAdventure(store.welcome)) return [];
  const all = scenes().music;
  const names = music === 'random' ? shuffled(Object.values(all).flat()) : all[music] ? shuffled(all[music]) : Object.values(all).flat().includes(music) ? [music] : [];
  return names.map(n => fileUrl(`/music?name=${encodeURIComponent(n)}`));
}

function shuffled(list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

// Each game gets its scene once: as it starts, or as a page comes back to it.
let dressed = null;
function dress({ game }) {
  if (game === dressed) return;
  dressed = game;
  Object.assign(store.scene, { shown: pick(store.scene.background, scenes().backdrops), tracks: tracks() });
}
on('started', dress);
on('state', dress);
