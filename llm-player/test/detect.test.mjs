import test from 'node:test';
import assert from 'node:assert/strict';
import { detectClaude, detectCodex, detectDrivers, detectOllama } from '../src/detect.mjs';

// The shape of Codex's model/list, trimmed.
const codexModels = [
  { id: 'gpt-6.1-terra', displayName: 'GPT-6.1 Terra', hidden: false, isDefault: true, defaultReasoningEffort: 'low',
    supportedReasoningEfforts: ['low', 'medium', 'high', 'xhigh', 'max', 'ultra'].map(reasoningEffort => ({ reasoningEffort })) },
  { id: 'gpt-6-luna', displayName: 'GPT-6-Luna', hidden: false, isDefault: false, defaultReasoningEffort: 'medium',
    supportedReasoningEfforts: ['low', 'medium', 'high'].map(reasoningEffort => ({ reasoningEffort })) },
  { id: 'secret', hidden: true, supportedReasoningEfforts: [] },
];

test('Codex offers the account\'s models with their reasoning levels, without ultra', async () => {
  const c = await detectCodex(async () => codexModels);
  assert.deepEqual(c.models.map(m => m.id), ['gpt-6.1-terra', 'gpt-6-luna'], 'hidden models are left out');
  assert.deepEqual(c.models[0].efforts, ['low', 'medium', 'high', 'xhigh', 'max'], 'ultra hands work to sub-agents, which the seat turns off');
  assert.equal(c.models[0].label, 'GPT-6.1 Terra');
  assert.equal(c.models[0].defaultEffort, 'medium', 'the driver\'s own default where the model has it');
  assert.equal(c.defaultModel, 'gpt-6-luna', 'the driver\'s default model where the account has it');
  assert.equal(c.effortLabel, 'Reasoning');
  assert.equal((await detectCodex(async () => [codexModels[0]])).defaultModel, 'gpt-6.1-terra', 'else Codex\'s own default');
  assert.equal(await detectCodex(async () => []), null);
});

test('Claude offers its aliases with the effort levels its help lists', async () => {
  const help = `Usage: claude [options]\n  --effort <level>      Effort level for the current session\n                        (low, medium, high, xhigh, max)\n  --environment <id>    ...`;
  const c = await detectClaude(async () => help);
  assert.deepEqual(c.models.map(m => m.id), ['fable', 'opus', 'sonnet', 'haiku']);
  assert.deepEqual(c.models[1].efforts, ['low', 'medium', 'high', 'xhigh', 'max']);
  assert.equal(c.models[1].defaultEffort, 'medium');
  assert.equal(c.defaultModel, 'sonnet');
  const old = await detectClaude(async () => 'Usage: claude [options]\n  --model <model>');
  assert.equal(old.models[0].efforts, undefined, 'a Claude Code without --effort offers no effort choice');
  assert.equal(old.effortLabel, undefined);
});

test('Ollama offers installed models that support tools, with thinking where they can think', async () => {
  const caps = { 'gemma4:latest': ['completion', 'tools', 'thinking'], 'llama3.1:8b': ['completion', 'tools'], 'qwen2.5-coder:1.5b-base': ['completion', 'insert'] };
  const o = await detectOllama({ tags: async () => Object.keys(caps).map(name => ({ name })), capabilities: async n => caps[n] });
  assert.deepEqual(o.models, [
    { id: 'gemma4:latest', label: 'gemma4:latest', efforts: ['off', 'on'], defaultEffort: 'off' },
    { id: 'llama3.1:8b', label: 'llama3.1:8b' },
  ], 'a model without tools can\'t play a seat');
  assert.equal(o.defaultModel, 'gemma4:latest');
  assert.equal(o.effortLabel, 'Thinking');
  assert.equal(await detectOllama({ tags: async () => [], capabilities: async () => [] }), null);
});

test('a driver whose tool is missing or fails is left out; Codex\'s list serves both Codex drivers', async () => {
  const d = await detectDrivers({ codex: async () => ({ models: [{ id: 'm' }], defaultModel: 'm' }), claude: async () => { throw new Error('not installed'); }, ollama: async () => null }, 'linux');
  assert.deepEqual(Object.keys(d), ['codex', 'codex-app']);
  const w = await detectDrivers({ codex: async () => ({ models: [{ id: 'm' }], defaultModel: 'm' }), claude: async () => null, ollama: async () => null }, 'win32');
  assert.deepEqual(Object.keys(w), ['codex-app'], "the CLI driver can't start on Windows");
});

