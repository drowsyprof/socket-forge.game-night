// Our standards for Game Night precons (decks/README.md, "Standards"): what every
// precon keeps to, the general limits (sets, card and deck prices) with each format's exceptions,
// and what each format's precons keep to on top. scripts/check-precons.mjs fails for a rule that
// a precon breaks, and only prints advice. Socket Forge reads a precon's facts from Forge's cards
// (DeckLines), and the prices are Scryfall's.
import { ruleFacts } from './cardFacts.mjs';
import { declaredOf, declaredProblem, creatureCards, HORDE } from './rules.mjs';

/** The precons folder's subfolders and the format each holds. */
export const FOLDERS = {
  'creature-feature': 'creaturefeature', pauper: 'pauper',
  'duel-commander': 'duelcommander', brawl: 'brawl', oathbreaker: 'oathbreaker', 'tiny-leaders': 'tinyleaders', predh: 'predh',
  'pauper-commander': 'paupercommander', pendragon: 'pendragon', horde: HORDE,
};

/** Creature Feature precons are this many cards. */
export const CREATURE_FEATURE_SIZE = 60;
/**
 * Creature Feature precons have exactly this many creatures of the featured type: the two thirds of
 * 30 creatures the format needs, so the rest of the creatures support it.
 */
export const CREATURE_FEATURE_FEATURED = 20;

/** What every precon aims for that no check can judge: shown with the standards, never enforced. */
export const GUIDANCE = ['A precon shows off its format: someone who plays it should come away knowing what the format is about.'];

/** Each format's guidance on top of GUIDANCE, by format code. */
export const FORMAT_GUIDANCE = {
  creaturefeature: [
    'Demonstrate supporting a creature type: the 20 featured creatures, with supporting creatures and spells chosen for a cool thematic approach.',
    "Make the 10 supporting creatures flavor fits: creatures from the featured type's world, or bigger and stranger versions of it.",
    'Keep it low power for Creature Feature: at most 4 removal or interaction cards, thematic where possible, and no 1-mana answers unless they are on theme.',
    'Aim to win about half its games against the five mono-color precons, which set the power level, and never less than 35% in the power pass, whatever the reason.',
    "Take support cards from the featured type's own sets where they do the job."],
  pauper: ["Play a deck that shows what commons can do: a clear plan from up to three sets that go together."],
  duelcommander: ['Build for one opponent: a commander that wins a duel, with interaction to match.'],
  brawl: ["Build around the commander, from one Standard-legal set."],
  oathbreaker: ['Build around the planeswalker and its signature spell, which the deck sets up to cast again and again.'],
  tinyleaders: ['Build around a cheap commander: every card is mana value 3 or less, so the deck plays fast.'],
  predh: ["Build with the cards of Commander's early days, around a commander printed before the first Commander decks."],
  paupercommander: ['Build around the uncommon commander, with commons that support it.'],
  pendragon: ['Build around the commander and its Excalibur, with commons from sets that go together.'],
  [HORDE]: [
    'A Horde plays itself: choose cards that do something when cast with no one deciding for them.',
    'A published Horde keeps its list as published, and its comment names its source page and any difference from it.'],
};

/** The guidance for a format's precons: GUIDANCE, then the format's own. */
export const guidance = format => [...GUIDANCE, ...(format ? FORMAT_GUIDANCE[format] ?? [] : [])];

/** A limit: its value (null for none), and whether going over it is advice rather than a rule. */
const limit = (value, advice = false) => ({ value, advice });
const NONE = limit(null);
const over = (l, x) => l.value != null && x > l.value + 1e-9;

/** Every precon's limits, unless its format has an exception: sets (the main deck's, basic lands aside), one card's price, the deck's price, in US dollars. */
export const GENERAL = { sets: limit(1), cardPrice: limit(100), deckPrice: limit(350) };

