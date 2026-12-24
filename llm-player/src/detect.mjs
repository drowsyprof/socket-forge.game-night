// What the LLM drivers can play with on this machine: which drivers are installed, and for each
// the models and reasoning (or thinking) choices they can take. The app offers only these.
//
// - Codex (CLI and app-server): its app-server lists the models the signed-in account can use,
//   each with its reasoning levels (`model/list`). Both drivers use the same list.
// - Claude CLI: no command lists models, so the aliases that follow the newest of each; the
//   effort levels are read from `claude --help`.
// - Ollama: the installed models (`/api/tags`), keeping those that support tools, which a seat
//   needs; thinking only for models that report it (`/api/show` capabilities).
//
// Each probe takes its slow parts (running a CLI, calling Ollama) as arguments so it can be tested.
import { execFile } from 'node:child_process';
import { tmpdir } from 'node:os';
import { codexBinary, DEFAULTS as CODEX, REASONING } from './codex.mjs';
import { AppServer } from './codex-app.mjs';
import { DEFAULTS as CLAUDE, MODELS as CLAUDE_MODELS, claudeBinary } from './claude.mjs';
import { DEFAULTS as OLLAMA } from './ollama.mjs';

/**
 * The driver options the app can show, by driver id. Each:
 *   { models: [{ id, label, efforts?: [ids], defaultEffort? }], defaultModel, effortLabel? }
 * effortLabel names the second choice: "Reasoning" (Codex), "Effort" (Claude), "Thinking" (Ollama,
 * whose efforts are "off" and "on", for models that can think).
 * A driver that isn't installed or can't be reached is left out.
 */

/** Codex: from the app-server's model list. `listModels()` resolves with model/list's `data`. */
export async function detectCodex(listModels) {
  const data = await listModels();
  const models = (data ?? []).filter(m => !m.hidden && typeof m.id === 'string').map(m => {
    // Levels the seat's locked-down Codex can run (not "ultra", which hands work to sub-agents).
    const efforts = (m.supportedReasoningEfforts ?? []).map(e => e.reasoningEffort).filter(e => REASONING.includes(e));
    const defaultEffort = efforts.includes(CODEX.reasoning) ? CODEX.reasoning : (efforts.includes(m.defaultReasoningEffort) ? m.defaultReasoningEffort : efforts[0]);
    return { id: m.id, label: m.displayName || m.id, efforts, defaultEffort, isDefault: !!m.isDefault };
  });
  if (!models.length) return null;
  const preferred = models.find(m => m.id === CODEX.model) ?? models.find(m => m.isDefault) ?? models[0];
  return { models: models.map(({ isDefault, ...m }) => m), defaultModel: preferred.id, effortLabel: 'Reasoning' };
}

/** Claude: the aliases, and the effort levels its help lists. `help()` resolves with `claude --help`'s output. */
export async function detectClaude(help) {
  const text = await help();
  if (!/claude/i.test(text ?? '')) return null;
  const levels = /--effort\b[^\n]*(?:\n\s+[^\n-][^\n]*)*/.exec(text)?.[0].match(/\(([^)]*)\)/)?.[1];
  const efforts = levels ? levels.split(/[\s,]+/).filter(e => /^[a-z]+$/.test(e)) : [];
  const defaultEffort = efforts.includes('medium') ? 'medium' : efforts[0];
  const label = id => id.charAt(0).toUpperCase() + id.slice(1);
  return {
    models: CLAUDE_MODELS.map(id => ({ id, label: label(id), ...(efforts.length ? { efforts, defaultEffort } : {}) })),
    defaultModel: CLAUDE.model,
    ...(efforts.length ? { effortLabel: 'Effort' } : {}),
  };
}

/**
 * Ollama: the installed models that support tools. `tags()` resolves with /api/tags's `models`;
 * `capabilities(name)` with /api/show's `capabilities` for one model.
 */
export async function detectOllama({ tags, capabilities }) {
  const installed = await tags();
  const models = [];
  for (const m of installed ?? []) {
    const caps = await capabilities(m.name).catch(() => []);
    if (!caps?.includes('tools')) continue;
    models.push({ id: m.name, label: m.name, ...(caps.includes('thinking') ? { efforts: ['off', 'on'], defaultEffort: 'off' } : {}) });
  }
  if (!models.length) return null;
  return { models, defaultModel: models.some(m => m.id === OLLAMA.model) ? OLLAMA.model : models[0].id, effortLabel: 'Thinking' };
}

/**
 * Every driver's options, by driver id, from the probes for each tool. A probe that fails or finds
 * nothing leaves its drivers out. Codex's list serves both Codex drivers, but
 * the CLI driver isn't offered on Windows: there `codex` is a .cmd file, which starts only through a
 * shell, and the driver's settings aren't safe to pass through one.
 */
export async function detectDrivers({ codex, claude, ollama }, platform = process.platform) {
  const settle = p => Promise.resolve().then(p).catch(() => null);
  const [cx, cl, ol] = await Promise.all([settle(codex), settle(claude), settle(ollama)]);
  const out = {};
  if (cx) { if (platform !== 'win32') out.codex = cx; out['codex-app'] = cx; }
  if (cl) out.claude = cl;
  if (ol) out.ollama = ol;
  return out;
}

/** The probes for this machine: Codex's app-server, `claude --help` and Ollama's API. */
export function liveProbes({ ollamaUrl = OLLAMA.url, timeoutMs = 15000 } = {}) {
  const ollama = (path, body) => fetch(new URL(path, ollamaUrl), {
    method: body ? 'POST' : 'GET', body: body && JSON.stringify(body), signal: AbortSignal.timeout(3000),
  }).then(r => { if (!r.ok) throw new Error(`Ollama answered ${r.status}`); return r.json(); });
  return {
    codex: () => detectCodex(async () => {
      // No seat: the bridge address and token are empty, and no thread is opened.
      const s = await AppServer.start({ bridge: { url: '', token: '' }, bin: codexBinary(), cwd: tmpdir() });
      try {
        const data = [];
        let cursor = null;
        do {
          const r = await s.request('model/list', cursor ? { cursor } : {}, timeoutMs);
          data.push(...(r?.data ?? []));
          cursor = r?.nextCursor ?? null;
        } while (cursor);
        return data;
      } finally { s.close(); }
    }),
    claude: () => detectClaude(() => new Promise((ok, fail) => execFile(claudeBinary(), ['--help'], { timeout: timeoutMs, windowsHide: true },
      (e, out) => (e ? fail(e) : ok(String(out)))))),
    ollama: () => detectOllama({
      tags: () => ollama('/api/tags').then(r => r.models ?? []),
      capabilities: name => ollama('/api/show', { model: name }).then(r => r.capabilities ?? []),
    }),
  };
}
