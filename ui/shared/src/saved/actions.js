// Saved games: the list, and one game with every board of it. The server saves each game it runs, and
// lets a player see the ones they were in.
import { store, toast } from '../store.js';
import { request } from '../connection.js';

export async function openSavedGames() {
  store.screen = 'games';
  store.savedGames = null;
  try { store.savedGames = (await request('listSavedGames')).games; } catch (error) {
    store.savedGames = [];
    toast(error.message, 'error');
  }
}

/** Opens a saved game at its last board. Boards come in parts, and the review shows once all are here. */
export async function openReview(game) {
  Object.assign(store, { review: null, reviewPos: 0, screen: 'review' });
  try {
    const { info, log } = await request('getSavedGame', { game });
    const boards = [];
    while (boards.length < info.boards) {
      const part = await request('getBoards', { game, from: boards.length, count: 50 });
      if (!part.boards.length) break;
      boards.push(...part.boards);
      if (store.screen !== 'review') return;
    }
    store.reviewPos = Math.max(0, boards.length - 1);
    store.review = { info, log, boards };
  } catch (error) {
    toast(error.message, 'error');
    store.screen = 'games';
  }
}

export async function deleteSavedGame(game) {
  try {
    await request('deleteSavedGame', { game });
    store.savedGames = store.savedGames.filter(g => g.game !== game);
  } catch (error) { toast(error.message, 'error'); }
}
