// The match screen's keys and mouse, close to Arena's (behavior only): Space passes, Enter passes
// the turn, Z undoes, holding Ctrl keeps priority, Ctrl+Shift turns full control on or off, Q pays
// mana automatically. CONTROLS is the in-game Controls page, so it and keyAction must agree.

/**
 * What a key press does in a game, or null for nothing.
 * @param e a keydown event (key, ctrlKey, metaKey, shiftKey)
 * @param input the current prompt's Forge input class, e.g. 'InputPayMana'
 */
export function keyAction(e, input) {
  const k = e.key.toLowerCase(), cmd = e.ctrlKey || e.metaKey;
  if (k === 'escape') return 'menu';
  if (k === ' ') return 'ok';
  if (k === 'enter') return 'passTurn';
  // Ctrl and Shift down together, in either order.
  if ((k === 'shift' && e.ctrlKey) || (k === 'control' && e.shiftKey)) return 'toggleFull';
  if (k === 'control') return 'holdPriority';
  if (cmd && k === 'z') return 'undo';
  if (cmd && k === 'e') return 'passTurn';
  if (cmd && k === 'a') return 'alphaStrike';
  if (e.ctrlKey && k === 'q') return 'concede';
  if (cmd) return null;
  if (k === 'z') return 'undo';
  if (k === 'q') return input === 'InputPayMana' ? 'autoPay' : null;
  if (k === 'f') return 'toggleFull';
  if (k === 's') return 'stack';
  if (k === 'l') return 'log';
  if (k === 'v') return 'layout';
  if (k === 'h' || k === '?') return 'controls';
  return null;
}

/** The Controls page, in sections. */
export const CONTROLS = [
  { title: 'Keys', rows: [
    ['Space', "Pass priority, or press the prompt's main button"],
    ['Enter', 'Pass until the end of the turn (also Ctrl+E)'],
    ['Z', 'Undo, when Forge allows it (also Ctrl+Z)'],
    ['Hold Ctrl', 'Keep priority while held, to respond to your own spell'],
    ['Ctrl+Shift', 'Full control on or off: stop at every priority (also F)'],
    ['Q', 'While paying mana: pay automatically'],
    ['Ctrl+A', 'Attack with everything'],
    ['S', 'Expand the stack'],
    ['L', 'Open the log'],
    ['V', 'Next table layout, in games that have more than one'],
    ['H or ?', 'This page'],
    ['Ctrl+Q', 'Concede, after confirming'],
    ['Esc', 'Menu and settings'],
    ['Any other key', 'Stop a pass countdown'],
  ] },
  { title: 'Mouse', rows: [
    ['Click a card', 'Play it, activate it, or choose it for the prompt'],
    ['Right-click a card', 'Show it large with its current text'],
    ['Point at a card', 'Enlarge it (Menu: Enlarge cards on mouse over)'],
    ['Click a portrait', 'Choose that player for the prompt'],
    ['Click a diamond by a portrait', "Stop, or stop passing, at that step of that player's turns"],
    ['Right-click or hold a diamond', "Pass everything until that step of that player's turn. Yours by your portrait's Upkeep is \"until my next turn\""],
    ['Always pass on a stack item', 'Pass whenever that ability is on the stack (for the match, by Forge\'s default setting). Stop it from the menu'],
    ['Click a stack item', 'Choose it as a target, or show it large'],
    ['Click a pile', 'Look at a graveyard, exile or command zone'],
    ['Right-click the pass button', 'Stop its countdown'],
  ] },
  { title: 'Passing', rows: [
    ['Nothing to play', 'The game passes for you at once'],
    ['Something on the stack', 'The game waits at least 2 seconds before passing, so you can read it (Menu: With something on the stack, wait at least)'],
    ['A possible response', 'The pass button counts down, then passes. Any key or a click on a card stops it'],
    ['Your main phase', 'The game waits for you'],
    ['Full control', 'The game never passes for you'],
    ['Resolve All', 'Pass until the stack is empty, whatever is added to it. You are still asked anything that needs a decision'],
    ['Passing until…', 'While you pass until a step or the end of the turn, an opponent casting a spell, activating an ability or attacking you stops it, as in Forge. Stop passing ends it yourself'],
    ['The rope', 'On your own turn, and when blocking, a fuse appears after 30 seconds (Menu: Rope on your decisions after) and burns for 30 more. Each action adds a little. When it runs out you pass, attack with nothing or block with nothing'],
    ['⌛ Hourglasses', 'Three of your turns in a row without the rope earn one, up to three. A rope that runs out spends one for 30 seconds more'],
  ] },
];

/**
 * The label for a step's diamond beside a portrait: which step, whose turns it is for, and whether
 * the game stops there for you. Your diamonds set your turns' stops; an opponent's, theirs.
 * `yieldable`: right-click passes until the step; `yieldHere`: the seat's yield passes until it now.
 */
export function stepTip(step, { mine, player, stop, now, yieldable = false, yieldHere = false }) {
  const whose = mine ? 'your turns' : `${player}'s turns`;
  const what = stop ? 'You stop here. Click to pass it instead.' : 'Passed. Click to stop here.';
  // Forge's yield marker (yields.js): pass everything until this step.
  const until = yieldHere ? ' Passing until here.' : yieldable ? ' Right-click or hold to pass until here.' : '';
  return `${step}${now ? ' (now)' : ''}, ${whose}. ${what}${until}`;
}

/**
 * The turn and step as text, for the line under the pass button: `text` names whose turn and the
 * step ("Bo's turn 7 · Declare blockers"); `tip` says it in full. `whose` is from whoseTurn
 * (teamTurn.js). Null before the first turn.
 * @param game the game state (turn, phase, activePlayer, activeTeam, players)
 * @param meId this seat's player id
 * @param stepName the step's name for a phase id
 * @param whose "Your turn", "Your team's turn", "Bo's turn" or null
 */
