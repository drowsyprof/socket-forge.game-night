// AI annotations (Options → Accessibility): at each of this player's real decisions, an LLM advises
// in plain words: what is going on, the choices and what each would do, which to make and which
// buttons and cards to click. A real decision is one an LLM seat would be woken for
// (@game-night/shared/decision.mjs), plus paying, which a seat leaves to Forge's Auto.
//
// The page gives the LLM the facts from its own view (advice.js), so the LLM never sees a card this
// player can't, with a guide to this app's controls. The desktop app runs the LLM and keeps one
// conversation for each game (llm-player/src/explain.mjs).
import { classify } from '@game-night/shared/decision.mjs';
import { CONTROLS } from '../game/controls.js';
import { keepLabel } from '../game/matchView.js';

/** The most characters of facts to send at once. */
export const MAX_FACTS = 22000;

/**
 * How this client works, for the LLM: the screen, the Controls page (controls.js CONTROLS) and how
 * passing works. Sent with each request; the explainer gives it to a new conversation.
 */
export const GUIDE = `How the player's screen works (Game Night):

The screen
- Opponents' boards are at the top, the player's own board is below the middle, and the player's hand is fanned along the bottom. Each player has a portrait with their life total. The portrait of the player whose turn it is has fire under it; whoever the game is waiting on has a pulsing blue ring.
- Cards the player can play or use right now glow. Cards and players they can choose for the current prompt are highlighted.
- The stack is at the right edge: the top item, which happens first, is in front. A spell being cast sits above it, labelled Casting.
- Instructions for the current prompt show in a banner across the middle of the table. The banner has no buttons.
- The prompt's buttons are always at the bottom right: the big main button, with smaller buttons above it when there are more choices (a second button such as Cancel or Decline, All Attack, Resolve All). Paying's Auto and Cancel, Next, Resolve, attacking's and blocking's buttons and yes-or-no answers are all there. Under them: the turn and step, a Full control button and a » button that passes until the end of the turn.
- Each player's library, graveyard and exile piles sit beside their board; clicking a pile shows its cards.
- Forge's questions (choose a mode, scry, order triggers, choose cards) open in a dialog in the middle of the screen with their own buttons.
- At the bottom left: Log opens the game log, ? opens the Controls page, ⚙ opens the menu.
- The opening hand has its own screen, with Mulligan and Keep buttons under the cards in the middle.

${CONTROLS.map(s => `${s.title}\n${s.rows.map(([k, v]) => `- ${k}: ${v}`).join('\n')}`).join('\n\n')}

Common actions
- Play a land or cast a spell: click the card in hand. Then choose targets by clicking highlighted cards or portraits, and pay by clicking lands or pressing Auto.
- Attack: click each creature to attack with, then press the main button (it reads "Attack (n)"). "No Attacks" attacks with nothing.
- Block: click one of your creatures, then the attacker it should block. Press the main button when done; "No Blocks" blocks with nothing.
- Let something on the stack happen: press Resolve. Move on when done: press Next (its small text says where it goes).`;

/**
 * The decision an annotation is for, or null when there is none: a key that changes with every
 * new decision, the same one the LLM seats use. One option that must be taken, a reveal, and a
 * prompt with nothing to play but pass aren't decisions.
 */
export function adviceKey({ prompt, state, asks = [], gameover = null }) {
  const c = classify({ prompt, state, asks, gameover });
  if (c.kind === 'llm') return c.key;
  if (c.kind === 'auto' && c.reason === 'auto-pay') return `prompt:${prompt.decision}`;
  return null;
}

const openingHand = prompt => prompt?.input === 'InputConfirmMulligan' || prompt?.input === 'InputLondonMulligan';
const cut = (t, n) => { const s = String(t ?? ''); return n <= 0 ? '' : s.length > n ? `${s.slice(0, n - 1)}…` : s; };

function cardFacts(c, names, textMax) {
  if (!c || c.hidden) return null;
  const o = { name: c.name };
  if (c.type) o.type = c.type;
  if (c.text && textMax > 0) o.text = cut(c.text, textMax);
  if (c.power != null) o.pt = `${c.power}/${c.toughness}`;
  if (c.tapped) o.tapped = true;
  if (c.sick && c.zone === 'Battlefield') o.summoningSick = true;
  if (c.damage) o.damage = c.damage;
  if (c.counters && Object.keys(c.counters).length) o.counters = c.counters;
  if (c.attachedTo != null && names.has(c.attachedTo)) o.attachedTo = names.get(c.attachedTo);
  if (c.faceDown) o.faceDown = true;
  return o;
}

