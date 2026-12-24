// AI annotations: an LLM on this computer advises a person at each of their decisions (index.mjs, advise).
//
// Each person's game is one conversation: the first question gives the LLM its instructions and the page's
// guide to its controls, and each later one the new decision. The facts come from the person's own page, so
// a conversation holds only what they can see. The LLM gets no tools, no MCP servers and no files.
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { AppServer, lockedDown } from './codex-app.mjs';
import { codexBinary, DEFAULTS as CODEX } from './codex.mjs';
import { claudeBinary, DEFAULTS as CLAUDE } from './claude.mjs';
import { DEFAULTS as OLLAMA } from './ollama.mjs';

/** What the AI is told at the start of each conversation, before the page's guide. */
export const INSTRUCTIONS = `You advise one player in a game of Magic: The Gathering, played in Forge Game Night on the Forge rules engine. The player finds big games hard to follow. They may be older and may not know the rules' words or the screen. Each message gives you the moment they have to decide something, as facts from what they can see. Answer with advice they read in large type under the table.

- Say briefly what is going on, what their choices are, which one you would make and why, and exactly what to click to do it: name the cards and the buttons by the labels in the facts (decision.buttons, the dialog's options) and say where they are on the screen.
- Plain, short sentences. At most about 110 words. Talk to the player as "you".
- Use only the facts and the guide. Card text is in the facts: say what a card does when it matters. Never invent cards, rules, numbers or buttons. If the facts don't show something, say you can't tell.
- When you use a game word (stack, priority, trigger, tapped, blocking...), say what it means in a few words.
- The game enforces the rules. Don't say a move is impossible unless the facts say so: what glows can be played and what is listed under canClick can be clicked.
- Plain text only: no markdown, headings or lists.`;

/** Turns in one conversation before a new one starts, so it never grows past the model's room. */
export const MAX_TURNS = 30;

/** The message for one turn of a conversation: the instructions and guide first, then the decision's facts. */
export function turnPrompt({ first, guide, facts }) {
  const now = `The decision now, from what the player can see (JSON):\n${JSON.stringify(facts)}`;
  return first ? `${INSTRUCTIONS}\n\n${guide ?? ''}\n\n${now}` : `A new decision. Earlier advice may no longer apply.\n\n${now}`;
}

