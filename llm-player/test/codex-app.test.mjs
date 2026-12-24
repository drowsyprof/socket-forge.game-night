import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { lockdown, answerRequest, lockedDown, appServerEnv, createAppServerPlayer } from '../src/codex-app.mjs';

const bridge = { url: 'http://127.0.0.1:5000', token: 'secret' };

test('a seat thread gets only the seat\'s tools, read-only, and Codex\'s own MCP servers are off', () => {
  const l = lockdown({ otherServers: ['computer-use', 'node_repl', 'forge'], nodeBin: '/usr/bin/node' });
  assert.equal(l.approvalPolicy, 'never');
  assert.equal(l.sandbox, 'read-only');
  assert.deepEqual(l.config['mcp_servers.forge.enabled_tools'], ['decision', 'act', 'say']);
  assert.deepEqual(l.config['mcp_servers.forge.env_vars'], ['LLM_PLAYER_BRIDGE', 'LLM_PLAYER_TOKEN']);
  assert.equal(l.config['mcp_servers.computer-use.enabled'], false);
  assert.equal(l.config['mcp_servers.node_repl.enabled'], false);
  assert.equal(l.config['mcp_servers.forge.enabled'], undefined, 'the seat\'s own server stays on');
  assert.equal(l.config['features.shell_tool'], false);
  assert.ok(!JSON.stringify(l).includes('secret'), 'the token is not in the thread\'s config');
});

test('the app-server gets the token in its environment and no API keys', () => {
  const env = appServerEnv(bridge, { HOME: '/h', PATH: '/bin', OPENAI_API_KEY: 'k', CODEX_API_KEY: 'k' });
  assert.equal(env.LLM_PLAYER_TOKEN, 'secret');
  assert.equal(env.HOME, '/h');
  assert.equal(env.OPENAI_API_KEY, undefined);
  assert.equal(env.CODEX_API_KEY, undefined);
});

test('in the built app the bridge runs on Electron as Node', () => {
  const base = { HOME: '/h', ELECTRON_RUN_AS_NODE: '1' };
  assert.equal(appServerEnv(bridge, base).ELECTRON_RUN_AS_NODE, '1');
  const l = lockdown({ nodeBin: '/Apps/Game Night', baseEnv: base });
  assert.deepEqual(l.config['mcp_servers.forge.env_vars'], ['LLM_PLAYER_BRIDGE', 'LLM_PLAYER_TOKEN', 'ELECTRON_RUN_AS_NODE']);
});

test('every approval is declined, and other requests are refused', () => {
  assert.deepEqual(answerRequest('item/commandExecution/requestApproval'), { decision: 'decline' });
  assert.deepEqual(answerRequest('item/fileChange/requestApproval'), { decision: 'decline' });
  assert.deepEqual(answerRequest('mcpServer/elicitation/request'), { action: 'decline', content: null, _meta: null });
  assert.throws(() => answerRequest('item/tool/requestUserInput'));
});

test('a thread opened without the limits is caught', () => {
  assert.equal(lockedDown({ sandbox: { type: 'readOnly' }, approvalPolicy: 'never' }), true);
  assert.equal(lockedDown({ sandbox: { type: 'workspaceWrite' }, approvalPolicy: 'never' }), false);
  assert.equal(lockedDown({ sandbox: { type: 'readOnly' }, approvalPolicy: 'onRequest' }), false);
});

