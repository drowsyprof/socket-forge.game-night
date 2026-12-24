// An LLM player as a command: joins a lobby by its invite code and plays there until the lobby closes.
//
//   node llm-player/src/play.mjs --server http://localhost:7171 --code K7QM-2XHD --driver ollama --model gemma4:latest
//
// Options: --driver (claude, codex, codex-app or ollama), --model, --effort (Claude's effort, Codex's
// reasoning level, or `on` to let an Ollama model think), --persona (an id of shared/src/personas.mjs) and
// --name. A server on a network needs its password, in the environment as LLM_PLAYER_PASSWORD (or its admin
// key, as LLM_PLAYER_KEY). index.mjs starts it with --stop-with-input: it then leaves when its
// input closes.
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { DRIVERS } from './drivers.mjs';
import { play } from './driver.mjs';
import { joinAsPlayer } from './player.mjs';

const { values } = parseArgs({ options: {
  server: { type: 'string', default: 'http://localhost:7171' },
  code: { type: 'string' },
  driver: { type: 'string' },
  model: { type: 'string' },
  effort: { type: 'string' },
  persona: { type: 'string' },
  name: { type: 'string' },
  'stop-with-input': { type: 'boolean', default: false },
} });

const log = line => console.log(line);
function fail(message) { console.error(message); process.exit(1); }

const driver = DRIVERS[values.driver];
if (!driver) fail(`Choose a --driver: ${Object.keys(DRIVERS).join(', ')}.`);
if (!values.code) fail('Give the lobby\'s invite code with --code.');

const stopping = new AbortController();
const stop = () => stopping.abort();
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
if (values['stop-with-input']) process.stdin.on('end', stop).on('close', stop).resume();

const player = await joinAsPlayer({
  url: values.server, code: values.code, name: values.name ?? driver.label, persona: values.persona, log,
  key: process.env.LLM_PLAYER_KEY, password: process.env.LLM_PLAYER_PASSWORD,
}).catch(e => fail(e.message));
log(`Joined the lobby as ${player.name}, ${player.persona.name}.`);

await play({
  player, driver, model: values.model, effort: values.effort, signal: stopping.signal, log,
  folder: join(tmpdir(), 'game-night-llm-player', values.driver),
}).catch(e => fail(e.message));
const { ended } = player;
await player.leave();
if (ended?.error) fail(ended.why);
log(ended?.why ?? 'Stopped.');
process.exit(0);
