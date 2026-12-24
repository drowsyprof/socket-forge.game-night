// Runs Codex players through Codex's app-server: one long-lived `codex app-server` process per
// driver, speaking JSON-RPC over stdio, with a thread per game and a turn per wake. Unlike
// `codex exec`, nothing starts per wake, so a wake goes straight to the model. The
// lockdown is checked on every thread, and every approval is declined. It uses a private app-server,
// not the desktop app's daemon, so the seat's threads stay out of the user's Codex sessions in use.
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { codexBinary, DEFAULTS, REASONING, TOOLS } from './codex.mjs';
import { nodeEnv } from './node-env.mjs';

const mcpPath = fileURLToPath(new URL('./mcp-bridge.mjs', import.meta.url));
const REQUEST_MS = 60_000;

/**
 * The environment for the app-server: the user's Codex login and runtime folders, and the
 * bridge address and token for the seat's MCP server, which reads them from here (env_vars) so
 * the token never goes in a thread's config. API keys are left out so the ChatGPT login is used.
 */
export function appServerEnv(bridge, base = process.env) {
  const env = {};
  for (const name of ['PATH', 'HOME', 'USERPROFILE', 'CODEX_HOME', 'TMPDIR', 'TEMP', 'TMP', 'SYSTEMROOT', 'LANG', 'LC_ALL', 'SSL_CERT_FILE', 'SSL_CERT_DIR']) {
    if (base[name] !== undefined) env[name] = base[name];
  }
  Object.assign(env, nodeEnv(base));
  env.LLM_PLAYER_BRIDGE = bridge.url;
  env.LLM_PLAYER_TOKEN = bridge.token;
  return env;
}

/**
 * The limits every seat thread runs under, new or resumed: the seat's tools and nothing
 * else. Codex's own MCP servers (from the user's config) are switched off for the thread.
 */
export function lockdown({ otherServers = [], nodeBin = process.execPath, baseEnv = process.env } = {}) {
  const config = {
    'mcp_servers.forge.command': nodeBin,
    'mcp_servers.forge.args': [resolve(mcpPath)],
    'mcp_servers.forge.env_vars': ['LLM_PLAYER_BRIDGE', 'LLM_PLAYER_TOKEN', ...Object.keys(nodeEnv(baseEnv))],
    // The seat's tools are the player's own controls. Without an explicit policy Codex refuses
    // them when nothing may ask for approval.
    'mcp_servers.forge.enabled_tools': TOOLS,
    'mcp_servers.forge.default_tools_approval_mode': 'approve',
    'mcp_servers.forge.required': true,
    'mcp_servers.forge.tool_timeout_sec': 45,
    'features.shell_tool': false,
    'features.unified_exec': false,
    'features.code_mode_host': false,
    'features.apps': false,
    'features.plugins': false,
    'features.computer_use': false,
    'features.browser_use': false,
    'features.multi_agent': false,
    'features.image_generation': false,
    'features.memories': false,
    web_search: 'disabled',
  };
  for (const name of otherServers) if (name !== 'forge') config[`mcp_servers.${name}.enabled`] = false;
  // The read-only sandbox blocks writes even from tools that can't be switched off.
  return { approvalPolicy: 'never', sandbox: 'read-only', config };
}

/** The answer to a request Codex sends us. Nothing is approved: no one watches these turns. */
export function answerRequest(method) {
  if (method.endsWith('/requestApproval') || method === 'applyPatchApproval' || method === 'execCommandApproval') return { decision: 'decline' };
  if (method === 'mcpServer/elicitation/request') return { action: 'decline', content: null, _meta: null };
  throw new Error(`The LLM seat does not answer ${method}.`);
}

/** True when Codex opened the thread with the limits it was given. */
export function lockedDown(opened) {
  return opened?.sandbox?.type === 'readOnly' && opened?.approvalPolicy === 'never';
}

/**
 * A JSON-RPC connection to a private `codex app-server`. `start` spawns it and does the
 * handshake; `request` calls a method; `listen` hears notifications.
 */
export class AppServer {
  #child = null;
  #pending = new Map();
  #nextId = 1;
  #listeners = new Set();
  closed = false;
  onClose = () => {};