export function turnStep(game, meId, stepName, whose) {
  if (!game?.turn) return null;
  const step = stepName(game.phase);
  const head = `${whose ?? 'Turn'} ${game.turn}`;
  const mine = game.activePlayer === meId || (meId != null && (game.activeTeam ?? []).includes(meId));
  return { text: step ? `${head} · ${step}` : head, mine, tip: `Turn ${game.turn}${whose ? `, ${whose.replace(/^Your/, 'your')}` : ''}${step ? `: ${step}` : ''}` };
}

/** The steps of a turn in order, by Forge's names (game.js PHASES). */
export const PHASE_IDS = ['UNTAP', 'UPKEEP', 'DRAW', 'MAIN1', 'COMBAT_BEGIN', 'COMBAT_DECLARE_ATTACKERS', 'COMBAT_DECLARE_BLOCKERS',
  'COMBAT_FIRST_STRIKE_DAMAGE', 'COMBAT_DAMAGE', 'COMBAT_END', 'MAIN2', 'END_OF_TURN', 'CLEANUP'];

const STEP_LABEL = {
  UPKEEP: 'To Upkeep', DRAW: 'To Draw', MAIN1: 'To Main 1', COMBAT_BEGIN: 'To Combat', COMBAT_DECLARE_ATTACKERS: 'To Combat',
  COMBAT_DECLARE_BLOCKERS: 'To Blocks', COMBAT_FIRST_STRIKE_DAMAGE: 'To Damage', COMBAT_DAMAGE: 'To Damage', COMBAT_END: 'To End of Combat',
  MAIN2: 'To Main 2', END_OF_TURN: 'To End Step', CLEANUP: 'To Cleanup',
};

/**
 * The buttons at the bottom right, as PassButton.vue draws them, so the pass button and the AI
 * annotations (annotate.js) say the same: `main` ({ label, sub }, the big button), `second` (Forge's
 * other button, or null), `allAttack` and `resolveAll` (whether those show).
 * @param o.prompt the current prompt
 * @param o.game the game state
 * @param o.myTurn whether it is this seat's (or its team's) turn
 * @param o.stops the phase stops (settings.stops: { mine, theirs })
 * @param o.order the phases in order (game.js PHASES ids)
 * @param o.teamDeciding the teammates deciding one after another, as a list of names ("Ann and Bo"), or null
 * @param o.yielding what Forge's yield for the seat passes until, in words (yields.js yieldText), or '' for none
 */
export function passButtons({ prompt: x, game: g, myTurn, stops, order, teamDeciding = null, yielding = '' }) {
  const input = x?.input ?? null;
  const attackers = (g?.combat?.attackers ?? []).length;
  const blocks = (g?.combat?.attackers ?? []).reduce((n, a) => n + a.blockers.length, 0);
  const chosen = g?.selection?.chosen?.length ?? 0;
  // Forge's yes-or-no questions (optional triggers and costs) get Arena's labels.
  const yesNo = input === 'InputConfirm' && x?.ok === 'Yes' && x?.cancel === 'No';
  const nextStop = () => {
    if (!g) return '';
    const mine = myTurn ? stops?.mine ?? [] : stops?.theirs ?? [];
    const next = order.slice(order.indexOf(g.phase) + 1).find(id => mine.includes(id));
    if (next) return STEP_LABEL[next] || 'Next';
    return myTurn ? 'End Turn' : 'To Your Turn';
  };
  let main;
  // During a decision Forge may disable OK until something is chosen; keep its label.
  // While Forge yields for the seat it passes by itself; the button says until when.
  if (yielding && !(input && input !== 'InputPassPriority' && x?.okEnabled)) main = { label: 'Passing', sub: yielding.replace(/^until /, 'Until ') };
  else if (teamDeciding) main = { label: `Waiting for ${teamDeciding}`, sub: '' };
  else if (!x?.okEnabled) main = { label: x?.cancelEnabled || (input && input !== 'InputPassPriority') ? (x.ok || 'OK') : 'Waiting', sub: '' };
  else if (input === 'InputPassPriority') main = g?.stack?.length ? { label: 'Resolve', sub: '' } : { label: 'Next', sub: nextStop() };
  else if (input === 'InputAttack') main = { label: attackers ? `Attack (${attackers})` : 'No Attacks', sub: '' };
  else if (input === 'InputBlock') main = { label: blocks ? `${blocks} Blocker${blocks > 1 ? 's' : ''}` : 'No Blocks', sub: 'To Damage' };
  else if (yesNo) main = { label: 'Take Action', sub: '' };
  else { const ok = x.ok || 'OK'; main = { label: chosen && (g?.selection?.max ?? 0) > 1 ? `${ok} (${chosen})` : ok, sub: '' }; }
  // Forge's second button. Not on priority prompts (» covers ending the turn), and not Forge's
  // "Alpha Strike" while attacking, which is the same as our All Attack.
  let second = null;
  // While yielding, Forge's second button ends the yield; the pass button has its own Stop passing.
  if (x?.cancelEnabled && input !== 'InputPassPriority' && !(yielding && !x?.okEnabled) && !(input === 'InputAttack' && /alpha strike/i.test(x.cancel ?? ''))) second = yesNo ? 'Decline' : x.cancel;
  return {
    main, second,
    allAttack: input === 'InputAttack' && !!x?.okEnabled,
    resolveAll: input === 'InputPassPriority' && !!x?.okEnabled && (g?.stack?.length ?? 0) > 1,
  };
}
