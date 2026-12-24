// Gauntlets: what the server says of them, and starting, going on with and leaving one.
import { store, toast } from '../store.js';
import { attempt, on } from '../connection.js';
import { playGame } from '../game/match.js';
import { newGauntletSetup } from './gauntlet.js';

/** Opens the gauntlets of a kind: 'gauntlet' or 'commander'. */
export function openGauntlets(kind) {
  if (store.gauntletSetup.kind !== kind) store.gauntletSetup = newGauntletSetup(kind);
  store.gauntlets = null;
  store.screen = 'gauntlet';
  attempt('listGauntlets');
  attempt('listDecks');
}

/** Starts a gauntlet ({ start: gauntlet.js newGauntlet }) or goes on with one ({ play: gauntlet.js playOf }). */
export async function sendGauntlet({ start, play }) {
  try {
    await playGame(start ? 'startGauntlet' : 'playGauntlet', start ?? play, { screen: 'gauntlet', label: 'Back to the gauntlets' });
  } catch (error) { toast(error.message, 'error'); }
}

/** Leaves the gauntlet after a game. Between two games of a round, that gives it up: Forge's rule. */
export function leaveGauntlet() {
  const kind = store.gauntlet?.kind ?? store.gauntletSetup.kind;
  attempt('quitGauntlet');
  store.gameOver = null;
  store.gauntlet = null;
  openGauntlets(kind);
}

on('gauntlets', m => { store.gauntlets = m; });
on('gauntlet', m => { store.gauntlet = m; });
