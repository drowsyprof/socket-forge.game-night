import test from 'node:test';
import assert from 'node:assert/strict';
import { turnPrompt, tidy, explainLockdown, claudeExplainArgs, createAdviser, ollamaBackend, INSTRUCTIONS, MAX_TURNS } from '../src/explain.mjs';

test('a conversation starts with the instructions and the page\'s guide; later turns carry only the decision', () => {
  const first = turnPrompt({ first: true, guide: 'GUIDE: press Resolve', facts: { turn: 3 } });
  assert.ok(first.startsWith(INSTRUCTIONS));
  assert.match(first, /GUIDE: press Resolve/);
  assert.match(first, /"turn":3/);
  const later = turnPrompt({ first: false, guide: 'GUIDE', facts: { turn: 4 } });
  assert.doesNotMatch(later, /GUIDE/);
  assert.match(later, /A new decision/);
  assert.match(INSTRUCTIONS, /what to click/);
});

test('answers lose markdown and long ones are cut', () => {
  assert.equal(tidy('## Now\n**Bo** attacks.\n\n\n\nBlock?'), 'Now\nBo attacks.\n\nBlock?');
  assert.equal(tidy('x'.repeat(20), 10).length, 10);
});

test('a Codex thread has no tools or MCP servers and writes nothing', () => {
  const l = explainLockdown(['other', 'forge']);
  assert.equal(l.sandbox, 'read-only');
  assert.equal(l.config['mcp_servers.other.enabled'], false);
  assert.equal(l.config['features.shell_tool'], false);
  assert.equal(Object.keys(l.config).some(k => k.endsWith('.command')), false, 'no server of its own');
});

test('a Claude turn has no tools, no MCP servers and no settings, and resumes its conversation', () => {
  const a = claudeExplainArgs({ sessionId: 's1', model: 'sonnet', effort: 'low' });
  assert.equal(a[a.indexOf('--session-id') + 1], 's1');
  assert.equal(a[a.indexOf('--tools') + 1], '');
  assert.equal(a[a.indexOf('--mcp-config') + 1], '{"mcpServers":{}}');
  assert.equal(claudeExplainArgs({ sessionId: 's1', resume: true }).includes('--resume'), true);
  assert.throws(() => claudeExplainArgs({ sessionId: 's', model: 'x; rm' }));
});

test('one conversation per game, new after MAX_TURNS or for another LLM', async () => {
  const seen = [];
  const { advise } = createAdviser({ codex: { turn: async (conv, prompt, o) => { seen.push({ conv, first: prompt(conv.turns === 0), ...o }); return '**Click** Resolve.'; } } });
  const ask = (conversation, more = {}) => advise({ driver: 'codex-app', model: 'gpt-6-luna', effort: 'low', conversation, guide: 'G', facts: {}, ...more });
  assert.deepEqual(await ask('a'), { text: 'Click Resolve.' });
  await ask('a');
  await ask('b');
  assert.equal(seen[0].conv, seen[1].conv, 'the same game');
  assert.notEqual(seen[0].conv, seen[2].conv, 'another game');
  assert.match(seen[0].first, /^You advise/);
  assert.match(seen[1].first, /^A new decision/);
  assert.deepEqual([seen[0].model, seen[0].effort], ['gpt-6-luna', 'low']);
  seen[0].conv.turns = MAX_TURNS;
  await ask('a');
  assert.notEqual(seen[3].conv, seen[0].conv, 'a long conversation starts again');
  await ask('b', { model: '', effort: '' });
  assert.notEqual(seen[4].conv, seen[2].conv, 'another model, another conversation');
  assert.deepEqual([seen[4].model, seen[4].effort], [undefined, undefined], 'the backend\'s own');
});
test('Ollama keeps the conversation\'s messages: the first and the latest that fit', async () => {
  const bodies = [];
  const fetchImpl = async (url, init) => { bodies.push(JSON.parse(init.body)); return { ok: true, json: async () => ({ message: { content: `answer ${bodies.length}` } }) }; };
  const o = ollamaBackend({ fetchImpl, keep: 4 });
  const conv = {};
  for (let i = 0; i < 4; i++) await o.turn(conv, first => (first ? 'FIRST' : `turn ${i}`), { model: 'gemma' });
  assert.equal(bodies[0].messages[0].content, 'FIRST');
  const last = bodies[3].messages;
  assert.equal(last.length, 4);
  assert.equal(last[0].content, 'FIRST', 'the instructions stay');
  assert.equal(last[3].content, 'turn 3');
});

test('a new question or stop ends the last one, and a failure is an answer', async () => {
  const signals = [];
  const backends = { ollama: { turn: (conv, prompt, { signal }) => { signals.push(signal); return new Promise((ok, fail) => signal.addEventListener('abort', () => fail(new Error('Cancelled')))); } }, claude: { turn: async () => { throw new Error('down'); } } };
  const a = createAdviser(backends);
  const first = a.advise({ driver: 'ollama', conversation: 'a', facts: {} });
  const second = a.advise({ driver: 'ollama', conversation: 'a', facts: {} });
  assert.deepEqual(await first, { error: 'Cancelled' });
  assert.equal(signals[1].aborted, false);
  a.stop();
  assert.deepEqual(await second, { error: 'Cancelled' });
  assert.deepEqual(await a.advise({ driver: 'claude', conversation: 'a', facts: {} }), { error: 'down' });
  assert.match((await a.advise({ driver: 'nope', conversation: 'a', facts: {} })).error, /no LLM/);
});
