// What the desktop app uses of this package: the LLM programs on this computer, players that join a
// lobby, and advice for a person at their decisions. play.mjs is the same player as a command.
//
// Bundled, play.mjs and mcp-bridge.mjs have to lie beside this file under those names: both are
// started as programs of their own.
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { detectDrivers, liveProbes } from './detect.mjs';
import { createAdviser } from './explain.mjs';

const playPath = fileURLToPath(new URL('./play.mjs', import.meta.url));

/**
 * The LLM programs on this computer: { seatDrivers: [id], seatDriverOptions: { [id]: { models,
 * defaultModel, effortLabel } } } (detect.mjs says what is in the options).
 */
export async function found() {
  const seatDriverOptions = await detectDrivers(liveProbes());
  return { seatDrivers: Object.keys(seatDriverOptions), seatDriverOptions };
}

/** The command line and environment of a player's process. Secrets go in the environment, which other users can't see. */
export function playCommand({ url, key, password, code, driver, model, effort, persona }) {
  const args = [playPath, '--server', url, '--code', code, '--driver', driver, '--stop-with-input'];
  if (model) args.push('--model', model);
  if (effort) args.push('--effort', effort);
  if (persona) args.push('--persona', persona);
  return {
    args,
    env: { ...process.env, ...(process.versions.electron ? { ELECTRON_RUN_AS_NODE: '1' } : {}), ...(key ? { LLM_PLAYER_KEY: key } : {}), ...(password ? { LLM_PLAYER_PASSWORD: password } : {}) },
  };
}

/**
 * Starts an LLM player, a process of its own, that joins the lobby with this invite code and plays
 * there until the lobby closes or removes it. Returns { stop }.
 *
 * - url: the server. password or key: for a server on a network, its password, or its admin key, which
 *   makes the player an admin too.
 * - driver, model, effort: from `found()`. persona: an id of @game-night/shared/personas.mjs.
 * - log(line): what the player prints.
 * - onEnd({ error }): the player has stopped. `error` says why when it couldn't play, else null.
 */
export function joinLobby({ log = () => {}, onEnd = () => {}, ...player }) {
  const { args, env } = playCommand(player);
  const child = spawn(process.execPath, args, { env, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
  let lastError = null, ended = false;
  const end = error => { if (!ended) { ended = true; onEnd({ error }); } };
  createInterface({ input: child.stdout }).on('line', log);
  createInterface({ input: child.stderr }).on('line', line => { if (line.trim()) lastError = line; log(line); });
  child.stdin.on('error', () => { /* it has ended already */ });
  child.once('error', e => end(`The LLM player could not start: ${e.message}`));
  child.once('close', code => end(code ? lastError ?? `The LLM player stopped (exit code ${code}).` : null));
  // It leaves the lobby and stops when its input closes, which it also does when this program ends.
  return { stop: () => { child.stdin.end(); } };
}

const adviser = createAdviser();

/**
 * Asks an LLM for advice on a person's decision: resolves with { text } or { error }.
 * - conversation: a name for the person's game. The LLM remembers what it was asked under it.
 * - guide: how the page's controls work. facts: the decision, from what the person can see.
 * - driver, model, effort: from `found()`.
 */
export const advise = question => adviser.advise(question);
/** The question no longer matters: stops the LLM's answer. */
export const stopAdvising = () => adviser.stop();
