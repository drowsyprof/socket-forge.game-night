// Planar Conquest: what the server says of the conquest, and what the player does in it.
import { store, toast } from '../store.js';
import { attempt, on } from '../connection.js';
import { clearGame, playGame } from '../game/match.js';

const CONQUEST = { screen: 'conquest', label: 'Back to the plane' };

/** Opens Planar Conquest: the saved conquests, and the one Forge played last. */
export function openConquest() {
  store.conquest.list = null;
  store.screen = 'conquestStart';
  attempt('conquests');
  attempt('conquest');
}

/** Battles the event where the planeswalker stands, or the chaos battle that waits. */
export async function conquestBattle(chaos = false) {
  store.conquest.rewards = null;
  try { await playGame('conquestBattle', chaos ? { chaos: true } : {}, CONQUEST); } catch (error) { toast(error.message, 'error'); }
}

/** One of the buttons after a battle's game: `continue`, `retry` or `quit`. */
export function conquestEnd(action) {
  store.conquest.result = null;
  if (action === 'quit') {
    store.gameOver = null;
    store.conquest.tab = 'map';
    store.screen = 'conquest';
  } else clearGame();
  attempt('conquestEnd', { action });
}

on('conquests', m => { store.conquest.list = m.conquests ?? []; });
on('conquest', m => {
  store.conquest.state = m.none ? null : m;
  if (m.path?.length) store.conquest.path = m.path;
  if (m.new) store.screen = 'conquest';
});
on('conquestPlanes', m => { store.conquest.planes = m; });
on('conquestStartCommanders', m => { store.conquest.commanders = m; });
on('conquestStartPlaneswalkers', m => { store.conquest.planeswalkers = m; });
on('conquestAether', m => { store.conquest.aether = m; });
on('conquestCollection', m => { store.conquest.collection = m; });
on('conquestDeck', m => { store.conquest.deck = m; });
on('conquestStats', m => { store.conquest.stats = m; });
on('conquestResult', m => { store.conquest.result = m.done ? null : m; });
on('conquestRewards', m => { if (m.steps?.length) store.conquest.rewards = m; });
