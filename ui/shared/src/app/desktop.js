// What the desktop app offers this page, as `window.gameNight`. A browser has none of it, so each part
// is checked for before it is used:
//
//   checkForUpdates()        the app's own dialogs say what it found
//   setInGame(playing)       so the app doesn't restart for an update during a game
//   llm.found()              the LLM programs on this computer (llm/drivers.js reads the answer)
//   llm.join(player)         starts an LLM that joins a lobby: { code, driver, model, effort, persona }
//   llm.advise(question)     asks the LLM for advice (annotations/advice.js): { text } or { error }
//   llm.stopAdvising()       the question no longer matters
//   forks.list()             the Forges the app can run its server on (app/forks.js reads the answer)
//   forks.build(fork), forks.cancel(), forks.remove(fork), forks.use(key)
//   forks.onChange(handler)  calls it with a new list whenever something changed
export const desktop = globalThis.gameNight ?? null;

/** True while a game is being played: the match screen, until the game is over. */
export const inGame = store => store.screen === 'match' && !store.gameOver;

/** Tells the desktop app whenever `inGame` changes. `watch` is Vue's. */
export function reportInGame(store, watch, bridge = desktop) {
  if (!bridge?.setInGame) return;
  watch(() => inGame(store), playing => bridge.setInGame(playing), { immediate: true });
}
