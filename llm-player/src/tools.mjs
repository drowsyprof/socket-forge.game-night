// The tools an LLM plays with, the same whichever program runs it: Claude Code and Codex get them from
// mcp-bridge.mjs, a local model from ollama.mjs, and an agent that plays by itself from mcp.mjs.

const object = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });

/** Each as MCP describes a tool. */
export const TOOLS = [
  {
    name: 'decision',
    description: 'The board from your seat and what Forge is asking you now, without waiting.',
    inputSchema: object({}),
  },
  {
    name: 'act',
    description: 'One click or answer for your seat. Returns the next decision (status "your_decision"), "done" when Forge has moved on, or "game_over". action: ok or cancel (the prompt\'s buttons), card, player or stack (click the one with this id), answer (answer the open question with value). In a draft: pick, with id the "i" of a card in the pack.',
    inputSchema: object({
      action: { type: 'string', enum: ['ok', 'cancel', 'card', 'player', 'stack', 'answer', 'pick'] },
      id: { type: 'integer', description: 'The card, player or stack item to click; in a draft, the pack card\'s "i".' },
      value: { description: 'For answer: an array of option indexes; amounts for kind "assign" (or "skip"); a string for kind "input"; { "number": N } where the question has "numbers".' },
      say: { type: 'string', description: 'A line to say to the table as you make this move, in your personality. Leave it out for most moves.' },
    }, ['action']),
  },
  {
    name: 'say',
    description: 'Say one short line to everyone at the table, in your personality, without making a move. Use act\'s say to speak with a move.',
    inputSchema: object({ text: { type: 'string', description: 'The line to say.' } }, ['text']),
  },
];

/** Runs one of the tools for a player (player.mjs). Something wrong comes back as { error }. */
export async function callTool(player, name, args = {}) {
  switch (name) {
    case 'decision': return { decision: player.decision() };
    case 'act': return player.act(args);
    case 'say': return player.say(args.text);
    default: return { error: `Unknown tool: ${name}. Use ${TOOLS.map(t => t.name).join(', ')}.` };
  }
}
