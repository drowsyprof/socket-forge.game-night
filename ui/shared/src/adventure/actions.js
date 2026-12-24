// Forge's Adventure: starting it. AdventureScreen.vue shows it once it runs.
import { store } from '../store.js';
import { keptAdminKey, on, request } from '../connection.js';
import { adventureUrl } from './adventure.js';

/** Starts Adventure. This page goes to it once it runs. */
export async function openAdventure() {
  store.adventureStart = { state: 'asked', message: null };
  try { await request('startAdventure'); } catch (error) { store.adventureStart = { state: 'failed', message: error.message }; }
}

on('adventure', m => {
  store.adventureStart = { state: m.state, message: m.message ?? null };
  if (m.state === 'ready') location.assign(adventureUrl(location, m.port, keptAdminKey()));
});

/** Closes Adventure, which saves its game. Resolves once it has closed. */
export const closeAdventure = () => request('closeAdventure');
