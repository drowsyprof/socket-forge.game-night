// Runs one wake of a Claude player: a headless Claude Code run (`claude -p`) that starts the game's
// session or resumes it (`--resume`). It has no built-in tools, no MCP servers but the seat's, none of the
// user's settings, plugins, hooks or slash commands, and anything that would ask for permission is
// denied. The run is stopped before the model is called if Claude Code reports any other tool.
// Uses the local Claude Code sign-in.
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { nodeEnv } from './node-env.mjs';

const mcpPath = fileURLToPath(new URL('./mcp-bridge.mjs', import.meta.url));
export const SERVER = 'forge';
export const TOOL_PREFIX = `mcp__${SERVER}__`;
export const DEFAULTS = Object.freeze({ model: 'sonnet' });
/** Claude Code has no command that lists models; these aliases follow the newest of each. */
export const MODELS = ['fable', 'opus', 'sonnet', 'haiku'];

/** The claude binary: LLM_SEAT_CLAUDE_BIN, else where the installer puts it, else on PATH. */
export function claudeBinary(env = process.env) {
  if (env.LLM_SEAT_CLAUDE_BIN) return env.LLM_SEAT_CLAUDE_BIN;
  const name = process.platform === 'win32' ? 'claude.exe' : 'claude';
  // A process started outside a shell doesn't always get the shell's PATH.
  const installed = join(homedir(), '.local', 'bin', name);
  return existsSync(installed) ? installed : 'claude';
}

/**
 * The MCP config for a wake: the seat's bridge server only. It holds the bridge token, so it is
 * written to the workspace, readable by this user only, and never put on a command line.
 */
export function mcpConfig({ bridge, nodeBin = process.execPath, baseEnv = process.env }) {
  const env = { ...nodeEnv(baseEnv), LLM_PLAYER_BRIDGE: bridge.url, LLM_PLAYER_TOKEN: bridge.token };
  return { mcpServers: { [SERVER]: { type: 'stdio', command: nodeBin, args: [resolve(mcpPath)], env } } };
}

/** Arguments for one wake. A new session gets the id we chose; later wakes resume it. */
export function claudeArgs({ sessionId, resume, model = DEFAULTS.model, effort = null, mcpFile }) {
  if (!/^[a-z0-9._-]+$/i.test(model)) throw new Error('Invalid model name');
  if (effort != null && !/^[a-z]{1,16}$/.test(effort)) throw new Error('Invalid effort level');
  return [
    '-p',
    ...(resume ? ['--resume', sessionId] : ['--session-id', sessionId]),
    '--model', model,
    ...(effort ? ['--effort', effort] : []),
    '--tools', '',
    '--strict-mcp-config',
    '--mcp-config', mcpFile,
    '--setting-sources', '',
    '--disable-slash-commands',
    '--permission-mode', 'dontAsk',
    '--permission-prompts', 'none',
    '--allowedTools', `mcp__${SERVER}`,
    '--output-format', 'stream-json',
    '--verbose',
  ];
}

/**
 * Reads Claude Code's stream-json events for one run. Returns a reader with `line(text)` and
 * `result()`. A run that reports tools besides the seat's, or a permission mode other than
 * dontAsk, is refused (`refused`), so the caller can stop it before the model is called.
 */
export function streamReader() {
  let result = null, refused = null, model = null;
  return {
    line(text) {
      let e;
      try { e = JSON.parse(text); } catch { return null; }
      if (e.type === 'system' && e.subtype === 'init') {
        model = e.model ?? model;
        const extra = (e.tools ?? []).filter(t => !t.startsWith(TOOL_PREFIX));
        if (extra.length || e.permissionMode !== 'dontAsk') {
          refused = `Claude Code didn't apply the seat's limits${extra.length ? ` (it still had ${extra.slice(0, 5).join(', ')})` : ''}, so the run was stopped.`;
          return 'refuse';
        }
      }
      if (e.type === 'result') result = e;
      return null;
    },
    get refused() { return refused; },
    get model() { return model; },
    /** { sessionId, tokens } from the result event, or throws why the run failed. */
    outcome(stderr = '') {
      if (refused) throw new Error(refused);
      if (!result) throw new Error(`Claude Code stopped without finishing its turn. ${stderr.trim().slice(-500)}`.trim());
      if (result.is_error === true || result.subtype !== 'success') {
        throw new Error((typeof result.result === 'string' && result.result) || `Claude's turn ended as ${result.subtype}.`);
      }
      const u = result.usage;
      const tokens = u && { input: (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0), cached: u.cache_read_input_tokens ?? 0, output: u.output_tokens ?? 0 };
      return { sessionId: result.session_id, tokens };
    },
  };
}

/**
 * Runs one wake. The first wake of a game starts a session with a new id; later wakes resume it
 * from the same workspace folder (Claude Code resumes a session only from its own folder).
 * Resolves with { sessionId, tokens }.
 */
export function runWake({ prompt, sessionId, workspace, bridge, model, effort = null, bin = claudeBinary(), spawnImpl = spawn, signal, timeoutMs = 60 * 60 * 1000 }) {
  mkdirSync(workspace, { recursive: true, mode: 0o700 });
  // Several players can share the folder.
  const mcpFile = join(workspace, `mcp-${process.pid}.json`);
  writeFileSync(mcpFile, JSON.stringify(mcpConfig({ bridge }), null, 2) + '\n', { mode: 0o600 });
  const resume = !!sessionId;
  const id = sessionId ?? randomUUID();
  const args = claudeArgs({ sessionId: id, resume, model, effort, mcpFile });
  // act can wait up to 20 s for Forge; give the seat's tools room.
  const env = { ...process.env, MCP_TOOL_TIMEOUT: process.env.MCP_TOOL_TIMEOUT ?? '60000' };
  return new Promise((ok, fail) => {
    let child;
    try { child = spawnImpl(bin, args, { cwd: workspace, env, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true, detached: process.platform !== 'win32' }); }
    catch (e) { fail(e); return; }
    const reader = streamReader();
    let stderr = '', timedOut = false;
    const kill = () => {
      try { if (process.platform !== 'win32' && child.pid) process.kill(-child.pid, 'SIGTERM'); else child.kill(); }
      catch { try { child.kill(); } catch { /* already gone */ } }
    };
    const timer = setTimeout(() => { timedOut = true; kill(); }, timeoutMs);
    signal?.addEventListener('abort', kill, { once: true });
    createInterface({ input: child.stdout }).on('line', text => { if (reader.line(text) === 'refuse') kill(); });
    child.stderr.on('data', chunk => { stderr = (stderr + chunk.toString()).slice(-2000); });
    child.once('error', e => { clearTimeout(timer); fail(new Error(`Could not start Claude Code (${e.message}). Install it, or set LLM_SEAT_CLAUDE_BIN.`)); });
    child.stdin.on('error', () => { /* Claude closed its input */ });
    child.once('close', () => {
      clearTimeout(timer);
      rmSync(mcpFile, { force: true });
      if (timedOut) { fail(new Error(`Claude took longer than ${timeoutMs / 1000} s and was stopped.`)); return; }
      try {
        const r = reader.outcome(stderr.replaceAll(bridge.token, '[redacted]'));
        ok({ sessionId: r.sessionId ?? id, tokens: r.tokens });
      } catch (e) { fail(e); }
    });
    child.stdin.end(prompt);
  });
}
