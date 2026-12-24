// The server's unfinished tournaments (TournamentScreen shows the one a lobby plays).
import { ref } from 'vue';
import { store, toast } from '../store.js';
import { request } from '../connection.js';

/** The list as the server last sent it, or null while it loads. */
export const savedTournaments = ref(null);

async function load(type, fields) {
  try { savedTournaments.value = (await request(type, fields)).tournaments; } catch (error) {
    savedTournaments.value ??= [];
    toast(error.message, 'error');
  }
}

export function listTournaments() {
  savedTournaments.value = null;
  return load('listTournaments');
}

export const deleteTournament = id => load('deleteTournament', { tournament: id });

/** Leaves the lobby for one that goes on with a tournament. Resolves with whether it is open. */
export async function resumeTournament(id) {
  try {
    if (store.lobby) await request('leaveLobby');
    await request('resumeTournament', { tournament: id });
    store.myDeck = null;
    store.screen = 'lobby';
    return true;
  } catch (error) {
    toast(error.message, 'error');
    return false;
  }
}
