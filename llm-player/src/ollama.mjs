// Plays with a local model through Ollama. Ollama runs no tools, so this does: it sends the chat with the
// player's tools, runs each tool the model calls, sends the results back, and stops when the model answers
// without a tool call or Forge moves on to someone else. It keeps the conversation too, trimmed to fit the
// model's context.
import { randomUUID } from 'node:crypto';
import { TOOLS as SEAT_TOOLS } from './tools.mjs';

export const DEFAULTS = Object.freeze({ url: process.env.OLLAMA_HOST || 'http://127.0.0.1:11434', model: 'gemma4:latest', context: 32768 });
const CHAT_MS = 5 * 60_000;
/** Tool calls one wake may make before it is cut off, so a model stuck in a loop can't hold the game. */
const MAX_STEPS = 40;

/** How a local model keeps playing: we end its turn when Forge moves on, so it never has to. */
export const OLLAMA_LOOP = 'Each message from the user is your seat\'s next decision. Act on it with the act tool, one call at a time, until act returns status "done" or "game_over". Always answer with a tool call while you have a decision.';

/** The player's tools, in Ollama's (OpenAI-style) format. */
export const TOOLS = SEAT_TOOLS.map(({ name, description, inputSchema }) => ({ type: 'function', function: { name, description, parameters: inputSchema } }));

/**
 * The messages to send: the system message, then the newest messages that fit in maxChars,
 * starting at a user message so no tool result is cut from its call. The current wake's user
 * message and everything after it are always kept.
 */
export function trimHistory(messages, maxChars, keepFrom = messages.length) {
  const [system, ...rest] = messages;
  const size = m => JSON.stringify(m).length;
  const offset = 1;
  let start = Math.min(keepFrom, messages.length) - offset;   // index in rest of the current wake's user message
  let used = size(system) + rest.slice(Math.max(0, start)).reduce((n, m) => n + size(m), 0);
  for (let i = start - 1; i >= 0; i--) {
    used += size(rest[i]);
    if (used > maxChars) break;
    if (rest[i].role === 'user') start = i;
  }
  return [system, ...rest.slice(Math.max(0, start))];
}

/** A tool call's arguments as an object (models send an object, or sometimes a JSON string). */
export function toolArgs(call) {
  const a = call?.function?.arguments;
  if (typeof a === 'string') { try { return JSON.parse(a); } catch { return {}; } }
  return a && typeof a === 'object' ? a : {};
}

/**
 * Plays Ollama turns for one player, keeping each game's conversation in memory. `call(name, args)` runs
 * one of the player's tools.
 * wake() resolves with { sessionId, tokens } (tokens: this wake's own).
 */
export function createOllamaPlayer({ url = DEFAULTS.url, model = DEFAULTS.model, context = DEFAULTS.context, think = false, call, fetchImpl = fetch, log = () => {} }) {
  const conversations = new Map();
  // About three characters to a token, keeping a quarter of the window for the reply.
  const maxChars = Math.floor(context * 3 * 0.75);

  async function chat(messages) {
    const r = await fetchImpl(new URL('/api/chat', url), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, messages, tools: TOOLS, stream: false, think, options: { num_ctx: context } }),
      signal: AbortSignal.timeout(CHAT_MS),
    });
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`Ollama answered ${r.status}: ${body.error ?? 'no reason given'}`);
    return body;
  }

  // rules: how to play, for a new conversation.
  async function wake({ prompt, sessionId, rules }) {
    const id = sessionId ?? randomUUID();
    let messages = conversations.get(id);
    if (!messages) {
      messages = [{ role: 'system', content: `${rules}\n\n${OLLAMA_LOOP}` }];
      conversations.set(id, messages);
    }
    const keepFrom = messages.length;
    messages.push({ role: 'user', content: prompt });
    const tokens = { input: 0, cached: 0, output: 0 };
    for (let step = 0; step < MAX_STEPS; step++) {
      const r = await chat(trimHistory(messages, maxChars, keepFrom));
      tokens.input += r.prompt_eval_count ?? 0;
      tokens.output += r.eval_count ?? 0;
      const reply = { role: 'assistant', content: r.message?.content ?? '' };
      const calls = r.message?.tool_calls ?? [];
      if (calls.length) reply.tool_calls = calls;
      // An answer with no tool call ends the turn; the driver wakes the model again if Forge is
      // still waiting on it. The answer isn't kept: a small model that sees one goes on giving them.
      if (!calls.length) return { sessionId: id, tokens };
      messages.push(reply);
      let finished = false;
      for (const c of calls) {
        const name = c.function?.name;
        const result = await call(name, toolArgs(c)).catch(e => ({ error: e.message }));
        messages.push({ role: 'tool', tool_name: name, content: JSON.stringify(result) });
        // Forge has moved on: end the turn here, without another call to the model.
        if (['done', 'game_over', 'lobby_over'].includes(result.status)) { finished = true; break; }
      }
      if (finished) return { sessionId: id, tokens };
    }
    log(`The model made ${MAX_STEPS} tool calls in one turn; ending the turn.`);
    return { sessionId: id, tokens };
  }

  /** The models Ollama has installed (GET /api/tags). */
  async function models() {
    const r = await fetchImpl(new URL('/api/tags', url), { signal: AbortSignal.timeout(5000) });
    return ((await r.json()).models ?? []).map(m => m.name);
  }

  return { wake, models, forget: id => conversations.delete(id) };
}
