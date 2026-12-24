// How fast an LLM played: how many decisions passed automatically, how often it acted and how long it took.
// Pure.
//
// Each line of a game's log is { at, turn, source }. `source` is 'auto' (no real choice), 'llm' (a move the
// LLM made, with `thinkMs`), 'fallback' (the LLM ended without acting, so the player made the smallest
// move) or 'wake' (one run of the LLM, with `ms` and `tokens`). One wake can take many moves: each
// returns the next decision, and the LLM carries on until Forge moves to another seat.

/** Totals for one game's log lines, and actions per turn. */
export function summarize(lines) {
  const s = { auto: 0, llmActions: 0, thinkMs: 0, thought: 0, fallbacks: 0, wakes: 0, wakeMs: 0, inputTokens: 0, cachedTokens: 0, outputTokens: 0, turns: 0, gameMs: 0, perTurn: {} };
  const times = lines.map(l => l.at).filter(Number.isFinite);
  if (times.length) s.gameMs = Math.max(...times) - Math.min(...times);
  for (const l of lines) {
    if (l.turn != null) s.turns = Math.max(s.turns, l.turn);
    const t = l.turn != null ? (s.perTurn[l.turn] ??= { auto: 0, llm: 0 }) : null;
    if (l.source === 'auto') { s.auto++; if (t) t.auto++; }
    else if (l.source === 'llm') {
      s.llmActions++; if (t) t.llm++;
      // From being given the decision to acting on it: the LLM's own time, whatever runs it.
      if (Number.isFinite(l.thinkMs)) { s.thinkMs += l.thinkMs; s.thought++; }
    }
    else if (l.source === 'fallback') s.fallbacks++;
    else if (l.source === 'wake') {
      s.wakes++; s.wakeMs += l.ms ?? 0;
      const t = l.tokens;
      if (t?.running) {
        // Codex reports the conversation's running total on each wake, so keep the largest.
        s.inputTokens = Math.max(s.inputTokens, t.input ?? 0);
        s.cachedTokens = Math.max(s.cachedTokens, t.cached ?? 0);
        s.outputTokens = Math.max(s.outputTokens, t.output ?? 0);
      } else if (t) {
        // Claude reports each run's own tokens, so add them up.
        s.inputTokens += t.input ?? 0; s.cachedTokens += t.cached ?? 0; s.outputTokens += t.output ?? 0;
      }
    }
  }
  return s;
}

/** The summary as lines for the terminal. */
export function formatSummary(s) {
  const sec = ms => (ms / 1000).toFixed(1) + ' s';
  const out = [
    `Turns: ${s.turns}, ${sec(s.gameMs)} from the first decision to the last.`,
    `Decisions: ${s.llmActions} by the LLM, ${s.auto} passed automatically, ${s.fallbacks} fallbacks.`,
  ];
  if (s.thought) out.push(`LLM thinking: ${sec(s.thinkMs / s.thought)} per action on average (from being given a decision to acting on it).`);
  if (s.wakes) out.push(`Wakes: ${s.wakes}, ${sec(s.wakeMs)} in all${s.llmActions ? `, ${sec(s.wakeMs / s.llmActions)} per action` : ''}.`);
  if (s.inputTokens || s.outputTokens) out.push(`Tokens: ${s.inputTokens} in (${s.cachedTokens} cached), ${s.outputTokens} out.`);
  const turns = Object.entries(s.perTurn).sort((a, b) => a[0] - b[0]);
  if (turns.length) out.push('Per turn (LLM actions / automatic passes): ' + turns.map(([t, v]) => `${t}: ${v.llm}/${v.auto}`).join(' · '));
  return out;
}