/** Each format's exceptions to GENERAL: a limit given replaces the general one. aiAdvice: cards Forge's AI doesn't play are advice. */
export const EXCEPTIONS = {
  pauper: { sets: limit(3), why: "A Pauper deck of one set's commons is thin, so Pauper precons draw from up to three related sets, a block where they can." },
  paupercommander: { sets: limit(3), why: "Pauper Commander's 99 commons are more than one set's best, so its precons draw from up to three related sets, a block where they can." },
  tinyleaders: { sets: limit(3), why: "Tiny Leaders allows only cards of mana value 3 or less, too few in one set, so its precons draw from up to three related sets, a block where they can." },
  creaturefeature: { sets: NONE, why: "A creature type's cards are spread over many sets, so Creature Feature precons have no set limit." },
  pendragon: { sets: limit(3), why: "Pendragon's 98 commons are more than one set's best, so its precons draw from up to three related sets, a block where they can, as the other Pauper formats do." },
  [HORDE]: { sets: NONE, cardPrice: limit(100, true), deckPrice: limit(350, true), aiAdvice: true,
    why: 'A Horde deck is a hundred to three hundred cards from many sets, often a published list: no set limit, and its prices are advice. '
      + "The Horde's rules cast its cards, and Forge's AI only makes the choices they leave, so a card the AI doesn't play is advice too." },
};

/** The limits a format's precons keep to: GENERAL, with the format's exceptions. */
export function standards(format) {
  const x = format ? EXCEPTIONS[format] : null;
  return { sets: x?.sets ?? GENERAL.sets, cardPrice: x?.cardPrice ?? GENERAL.cardPrice, deckPrice: x?.deckPrice ?? GENERAL.deckPrice };
}

/** The comment line that names a Creature Feature precon's featured type. */
export const FEATURED = 'Featured type: ';

/** The featured type a comment names, or null. */
export function featured(comment) {
  for (const line of (comment ?? '').split(/\r\n|\r|\n/)) {
    const m = /^\s*Featured type:\s*(.+?)\s*$/i.exec(line);
    if (m) return m[1];
  }
  return null;
}

/** The folder for a format's precons, or null when we keep no precons for it. */
export const folderFor = format => Object.keys(FOLDERS).find(k => FOLDERS[k] === format) ?? null;

const formatName = code => declaredOf(code)?.name ?? code;

/** The deck's worth in US dollars: every card with a known price, each copy counted. */
export const value = f => f.cards.reduce((v, c) => v + (c.price != null ? c.price * c.count : 0), 0);