/**
 * The facts of the moment for the LLM, from what this page can see: whose turn and the step, each
 * player's life, board and graveyard, this player's hand, the stack, combat, the decision with the
 * buttons on screen (controls.js passButtons) and what glows or can be clicked, and the latest log
 * lines. Hidden cards are left out. Kept under MAX_FACTS by dropping detail.
 * @param o.buttons passButtons' answer for this moment
 */
export function adviceFacts({ game, me, prompt = null, asks = [], buttons = null }) {
  if (!game) return {};
  const players = game.players ?? [];
  const names = new Map();
  for (const p of players) for (const z of Object.values(p.zones ?? {})) for (const c of z) if (!c.hidden) names.set(c.id, c.name);
  const nameOf = id => players.find(p => p.id === id)?.name ?? 'Someone';
  const ref = r => {
    const [k, id] = String(r).split(':');
    if (k === 'player') return +id === me ? 'you (your portrait)' : `${nameOf(+id)} (their portrait)`;
    if (k === 'stack') return 'a spell on the stack';
    return names.get(+id) ?? 'a hidden card';
  };
  const ask = asks[0];
  const sel = game.selection ?? {};
  const build = (textMax, logLines, graveyard) => ({
    you: nameOf(me),
    turn: game.turn, step: game.phase, whoseTurn: nameOf(game.activePlayer),
    players: players.map(p => {
      const o = { name: p.name, you: p.id === me || undefined, life: p.life, lost: p.lost || undefined };
      if (p.counters && Object.keys(p.counters).length) o.counters = p.counters;
      o.cardsInHand = p.counts?.Hand; o.library = p.counts?.Library;
      if (p.mana && Object.keys(p.mana).length) o.manaPool = p.mana;
      o.battlefield = (p.zones?.Battlefield ?? []).map(c => cardFacts(c, names, textMax)).filter(Boolean);
      if (p.id === me) o.hand = (p.zones?.Hand ?? []).map(c => cardFacts(c, names, textMax)).filter(Boolean);
      if (graveyard) o.graveyard = (p.zones?.Graveyard ?? []).slice(-graveyard).map(c => c.name);
      if (p.zones?.Command?.length) o.commandZone = p.zones.Command.map(c => cardFacts(c, names, textMax)).filter(Boolean);
      return o;
    }),
    stack: (game.stack ?? []).map((s, i) => ({ order: i === 0 ? 'top, happens first' : `${i} below the top`, by: nameOf(s.controller), kind: s.kind, card: s.source?.name, text: cut(s.text, textMax), targets: (s.targets ?? []).map(ref) })),
    combat: (game.combat?.attackers ?? []).map(a => ({ attacker: names.get(a.card), attacking: ref(a.defender), blockedBy: a.blockers.map(b => names.get(b)) })),
    decision: ask ? {
      dialog: ask.kind, purpose: ask.purpose, message: ask.message, choose: ask.min != null ? { min: ask.min, max: ask.max } : undefined,
      options: (ask.options ?? []).slice(0, 30).map(o => o.label),
    } : prompt?.input ? {
      kind: prompt.input, banner: prompt.message,
      buttons: openingHand(prompt) ? {
        where: 'under the opening hand, in the middle of the screen',
        keep: keepLabel(prompt, players.find(p => p.id === me)?.zones?.Hand?.length ?? 0), mulligan: prompt.cancelEnabled ? prompt.cancel || 'Mulligan' : undefined,
      } : buttons && {
        where: 'bottom right',
        main: buttons.main.label + (buttons.main.sub ? ` (${buttons.main.sub})` : '') + (prompt.okEnabled ? '' : ' (greyed out)'),
        second: buttons.second ?? undefined, allAttack: buttons.allAttack || undefined, resolveAll: buttons.resolveAll || undefined,
      },
      mulligan: prompt.mulligan,
      glowing: (sel.actionable ?? []).map(id => names.get(id)).filter(Boolean),
      canClick: (sel.targets ?? []).map(ref),
      chosen: (sel.chosen ?? []).map(ref),
    } : null,
    recentLog: logLines ? (game.log ?? []).slice(-logLines) : undefined,
  });
  for (const [textMax, logLines, graveyard] of [[400, 15, 10], [200, 8, 5], [120, 4, 0], [60, 0, 0]]) {
    const f = build(textMax, logLines, graveyard);
    if (JSON.stringify(f).length <= MAX_FACTS) return f;
  }
  return build(0, 0, 0);
}
