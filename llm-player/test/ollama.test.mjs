import test from 'node:test';
import assert from 'node:assert/strict';
import { trimHistory, toolArgs, createOllamaPlayer, OLLAMA_LOOP } from '../src/ollama.mjs';
import { RULES, wakePrompt } from '../src/prompt.mjs';

const msg = (role, n) => ({ role, content: 'x'.repeat(n) });

test('the history keeps the system message and the newest exchanges that fit, never splitting a tool call from its result', () => {
  const m = [msg('system', 10), msg('user', 100), msg('assistant', 100), msg('tool', 100), msg('user', 100), msg('assistant', 100), msg('tool', 100), msg('user', 50)];
  const all = trimHistory(m, 10_000, 7);
  assert.equal(all.length, m.length, 'everything fits');
  const some = trimHistory(m, 700, 7);
  assert.deepEqual(some.map(x => x.role), ['system', 'user', 'assistant', 'tool', 'user'], 'the older exchange is dropped whole');
  const none = trimHistory(m, 50, 7);
  assert.deepEqual(none.map(x => x.role), ['system', 'user'], 'the current decision is always kept');
});

test('tool arguments come as an object or as a JSON string', () => {
  assert.deepEqual(toolArgs({ function: { arguments: { action: 'ok' } } }), { action: 'ok' });
  assert.deepEqual(toolArgs({ function: { arguments: '{"action":"card","id":3}' } }), { action: 'card', id: 3 });
  assert.deepEqual(toolArgs({ function: { arguments: 'nonsense' } }), {});
});

test('the first wake for Ollama carries the seat and decision, not the rules again', () => {
  const p = wakePrompt({ name: 'LLM 1', decision: { turn: 1 }, first: true, rules: false });
  assert.ok(!p.includes(RULES.slice(0, 40)));
  assert.match(p, /Your name at the table: LLM 1/);
});

/**
 * A stand-in for Ollama and the player's tools. `replies` are the model's messages in order;
 * `results` are what the tools return in order.
 */
function fake({ replies, results }) {
  const chats = [], calls = [];
  const fetchImpl = async (url, init = {}) => {
    const u = String(url);
    if (u.endsWith('/api/chat')) {
      const body = JSON.parse(init.body);
      chats.push(body);
      const message = replies.shift();
      return { ok: true, json: async () => ({ message, prompt_eval_count: 100, eval_count: 10 }) };
    }
    return { ok: true, json: async () => ({ models: [{ name: 'gemma4:latest' }] }) };
  };
  return { fetchImpl, chats, calls, call: async (name, args) => { calls.push({ name, ...args }); return results.shift(); } };
}
const toolCall = (name, args) => ({ function: { name, arguments: args } });

test('a wake runs the tool loop until Forge moves on, without asking the model again', async () => {
  const f = fake({
    replies: [
      { role: 'assistant', content: '', tool_calls: [toolCall('act', { action: 'card', id: 12 })] },
      { role: 'assistant', content: '', tool_calls: [toolCall('act', { action: 'ok' })] },
    ],
    results: [{ status: 'your_decision', decision: { prompt: 'targets' } }, { status: 'done' }],
  });
  const p = createOllamaPlayer({ model: 'gemma4:latest', context: 8192, call: f.call, fetchImpl: f.fetchImpl });
  const r = await p.wake({ prompt: 'Your decision', rules: 'RULES' });
  assert.equal(f.chats.length, 2, '"done" ends the turn with no third call to the model');
  assert.deepEqual(r.tokens, { input: 200, cached: 0, output: 20 });
  assert.deepEqual(f.calls, [{ name: 'act', action: 'card', id: 12 }, { name: 'act', action: 'ok' }]);
  const first = f.chats[0];
  assert.equal(first.model, 'gemma4:latest');
  assert.equal(first.stream, false);
  assert.equal(first.think, false);
  assert.equal(first.options.num_ctx, 8192);
  assert.deepEqual(first.messages.map(m => m.role), ['system', 'user']);
  assert.equal(first.messages[0].content, `RULES\n\n${OLLAMA_LOOP}`);
  const second = f.chats[1];
  assert.deepEqual(second.messages.map(m => m.role), ['system', 'user', 'assistant', 'tool']);
  assert.equal(second.messages[3].tool_name, 'act');
});

test('the conversation carries over to the next wake of the same game', async () => {
  const f = fake({
    replies: [
      { role: 'assistant', content: '', tool_calls: [toolCall('act', { action: 'ok' })] },
      { role: 'assistant', content: '', tool_calls: [toolCall('act', { action: 'ok' })] },
    ],
    results: [{ status: 'done' }, { status: 'done' }],
  });
  const p = createOllamaPlayer({ call: f.call, fetchImpl: f.fetchImpl });
  const one = await p.wake({ prompt: 'first' });
  await p.wake({ prompt: 'second', sessionId: one.sessionId });
  assert.deepEqual(f.chats[1].messages.map(m => m.role), ['system', 'user', 'assistant', 'tool', 'user']);
});

test('an answer with no tool call ends the turn, and a tool\'s error goes back to the model', async () => {
  const f = fake({
    replies: [
      { role: 'assistant', content: '', tool_calls: [toolCall('cast_spell', {})] },
      { role: 'assistant', content: 'I pass.' },
    ],
    results: [{ error: 'Unknown tool: cast_spell.' }],
  });
  const p = createOllamaPlayer({ call: f.call, fetchImpl: f.fetchImpl });
  await p.wake({ prompt: 'Your decision' });
  assert.equal(f.chats.length, 2);
  const toolMsg = f.chats[1].messages.at(-1);
  assert.match(toolMsg.content, /Unknown tool: cast_spell/);
});

test('an answer with no tool call isn\'t kept: a small model that sees one goes on giving them', async () => {
  const f = fake({
    replies: [{ role: 'assistant', content: 'I keep my hand!' }, { role: 'assistant', content: '', tool_calls: [toolCall('act', { action: 'ok' })] }],
    results: [{ status: 'done' }],
  });
  const p = createOllamaPlayer({ call: f.call, fetchImpl: f.fetchImpl });
  const { sessionId } = await p.wake({ prompt: 'Keep?', rules: 'RULES' });
  await p.wake({ prompt: 'Still open', rules: 'RULES', sessionId });
  assert.deepEqual(f.chats[1].messages.slice(1).map(m => m.content), ['Keep?', 'Still open']);
});

test('installed models are listed from Ollama', async () => {
  const f = fake({ replies: [], results: [] });
  assert.deepEqual(await createOllamaPlayer({ call: f.call, fetchImpl: f.fetchImpl }).models(), ['gemma4:latest']);
});
