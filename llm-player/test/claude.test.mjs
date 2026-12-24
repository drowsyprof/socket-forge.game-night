import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { existsSync, mkdtempSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { claudeArgs, mcpConfig, streamReader, runWake } from '../src/claude.mjs';
import { summarize } from '../src/pace.mjs';

const bridge = { url: 'http://127.0.0.1:5000', token: 'secret' };

test('a new session gets our id; a later wake resumes it, with only the seat\'s tools', () => {
  const first = claudeArgs({ sessionId: 'abc', resume: false, model: 'sonnet', mcpFile: '/w/mcp.json' });
  assert.deepEqual(first.slice(0, 3), ['-p', '--session-id', 'abc']);
  const later = claudeArgs({ sessionId: 'abc', resume: true, mcpFile: '/w/mcp.json' });
  assert.deepEqual(later.slice(0, 3), ['-p', '--resume', 'abc']);
  const flag = (args, name) => args[args.indexOf(name) + 1];
  assert.equal(flag(later, '--tools'), '', 'no built-in tools');
  assert.equal(flag(later, '--allowedTools'), 'mcp__forge');
  assert.equal(flag(later, '--permission-mode'), 'dontAsk');
  assert.equal(flag(later, '--setting-sources'), '', 'none of the user\'s settings');
  assert.ok(later.includes('--strict-mcp-config') && later.includes('--disable-slash-commands'));
  assert.equal(flag(later, '--output-format'), 'stream-json');
  assert.ok(!later.join(' ').includes('secret'), 'the bridge token is not on the command line');
  assert.throws(() => claudeArgs({ sessionId: 'a', model: 'so net', mcpFile: 'x' }));
});

test('the MCP config names only the seat\'s bridge server, with its token', () => {
  const c = mcpConfig({ bridge, nodeBin: '/usr/bin/node' });
  assert.deepEqual(Object.keys(c.mcpServers), ['forge']);
  assert.equal(c.mcpServers.forge.command, '/usr/bin/node');
  assert.match(c.mcpServers.forge.args[0], /mcp-bridge\.mjs$/);
  assert.deepEqual(c.mcpServers.forge.env, { LLM_PLAYER_BRIDGE: bridge.url, LLM_PLAYER_TOKEN: 'secret' });
});

test('in the built app the bridge runs on Electron as Node', () => {
  const c = mcpConfig({ bridge, nodeBin: '/Apps/Game Night', baseEnv: { ELECTRON_RUN_AS_NODE: '1' } });
  assert.equal(c.mcpServers.forge.env.ELECTRON_RUN_AS_NODE, '1');
});

test('a run that still has other tools is refused before the model is called', () => {
  const r = streamReader();
  assert.equal(r.line(JSON.stringify({ type: 'system', subtype: 'init', tools: ['mcp__forge__act', 'Bash'], permissionMode: 'dontAsk' })), 'refuse');
  assert.throws(() => r.outcome(), /Bash/);
  const ok = streamReader();
  assert.equal(ok.line(JSON.stringify({ type: 'system', subtype: 'init', tools: ['mcp__forge__act', 'mcp__forge__decision'], permissionMode: 'dontAsk' })), null);
  assert.equal(streamReader().line(JSON.stringify({ type: 'system', subtype: 'init', tools: [], permissionMode: 'default' })), 'refuse');
});

test('the result event gives the session and the run\'s tokens; a failed turn throws', () => {
  const r = streamReader();
  r.line('not json');
  r.line(JSON.stringify({ type: 'result', subtype: 'success', is_error: false, session_id: 's1',
    usage: { input_tokens: 100, cache_read_input_tokens: 900, cache_creation_input_tokens: 50, output_tokens: 40 } }));
  assert.deepEqual(r.outcome(), { sessionId: 's1', tokens: { input: 1050, cached: 900, output: 40 } });
  const bad = streamReader();
  bad.line(JSON.stringify({ type: 'result', subtype: 'error_max_turns', is_error: true }));
  assert.throws(() => bad.outcome(), /error_max_turns/);
  assert.throws(() => streamReader().outcome('boom'), /without finishing its turn\. boom/);
});

test('Claude runs\' tokens add up in the summary, where Codex\'s running totals do not', () => {
  const s = summarize([
    { source: 'wake', ms: 1, tokens: { input: 100, cached: 50, output: 5 } },
    { source: 'wake', ms: 1, tokens: { input: 200, cached: 150, output: 7 } },
  ]);
  assert.equal(s.inputTokens, 300);
  assert.equal(s.outputTokens, 12);
});

test('a wake writes the MCP config for this user only, sends the prompt, and returns the session', async () => {
  const workspace = mkdtempSync(join(tmpdir(), 'claude-seat-'));
  let seen;
  const spawnImpl = (bin, args, opts) => {
    const file = args[args.indexOf('--mcp-config') + 1];
    seen = { bin, args, opts, file, config: JSON.parse(readFileSync(file, 'utf8')), mode: statSync(file).mode };
    const child = new EventEmitter();
    child.stdout = new PassThrough(); child.stderr = new PassThrough(); child.stdin = new PassThrough();
    let prompt = '';
    child.stdin.on('data', d => { prompt += d; });
    child.stdin.on('end', () => {
      seen.prompt = prompt;
      child.stdout.end([
        JSON.stringify({ type: 'system', subtype: 'init', tools: ['mcp__forge__act'], permissionMode: 'dontAsk', model: 'claude-sonnet' }),
        JSON.stringify({ type: 'result', subtype: 'success', is_error: false, session_id: seen.args[2], usage: { input_tokens: 10, output_tokens: 2 } }),
      ].join('\n') + '\n');
      setTimeout(() => child.emit('close', 0), 20);
    });
    return child;
  };
  const r = await runWake({ prompt: 'Your decision', workspace, bridge, model: 'haiku', bin: 'claude', spawnImpl });
  assert.equal(seen.prompt, 'Your decision');
  assert.equal(seen.opts.cwd, workspace, 'a session resumes only from its own folder');
  assert.equal(seen.args[seen.args.indexOf('--model') + 1], 'haiku');
  assert.equal(r.sessionId, seen.args[2]);
  assert.equal(seen.config.mcpServers.forge.env.LLM_PLAYER_TOKEN, 'secret');
  // Windows has no such mode bits: there the file has its folder's access, the user's own.
  if (process.platform !== 'win32') assert.equal(seen.mode & 0o077, 0, 'nobody else can read the token');
  assert.ok(!existsSync(seen.file), 'the token does not stay behind');
});
