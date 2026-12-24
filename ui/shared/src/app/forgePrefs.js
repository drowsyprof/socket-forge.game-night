// Forge's settings in Options and the lobby (docs/forge-settings.md).
//
// Three kinds:
//   - A game's rules (mulligan, undo, filtered hands, the AI's sideboarding, cheating and time limit):
//     the lobby sets them for one game (`start`'s `rules`), Options → Game rules sets the defaults,
//     which the server keeps in Forge's preferences file (`forgePrefs`, `setForgePrefs`).
//   - Each person's prompts (what ends a yield, the graveyard order, the lost-mana warning): kept
//     with the menu's settings and sent to the server for the seat (`prompts`).
//   - The server's own (ante, card art, image language, automatic AI deck choice): Options, host only.

/** Words for each rule's choices, by the server's values (GameRulesChoice.java). */
export const RULE_WORDS = {
  mulligan: {
    London: 'London: draw 7, then put one on the bottom for each mulligan',
    Vancouver: 'Vancouver: one card fewer each time, then scry 1',
    Paris: 'Paris: one card fewer each time',
    Original: 'Original: one card fewer each time, the oldest rule',
    Houston: 'Houston: draw 10, then put 3 on the bottom',
  },
  undo: {
    Free: 'Free: anything since you last passed, while nothing hidden was revealed',
    'Single step': 'Single step: only your last action',
    Off: 'Off',
  },
  aiSideboarding: {
    AI: 'The AI sideboards on its own',
    Off: 'The AI keeps its deck',
    'Human For AI': 'A person sideboards for the AI',
  },
};

/** Forge's defaults (GameRulesChoice.FORGE), until the server says what Options has. */
export const FORGE_RULES = { mulligan: 'London', undo: 'Free', filteredHands: false, aiSideboarding: 'AI', aiCheats: false, aiTimeout: 5 };

/** The rules a lobby starts from: Options' (forgePrefs.rules), else Forge's defaults. */
export function defaultRules(forgePrefs) {
  return { ...FORGE_RULES, ...(forgePrefs?.rules ?? {}) };
}

/** A short line for a game's rules, for the lobby and the guests' lobby. */
export function rulesLine(rules) {
  const r = { ...FORGE_RULES, ...(rules ?? {}) };
  const parts = [`${r.mulligan} mulligan`, r.undo === 'Off' ? 'no undo' : `undo ${r.undo.toLowerCase()}`];
  if (r.filteredHands) parts.push('filtered hands');
  if (r.aiSideboarding !== 'AI') parts.push(r.aiSideboarding === 'Off' ? 'AI keeps its deck' : 'you sideboard for the AI');
  if (r.aiCheats) parts.push('AI cheats');
  parts.push(`AI thinks up to ${seconds(r.aiTimeout)}`);
  return parts.join(' · ');
}

/** An AI time limit in words: 5 s, 2 min. */
export function seconds(n) {
  return n >= 60 ? `${n / 60} min` : `${n} s`;
}

// ---------- Each person's prompts ----------

/** What ends a yield, by the server's names (SeatPrompts.java), with Forge's defaults. */
export const INTERRUPTS = [
  ['attackers', 'You are attacked', true],
  ['opponentSpell', 'An opponent casts a spell or activates an ability', true],
  ['targeting', 'You or your things are targeted', false],
  ['triggers', 'A triggered ability goes on the stack', false],
  ['reveal', 'Cards are revealed', false],
  ['massRemoval', 'A spell would destroy or exile many permanents', false],
];

/** The graveyard order choices (SeatPrompts.GRAVEYARD_ORDERS). */
export const GRAVEYARD_ORDERS = [
  ['never', 'Never'],
  ['relevant', 'Only when a card that cares is in play'],
  ['always', 'Always'],
];

/** Each person's prompt settings, as kept in the menu's settings (store.js settingsFrom). */
export const DEFAULT_PROMPTS = {
  interrupts: Object.fromEntries(INTERRUPTS.map(([k, , on]) => [k, on])), graveyardOrder: 'relevant',
};

/** Saved prompt settings over the defaults: a setting added later starts at its default. */
export function promptsFrom(saved) {
  const s = saved && typeof saved === 'object' ? saved : {};
  const order = GRAVEYARD_ORDERS.some(([k]) => k === s.graveyardOrder) ? s.graveyardOrder : DEFAULT_PROMPTS.graveyardOrder;
  const interrupts = { ...DEFAULT_PROMPTS.interrupts };
  for (const [k] of INTERRUPTS) if (typeof s.interrupts?.[k] === 'boolean') interrupts[k] = s.interrupts[k];
  return { interrupts, graveyardOrder: order };
}


/**
 * True when passing this prompt would lose floating mana and the person wants a warning: the
 * host's `manaLost` on the seat's state (Forge's own test), and the Prompts setting, on by default.
 */
export function warnsManaLost(prompt, state, settings) {
  return settings?.manaWarning !== false && prompt?.input === 'InputPassPriority' && prompt.okEnabled !== false && state?.manaLost === true;
}

// ---------- Random decks ----------

/** Forge's random decks for a seat (the server's FORGE_RANDOM), as Forge's lobby names them. */
export const FORGE_RANDOM = [
  ['random:generated', 'Random generated deck', 'Forge builds a deck for the format'],
  ['random:user', 'Random deck of mine', 'One of your own decks'],
  ['random:favorite', 'Random favorite', "One of the decks you starred in Forge's own deck manager; with none, Forge builds one"],
];
