// The LLM programs that the desktop app can start for a seat, and what each can use on this computer.
// `found` is what it says of them: { seatDrivers: [id], seatDriverOptions: { [id]: { models, ... } } }.

// The lobby's LLM choices, one dropdown after another: which LLM, for Codex which way to run it (CLI or app-server), then the model and its reasoning level.
// The drivers, models and levels are what llm-player found on this computer
// (llm-player/src/detect.mjs).

const PROVIDERS = [
  { id: 'ollama', label: 'Ollama', drivers: ['ollama'] },
  { id: 'claude', label: 'Claude', drivers: ['claude'] },
  { id: 'codex', label: 'Codex', drivers: ['codex', 'codex-app'] },
];
const CODEX_WAYS = { codex: 'CLI', 'codex-app': 'App-Server' };

/** Which LLM a driver id belongs to ('codex' for both Codex drivers), or ''. */
export function providerOf(offer) {
  return PROVIDERS.find(p => p.drivers.includes(offer))?.id ?? '';
}

/** The first dropdown: each LLM with a driver the app can start. */
export function llmProviders(found) {
  const drivers = found?.seatDrivers ?? [];
  return PROVIDERS.filter(p => p.drivers.some(d => drivers.includes(d))).map(({ id, label }) => ({ id, label }));
}

/** For Codex, the second dropdown: the ways the app can run it, CLI first. */
export function codexWays(found) {
  const drivers = found?.seatDrivers ?? [];
  return Object.entries(CODEX_WAYS).filter(([id]) => drivers.includes(id)).map(([id, label]) => ({ id, label }));
}

/** What a driver can use here (found.seatDriverOptions), or null before the app has checked. */
export function driverOptions(found, offer) {
  return found?.seatDriverOptions?.[offer] ?? null;
}

/** The model entry for a seat's choice, or null. */
export function modelOf(found, offer, model) {
  return driverOptions(found, offer)?.models?.find(m => m.id === model) ?? null;
}

/**
 * A seat's LLM choice { offer, model, effort } with every later dropdown at its default: choosing an
 * LLM picks its first way to run (Codex CLI), its default model and that model's default level.
 * `change` names what was just chosen: { provider }, { offer }, { model } or { effort }.
 */
export function chooseLlm(found, choice, change) {
  let { offer = '', model = '', effort = '' } = choice ?? {};
  if ('provider' in change) {
    const p = PROVIDERS.find(x => x.id === change.provider);
    offer = p ? (p.drivers.find(d => (found?.seatDrivers ?? []).includes(d)) ?? '') : '';
    model = '';
  } else if ('offer' in change) {
    offer = change.offer;
    model = '';
  } else if ('model' in change) {
    model = change.model;
    effort = '';
  } else if ('effort' in change) {
    return { offer, model, effort: change.effort };
  }
  const options = driverOptions(found, offer);
  if (!options) return { offer, model: '', effort: '' };
  if (!options.models?.some(m => m.id === model)) model = options.defaultModel ?? options.models?.[0]?.id ?? '';
  const m = modelOf(found, offer, model);
  if (!m?.efforts?.includes(effort)) effort = m?.defaultEffort ?? m?.efforts?.[0] ?? '';
  return { offer, model, effort };
}

/** An effort level for the dropdown: "Reasoning: high", "Thinking: on". */
export function effortLabel(options, effort) {
  const what = options?.effortLabel ?? 'Reasoning';
  return `${what}: ${effort === 'xhigh' ? 'extra high' : effort}`;
}
