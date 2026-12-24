// Judges decks by our formats' rules (rules.mjs), from what Socket Forge says of a deck (`deckFacts`): Forge
// knows its cards and its own formats, and what our formats ask on top is ours. The extension's program
// uses this for its modes, and Game Night's UI for its deck editor and deck lists.
import { ruleFacts } from './cardFacts.mjs';
import * as rules from './rules.mjs';
import { formatsOf } from './tags.mjs';

/** The starting life of a format that differs from the one Forge plays it as. */
export const LIFE = { paupercommander: 30, pendragon: 30 };

/** A deck's facts with `named`, the formats its tags name. */
export const withNamed = deck => (deck && !deck.named ? { ...deck, named: formatsOf(deck.tags ?? []) } : deck);

/** A deck's card facts by name, with what our rules read of their printings. */
export const factsOf = deck => name => (deck?.facts?.[name] ? ruleFacts(deck.facts[name]) : null);

const entry = (format, name, kind, problem) => ({ format, name, rules: kind, legal: problem == null, ...(problem != null ? { problem: problem.trim() } : {}) });

/**
 * A `deckCheck` message, completed: our formats' checks after Forge's, each format the deck is for
 * (`targets`), and Creature Feature's count of the main deck.
 */
export function completeCheck(m, targets = []) {
  if (!m.rules) return m;
  const deck = { ...withNamed(m.rules), targets }, facts = factsOf(deck);
  const { rules: _, ...check } = m;
  check.checks = [...m.checks, ...rules.FORMATS.filter(rules.ours).map(f => entry(f.code, f.name, 'format', rules.problem(f, deck, facts)))];
  const commanders = (deck.cards?.Commander ?? []).reduce((n, c) => n + c.count, 0);
  check.targets = targets.filter(code => rules.declaredOf(code)).map(code => {
    const t = entry(code, rules.declaredOf(code).name, 'target', rules.declaredProblem(code, deck, facts));
    // Pauper Commander and Pendragon: 100 cards with the commanders, so the main deck is what they leave.
    if (rules.formatOf(code)?.ownRules) t.main = { min: 100 - commanders, max: 100 - commanders };
    return t;
  });
  const { creatures, needCreatures, type, shared, needShared } = rules.creatureFeature(rules.creatureCards(deck, facts));
  check.creatureFeature = { creatures, needCreatures, ...(type != null ? { type } : {}), shared, needShared };
  return check;
}

/** Why a deck isn't legal in a format, or null when it is. `forge` is a connection to Socket Forge. */
export async function formatProblem(forge, code, deck) {
  const facts = withNamed((await forge.request('checkDeck', { sections: deck.sections })).rules);
  if (!rules.formatOf(code)) return facts.forge[code] ?? null;
  return rules.problem(rules.formatOf(code), facts, factsOf(facts));
}
