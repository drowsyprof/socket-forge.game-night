import test from 'node:test';
import assert from 'node:assert/strict';
import { summarize, formatSummary } from '../src/pace.mjs';
import { codexInvocation, TOOLS } from '../src/codex.mjs';
import { wakePrompt, RULES, WAKE_LOOP, MCP_LOOP } from '../src/prompt.mjs';

test('the summary counts passes, LLM actions and LLM time, by turn', () => {
  const s = summarize([
    { at: 1000, turn: 1, source: 'auto' }, { at: 2000, turn: 1, source: 'auto' },
    { at: 3000, turn: 2, source: 'llm', thinkMs: 2000 }, { at: 4000, turn: 2, source: 'llm', thinkMs: 4000 }, { at: 5000, turn: 3, source: 'llm' },
    { at: 6000, turn: 2, source: 'wake', ms: 4500, tokens: { input: 1000, cached: 800, output: 50, running: true } },
    { at: 7000, turn: 3, source: 'wake', ms: 1500, tokens: { input: 3000, cached: 2500, output: 90, running: true } }, { at: 8000, turn: 3, source: 'fallback' },
  ]);
  assert.equal(s.turns, 3);
  assert.equal(s.gameMs, 7000);
  assert.equal(s.auto, 2);
  assert.equal(s.llmActions, 3);
  assert.equal(s.fallbacks, 1);
  assert.equal(s.wakes, 2);
  assert.equal(s.wakeMs, 6000);
  assert.equal(s.inputTokens, 3000, 'Codex reports a running total, so the largest is kept');
  assert.deepEqual(s.perTurn[2], { auto: 0, llm: 2 });
  const text = formatSummary(s).join('\n');
  assert.match(text, /LLM thinking: 3\.0 s per action/, 'actions with no thinking time are left out of the average');
  assert.match(text, /Wakes: 2, 6\.0 s in all, 2\.0 s per action/);
  assert.match(text, /1: 0\/2 · 2: 2\/0 · 3: 1\/0/);
  assert.ok(!formatSummary(summarize([{ at: 1, turn: 1, source: 'llm', thinkMs: 10 }])).join('\n').includes('Wakes'), 'the wait setup has no wakes');
});

test('Codex gets only the seat\'s tools, read-only, with the bridge token out of its arguments', () => {
  const inv = codexInvocation({ workspace: '/tmp/w', bridge: { url: 'http://127.0.0.1:5000', token: 'secret' }, baseEnv: { HOME: '/h', OPENAI_API_KEY: 'x' } });
  const args = inv.args.join(' ');
  assert.ok(!args.includes('secret'));
  assert.equal(inv.env.LLM_PLAYER_TOKEN, 'secret');
  assert.equal(inv.env.OPENAI_API_KEY, undefined, 'unrelated keys are not passed on');
  assert.ok(args.includes('sandbox_mode="read-only"'));
  assert.ok(args.includes(`mcp_servers.forge.enabled_tools=${JSON.stringify(TOOLS)}`));
  assert.deepEqual(inv.args.slice(0, 2), ['exec', '--json']);
  const resumed = codexInvocation({ sessionId: 'abc', workspace: '/tmp/w', bridge: { url: 'http://x', token: 't' } });
  assert.deepEqual(resumed.args.slice(0, 3), ['exec', 'resume', 'abc']);
  assert.throws(() => codexInvocation({ reasoning: 'huge', workspace: '/w', bridge: { url: 'u', token: 't' } }));
});

test('in the built app Codex passes ELECTRON_RUN_AS_NODE to the bridge', () => {
  const inv = codexInvocation({ workspace: '/w', bridge: { url: 'u', token: 't' }, baseEnv: { HOME: '/h', ELECTRON_RUN_AS_NODE: '1' } });
  assert.equal(inv.env.ELECTRON_RUN_AS_NODE, '1');
  assert.ok(inv.args.join(' ').includes('mcp_servers.forge.env_vars=["LLM_PLAYER_BRIDGE","LLM_PLAYER_TOKEN","ELECTRON_RUN_AS_NODE"]'));
});

test('the first wake of a game explains the seat; later wakes carry only the decision', () => {
  const first = wakePrompt({ name: 'LLM 1', decision: { turn: 1 }, first: true });
  assert.ok(first.startsWith(RULES));
  assert.ok(first.includes(WAKE_LOOP) && !first.includes(MCP_LOOP), 'a woken LLM ends its turn; it does not wait');
  assert.match(first, /Your name at the table: LLM 1/);
  const later = wakePrompt({ name: 'LLM 1', decision: { turn: 2 } });
  assert.ok(!later.includes('Your name'));
  assert.match(later, /"turn":2/);
  assert.match(wakePrompt({ decision: {}, retry: 1 }), /without settling this decision/);
});
