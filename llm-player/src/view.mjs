// The decision as the LLM reads it: the board from its seat, the prompt or question, and what it
// can click. Built from Socket Forge's messages (its docs/protocol.md). Pure.

const PHASE = {
  UNTAP: 'Untap', UPKEEP: 'Upkeep', DRAW: 'Draw', MAIN1: 'Main 1', COMBAT_BEGIN: 'Beginning of combat',
  COMBAT_DECLARE_ATTACKERS: 'Declare attackers', COMBAT_DECLARE_BLOCKERS: 'Declare blockers',
  COMBAT_FIRST_STRIKE_DAMAGE: 'First strike damage', COMBAT_DAMAGE: 'Combat damage', COMBAT_END: 'End of combat',
  MAIN2: 'Main 2', END_OF_TURN: 'End step', CLEANUP: 'Cleanup',
};

/** A card as the LLM sees it. Hidden cards are only an id. */
export function cardView(c) {
  if (!c) return null;
  if (c.hidden) return { id: c.id, hidden: true };
  const o = { id: c.id, name: c.name };
  if (c.cost) o.cost = c.cost;
  if (c.type) o.type = c.type;
  if (c.power != null) o.pt = `${c.power}/${c.toughness}`;
  if (c.damage) o.damage = c.damage;
  if (c.tapped) o.tapped = true;
  if (c.sick) o.summoningSick = true;
  if (c.counters) o.counters = c.counters;
  if (c.attachedTo != null) o.attachedTo = c.attachedTo;
  if (c.token) o.token = true;
  if (c.faceDown) o.faceDown = true;
  // The face a face-down card hides, which the server sends only to a seat that may look at it.
  if (c.face) { const { id, ...face } = cardView({ ...c.face, id: c.id }); o.face = face; }
  if (c.text) o.text = c.text;
  return o;
}

/** Names only, for zones the LLM rarely needs in full. */
const names = cards => (cards ?? []).map(c => c.hidden ? '(hidden)' : c.name);

/** A player's side of the board. The seat's own hand is shown in full; others only as a count. */
function playerView(p, me) {
  const mine = p.id === me;
  const o = { id: p.id, name: p.name, life: p.life };
  if (mine) o.you = true;
  if (p.lost) o.lost = true;
  if (p.counters) o.counters = p.counters;
  if (p.mana && Object.keys(p.mana).length) o.manaPool = p.mana;
  o.handCount = p.counts?.Hand ?? 0;
  o.libraryCount = p.counts?.Library ?? 0;
  if (mine) o.hand = (p.zones?.Hand ?? []).map(cardView);
  o.battlefield = (p.zones?.Battlefield ?? []).map(cardView);
  if (p.zones?.Graveyard?.length) o.graveyard = names(p.zones.Graveyard);
  if (p.zones?.Exile?.length) o.exile = names(p.zones.Exile);
  if (p.zones?.Command?.length) o.command = (p.zones.Command).map(cardView);
  return o;
}

/** An open question with its options numbered as the answer expects them. */
export function questionView(ask) {
  if (!ask) return null;
  const q = { id: ask.id, kind: ask.kind, message: ask.message };
  for (const field of ['min', 'max', 'amount', 'rules', 'maySkip', 'purpose', 'numeric', 'numbers', 'affordable', 'useful', 'initial', 'error']) {
    if (ask[field] != null && ask[field] !== false) q[field] = ask[field];
  }
  if (ask.card) q.card = cardView(ask.card);
  if (ask.source) q.source = cardView(ask.source);
  if (ask.options) q.options = ask.options.map(o => {
    const v = { i: o.i, label: o.label };
    if (o.ref) v.ref = o.ref;
    if (o.card) v.card = cardView(o.card);
    if (o.lethal != null) v.lethal = o.lethal;
    if (o.max != null) v.max = o.max;
    return v;
  });
  if (ask.revealed) q.revealed = ask.revealed.map(cardView);
  return q;
}

/** What an extension's mode asks, between games or beside one, in the form of a game's question. */
export function modeQuestionView({ title, text, choices, min, max }) {
  return { question: { kind: 'choose', message: text ? `${title}\n${text}` : title, min, max, options: choices.map((c, i) => ({ i, label: c.label })) } };
}

/**
 * The whole decision for the LLM: the board, then what Forge is asking. `seat` is what the player knows
 * of its game: { state, prompt, asks }.
 * - log: how many of the game log's newest lines to include.
 * - notes, status: what an extension's mode tells the player, and everyone.
 */
export function decisionView({ state, prompt, asks }, { log = 12, notes = [], status } = {}) {
  const board = state?.board, me = state?.me;
  const byId = id => board.players.find(p => p.id === id)?.name;
  const view = {};
  if (board) {
    view.turn = board.turn;
    view.phase = PHASE[board.phase] ?? board.phase;
    view.activePlayer = byId(board.activePlayer);
    view.players = board.players.map(p => playerView(p, me));
    // In a game with time limits: when it runs out, Socket Forge makes the smallest move.
    const left = board.players.find(p => p.id === me)?.waiting?.left;
    if (left != null) view.secondsLeft = Math.ceil(left / 1000);
    if (board.stack?.length) view.stack = board.stack.map(s => ({
      id: s.id, text: s.text, controller: byId(s.controller), source: cardView(s.source), targets: s.targets,
    }));
    if (board.combat?.attackers?.length) view.combat = board.combat.attackers.map(a => ({
      attacker: a.card, defender: a.defender, blockers: a.blockers,
    }));
    const sel = board.selection;
    if (sel?.actionable?.length) view.actionable = sel.actionable;
    if (sel?.targets?.length) view.selectable = sel.targets;
    if (sel?.chosen?.length) view.chosen = sel.chosen;
    if (log && board.log?.length) view.recentLog = board.log.slice(-log);
  }
  if (status) view.status = status;
  const role = roleView(notes, board?.players);
  if (role) view.role = role;
  const others = notes.filter(n => !isRole(n));
  if (others.length) view.notes = others.map(({ title, text }) => ({ title, text }));
  if (asks?.length) view.question = questionView(asks[0]);
  else if (prompt) {
    view.prompt = { input: prompt.input, message: prompt.message };
    if (prompt.okEnabled) view.prompt.ok = prompt.ok;
    if (prompt.cancelEnabled) view.prompt.cancel = prompt.cancel;
  }
  return view;
}

/** Whether a mode's note deals the player a hidden role (extensions/bang). */
const isRole = note => !!note.data?.role && !!note.data.objective;

/**
 * A hidden-role game's roles for the LLM, from its mode's notes: its own role and objective, and the
 * roles it knows, by player name. Null when the game has none.
 */
export function roleView(notes, players = []) {
  const data = notes.find(isRole)?.data;
  if (!data) return null;
  return {
    yours: data.role,
    objective: data.objective,
    known: (data.roles ?? []).map(r => ({ player: players.find(p => p.id === r.player)?.name ?? `seat ${r.seat}`, role: r.role })),
    secret: data.role !== 'sheriff',
    remember: 'Social deduction: play and talk to your objective. Accuse, claim, question and persuade in the chat, not only trash talk.',
  };
}
