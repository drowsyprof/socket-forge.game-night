// Forge's Gauntlet and Commander Gauntlet: one deck against a run of Forge AI opponents, a match
// each round. The server keeps the gauntlets in Forge's own files (Socket Forge's protocol, Gauntlets); this
// module turns its `gauntlets` and `gauntlet` messages into what the screens show and send.
import { formatsOfKinds } from '../decks/deckFormats.js';

/** The two kinds, as the menu opens them. */
export const KINDS = {
  gauntlet: { title: 'Gauntlet', format: 'constructed', source: 'Test decks', sub: "Forge's Gauntlet: your deck against a run of opponents, a match each round." },
  commander: { title: 'Commander Gauntlet', format: 'commander', source: 'Forge Commander precons', sub: "Forge's Commander Gauntlet: your Commander deck against a run of Commander opponents." },
};

/** Labels for Forge's deck types (DeckType names), the kinds of deck a quick gauntlet's opponents play. */
export const DECK_TYPES = {
  CUSTOM_DECK: 'Your own Forge decks',
  PRECONSTRUCTED_DECK: 'Preconstructed decks',
  QUEST_OPPONENT_DECK: 'Quest opponent decks',
  COLOR_DECK: 'Random colour decks',
  STANDARD_COLOR_DECK: 'Random Standard colour decks',
  MODERN_COLOR_DECK: 'Random Modern colour decks',
  STANDARD_CARDGEN_DECK: 'Random Standard archetype decks',
  PIONEER_CARDGEN_DECK: 'Random Pioneer archetype decks',
  HISTORIC_CARDGEN_DECK: 'Random Historic archetype decks',
  MODERN_CARDGEN_DECK: 'Random Modern archetype decks',
  LEGACY_CARDGEN_DECK: 'Random Legacy archetype decks',
  VINTAGE_CARDGEN_DECK: 'Random Vintage archetype decks',
  PAUPER_CARDGEN_DECK: 'Random Pauper archetype decks',
  THEME_DECK: 'Random theme decks',
  COMMANDER_DECK: 'Your own Forge Commander decks',
  PRECON_COMMANDER_DECK: 'Commander precons',
  RANDOM_COMMANDER_DECK: 'Random Commander decks',
};
export const deckTypeLabel = code => DECK_TYPES[code] ?? code;

/** The deck types ticked for a new quick gauntlet: Forge's preconstructed decks. */
const DEFAULT_TYPES = { gauntlet: ['PRECONSTRUCTED_DECK'], commander: ['PRECON_COMMANDER_DECK'] };

/**
 * A new gauntlet screen's choices. mode: quick (Forge picks the opponents' decks from the ticked
 * kinds), custom (a deck chosen for each opponent, opponentDecks in round order) or contest.
 */
export function newGauntletSetup(kind = 'gauntlet') {
  return { kind, mode: 'quick', deckId: null, opponents: 3, deckTypes: [...DEFAULT_TYPES[kind] ?? []], opponentDecks: [], contest: null, gamesPerMatch: null, savedDecks: {} };
}

/** The kinds of new gauntlet Forge's new-gauntlet screen offers (NewGauntletScreen): contests only for Gauntlet. */
export function modesOf(kind) {
  const modes = [{ id: 'quick', label: 'Quick gauntlet' }, { id: 'custom', label: 'Custom gauntlet' }];
  if (kind === 'gauntlet') modes.push({ id: 'contest', label: 'Gauntlet contest' });
  return modes;
}

/** The formats whose decks a gauntlet of a kind takes, for the deck gallery (deckFormats.js `accepts`). */
export const acceptsFor = kind => kind === 'commander'
  ? { offer: formatsOfKinds(['commander']), first: ['commander'], key: 'gauntlet:commander' }
  : { offer: formatsOfKinds(['constructed']), key: 'gauntlet:constructed' };

/** A custom gauntlet's opponents with opponent i moved by step (-1 earlier, 1 later), or removed (step null). */
export function moveOpponent(decks, i, step) {
  const out = [...decks];
  if (i < 0 || i >= out.length) return out;
  if (step == null) { out.splice(i, 1); return out; }
  const j = i + step;
  if (j < 0 || j >= out.length) return out;
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}

/** The saved gauntlets of one kind. */
export function savedOf(list, kind) {
  return (list?.saved ?? []).filter(g => g.kind === kind);
}

/** A round's opponent: Forge's event name, or its place when Forge gave none. */
export const eventName = (e, i) => e?.name || `Opponent ${i + 1}`;

