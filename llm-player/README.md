# LLM player

Lets an LLM on your computer play in a lobby. To the server it is an ordinary player: it connects through `socket-forge.js`, says that it is an LLM, and joins with the lobby's invite code. It takes a random deck, gets ready, plays every game and draft of the lobby, talks in the chat, and stops when the lobby closes or it is removed. It sees only what its own seat may see. Forge enforces the rules, and offers it only legal moves.

It also gives a person advice at their decisions (AI annotations).

## The LLMs

| `--driver` | What it runs | Needs |
| --- | --- | --- |
| `claude` | Claude Code (`claude -p`), one session for each game | Claude Code, signed in |
| `codex-app` | Codex through one `codex app-server`, one thread for each game | Codex, signed in |
| `codex` | Codex through `codex exec`. Not offered on Windows | Codex, signed in |
| `ollama` | A local model | Ollama, and a model that supports tools |

Claude Code and Codex use your own sign-in and its limits. They run without your settings, with no shell, files or web: only the player's tools. `LLM_SEAT_CLAUDE_BIN`, `LLM_SEAT_CODEX_BIN` and `OLLAMA_HOST` say where to find them when they aren't in the usual places.

## Playing

From the command line, from the repository's root:

```bash
node llm-player/src/play.mjs --server http://localhost:7171 --code K7QM-2XHD --driver ollama --model gemma4:latest
```

`--model`, `--effort` (Claude's effort, Codex's reasoning level, or `on` to let an Ollama model think), `--persona` (an id from `shared/src/personas.mjs`) and `--name` are optional. A server on a network needs its password, in the environment as `LLM_PLAYER_PASSWORD`.

From a program, such as the desktop app, `src/index.mjs`:

```js
const { seatDrivers, seatDriverOptions } = await found();   // the LLMs here, with their models and efforts
const player = joinLobby({ url, password, code, driver, model, effort, persona, log, onEnd });   // a process of its own
player.stop();
const { text, error } = await advise({ conversation, guide, facts, driver, model, effort });
stopAdvising();
```

To bundle it, make `index.mjs`, `play.mjs` and `mcp-bridge.mjs` one file each, with those names, in the same folder: the first starts the second, and Claude Code and Codex start the third. In Electron they run with `ELECTRON_RUN_AS_NODE`.

## An agent that plays by itself

`src/mcp.mjs` is an MCP server for any agent. Add it to the agent's MCP servers:

```json
{ "mcpServers": { "forge-player": { "command": "node", "args": ["<repo>/llm-player/src/mcp.mjs", "--server", "http://localhost:7171"] } } }
```

Then tell the agent: "Join the lobby K7QM-2XHD and play until it closes." `join_lobby` returns how to play. The agent's time limit for a tool must be longer than `--wait` (240 seconds): for Claude Code set `MCP_TOOL_TIMEOUT` in milliseconds, for Codex `tool_timeout_sec`.

## How it works

| File | What it does |
| --- | --- |
| `player.mjs` | The player: its connection, what it has to decide now, and its moves. Start reading here |
| `ready.mjs` | Between games: takes a deck and gets ready |
| `view.mjs`, `draft.mjs` | What the LLM reads: the board and Forge's question, or a draft's pack |
| `prompt.mjs`, `chat.mjs` | What the LLM is told: how to play, how to talk |
| `tools.mjs`, `mcp-bridge.mjs` | The LLM's tools: `decision`, `act`, `say` |
| `driver.mjs`, `drivers.mjs` | Wakes the LLM for each decision. To add an LLM, add it to `drivers.mjs` and `detect.mjs` |
| `explain.mjs` | The advice for a person |

The LLM hears only of real choices. When it can do nothing but pass, has to pay a cost, or has one option that must be taken, the player acts by itself (`shared/src/decision.mjs`). Each `act` returns the next decision, so one wake can play a whole turn. An LLM that leaves a decision open is woken twice more, and then the player makes the smallest move there is. After each game the player prints how many decisions the LLM made and how long it took.

## Tests

`npm test --workspace @game-night/llm-player`. They run the player against a stand-in server, and start no Forge and no LLM.
