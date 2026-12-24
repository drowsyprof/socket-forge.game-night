// Runs one wake of a Codex player: `codex exec` (or `exec resume` on the same conversation) with
// the seat's MCP tools and nothing else. It uses the person's existing
// Codex login and none of their settings.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { nodeEnv } from './node-env.mjs';
import { TOOLS as SEAT_TOOLS } from './tools.mjs';

const mcpPath = fileURLToPath(new URL('./mcp-bridge.mjs', import.meta.url));
const localCodex = fileURLToPath(new URL('../../node_modules/.bin/codex', import.meta.url));

/** The codex binary: LLM_SEAT_CODEX_BIN, else this repository's pinned copy, else on PATH. */
export function codexBinary(env = process.env) {
  return env.LLM_SEAT_CODEX_BIN || (existsSync(localCodex) ? localCodex : 'codex');
}

export const DEFAULTS = Object.freeze({ model: 'gpt-6-luna', reasoning: 'medium' });
/** The reasoning levels a seat's Codex may use (not "ultra", which hands work to sub-agents). */
export const REASONING = ['low', 'medium', 'high', 'xhigh', 'max'];
export const TOOLS = SEAT_TOOLS.map(t => t.name);

/** Arguments and environment for one wake. No shell; the bridge token goes in the environment only. */
export function codexInvocation({ model = DEFAULTS.model, reasoning = DEFAULTS.reasoning, sessionId, workspace, bridge, nodeBin = process.execPath, baseEnv = process.env }) {
  if (!/^[a-zA-Z0-9._-]+$/.test(model)) throw new Error('Invalid model name');
  if (!REASONING.includes(reasoning)) throw new Error(`Reasoning must be one of ${REASONING.join(', ')}`);
  if (!bridge?.url || !bridge?.token) throw new Error('The player needs its bridge address and token');
  const config = {
    approval_policy: 'never',
    forced_login_method: 'chatgpt',
    sandbox_mode: 'read-only',
    model_reasoning_effort: reasoning,
    service_tier: 'default',
    web_search: 'disabled',
    project_doc_max_bytes: 0,
    'features.shell_tool': false,
    'features.fast_mode': false,
    'features.ultrafast_mode': false,
    'features.shell_snapshot': false,
    'features.apps': false,
    'features.plugins': false,
    'features.remote_plugin': false,
    'features.multi_agent': false,
    'features.browser_use': false,
    'features.browser_use_external': false,
    'features.in_app_browser': false,
    'features.computer_use': false,
    'features.image_generation': false,
    'features.hooks': false,
    'features.memories': false,
    'features.workspace_dependencies': false,
    'features.skill_mcp_dependency_install': false,
    'tools.view_image': false,
    'memories.use_memories': false,
    'memories.generate_memories': false,
    'shell_environment_policy.inherit': 'none',
    'mcp_servers.forge.command': nodeBin,
    'mcp_servers.forge.args': [resolve(mcpPath)],
    'mcp_servers.forge.env_vars': ['LLM_PLAYER_BRIDGE', 'LLM_PLAYER_TOKEN', ...Object.keys(nodeEnv(baseEnv))],
    // The seat's game tools are the player's own controls. Without an explicit policy,
    // non-interactive Codex refuses them under approval "never".
    'mcp_servers.forge.enabled_tools': TOOLS,
    'mcp_servers.forge.default_tools_approval_mode': 'approve',
    'mcp_servers.forge.required': true,
    'mcp_servers.forge.startup_timeout_sec': 20,
    'mcp_servers.forge.tool_timeout_sec': 45,
  };
  const args = ['exec'];
  if (sessionId) args.push('resume', sessionId);
  args.push('--json', '--ignore-user-config', '--ignore-rules', '--skip-git-repo-check', '--model', model);
  if (!sessionId) args.push('--cd', workspace);
  for (const [key, value] of Object.entries(config)) args.push('-c', `${key}=${JSON.stringify(value)}`);
  args.push('-');
  const env = {};
  // Keep the user's Codex login and runtime folders, and nothing else from this process.
  for (const name of ['PATH', 'HOME', 'USERPROFILE', 'CODEX_HOME', 'TMPDIR', 'TEMP', 'TMP', 'SYSTEMROOT', 'LANG', 'LC_ALL', 'SSL_CERT_FILE', 'SSL_CERT_DIR']) {
    if (baseEnv[name] !== undefined) env[name] = baseEnv[name];
  }
  Object.assign(env, nodeEnv(baseEnv));
  env.LLM_PLAYER_BRIDGE = bridge.url;
  env.LLM_PLAYER_TOKEN = bridge.token;
  return { args, env, cwd: workspace };
}

/**
 * Runs one wake and resolves with { sessionId, usage } when Codex finishes its turn. usage is the
 * conversation's running total, as Codex reports it.
 */
export function runWake({ prompt, sessionId, workspace, bridge, model, reasoning, codexBin = codexBinary(), spawnImpl = spawn, signal, timeoutMs = 60 * 60 * 1000 }) {
  mkdirSync(workspace, { recursive: true, mode: 0o700 });
  const inv = codexInvocation({ model, reasoning, sessionId, workspace, bridge });
  return new Promise((ok, fail) => {
    let child;
    try {
      child = spawnImpl(codexBin, inv.args, { cwd: inv.cwd, env: inv.env, stdio: ['pipe', 'pipe', 'pipe'], shell: false, detached: process.platform !== 'win32' });
    } catch (e) { fail(e); return; }
    let buffer = '', stderr = '', thread = sessionId ?? null, usage = null, completed = false, failure = null;
    const kill = sig => {
      try { if (process.platform !== 'win32' && child.pid) process.kill(-child.pid, sig); else child.kill(sig); }
      catch { try { child.kill(sig); } catch { /* already gone */ } }
    };
    const timer = setTimeout(() => { failure = new Error(`Codex took longer than ${timeoutMs / 1000} s`); kill('SIGTERM'); }, timeoutMs);
    signal?.addEventListener('abort', () => kill('SIGTERM'), { once: true });
    const line = text => {
      if (!text.trim()) return;
      let e;
      try { e = JSON.parse(text); } catch { return; }
      if (e.type === 'thread.started' && e.thread_id) thread = e.thread_id;
      if (e.type === 'turn.completed') { completed = true; usage = e.usage ?? null; }
      if (e.type === 'turn.failed' || e.type === 'error') failure ||= new Error(e.error?.message || e.message || 'Codex failed');
    };
    child.stdout.on('data', chunk => {
      buffer += chunk.toString();
      let i;
      while ((i = buffer.indexOf('\n')) !== -1) { line(buffer.slice(0, i)); buffer = buffer.slice(i + 1); }
    });
    child.stderr.on('data', chunk => { stderr = (stderr + chunk.toString()).slice(-4000); });
    child.once('error', e => { failure = new Error(`Could not start Codex: ${e.message}`); });
    child.stdin.on('error', () => { /* Codex closed its input */ });
    child.once('close', code => {
      clearTimeout(timer);
      if (buffer.trim()) line(buffer);
      const redact = s => s.replaceAll(bridge.token, '[redacted]');
      if (failure) { fail(new Error(redact(failure.message))); return; }
      if (code !== 0) { fail(new Error(`Codex exited with code ${code}${stderr.trim() ? ': ' + redact(stderr.trim()) : ''}`)); return; }
      if (!completed || !thread) { fail(new Error('Codex ended without finishing its turn')); return; }
      ok({ sessionId: thread, usage });
    });
    child.stdin.on('error', () => { /* Codex closed its input; close reports why */ });
    child.stdin.end(prompt);
  });
}