/** "2 / 5": rounds completed of all. */
export const progressText = g => `${g.completed} / ${g.rounds}`;

/**
 * The new gauntlet for a setup (forge.gauntlets.start), or { error } saying what is missing. limits: the server's
 * gauntlets message (minOpponents, maxOpponents, deckTypes).
 */
export function newGauntlet(setup, limits = {}) {
  if (!setup.deckId) return { error: 'Choose your deck.' };
  const extra = setup.gamesPerMatch ? { gamesPerMatch: setup.gamesPerMatch } : {};
  if (setup.mode === 'contest') {
    if (!setup.contest) return { error: 'Choose a contest.' };
    return { kind: 'contest', deck: setup.deckId, contest: setup.contest, ...extra };
  }
  const min = limits.minOpponents ?? 3, max = limits.maxOpponents ?? 50;
  if (setup.mode === 'custom') {
    const decks = setup.opponentDecks ?? [];
    if (decks.length < min || decks.length > max) return { error: `Choose a deck for each opponent: ${min} to ${max} opponents.` };
    return { kind: 'custom', commander: setup.kind === 'commander', deck: setup.deckId, decks: [...decks], ...extra };
  }
  const n = Number(setup.opponents);
  if (!Number.isInteger(n) || n < min || n > max) return { error: `Choose ${min} to ${max} opponents.` };
  const offered = limits.deckTypes?.[setup.kind];
  const types = offered ? setup.deckTypes.filter(t => offered.includes(t)) : setup.deckTypes;
  if (!types.length) return { error: 'Tick at least one kind of opponent deck.' };
  return { kind: setup.kind === 'commander' ? 'commander' : 'quick', deck: setup.deckId, opponents: n, deckTypes: types, ...extra };
}

/**
 * The rename ({ name, to }, for forge.gauntlets.rename), { error }, or null when the name is unchanged. The server cleans the name and checks it as Forge does
 * (letters, digits, '-', '_' and spaces; no other saved gauntlet's name).
 */
export function renameOf(saved, to) {
  const name = (to ?? '').trim();
  if (!name) return { error: 'Give the gauntlet a name.' };
  if (name === saved.name) return null;
  return { name: saved.name, to: name };
}

/** How to go on with a saved gauntlet (forge.gauntlets.play): its name, with a deck when it has none of yours. */
export function playOf(saved, deckId = null, gamesPerMatch = null) {
  return { name: saved.name, ...(!saved.deck && deckId ? { deck: deckId } : {}), ...(gamesPerMatch ? { gamesPerMatch } : {}) };
}

/**
 * The progress list Forge shows after a match: each round's opponent, its record, and where it
 * stands: won, lost, playing (this round), next (the round after) or ahead.
 */
export function progressRows(g) {
  if (!g) return [];
  const roundWon = g.outcome === 'nextRound' || g.outcome === 'complete';
  return (g.events ?? []).map((e, i) => {
    let state = 'ahead';
    if (i < g.round) state = 'won';
    else if (i === g.round) state = g.outcome === 'failed' ? 'lost' : roundWon ? 'won' : 'playing';
    else if (i === g.round + 1 && g.outcome === 'nextRound') state = 'next';
    return { n: i + 1, name: eventName(e, i), record: e.won != null ? `${e.won}–${e.lost}` : null, state };
  });
}

/** What the end of a gauntlet game offers, by the server's outcome code: the main button first. */
export function endActions(outcome) {
  switch (outcome) {
    case 'nextGame': return ['nextGame', 'quit'];
    case 'nextRound': return ['nextRound', 'saveQuit'];
    case 'complete':
    case 'failed': return ['done'];
    default: return [];
  }
}

/** A gauntlet message's headline after a game. */
export function endHeadline(g) {
  switch (g?.outcome) {
    case 'complete': return 'Gauntlet complete';
    case 'failed': return 'Gauntlet lost';
    case 'nextRound': return `Round ${g.round + 1} won`;
    case 'nextGame': return `Round ${g.round + 1}: ${g.games.won}–${g.games.lost}`;
    default: return g ? `Round ${g.round + 1} of ${g.rounds}` : '';
  }
}

/** A button's label at the end of a gauntlet game. */
export function actionLabel(action, g) {
  switch (action) {
    case 'nextGame': return `Next game (${g.games.won + g.games.lost + 1} of up to ${g.gamesPerMatch})`;
    case 'nextRound': return `Next round (${g.round + 2}/${g.rounds})`;
    case 'quit': return 'Quit';
    case 'saveQuit': return 'Save and quit';
    case 'done': return 'OK';
    default: return action;
  }
}
