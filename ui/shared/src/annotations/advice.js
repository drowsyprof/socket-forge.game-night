// Asking for AI annotations. The desktop app runs the LLM the player chose, on their own computer, and
// this page gives it the facts of each decision from its own view of the game (annotate.js).
import { store } from '../store.js';
import { desktop } from '../app/desktop.js';
import { llmOn } from '../app/llmContent.js';
import { isWatching } from '../game/match.js';
import { passButtons, PHASE_IDS } from '../game/controls.js';
import { ourTurn } from '../game/teamTurn.js';
import { adviceFacts, adviceKey, GUIDE } from './annotate.js';

/** How long passing by itself waits for the advice, and then for the player to read it, in milliseconds. */
const WAIT_MS = 20000, READ_MS = 8000;

/** Whether the player turned annotations on, where the desktop app can give them. */
export const annotationsOn = () => !!desktop?.llm && llmOn(store.settings) && store.settings.aiAnnotations;

/** Whether there is an LLM to ask. */
export const hasAdviser = () => !!store.settings.aiDriver;

/**
 * Asks for advice when the player has a new decision. AnnotationBar.vue calls this whenever something
 * changed. The last advice stays on the screen, marked as earlier, until the new one comes.
 */
export async function syncAnnotation() {
  const { state, prompt, asks, gameOver, settings } = store;
  const ask = annotationsOn() && hasAdviser() && !isWatching() && state?.board;
  const key = ask ? adviceKey({ prompt, state, asks, gameover: gameOver }) : null;
  const last = store.annotation;
  if ((last?.key ?? null) === key) return;
  if (last?.waiting) desktop.llm.stopAdvising();
  if (!key) {
    store.annotation = { ...last, key: null, waiting: false, earlier: !!last.text, holdUntil: 0 };
    return;
  }
  const { board, me, game } = state;
  store.annotation = { key, waiting: true, text: last?.text ?? null, earlier: !!last?.text, error: null, holdUntil: Date.now() + WAIT_MS };
  const buttons = passButtons({ prompt, game: board, myTurn: ourTurn(board, me), stops: settings.stops, order: PHASE_IDS });
  const { text, error } = await desktop.llm.advise({
    conversation: `${game}:${me}`, guide: GUIDE, facts: adviceFacts({ game: board, me, prompt, asks: [...asks], buttons }),
    driver: settings.aiDriver, model: settings.aiModel, effort: settings.aiEffort,
  }).catch(e => ({ error: e.message }));
  if (store.annotation?.key !== key) return;
  Object.assign(store.annotation, { waiting: false, holdUntil: Date.now() + READ_MS, ...(text ? { text, earlier: false } : { error: error ?? 'The AI could not answer.' }) });
}