/** A stand-in codex app-server: answers the protocol the way Codex does, and records the calls. */
function fakeAppServer({ sandbox = 'readOnly' } = {}) {
  const calls = [];
  let spawned = 0;
  const spawnImpl = () => {
    spawned++;
    const child = new EventEmitter();
    child.stdout = new PassThrough(); child.stdin = new PassThrough(); child.kill = () => child.emit('exit', 0);
    const send = m => child.stdout.write(JSON.stringify(m) + '\n');
    let buf = '';
    child.stdin.on('data', d => {
      buf += d;
      let i;
      while ((i = buf.indexOf('\n')) !== -1) {
        const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1);
        calls.push(m);
        if (m.id === undefined) continue;
        if (m.method === 'initialize') send({ id: m.id, result: {} });
        else if (m.method === 'config/read') send({ id: m.id, result: { config: { mcp_servers: { other: {} } } } });
        else if (m.method === 'thread/start' || m.method === 'thread/resume') send({ id: m.id, result: { thread: { id: m.params.threadId ?? 'th1' }, sandbox: { type: sandbox }, approvalPolicy: 'never' } });
        else if (m.method === 'turn/start') {
          send({ id: m.id, result: { turn: { id: 'tu1' } } });
          // Codex asks for an approval mid-turn; the player must answer it.
          send({ id: 99, method: 'item/commandExecution/requestApproval', params: { threadId: 'th1' } });
          send({ method: 'thread/tokenUsage/updated', params: { threadId: m.params.threadId, tokenUsage: { total: { inputTokens: 500, cachedInputTokens: 400, outputTokens: 20 } } } });
          send({ method: 'turn/completed', params: { threadId: m.params.threadId, turn: { id: 'tu1', status: 'completed' } } });
        }
      }
    });
    setImmediate(() => child.emit('spawn'));
    return child;
  };
  return { spawnImpl, calls, spawned: () => spawned };
}

test('a wake opens the game\'s thread once, runs a turn, declines approvals, and reports running tokens', async () => {
  const fake = fakeAppServer();
  const workspace = mkdtempSync(join(tmpdir(), 'codex-app-'));
  const p = createAppServerPlayer({ bridge, workspace, bin: 'codex', spawnImpl: fake.spawnImpl });
  const first = await p.wake({ prompt: 'Your decision', model: 'gpt-6-luna', reasoning: 'low' });
  assert.deepEqual(first, { sessionId: 'th1', tokens: { input: 500, cached: 400, output: 20, running: true } });
  const second = await p.wake({ prompt: 'Next decision', sessionId: 'th1' });
  assert.equal(second.sessionId, 'th1');
  const methods = fake.calls.filter(c => c.method).map(c => c.method);
  assert.deepEqual(methods, ['initialize', 'initialized', 'config/read', 'thread/start', 'turn/start', 'turn/start'], 'one handshake and one thread for the game');
  const start = fake.calls.find(c => c.method === 'thread/start');
  assert.equal(start.params.config['mcp_servers.other.enabled'], false);
  const turn = fake.calls.find(c => c.method === 'turn/start');
  assert.deepEqual(turn.params.input, [{ type: 'text', text: 'Your decision', text_elements: [] }]);
  assert.equal(turn.params.effort, 'low');
  assert.deepEqual(fake.calls.find(c => c.id === 99)?.result, { decision: 'decline' });
  assert.equal(fake.spawned(), 1, 'one app-server for the driver');
  p.close();
});

test('a thread that comes back without the limits gets no prompt', async () => {
  const fake = fakeAppServer({ sandbox: 'dangerFullAccess' });
  const p = createAppServerPlayer({ bridge, workspace: mkdtempSync(join(tmpdir(), 'codex-app-')), bin: 'codex', spawnImpl: fake.spawnImpl });
  await assert.rejects(p.wake({ prompt: 'x' }), /didn't apply|did not apply/);
  assert.ok(!fake.calls.some(c => c.method === 'turn/start'));
  p.close();
});

test('a codex that is not installed fails the start without crashing the app', async () => {
  // On Windows the app-server starts through cmd.exe, which starts fine, says codex isn't a
  // command and exits; writing to it then fails with EPIPE on its stdin.
  const { AppServer } = await import('../src/codex-app.mjs');
  const spawnImpl = () => {
    const child = new EventEmitter();
    child.stdout = new PassThrough(); child.kill = () => {};
    child.stdin = new PassThrough();
    child.stdin.write = () => { setImmediate(() => { child.stdin.emit('error', Object.assign(new Error('write EPIPE'), { code: 'EPIPE' })); child.emit('exit', 1); }); return false; };
    setImmediate(() => child.emit('spawn'));
    return child;
  };
  await assert.rejects(AppServer.start({ bridge, bin: 'codex', spawnImpl }), /closed/);
});
