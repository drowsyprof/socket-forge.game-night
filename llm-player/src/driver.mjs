// Plays a player (player.mjs) with an LLM on this computer (drivers.mjs): wakes the LLM whenever the player
// has a decision for it, with a conversation of its own for each game and draft.
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { callTool } from './tools.mjs';
import { wakePrompt, rulesFor } from './prompt.mjs';

const sleep = ms => new Promise(r => setTimeout(r, ms));
/** How often the LLM is woken again for a decision it left open, before the player makes the smallest move. */
const RETRIES = 2;

/** Serves the player's tools to mcp-bridge.mjs, on this computer only and for whoever has the token. */
async function openBridge(player) {
  const token = randomBytes(24).toString('hex');
  const server = createServer(async (req, res) => {
    const reply = (status, value) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(value)); };
    if (req.headers.authorization !== `Bearer ${token}`) { reply(403, { error: 'Not this player.' }); return; }
    try {
      let body = '';
      for await (const chunk of req) body += chunk;
      const { name, args } = JSON.parse(body);
      reply(200, await callTool(player, name, args));
    } catch (e) { reply(500, { error: e.message }); }
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${server.address().port}`, token, close: () => { server.close(); server.closeAllConnections(); } };
}

/**
 * Plays until the player's part in the lobby is over.
 * - driver, model, effort, folder: as drivers.mjs describes.
 * - signal: stops the LLM and returns.
 */
export async function play({ player, driver, model, effort, folder, signal, log = () => {} }) {
  const bridge = await openBridge(player);
  const llm = driver.start({ bridge, folder, model: model || undefined, effort: effort || undefined, log, call: (name, args) => callTool(player, name, args) });
  let conversation = {};   // { activity, sessionId, hasRole } of the game or draft that is being played
  let open = null, tries = 0;   // the decision the LLM left open, and how often

  async function wake(decision) {
    const activity = player.activity(), key = player.key();
    if (conversation.activity !== activity) conversation = { activity };
    if (open !== key) { open = key; tries = 0; }
    const first = !conversation.sessionId;
    // A role that is dealt after the first wake brings its rules with it.
    const roles = !first && !conversation.hasRole && !!decision.role;
    const started = Date.now();
    // A game's last wake ends after the game's summary, and doesn't count for the next game.
    const record = fields => { if (player.activity() === activity) player.record({ source: 'wake', ms: Date.now() - started, ...fields }); };
    try {
      const { sessionId, tokens } = await llm.wake({
        prompt: wakePrompt({ name: player.name, persona: player.persona, decision, first, roles, retry: tries, rules: !driver.rulesApart }),
        rules: rulesFor(decision), sessionId: conversation.sessionId, signal,
      });
      conversation.sessionId = sessionId;
      conversation.hasRole ||= !!decision.role;
      record({ tokens });
    } catch (e) {
      if (signal?.aborted) return;
      log(`The LLM's turn failed: ${e.message}`);
      record();
    }
    await sleep(300);
    if (!player.deciding() || player.key() !== key) return;
    if (tries++ < RETRIES) return;
    log('The LLM left a decision open, so the smallest move was made for it.');
    player.fallBack();
    open = null;
    await sleep(300);
  }

  try {
    while (!signal?.aborted) {
      const r = await player.waitForDecision(1000);
      if (r.status === 'lobby_over') return;
      if (r.status === 'your_decision') await wake(r.decision);
    }
  } finally {
    llm.close?.();
    bridge.close();
  }
}
