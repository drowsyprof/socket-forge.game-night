// An MCP server with which any agent (Claude Code, Codex, Cursor...) plays by itself: it joins a lobby by
// its invite code, waits for a decision, acts, and waits again. README.md says how to add it to an agent.
//
// Options: --server (http://localhost:7171 unless given), --name (the player's name), --persona, and
// --wait, the seconds wait_for_decision waits before it returns "waiting" (240; keep it under the agent's
// tool timeout). A server on a network needs its password, in the environment as
// LLM_PLAYER_PASSWORD.
import { parseArgs } from 'node:util';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { joinAsPlayer } from './player.mjs';
import { TOOLS, callTool } from './tools.mjs';
import { mcpRules } from './prompt.mjs';

const { values } = parseArgs({ options: {
  server: { type: 'string', default: 'http://localhost:7171' },
  wait: { type: 'string', default: '240' },
  name: { type: 'string', default: 'LLM' },
  persona: { type: 'string' },
} });
const waitSeconds = Math.max(5, Number(values.wait) || 240);
// The MCP messages go over the standard output, so everything else goes to the standard error.
const log = line => console.error(line);

const object = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
const tools = [
  {
    name: 'join_lobby',
    description: 'Joins a lobby by its invite code, takes a deck there and gets ready. Returns how to play.',
    inputSchema: object({ code: { type: 'string', description: 'The invite code, such as K7QM-2XHD.' }, name: { type: 'string', description: 'Your name at the table.' } }, ['code']),
  },
  {
    name: 'wait_for_decision',
    description: `Waits up to ${waitSeconds} s for your next real decision. Returns status "your_decision" with the board and the decision, "waiting" when nothing came yet (call it again at once), "game_over" (call it again for the lobby's next game) or "lobby_over".`,
    inputSchema: object({}),
  },
  ...TOOLS,
  { name: 'leave_lobby', description: 'Leaves the lobby. In a game, that concedes it.', inputSchema: object({}) },
];

let player = null;
async function call(name, args) {
  if (player?.ended && name !== 'wait_for_decision') player = null;
  if (name === 'join_lobby') {
    if (player) return { error: 'You are in a lobby already. Call leave_lobby first.' };
    player = await joinAsPlayer({ url: values.server, code: args.code, name: args.name ?? values.name, persona: values.persona, password: process.env.LLM_PLAYER_PASSWORD, log });
    return { name: player.name, howToPlay: mcpRules(player.persona) };
  }
  if (!player) return { error: 'You are in no lobby. Call join_lobby with an invite code.' };
  if (name === 'wait_for_decision') return player.waitForDecision(waitSeconds * 1000);
  if (name === 'leave_lobby') { await player.leave(); player = null; return { status: 'left' }; }
  return callTool(player, name, args);
}

const server = new Server({ name: 'forge-player', version: '1.0.0' }, { capabilities: { tools: {} } });
server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools }));
server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
  const result = await call(params.name, params.arguments ?? {}).catch(e => ({ error: e.message }));
  return { content: [{ type: 'text', text: JSON.stringify(result) }], ...(result.error ? { isError: true } : {}) };
});
await server.connect(new StdioServerTransport());
