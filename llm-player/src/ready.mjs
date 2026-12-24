// What an LLM player does in its lobby between games: it takes a random deck when it has none, and says
// that it is ready, also after the leader changed what is played.

/** Keeps the player ready in `lobby`. Call what it returns when one of the player's games is over. */
export function keepReady(forge, lobby, log) {
  let busy = false, again = false, lastProblem = null;

  async function step(afterGame) {
    const me = lobby.players.find(p => p.id === forge.player.id);
    if (!me || me.ready || !lobby.seats.some(s => s.player === me.id)) return;
    const { kind } = lobby.data.setup;
    // During a tournament's round, a match with another game to come goes on when both its players are ready.
    if (lobby.state === 'playing' && !(afterGame && kind === 'tournament')) return;
    // A draft needs no deck, and leaves one. In a saved tournament the place has its own. `random` is a precon that the mode allows, picked as the game starts.
    if (!me.deck && kind !== 'draft' && !lobby.data.resumes) await lobby.chooseDeck('random');
    await lobby.ready().catch(async e => {
      if (e.code !== 'illegalDeck') throw e;
      await lobby.chooseDeck('random');
      await lobby.ready();
    });
    lastProblem = null;
  }

  async function check(afterGame = false) {
    if (busy) { again = true; return; }
    busy = true;
    try {
      do { again = false; await step(afterGame); } while (again);
    } catch (e) {
      // The next change of the lobby tries again.
      if (e.message !== lastProblem) log(`Not ready yet: ${e.message}`);
      lastProblem = e.message;
    } finally { busy = false; }
  }

  lobby.on('changed', () => check());
  check();
  return () => check(true);
}
