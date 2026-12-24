// The LLMs on this computer that can play, by the ids `found()` gives (detect.mjs). To add one, write its
// `start` here and a probe in detect.mjs.
//
// `start({ bridge, call, folder, model, effort, log })` gets ready to run the LLM and returns
//   { wake, close? }
// - bridge: { url, token } for mcp-bridge.mjs, for a program that takes MCP servers. `call(name, args)`
//   runs a tool (tools.mjs) without it.
// - folder: where the LLM's program may work.
// - wake({ prompt, sessionId, rules, signal }) runs one turn of the LLM: it gets the prompt and plays with
//   the tools until it is done. It resolves with { sessionId, tokens? }. A sessionId from before goes on
//   with that conversation; without one it starts a new one. `signal` stops it.
//
// `rulesApart`: the rules of play go in `rules`, for a system message, and not in the first prompt.
import { runWake as runClaude, DEFAULTS as CLAUDE } from './claude.mjs';
import { runWake as runCodex, DEFAULTS as CODEX } from './codex.mjs';
import { createAppServerPlayer } from './codex-app.mjs';
import { createOllamaPlayer, DEFAULTS as OLLAMA } from './ollama.mjs';

export const DRIVERS = Object.freeze({
  claude: {
    label: 'Claude',
    start: ({ bridge, folder, model = CLAUDE.model, effort }) => ({
      wake: turn => runClaude({ ...turn, workspace: folder, bridge, model, effort }),
    }),
  },
  codex: {
    label: 'Codex',
    start: ({ bridge, folder, model = CODEX.model, effort = CODEX.reasoning }) => ({
      async wake(turn) {
        const { sessionId, usage } = await runCodex({ ...turn, workspace: folder, bridge, model, reasoning: effort });
        // Codex reports the conversation's running total (pace.mjs keeps the largest).
        return { sessionId, tokens: usage && { input: usage.input_tokens, cached: usage.cached_input_tokens, output: usage.output_tokens, running: true } };
      },
    }),
  },
  'codex-app': {
    label: 'Codex',
    start({ bridge, folder, model = CODEX.model, effort = CODEX.reasoning, log }) {
      const player = createAppServerPlayer({ bridge, workspace: folder, log });
      return { wake: turn => player.wake({ ...turn, model, reasoning: effort }), close: () => player.close() };
    },
  },
  ollama: {
    label: 'Ollama',
    rulesApart: true,
    start({ call, model = OLLAMA.model, effort, log }) {
      const player = createOllamaPlayer({ model, think: effort === 'on', call, log });
      let checked = false;
      return {
        async wake(turn) {
          if (!checked) {
            const installed = await player.models().catch(() => null);
            if (!installed) throw new Error(`Ollama isn't answering at ${OLLAMA.url}. Start it, or set OLLAMA_HOST.`);
            if (!installed.includes(model)) throw new Error(`Ollama has no model ${model}. Installed: ${installed.join(', ')}.`);
            checked = true;
          }
          return player.wake(turn);
        },
      };
    },
  },
});