  static async start({ bridge, bin = codexBinary(), spawnImpl = spawn, cwd }) {
    const s = new AppServer();
    // On Windows codex is a .cmd file, which starts only through a shell.
    const windows = process.platform === 'win32';
    const child = spawnImpl(windows ? `"${bin}"` : bin, ['app-server'], { cwd, env: appServerEnv(bridge), stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true, shell: windows });
    s.#child = child;
    // A child that has exited fails writes with EPIPE on its stdin. Unheard, that error would end
    // the whole process: on Windows, cmd.exe starts even when codex isn't installed, then exits.
    child.stdin?.on('error', () => s.#end());
    await new Promise((ok, fail) => {
      child.once('error', e => fail(new Error(`Could not start the Codex app-server (${bin}): ${e.message}`)));
      child.once('spawn', ok);
    });
    createInterface({ input: child.stdout }).on('line', line => s.#receive(line));
    child.on('exit', () => s.#end());
    await s.request('initialize', { clientInfo: { name: 'game-night-seat', title: 'Game Night LLM seat', version: '1.0.0' }, capabilities: null });
    s.#write({ method: 'initialized' });
    return s;
  }

  #write(message) { if (!this.closed) this.#child?.stdin.write(JSON.stringify(message) + '\n'); }

  #receive(text) {
    let m;
    try { m = JSON.parse(text); } catch { return; }
    if (typeof m.method === 'string' && m.id !== undefined) {
      // Codex asks us something; unanswered, its turn would wait forever.
      Promise.resolve().then(() => answerRequest(m.method)).then(
        result => this.#write({ id: m.id, result }),
        error => this.#write({ id: m.id, error: { code: -32601, message: String(error.message ?? error) } }),
      );
      return;
    }
    if (typeof m.method === 'string') { for (const fn of this.#listeners) fn(m.method, m.params ?? {}); return; }
    const call = this.#pending.get(m.id);
    if (!call) return;
    this.#pending.delete(m.id);
    clearTimeout(call.timer);
    if (m.error) call.fail(new Error(m.error.message ?? 'Codex refused the request'));
    else call.ok(m.result);
  }

  #end() {
    if (this.closed) return;
    this.closed = true;
    for (const c of this.#pending.values()) { clearTimeout(c.timer); c.fail(new Error('The Codex app-server closed.')); }
    this.#pending.clear();
    this.onClose();
  }

  request(method, params, timeoutMs = REQUEST_MS) {
    if (this.closed) return Promise.reject(new Error('The Codex app-server is closed.'));
    const id = this.#nextId++;
    return new Promise((ok, fail) => {
      const timer = setTimeout(() => { this.#pending.delete(id); fail(new Error(`Codex did not answer ${method}.`)); }, timeoutMs);
      this.#pending.set(id, { ok, fail, timer });
      this.#write({ id, method, params });
    });
  }

  listen(fn) { this.#listeners.add(fn); return () => this.#listeners.delete(fn); }

  close() { this.#end(); try { this.#child?.kill(); } catch { /* already gone */ } }
}

/**
 * Plays Codex turns for one driver: keeps one app-server for the driver's life (starting it again
 * if it exits), opens a thread per game, and runs one turn per wake.
 */
export function createAppServerPlayer({ bridge, workspace, bin, spawnImpl, log = () => {} }) {
  let server = null, starting = null;
  const opened = new Set();     // threads opened on the current app-server
  async function connect() {
    if (server && !server.closed) return server;
    mkdirSync(workspace, { recursive: true, mode: 0o700 });
    starting ??= AppServer.start({ bridge, bin, spawnImpl, cwd: workspace }).then(s => {
      server = s; opened.clear(); starting = null;
      s.onClose = () => { if (server === s) server = null; };
      log('Codex app-server started.');
      return s;
    }, e => { starting = null; throw e; });
    return starting;
  }

  /** Codex's own MCP servers, switched off for the seat's threads. */
  async function otherServers(s) {
    const r = await s.request('config/read', { includeLayers: false }).catch(() => null);
    return Object.keys(r?.config?.mcp_servers ?? {});
  }

  /**
   * One wake: opens the game's thread (new, or resumed after the app-server restarted), checks
   * its limits, and runs a turn with the prompt. Resolves with { sessionId, tokens } (tokens: the
   * thread's running total).
   */
  async function wake({ prompt, sessionId, folder = workspace, model = DEFAULTS.model, reasoning = DEFAULTS.reasoning, timeoutMs = 60 * 60 * 1000 }) {
    if (!/^[a-zA-Z0-9._-]+$/.test(model)) throw new Error('Invalid model name');
    if (!REASONING.includes(reasoning)) throw new Error(`Reasoning must be one of ${REASONING.join(', ')}`);
    const s = await connect();
    mkdirSync(folder, { recursive: true, mode: 0o700 });
    let threadId = sessionId;
    if (!threadId || !opened.has(threadId)) {
      const limits = lockdown({ otherServers: await otherServers(s) });
      const r = threadId
        ? await s.request('thread/resume', { threadId, excludeTurns: true, cwd: folder, ...limits, model })
        : await s.request('thread/start', { cwd: folder, ...limits, model, ephemeral: false });
      if (!lockedDown(r)) throw new Error('Codex did not apply the seat\'s limits to the thread, so nothing was sent.');
      threadId = r.thread.id;
      opened.add(threadId);
    }
    let turnId = null, tokens = null;
    const finished = new Promise((ok, fail) => {
      const timer = setTimeout(() => {
        stop();
        if (turnId) s.request('turn/interrupt', { threadId, turnId }).catch(() => {});
        fail(new Error(`Codex took longer than ${timeoutMs / 1000} s and was interrupted.`));
      }, timeoutMs);
      const prevClose = s.onClose;
      s.onClose = () => { prevClose(); stop(); fail(new Error('The Codex app-server closed before the turn finished.')); };
      const unlisten = s.listen((method, p) => {
        if (p.threadId !== threadId) return;
        if (method === 'thread/tokenUsage/updated' && p.tokenUsage?.total) {
          const t = p.tokenUsage.total;
          tokens = { input: t.inputTokens, cached: t.cachedInputTokens, output: t.outputTokens, running: true };
        }
        if (method === 'turn/completed') {
          if (turnId && p.turn?.id !== turnId) return;
          stop();
          ok(p.turn);
        }
      });
      function stop() { clearTimeout(timer); unlisten(); s.onClose = prevClose; }
    });
    finished.catch(() => {});  // a turn that fails to start must not leave this unhandled
    const started = await s.request('turn/start', { threadId, input: [{ type: 'text', text: prompt, text_elements: [] }], model, effort: reasoning });
    turnId = started.turn.id;
    const turn = await finished;
    if (turn.status !== 'completed') throw new Error(turn.error?.message ?? `Codex's turn ended as ${turn.status}.`);
    return { sessionId: threadId, tokens };
  }

  return { wake, close: () => server?.close() };
}