export function dollars(v) {
  return '$' + v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** Whether any finding is a rule rather than advice. */
export const breaks = findings => findings.some(f => !f.advice);

/**
 * Set data the precon checks may be given (scripts/precon-sets.json, read by precons:check, not the app):
 * commanderOf, a Commander product's code to the set it was released with, which count as one set;
 * universesBeyond, crossover sets, and mixed, sets that mix crossovers in: a card printed only in them
 * is a crossover; allowed, the crossovers our standards allow. Without it, each code is a set of its own and no printing is refused.
 */
const NO_SETS = { commanderOf: {}, universesBeyond: [], mixed: [], allowed: [] };

/**
 * The precon's findings. f: Socket Forge's preconFacts: file (its file name without ".dck", absent for
 * a deck not saved yet), folder (the precons subfolder it is in), name, comment, cards (each line:
 * name, count, section, set, basicLand, aiPlays, price), pricesProblem, and deck (its facts for its
 * format's check, deckRules). Each finding: { rule, advice, text }; rule is one of format, folder,
 * name, legal, ai, universesBeyond, printing, size, featured, keyCard, sets, cardPrice, deckPrice, prices. problem: the deck's problem in
 * a format (deckRules.declaredProblem unless given). sets: the set data above. f.unnamed: the cards
 * whose printing the deck file doesn't name (unnamedPrintings), when the caller read the file. f.keyCards:
 * the deck's key cards, from Socket Forge's lines (its KeyCards= line).
 */
export function check(f, { problem = declaredProblem, sets = NO_SETS } = {}) {
  const out = [];
  // Each card's facts, with what our rules read of its printings (cardFacts.mjs).
  const facts = name => (f.deck?.facts?.[name] ? ruleFacts(f.deck.facts[name]) : null);
  const named = f.deck?.named ?? [];
  let format = named.length === 1 ? named[0] : null;
  // Every precon: one of our precon formats, in its folder, named as its file, legal, and played by the AI.
  if (!format || !folderFor(format)) {
    out.push({ rule: 'format', advice: false, text: `A precon is for exactly one of the formats we keep precons for (${Object.values(FOLDERS).map(formatName).join(', ')})`
      + (named.length ? `; this one names ${named.map(formatName).join(', ')}.` : '; this one names none.') });
    format = null;
  }
  if (format && f.folder != null && folderFor(format) !== f.folder) {
    out.push({ rule: 'folder', advice: false, text: `${formatName(format)} precons go in precons/${folderFor(format)}/, not precons/${f.folder}/.` });
  }
  if (f.file != null && f.file !== f.name?.trim()) {
    out.push({ rule: 'name', advice: false, text: `The deck's name (${f.name}) should be its file's name (${f.file}).` });
  }
  if (format) {
    const p = problem(format, f.deck, facts);
    if (p != null) out.push({ rule: 'legal', advice: false, text: `Not legal in ${formatName(format)}: ${p}` });
  }
  const unplayed = [...new Set(f.cards.filter(c => !c.aiPlays).map(c => c.name))].sort();
  if (unplayed.length) {
    if (format && EXCEPTIONS[format]?.aiAdvice) {
      out.push({ rule: 'ai', advice: true, text: `Forge's AI doesn't play ${unplayed.join(', ')}. ${formatName(format)} precons may keep them: the format's rules play the deck, and the AI only makes the choices they leave.` });
    } else {
      out.push({ rule: 'ai', advice: false, text: `Forge's AI doesn't play ${unplayed.join(', ')}. A random seat can get a precon, so every card in one must be a card the AI plays.` });
    }
  }
  crossovers(f, sets, out);
  if (f.unnamed?.length) out.push({ rule: 'printing', advice: false, text: `Precons name every card's printing ("1 Card Name|SET"); this one doesn't for ${[...f.unnamed].sort().join(', ')}.` });
  limits(f, standards(format), format, out, sets);
  if (format === 'creaturefeature') creatureFeature(f, facts, out);
  return out;
}

const count = (n, noun) => { const k = Math.round(n); return `${k === 1 ? 'one' : k} ${noun}${k === 1 ? '' : 's'}`; };

/** The general limits, with the format's exceptions: sets, each card's price, the deck's price. */
function limits(f, st, format, out, data = NO_SETS) {
  const whose = !format || !EXCEPTIONS[format] ? 'Precons' : `${formatName(format)} precons`;
  // A Commander product counts as the set it was released with.
  const sets = [...new Set(f.cards.filter(c => c.section === 'Main' && !c.basicLand && c.set != null).map(c => data.commanderOf?.[c.set] ?? c.set))].sort();
  if (over(st.sets, sets.length)) {
    out.push({ rule: 'sets', advice: st.sets.advice, text: `${whose} draw their cards, basic lands aside, from ${count(st.sets.value, 'set')}; this one uses ${sets.length}: ${sets.join(', ')}.` });
  }
  if (f.pricesProblem != null) {
    out.push({ rule: 'prices', advice: true, text: `Couldn't check prices: ${f.pricesProblem}` });
    return;
  }
  const dear = new Map(), unknown = new Set();
  for (const c of f.cards) {
    // A basic land with no price is worth next to nothing; only other cards are named.
    if (c.price == null) { if (!c.basicLand) unknown.add(c.name); }
    else if (over(st.cardPrice, c.price)) dear.set(c.name, Math.max(dear.get(c.name) ?? 0, c.price));
  }
  if (dear.size) {
    const named = [...dear.keys()].sort().map(n => `${n} (${dollars(dear.get(n))})`);
    out.push({ rule: 'cardPrice', advice: st.cardPrice.advice, text: `${whose} have no card worth more than ${dollars(st.cardPrice.value)}; this one has ${named.join(', ')}.` });
  }
  const v = value(f);
  if (over(st.deckPrice, v)) {
    out.push({ rule: 'deckPrice', advice: st.deckPrice.advice, text: `${whose} are worth at most ${dollars(st.deckPrice.value)}; this one is worth ${dollars(v)}.` });
  }
  if (unknown.size) out.push({ rule: 'prices', advice: true, text: `Scryfall has no price for ${[...unknown].sort().join(', ')}; they count as nothing.` });
}

/**
 * Universes Beyond cards (bar the allowed crossovers): a card every printing of which is in a crossover
 * set, or in a set that mixes them in. A card of Magic's own reprinted in such a set is fine, whichever
 * printing Forge picks for a line that names none. A card whose printings the facts don't give isn't judged.
 */
function crossovers(f, data, out) {
  const refused = new Set([...(data.universesBeyond ?? []), ...(data.mixed ?? [])].filter(c => !(data.allowed ?? []).includes(c)));
  if (!refused.size) return;
  const named = [...new Set(f.cards.map(c => c.name))].filter(name => {
    const printings = f.deck?.facts?.[name]?.printings;
    return Array.isArray(printings) && printings.length > 0 && printings.every(([set]) => refused.has(set));
  }).sort();
  if (named.length) {
    out.push({ rule: 'universesBeyond', advice: false, text: `Precons have no Universes Beyond cards but Dungeons & Dragons and The Lord of the Rings; this one has ${named.join(', ')}.` });
  }
  // A card of Magic's own, named in a printing from such a set: name another printing.
  const printed = [...new Set(f.cards.filter(c => c.set != null && refused.has(c.set) && !named.includes(c.name)).map(c => `${c.name} (${c.set})`))].sort();
  if (printed.length) {
    out.push({ rule: 'printing', advice: false, text: `Precons name no printings from Universes Beyond sets or Secret Lair; this one names ${printed.join(', ')}. Name another printing.` });
  }
}

/**
 * The card lines of a deck file that name no printing (`1 Card Name` rather than `1 Card Name|SET`):
 * a precon names every card's printing, so its sets and prices are the ones checked. `printed(name)`
 * says whether a card has printings at all; our own cards (Horde tokens) have none and are left out.
 */
export function unnamedPrintings(text, printed = () => true) {
  const out = [];
  for (const line of (text ?? '').split(/\r\n|\r|\n/)) {
    const m = /^\s*\d+\s+(.+?)\s*$/.exec(line);
    if (!m || m[1].includes('|')) continue;
    if (printed(m[1])) out.push(m[1]);
  }
  return [...new Set(out)];
}

/**
 * Creature Feature: 60 cards, a featured type that is the type the deck's creatures share, and, when the
 * server's lines give them (f.keyCards, Forge's KeyCards=), a key card of that type, so its tile shows
 * what the deck features.
 */
function creatureFeature(f, facts, out) {
  let main = 0, other = 0;
  for (const c of f.cards) if (c.section === 'Main') main += c.count; else other += c.count;
  if (main !== CREATURE_FEATURE_SIZE) out.push({ rule: 'size', advice: false, text: `Creature Feature precons are ${CREATURE_FEATURE_SIZE} cards; this one is ${main}.` });
  if (other > 0) out.push({ rule: 'size', advice: false, text: `Creature Feature precons have no commander or sideboard; this one has ${other} cards there.` });
  const type = featured(f.comment);
  if (type == null) {
    out.push({ rule: 'featured', advice: false, text: `Name the featured creature type (the comment line "${FEATURED}<type>").` });
    return;
  }
  const n = shared(creatureCards(f.deck, facts), type);
  if (n !== CREATURE_FEATURE_FEATURED) {
    out.push({ rule: 'featured', advice: false, text: `Creature Feature precons have exactly ${CREATURE_FEATURE_FEATURED} creatures of their featured type (${type}); this one has ${n}.` });
  }
  if (f.keyCards === undefined) return;
  const key = f.keyCards[0];
  const played = key == null ? null : f.cards.find(c => c.section === 'Main' && c.name.toLowerCase() === key.toLowerCase());
  const kf = played ? facts(played.name) : null;
  if (!kf || shared([{ creature: Array.isArray(kf.creatureTypes), types: kf.creatureTypes ?? [] }], type) !== 1) {
    out.push({ rule: 'keyCard', advice: false, text: key == null
      ? `Name the deck's key card, a ${type} it plays, so its tile shows what it features (the line "KeyCards=<card>").`
      : `A Creature Feature precon's key card is a ${type} it plays; ${key} isn't.` });
  }
}

/** How many of the creature cards print this type (a changeling doesn't count); the type matched without regard to case. */
export function shared(main, type) {
  const t = type.toLowerCase();
  return main.filter(c => c.creature && c.types.some(x => x.toLowerCase() === t)).length;
}
