// This player's own settings, and Forge's and the server's for the admin.
import { store } from '../store.js';
import { attempt, on } from '../connection.js';
import { keepSettings } from './settings.js';
import { profileOf } from './profile.js';
import { mergeImages } from '../cards/cardImages.js';
import { sendPersonal } from '../game/seatActions.js';

/** Keeps the settings in this browser. */
export const saveSettings = () => keepSettings(store.settings);

/** Keeps how the player likes to be asked, and tells the server. */
export function savePersonal() { saveSettings(); sendPersonal(); }

/** Keeps the player's name and portrait, and tells the server. */
export function saveProfile(profile) {
  store.settings.profile = profileOf(profile);
  saveSettings();
  const { name, portrait } = store.settings.profile;
  attempt('setProfile', { ...(name ? { name } : {}), portrait: portrait >= 0 ? portrait : null });
}

on('forgePrefs', m => { store.forgePrefs = m; });
on('cardImages', m => { store.cardImages = mergeImages(store.cardImages, m); });
// The server forgets how a player likes to be asked when they reconnect.
on('welcome', () => sendPersonal());
