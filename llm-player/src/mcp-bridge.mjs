// The MCP server that gives Claude Code or Codex the player's tools. The LLM's program starts it for each
// run, and it passes each call to the player's process (driver.mjs) over a local address, with its token.
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { TOOLS } from './tools.mjs';

const { LLM_PLAYER_BRIDGE: bridge, LLM_PLAYER_TOKEN: token } = process.env;
if (!bridge || !token) throw new Error('The LLM player starts this program: it needs LLM_PLAYER_BRIDGE and LLM_PLAYER_TOKEN.');

async function call(name, args) {
  const r = await fetch(bridge, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, args }),
    signal: AbortSignal.timeout(40000),
  });
  return r.json();
}

const server = new Server({ name: 'forge-seat', version: '1.0.0' }, { capabilities: { tools: {} } });
server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: TOOLS }));
server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
  const result = await call(params.name, params.arguments ?? {}).catch(e => ({ error: e.message }));
  return { content: [{ type: 'text', text: JSON.stringify(result) }], ...(result.error ? { isError: true } : {}) };
});
await server.connect(new StdioServerTransport());