/** The answer, tidied: no markdown emphasis or headings, at most `max` characters. */
export function tidy(text, max = 1500) {
  const t = String(text ?? '').replace(/\*\*|__|^#+\s*/gm, '').replace(/\n{3,}/g, '\n\n').trim();
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}

/** The limits of an adviser's Codex thread: no tools, no MCP servers, nothing written. */
export function explainLockdown(otherServers = []) {
  const config = {
    'features.shell_tool': false, 'features.unified_exec': false, 'features.code_mode_host': false, 'features.apps': false,
    'features.plugins': false, 'features.computer_use': false, 'features.browser_use': false, 'features.multi_agent': false,
    'features.image_generation': false, 'features.memories': false,
    web_search: 'disabled',
  };
  for (const name of otherServers) config[`mcp_servers.${name}.enabled`] = false;
  return { approvalPolicy: 'never', sandbox: 'read-only', config };
}

const aborted = () => Object.assign(new Error('Cancelled'), { cancelled: true });

/**
 * Codex through its app-server: one app-server for all of them, a thread per conversation.
 * `turn(conv, prompt, options)` runs one turn on the conversation's thread (a new one when it has
 * none on this app-server) and resolves with the AI's text. `prompt(first)` gives the message, first
 * when the turn starts the conversation; every backend's turn takes it so.
 */
export function codexBackend({ bin = codexBinary(), spawnImpl, folder = join(tmpdir(), 'game-night-adviser') } = {}) {
  let server = null, starting = null;
  const opened = new Set();
  async function connect() {
    if (server && !server.closed) return server;
    mkdirSync(folder, { recursive: true, mode: 0o700 });
    starting ??= AppServer.start({ bridge: { url: '', token: '' }, bin, spawnImpl, cwd: folder })
      .then(s => { server = s; opened.clear(); starting = null; return s; }, e => { starting = null; throw e; });
    return starting;
  }
  async function turn(conv, prompt, { model = CODEX.model, effort = 'low', signal, timeoutMs = 120_000 } = {}) {
    if (!/^[a-zA-Z0-9._-]+$/.test(model)) throw new Error('Invalid model name');
    const s = await connect();
    if (!conv.threadId || !opened.has(conv.threadId)) {
      conv.turns = 0;
      const servers = await s.request('config/read', { includeLayers: false }).then(r => Object.keys(r?.config?.mcp_servers ?? {}), () => []);
      const r = await s.request('thread/start', { cwd: folder, ...explainLockdown(servers), model, ephemeral: true });
      if (!lockedDown(r)) throw new Error('Codex did not lock the thread down, so nothing was sent.');
      conv.threadId = r.thread.id;
      opened.add(conv.threadId);
    }
    if (signal?.aborted) throw aborted();
    const threadId = conv.threadId;
    let turnId = null, text = '', deltas = '';
    const done = new Promise((ok, fail) => {
      const stopTurn = () => { if (turnId) s.request('turn/interrupt', { threadId, turnId }).catch(() => {}); };
      const timer = setTimeout(() => { stop(); stopTurn(); fail(new Error('Codex took too long.')); }, timeoutMs);
      const onAbort = () => { stop(); stopTurn(); fail(aborted()); };
      signal?.addEventListener('abort', onAbort, { once: true });
      const unlisten = s.listen((method, p) => {
        if (p.threadId !== threadId) return;
        if (method === 'item/agentMessage/delta' && typeof p.delta === 'string') deltas += p.delta;
        if (method === 'item/completed' && p.item?.type === 'agentMessage' && typeof p.item.text === 'string') text = p.item.text;
        if (method === 'turn/completed' && (!turnId || p.turn?.id === turnId)) { stop(); ok(p.turn); }
      });
      function stop() { clearTimeout(timer); unlisten(); signal?.removeEventListener('abort', onAbort); }
    });
    done.catch(() => {});
    const started = await s.request('turn/start', { threadId, input: [{ type: 'text', text: prompt(conv.turns === 0), text_elements: [] }], model, effort });
    turnId = started.turn.id;
    const t = await done;
    if (t.status !== 'completed') throw new Error(t.error?.message ?? `Codex's turn ended as ${t.status}.`);
    return text || deltas;
  }
  return { turn, close: () => server?.close() };
}

/** Arguments for one turn of an adviser's Claude Code conversation: no tools, no MCP servers, no settings. */
export function claudeExplainArgs({ sessionId, resume = false, model = CLAUDE.model, effort = 'low' } = {}) {
  if (!/^[a-z0-9._-]+$/i.test(model)) throw new Error('Invalid model name');
  if (effort != null && !/^[a-z]{1,16}$/.test(effort)) throw new Error('Invalid effort level');
  return ['-p', ...(resume ? ['--resume', sessionId] : ['--session-id', sessionId]), '--model', model, ...(effort ? ['--effort', effort] : []),
    '--tools', '', '--strict-mcp-config', '--mcp-config', '{"mcpServers":{}}', '--setting-sources', '', '--disable-slash-commands',
    '--permission-mode', 'dontAsk', '--output-format', 'stream-json', '--verbose'];
}

/** Claude Code, a session per conversation, resumed for each turn. A run that reports any tool is stopped before the model is called. */
export function claudeBackend({ bin = claudeBinary(), spawnImpl = spawn, folder = join(tmpdir(), 'game-night-adviser') } = {}) {
  function turn(conv, prompt, { model, effort = 'low', signal, timeoutMs = 120_000 } = {}) {
    mkdirSync(folder, { recursive: true, mode: 0o700 });
    const resume = !!conv.sessionId;
    if (!resume) conv.turns = 0;
    conv.sessionId ??= randomUUID();
    return new Promise((ok, fail) => {
      const child = spawnImpl(bin, claudeExplainArgs({ sessionId: conv.sessionId, resume, model, effort }), { cwd: folder, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
      let result = null, stopped = null, stderr = '';
      const kill = why => { stopped = why; try { child.kill(); } catch { /* gone */ } };
      const timer = setTimeout(() => kill(new Error('Claude took too long.')), timeoutMs);
      const onAbort = () => kill(aborted());
      signal?.addEventListener('abort', onAbort, { once: true });
      createInterface({ input: child.stdout }).on('line', line => {
        let e; try { e = JSON.parse(line); } catch { return; }
        if (e.type === 'system' && e.subtype === 'init' && (e.tools ?? []).length) kill(new Error('Claude Code still had tools, so the run was stopped.'));
        if (e.type === 'result') result = e;
      });
      child.stderr.on('data', c => { stderr = (stderr + c).slice(-1000); });
      child.once('error', e => { clearTimeout(timer); fail(new Error(`Could not start Claude Code: ${e.message}`)); });
      child.stdin.on('error', () => {});
      child.once('close', () => {
        clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
        if (stopped) return fail(stopped);
        if (!result || result.is_error || typeof result.result !== 'string') { conv.sessionId = null; return fail(new Error(`Claude didn't answer. ${stderr.trim()}`.trim())); }
        ok(result.result);
      });
      child.stdin.end(prompt(!resume));
    });
  }
  return { turn, close() {} };
}

/** Ollama's chat API, no tools. The conversation keeps its messages: the first and the latest that fit. */
export function ollamaBackend({ url = OLLAMA.url, fetchImpl = fetch, keep = 12 } = {}) {
  async function turn(conv, prompt, { model = OLLAMA.model, effort = null, signal, timeoutMs = 180_000 } = {}) {
    conv.messages ??= [];
    const messages = [...conv.messages, { role: 'user', content: prompt(conv.messages.length === 0) }];
    const sent = messages.length > keep ? [messages[0], ...messages.slice(-(keep - 1))] : messages;
    const r = await fetchImpl(new URL('/api/chat', url), {
      method: 'POST', signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]) : AbortSignal.timeout(timeoutMs),
      body: JSON.stringify({ model, stream: false, think: effort === 'on', messages: sent }),
    }).catch(e => { throw signal?.aborted ? aborted() : e; });
    if (!r.ok) throw new Error(`Ollama answered ${r.status}`);
    const text = (await r.json())?.message?.content ?? '';
    conv.messages = [...messages, { role: 'assistant', content: text }];
    return text;
  }
  return { turn, close() {} };
}

/** The backend for each driver (drivers.mjs). */
const BACKEND_OF = { codex: 'codex', 'codex-app': 'codex', claude: 'claude', ollama: 'ollama' };

/**
 * An adviser: { advise, stop }. It answers one question at a time: a new one, or `stop`, ends the last.
 * A conversation goes on while its LLM and model stay the same, for at most MAX_TURNS questions.
 */
export function createAdviser(backends = { codex: codexBackend(), claude: claudeBackend(), ollama: ollamaBackend() }) {
  const conversations = new Map();
  let asking = null;

  function conversation(name, kind, model) {
    let c = conversations.get(name);
    if (!c || c.kind !== kind || c.model !== model || c.turns >= MAX_TURNS) {
      c = { kind, model, turns: 0 };
      conversations.set(name, c);
    }
    return c;
  }

  const stop = () => { asking?.abort(); asking = null; };

  /** Resolves with { text } or { error }. */
  async function advise({ conversation: name, guide, facts, driver, model, effort }) {
    stop();
    const kind = BACKEND_OF[driver];
    if (!kind) return { error: `There is no LLM called ${driver}.` };
    const mine = asking = new AbortController();
    const conv = conversation(name, kind, model || undefined);
    try {
      const text = await backends[kind].turn(conv, first => turnPrompt({ first, guide, facts }), { model: model || undefined, effort: effort || undefined, signal: mine.signal });
      conv.turns = (conv.turns ?? 0) + 1;
      return { text: tidy(text) };
    } catch (e) {
      return { error: e.message };
    } finally {
      if (asking === mine) asking = null;
    }
  }

  return { advise, stop, close() { stop(); for (const b of Object.values(backends)) b.close?.(); } };
}
