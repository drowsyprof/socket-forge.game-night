// An LLM's player on a Socket Forge server: an ordinary client that says it is an LLM, joins a lobby by its
// invite code and plays every game and draft there until the lobby closes or it has to leave. Whoever runs
// the LLM asks this for decisions and gives it moves: driver.mjs for an LLM on this computer, mcp.mjs for
// an agent that plays by itself.
//
// Decisions without a real choice (@game-night/shared/decision.mjs) are made here, so the LLM sees only the
// others. This also checks the LLM's moves, waits for Forge to take each one, and logs a summary of the
// LLM's pace after each game (pace.mjs).
import { connect } from 'socket-forge.js';
import { classify, decisionKey } from '@game-night/shared/decision.mjs';
import { problem } from '@game-night/shared/assign.mjs';
import { resolvePersona } from '@game-night/shared/personas.mjs';
import { fallback } from './decide.mjs';
import { decisionView, modeQuestionView } from './view.mjs';
import { draftKey, draftView, draftMove, pick } from './draft.mjs';
import { newChat, sayText } from './chat.mjs';
import { keepReady } from './ready.mjs';
import { summarize, formatSummary } from './pace.mjs';

const sleep = ms => new Promise(r => setTimeout(r, ms));

/** How long the server's messages have to stop for before the player looks at them, in milliseconds. */
const SETTLE_MS = 150;

/**
 * Connects and joins the lobby with this invite code. Resolves with the player's controls, or rejects with
 * the server's reason.
 * - url, code: the server and the lobby's invite code. password or key: for a server on a network, its
 *   password, or its admin key, which makes the player an admin too.
 * - name: the player's name. persona: how it talks, an id of @game-night/shared/personas.mjs.
 */
export async function joinAsPlayer({ url, code, key, password, name, persona, log = () => {} }) {
  const forge = await connect(url, {
    app: { name: 'game-night-llm-player' }, name, bot: true, llm: true,
    ...(key ? { adminKey: key } : {}), ...(password ? { password } : {}),
  });
  try { await forge.joinLobby({ code }); } catch (e) { forge.close(); throw e; }
  return createPlayer(forge, { persona: resolvePersona(persona), log });
}

/** The player's controls, for a connection that is in a lobby. */
export function createPlayer(forge, { persona, log = () => {}, now = Date.now }) {
  // The game the player is in, as decision.mjs reads it. `asks` are the open questions, oldest first.
  const game = {
    id: null, state: null, prompt: null, gameover: null, over: false,
    get asks() { return forge.seat?.questions.map(q => q.data) ?? []; },
  };
  let ended = null;      // why the player's part is over, once it is
  let drafts = 0;        // how many drafts it was in
  let notice = null;     // the last thing Forge refused, { message, at }
  let gameEnded = () => {};

  // ---------- What the server says ----------

  function newGame(id) {
    Object.assign(game, { id, state: null, prompt: null, gameover: null, over: false });
    lastAuto = null;
  }

  function sitOn(seat) {
    newGame(null);
    changed();
    if (!seat) return;
    seat.on('started', m => { if (m.game !== game.id) newGame(m.game); changed(); });
    seat.on('state', m => { if (game.id === null) game.id = m.game; if (m.game === game.id) game.state = m; changed(); });
    seat.on('prompt', m => { game.prompt = m; changed(); });
    seat.on('question', q => {
      // The deck stays as it is between the games of a match.
      if (q.kind === 'sideboard') q.answerDefault();
      changed();
    });
    seat.on('answered', changed);
    seat.on('notice', m => { if (m.kind !== 'info') notice = { message: m.message ?? m.title ?? 'Forge doesn\'t allow that.', at: now() }; });
    seat.on('gameOver', m => {
      if (game.id === null || m.game === game.id) game.gameover = m;
      changed();
      gameEnded();
    });
  }

  function enter(lobby) {
    gameEnded = keepReady(forge, lobby, log);
    lobby.on('draftPack', d => {
      if (d.round === 1 && d.pick === 1 && !(inDraft?.round === 1 && inDraft.pick === 1)) drafts++;
      inDraft = d;
      changed();
    });
    lobby.on('modeNotes', changed);
    lobby.on('changed', changed);
  }
  let inDraft = null;    // the draft's latest pack message

  function end(why, error = null) {
    if (ended) return;
    ended = { why, error };
    changed();
  }
  forge.on('seatChanged', sitOn);
  forge.on('leftLobby', m => end({ left: 'Left the lobby.', removed: 'Removed from the lobby.', closed: 'The lobby closed.' }[m.reason]));
  // After connecting again, the lobby may be gone. Otherwise `leftLobby` comes with this, and says why.
  forge.on('lobbyChanged', lobby => { if (!lobby) queueMicrotask(() => end('The lobby closed.')); });
  forge.on('disconnected', () => log('Lost the connection; connecting again.'));
  forge.on('connected', () => { lastAuto = null; changed(); });
  forge.on('closed', e => end(e ? e.message : 'Disconnected.', e));

  // ---------- The decision now ----------

  /** The pack to pick from, or null. */
  const draft = () => (forge.lobby?.state === 'playing' && forge.lobby.draft?.pack.length ? forge.lobby.draft : null);
  /** What the lobby's mode asks, or null. */
  const modeQuestion = () => forge.lobby?.questions[0] ?? null;

  /**
   * What the player has to do now: { kind }, with
   * - 'llm': a decision for the LLM. 'auto': `message` to send without asking it. 'wait': nothing.
   * - 'over': the game ended, and the LLM hasn't heard. 'done': the player's part is over.
   */
  function current() {
    if (ended) return { kind: 'done' };
    if (draft()) return { kind: 'llm' };
    if (game.gameover) {
      if (!game.over) return { kind: 'over' };
    } else if (forge.seat) {
      const c = classify(game);
      if (c.kind !== 'wait') return c;
    }
    return { kind: modeQuestion() ? 'llm' : 'wait' };
  }

  function key() {
    if (draft()) return draftKey(draft());
    const inGame = forge.seat && !game.gameover ? decisionKey(game) : null;
    return inGame ?? (modeQuestion() ? `mode:${modeQuestion().id}` : null);
  }

  /** What the decision belongs to: a draft, a game, or the time around it. The LLM starts afresh for each. */
  function activity() {
    if (draft()) return `draft:${drafts}`;
    if (forge.seat && game.id !== null && !game.gameover) return `game:${game.id}`;
    return 'lobby';
  }

  /** The decision as the LLM reads it, with the chat since it last looked and who it is at the table. */
  let chatSeen = null;
  function view() {
    const lobby = forge.lobby, d = draft();
    const v = d ? draftView(d)
      : key()?.startsWith('mode:') ? modeQuestionView(modeQuestion())
        : decisionView(game, { notes: lobby?.notes, status: lobby?.status?.text });
    const c = newChat(lobby?.chat ?? [], chatSeen, forge.player.id);
    chatSeen = c.lastId;
    if (c.lines.length) v.chat = c.lines;
    v.you = { name: forge.player.name, personality: v.role ? persona.socialShort : persona.short };
    return v;
  }

  // ---------- The pace of the game ----------

  let lines = [];
  function record(fields) {
    lines.push({ at: now(), turn: game.state?.board.turn ?? null, ...fields });
  }
  /** Tells the end of the game, once. Returns it as the LLM reads it. */
  function gameOver() {
    const { winner, won, draw } = game.gameover;
    game.over = true;
    log(`Game over: ${draw ? 'a draw' : won ? 'won' : `lost (winner: ${winner})`}.`);
    for (const l of formatSummary(summarize(lines))) log(l);
    lines = [];
    return { status: 'game_over', result: { winner, won: !!won, draw: !!draw } };
  }

  // ---------- Acting on it ----------

  const listeners = new Set();
  let lastAuto = null, timer = null;

  /** Sends a request. Resolves with null, or the server's reason to refuse it. */
  function send({ type, ...fields }) {
    return forge.request(type, fields).then(() => null, e => e.message);
  }

  function tick() {
    const c = current();
    if (c.kind === 'auto') {
      const id = JSON.stringify(c.message);
      if (id !== lastAuto) {
        lastAuto = id;
        send(c.message);
        record({ source: 'auto' });
      }
    }
    for (const fn of [...listeners]) fn(c);
  }
  /** Runs after each message, once no more come. */
  function changed() {
    clearTimeout(timer);
    timer = setTimeout(tick, SETTLE_MS);
  }

  /** Resolves with `current()` once its kind is one of `kinds`, or with null after `ms`. */
  function until(kinds, ms) {
    return new Promise(done => {
      const c = current();
      if (kinds.includes(c.kind)) { done(c); return; }
      const finish = x => { clearTimeout(t); listeners.delete(hear); done(x); };
      const hear = x => { if (kinds.includes(x.kind)) finish(x); };
      const t = setTimeout(() => finish(null), ms);
      listeners.add(hear);
    });
  }

  let askedAt = null;    // when the LLM was last given a decision, for its thinking time
  let given = null;      // the activity of that decision
  function giveDecision(more = {}) {
    askedAt = now();
    given = activity();
    return { status: 'your_decision', ...more, decision: view() };
  }

  /**
   * Waits up to `ms` for something the LLM has to know: { status: 'your_decision', decision },
   * { status: 'game_over', result }, { status: 'lobby_over', why }, or { status: 'waiting' } for nothing.
   */
  async function waitForDecision(ms) {
    const c = await until(['llm', 'over', 'done'], ms);
    if (!c) return { status: 'waiting' };
    if (c.kind === 'done') return { status: 'lobby_over', why: ended.why };
    return c.kind === 'over' ? gameOver() : giveDecision();
  }

  /** Waits until Forge has taken a move and what comes next is clear. */
  async function settle(before, sentAt) {
    let movedAt = null;
    while (now() - sentAt < 20000) {
      await sleep(100);
      const c = current();
      if (c.kind === 'done') return { status: 'lobby_over', why: ended.why };
      if (c.kind === 'over') return gameOver();
      const moved = key() !== before;
      if (c.kind === 'llm' && moved && activity() !== given) return { status: 'done' };
      // A click that keeps the same decision, such as declaring one of several attackers, changes only
      // the board. Give it a moment, then show the decision again.
      if (c.kind === 'llm' && (moved || now() - sentAt > 1200)) return giveDecision(notice?.at >= sentAt ? { note: notice.message } : {});
      if (c.kind === 'wait' && moved) {
        movedAt ??= now();
        if (now() - movedAt > 800) return { status: 'done' };
      } else movedAt = null;
    }
    return { status: 'done', note: 'Forge has not asked you anything new yet.' };
  }

  /** The LLM's move as { request }, or { error } when it can't be made now. */
  function moveFor({ action, id, value } = {}) {
    if (draft()) return draftMove(draft(), { action, id });
    const open = key();
    if (!open) return { error: 'You have nothing to decide now. End your turn.' };
    if (open.startsWith('mode:')) return modeAnswer(modeQuestion(), { action, value });
    const ask = game.asks[0], { prompt } = game;
    if (action === 'answer') {
      if (!ask) return { error: 'There is no open question to answer.' };
      const why = ask.kind === 'assign' && value !== 'skip' && (Array.isArray(value) ? problem(ask, value) : 'Give one amount for each option.');
      if (why) return { error: why };
      return { request: { type: 'answer', id: ask.id, value } };
    }
    if (!['ok', 'cancel', 'card', 'player', 'stack'].includes(action)) return { error: 'Unknown action. Use ok, cancel, card, player, stack or answer.' };
    if (ask) return { error: 'Answer the open question first (action "answer").' };
    if (action === 'ok' || action === 'cancel') {
      if (!prompt[`${action}Enabled`]) return { error: `The ${action} button is not available now.` };
      return { request: { type: 'act', action, decision: prompt.decision } };
    }
    if (!Number.isInteger(id)) return { error: `Give the id of the ${action} to click.` };
    return { request: { type: 'act', action, id } };
  }

  /** Makes one of the LLM's moves. Resolves with what comes next, as `waitForDecision` does, 'done', or { error }. */
  async function act(move = {}) {
    // The LLM is still at a game that has ended.
    if (given !== null && !ended && activity() !== given) return game.gameover && !game.over ? gameOver() : { status: 'done' };
    if (ended) return { status: 'lobby_over', why: ended.why };
    const { request, error } = moveFor(move);
    if (error) return { error };
    // A line said with the move goes first, as a player talks while they play.
    if (sayText(move.say)) await say(move.say);
    const before = key(), sentAt = now();
    record({ source: 'llm', thinkMs: askedAt === null ? null : sentAt - askedAt });
    const refused = await send(request);
    if (refused && key() === before) return { error: refused };
    return settle(before, sentAt);
  }

  /** Makes the smallest move there is, for an LLM that made none. Returns the request, or null. */
  function fallBack() {
    const open = key();
    const request = !open ? null
      : draft() ? pick(draft(), 0)
        : open.startsWith('mode:') ? modeAnswer(modeQuestion(), { action: 'answer', value: modeQuestion().choices.slice(0, modeQuestion().min).map((_, i) => i) }).request
          : fallback(game);
    if (!request) return null;
    send(request);
    record({ source: 'fallback' });
    return request;
  }

  /** Says a line from the LLM in the chat. */
  async function say(text) {
    const line = sayText(text);
    if (!line) return { error: 'Say something: text is empty.' };
    const refused = await send({ type: 'chat', text: line });
    return refused ? { error: refused } : { status: 'said' };
  }

  if (forge.lobby) enter(forge.lobby); else end('Not in a lobby.');
  if (forge.seat) sitOn(forge.seat);
  changed();

  return {
    name: forge.player.name,
    persona,
    waitForDecision, act, fallBack, say, record, key, activity,
    /** The decision now, as the LLM reads it. */
    decision: view,
    /** Whether the LLM has a decision to make now. */
    deciding: () => current().kind === 'llm',
    /** Why the player's part is over, { why, error }, or null. */
    get ended() { return ended; },
    /** Leaves the lobby, which concedes a game, and disconnects. */
    async leave() {
      await forge.lobby?.leave().catch(() => {});
      forge.close();
    },
  };
}

/** The LLM's answer to what the lobby's mode asks, as { request } or { error }. */
function modeAnswer(question, { action, value }) {
  const { min, max, choices } = question;
  if (action !== 'answer') return { error: 'Answer the open question (action "answer").' };
  if (!Array.isArray(value) || new Set(value).size !== value.length || value.some(i => !choices[i])) return { error: 'Give an array of option indexes (field "i"), each once.' };
  if (value.length < min || value.length > max) return { error: `Choose ${min === max ? min : `${min} to ${max}`} of the options.` };
  return { request: { type: 'answerMode', question: question.id, choices: value.map(i => choices[i].id) } };
}
