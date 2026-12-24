// Deck validation for every format: which formats a deck is legal in, which it is for, and
// each format's problem with it. Forge's formats are Forge's to judge: Socket Forge checks a deck
// against Forge's deck rules and card pools (DeckFormat, GameFormat) and sends the answers as
// `forge`, a problem or null by format code. Our own formats' rules are here: Creature Feature on top
// of Constructed's, Pauper Commander and Pendragon in place of Commander's, and the formats a deck
// says it is for. Each card's facts come from Forge's card list (/cards.json, `f`, with cardFacts.mjs).
// The extension's program, the UI and the LLM player use this module; nothing else decides a deck's formats.
import { ruleFacts } from './cardFacts.mjs';

// ---------- Formats ----------

/**
 * The formats a deck can be legal in, beyond its kind (constructed or commander). ours: their deck
 * rules are ours, here: Creature Feature on top of Constructed's, Pauper Commander and Pendragon
 * (ownRules) in place of Commander's. Forge checks the others. How each is played (Forge's GameType,
 * its card pool, starting life) is Forge's for its own, and ours for ours (decksRoom.mjs, PLAYED_AS).
 */
export const FORMATS = [
  ['brawl', 'Brawl', 'commander'], ['oathbreaker', 'Oathbreaker', 'commander'], ['tinyleaders', 'Tiny Leaders', 'commander'],
  ['paupercommander', 'Pauper Commander', 'commander', 'own'], ['pendragon', 'Pendragon', 'commander', 'own'],
  ['duelcommander', 'Duel Commander', 'commander'], ['predh', 'PreDH', 'commander'],
  ['standard', 'Standard', 'constructed'], ['pioneer', 'Pioneer', 'constructed'], ['historic', 'Historic', 'constructed'],
  ['modern', 'Modern', 'constructed'], ['premodern', 'Premodern', 'constructed'], ['legacy', 'Legacy', 'constructed'],
  ['vintage', 'Vintage', 'constructed'], ['pauper', 'Pauper', 'constructed'],
  ['creaturefeature', 'Creature Feature', 'constructed', 'ours'],
].map(([code, name, kind, rules]) => ({ code, name, kind, ownRules: rules === 'own', ours: rules != null }));

/** The format with this code, or null. */
export const formatOf = code => FORMATS.find(f => f.code === code) ?? null;

/** Whether a format's deck rules are ours: Creature Feature, Pauper Commander, Pendragon. */
export const ours = f => f.ours;

/**
 * The codes Socket Forge checks with Forge (its `forge` answers): each kind's own deck rules
 * ("constructed", "commander") and every format above whose rules are Forge's.
 */
export const FORGE_CHECKS = ['constructed', 'commander', ...FORMATS.filter(f => !ours(f)).map(f => f.code)];

export const HORDE = 'hordedeck';

/**
 * Every format a deck can say it is for, in the order the client lists them: each format above, the
 * kinds themselves (Constructed's and Commander's own deck rules), and Horde decks, which have no
 * deck rules. A deck keeps them as Forge deck tags ("format:commander"), which the server reads and writes (tags.mjs).
 */
export const DECLARED = [
  ['constructed', 'Constructed', 'constructed'], ['standard', 'Standard', 'constructed'], ['pioneer', 'Pioneer', 'constructed'],
  ['historic', 'Historic', 'constructed'], ['modern', 'Modern', 'constructed'], ['premodern', 'Premodern', 'constructed'],
  ['legacy', 'Legacy', 'constructed'], ['vintage', 'Vintage', 'constructed'], ['pauper', 'Pauper', 'constructed'],
  ['creaturefeature', 'Creature Feature', 'constructed'],
  ['commander', 'Commander', 'commander'], ['duelcommander', 'Duel Commander', 'commander'], ['predh', 'PreDH', 'commander'],
  ['brawl', 'Brawl', 'commander'], ['oathbreaker', 'Oathbreaker', 'commander'], ['tinyleaders', 'Tiny Leaders', 'commander'],
  ['paupercommander', 'Pauper Commander', 'commander'], ['pendragon', 'Pendragon', 'commander'],
  [HORDE, 'Horde deck', HORDE],
].map(([code, name, kind]) => ({ code, name, kind }));

export const declaredOf = code => DECLARED.find(f => f.code === code) ?? null;

/** A list of codes from a message, checked code by code (lower case, each once, unknown ones refused). */
export function parseFormats(list) {
  if (list == null) return [];
  if (!Array.isArray(list)) throw new Error('formats must be a list of format codes.');
  const out = [];
  for (const x of list) {
    const code = typeof x === 'string' ? x.trim().toLowerCase() : '';
    if (!declaredOf(code)) throw new Error('Unknown format: ' + JSON.stringify(x));
    if (!out.includes(code)) out.push(code);
  }
  return out;
}

/**
 * A deck's formats when its tags name none: those of its kind it passes (in DECLARED's order), or
 * else its folder's format alone, as a deck in progress is for the format its folder holds.
 */
export function defaults(folder, kind, passes) {
  const out = DECLARED.filter(f => f.kind === kind && passes(f.code)).map(f => f.code);
  if (!out.length) out.push(declaredOf(folder) ? folder : kind);
  return out;
}

// ---------- A deck ----------

/**
 * The facts a deck's checks use. deck: { kind ('constructed', 'commander' or 'hordedeck'), folder
 * (its folder's kind, or null), named (the format codes its tags name), checked (the FORGE_CHECKS codes
 * Forge checked), forge (Forge's problem by code, for those it fails), cards: { Commander:
 * [{ name, count }], Main: [...] } }. facts: a card's facts by
 * name (cardFacts), or null when the card list hasn't it.
 */

/** A format's problem with the deck, or null when it is legal there. */
export function problem(f, deck, facts) {
  if (f.ownRules) return commonsProblem(f.code, deck, facts);
  if (f.code === 'creaturefeature') return forgeProblem(deck, 'constructed') ?? creatureFeature(creatureCards(deck, facts)).problem;
  return forgeProblem(deck, f.code);
}

function forgeProblem(deck, code) {
  if (!deck.checked?.includes(code)) return "Forge didn't check it.";
  return deck.forge?.[code] ?? null;
}

/**
 * The deck's problem in a format it can say it is for: a format above by its rules (problem); the
 * kinds by Forge's deck rules for them; a Horde deck none.
 */
export function declaredProblem(code, deck, facts) {
  const d = declaredOf(code);
  if (!d) throw new Error('Unknown format: ' + code);
  if (d.kind === HORDE) return null;
  const f = formatOf(code);
  if (f) return problem(f, deck, facts);
  return forgeProblem(deck, code === 'commander' ? 'commander' : 'constructed');
}

/**
 * The codes of the formats the deck is legal in (FORMATS' order), after "constructed" for a
 * constructed deck that meets Constructed's own deck rules: the decks Open takes.
 */
export function legalIn(deck, facts) {
  const legal = FORMATS.filter(f => f.kind === deck.kind && problem(f, deck, facts) == null).map(f => f.code);
  return deck.kind === 'constructed' && forgeProblem(deck, 'constructed') == null ? ['constructed', ...legal] : legal;
}

/**
 * Everything the deck list says of a deck's formats: legal (legalIn), formats (the ones it is for:
 * its tags', or its defaults), valid (those of its formats it passes), declared (whether its tags
 * name them), and problems (its problem in each of our formats of its kind it isn't legal in).
 */
export function verdict(deck, facts) {
  const legal = legalIn(deck, facts);
  const seen = new Map();
  const passes = code => {
    if (!seen.has(code)) {
      const f = formatOf(code);
      seen.set(code, f && f.kind === deck.kind ? legal.includes(code) : declaredProblem(code, deck, facts) == null);
    }
    return seen.get(code);
  };
  const named = (deck.named ?? []).filter(c => declaredOf(c));
  const formats = named.length ? named : defaults(deck.folder ?? deck.kind, deck.kind, passes);
  const problems = {};
  for (const f of FORMATS) if (f.ours && f.kind === deck.kind && !legal.includes(f.code)) problems[f.code] = problem(f, deck, facts);
  return { legal, formats, valid: formats.filter(passes), declared: named.length > 0, problems };
}

// ---------- Cards ----------

/**
 * A card's facts by name, from the card list's cards: `r`, what the rules here need (Forge's words
 * for them, DeckEditing.cardList), and the card's colour identity.
 */
export function cardFacts(list) {
  const by = new Map();
  for (const c of list?.cards ?? []) by.set(c.name, { identity: c.identity ?? '', ...ruleFacts(c.f) });
  return name => by.get(name) ?? null;
}

const UNKNOWN = { identity: '' };
const copies = (deck, section) => deck.cards?.[section] ?? [];

/** The main deck as Creature Feature counts it: one entry per copy, with its printed creature types. */
export function creatureCards(deck, facts) {
  const out = [];
  for (const { name, count } of copies(deck, 'Main')) {
    const f = facts(name) ?? UNKNOWN;
    for (let i = 0; i < count; i++) out.push({ creature: Array.isArray(f.creatureTypes), types: f.creatureTypes ?? [] });
  }
  return out;
}

/** A section's cards with their facts for Pauper Commander and Pendragon. */
export function commonsCards(deck, section, facts) {
  return copies(deck, section).map(({ name, count }) => ({ ...(facts(name) ?? UNKNOWN), name, count }));
}

function commonsProblem(code, deck, facts) {
  const commanders = commonsCards(deck, 'Commander', facts), main = commonsCards(deck, 'Main', facts);
  return code === 'pendragon' ? pendragon(commanders, main) : pauperCommander(commanders, main);
}

// ---------- Creature Feature (../docs/creature-feature.md, "Deck construction") ----------

/** Half, rounded up. */
export const half = n => Math.floor((n + 1) / 2);
/** Two thirds, rounded up. */
export const twoThirds = n => Math.floor((2 * n + 2) / 3);

/**
 * Creature Feature's deck rule, on top of Constructed's: at least half of the main deck is creature
 * cards, rounded up, and at least two thirds of those, rounded up, share one creature type. A
 * creature with several types counts for each; only printed types count (a changeling counts as a
 * Shapeshifter). main: one entry per card, { creature, types }. type is the type the most creatures
 * share (the first by name on a tie), or null.
 */
export function creatureFeature(main) {
  let creatures = 0;
  const byType = new Map();
  for (const c of main) {
    if (!c.creature) continue;
    creatures++;
    for (const t of c.types) byType.set(t, (byType.get(t) ?? 0) + 1);
  }
  let type = null, shared = 0;
  for (const t of [...byType.keys()].sort()) if (byType.get(t) > shared) { type = t; shared = byType.get(t); }
  const r = { cards: main.length, creatures, needCreatures: half(main.length), type, shared, needShared: twoThirds(creatures) };
  r.legal = r.creatures >= r.needCreatures && r.shared >= r.needShared;
  r.problem = r.legal ? null : creatureFeatureProblem(r);
  return r;
}

function creatureFeatureProblem(r) {
  let p = '';
  if (r.creatures < r.needCreatures) p += `needs at least ${r.needCreatures} creature cards, half of its ${r.cards} cards (has ${r.creatures}). `;
  if (r.shared < r.needShared) {
    p += `needs ${r.needShared} of its ${r.creatures} creatures to share a creature type; `;
    p += r.type == null ? 'none of them has one.' : `the most is ${r.shared} ${r.type} (${r.needShared - r.shared} short).`;
  }
  p = p.trim();
  return p[0].toUpperCase() + p.slice(1);
}

// ---------- Pauper Commander and Pendragon ----------
// Pauper Commander: PDH Home Base's rules page and Comprehensive Rules v5.3.2, October 2024.
// Pendragon: https://sites.google.com/view/pendragonmtg, the Rules Round Table's rules to June 2025.
// Forge's Commander deck rules would refuse both decks, whose commanders needn't be legendary.
//
// A card's facts: common / uncommon, printed at that rarity in paper or on Magic Online; arenaCommon,
// at common in an MTG Arena set (not Alchemy's); identity, WUBRG letters; creature (any face can be
// one), land, legendary, basic; equipment (any face), reconfigure, background, partner, partnerWith
// (the name its "Partner with" names), chooseBackground; anyNumber (a deck may have any number);
// conspiracy, ante; legalInCommander (Forge's Commander ban list). Socket Forge gives the rest (CardFacts);
// cardFacts.mjs works out the rarities from its printings, as Forge's editions say where each comes from.

/** Cards Wizards removed from every format in June 2020; not legal in either. */
export const REMOVED = new Set(['Invoke Prejudice', 'Cleanse', 'Stone-Throwing Devils', 'Pradesh Gypsies', 'Jihad', 'Imprison', 'Crusade']);
/** Pauper Commander's own banned list (PDH Home Base rules page). */
export const PDH_BANNED = new Set(['Mystic Remora', 'Rhystic Study']);
/** Faceless One: a special-rarity creature Pendragon allows as its creature commander. */
export const FACELESS_ONE = 'Faceless One';

const count = cards => cards.reduce((n, c) => n + c.count, 0);
const bannedAnywhere = c => REMOVED.has(c.name) || !!c.conspiracy || !!c.ante;
/** An Excalibur: a legendary Equipment, or a legendary artifact creature with reconfigure. */
export const excalibur = c => !!c.legendary && (!!c.equipment || !!c.reconfigure);

/** Pauper Commander's problem with a deck, or null when it's legal. */
export function pauperCommander(commanders, main) {
  const p = [];
  // Commanders: an uncommon nonland creature, two with Partner (or Partner with each other), or one
  // with "Choose a Background" and an uncommon Background (CR 906.3, 907).
  const n = count(commanders);
  if (n === 0) p.push('Needs a commander: an uncommon creature.');
  else if (n === 1) {
    const c = commanders[0];
    if (!c.creature || c.land) p.push(`${c.name} can't be the commander: it isn't a nonland creature.`);
    else if (!c.uncommon) p.push(`${c.name} can't be the commander: it was never printed at uncommon (paper or Magic Online).`);
  } else if (n === 2 && commanders.length === 2) {
    const [a, b] = commanders;
    const partners = (a.partner && b.partner) || (a.name === b.partnerWith && b.name === a.partnerWith);
    const withBackground = (a.chooseBackground && b.background) || (b.chooseBackground && a.background);
    if (!partners && !withBackground) p.push(`${a.name} and ${b.name} can't be commanders together: two commanders need Partner, or Choose a Background and a Background.`);
    for (const c of commanders) {
      const bg = c.background && !c.creature;
      if (!bg && (!c.creature || c.land)) p.push(`${c.name} can't be a commander: it isn't a nonland creature.`);
      if (!c.uncommon) p.push(`${c.name} can't be a commander: it was never printed at uncommon (paper or Magic Online).`);
    }
  } else p.push(`Has ${n} commanders; Pauper Commander allows one, or two partners.`);
  size(p, commanders, main);
  singleton(p, commanders, main);
  identity(p, commanders, main);
  const notCommon = [], banned = [];
  for (const c of main) {
    if (bannedAnywhere(c) || PDH_BANNED.has(c.name)) banned.push(c.name);
    else if (!c.basic && !c.common) notCommon.push(c.name);
  }
  for (const c of commanders) if (bannedAnywhere(c) || PDH_BANNED.has(c.name)) banned.push(c.name);
  if (notCommon.length) p.push(`Not printed at common (paper or Magic Online): ${notCommon.join(', ')}.`);
  if (banned.length) p.push(`Banned: ${banned.join(', ')}.`);
  return p.length ? p.join('\n') : null;
}

/** Pendragon's problem with a deck, or null when it's legal. */
export function pendragon(commanders, main) {
  const p = [];
  // Two commanders: a common creature and a legendary Equipment (its Excalibur); Faceless One may
  // bring a Background as a third.
  const creatures = [], excaliburs = [], backgrounds = [], others = [];
  for (const c of commanders) {
    if (excalibur(c)) excaliburs.push(c);
    else if (c.creature && !c.land) creatures.push(c);
    else if (c.background) backgrounds.push(c);
    else others.push(c);
  }
  if (count(commanders) !== commanders.length) p.push('Each commander is one card.');
  if (creatures.length !== 1) p.push(creatures.length ? `Has ${creatures.length} creature commanders; Pendragon has one.` : 'Needs a common creature as a commander.');
  if (excaliburs.length !== 1) p.push(excaliburs.length ? `Has ${excaliburs.length} Excaliburs; Pendragon has one.` : 'Needs a legendary Equipment as a commander: its Excalibur.');
  for (const c of creatures) {
    if (c.name !== FACELESS_ONE && !c.common && !c.arenaCommon) p.push(`${c.name} can't be the creature commander: it was never printed at common.`);
  }
  const faceless = creatures.some(c => c.name === FACELESS_ONE);
  if (backgrounds.length && !(faceless && backgrounds.length === 1)) p.push('A Background can be a commander only beside Faceless One.');
  // Every card but the Excalibur is a common, the Background too (the rules page, Faceless One and Backgrounds).
  for (const c of backgrounds) if (!c.common && !c.arenaCommon) p.push(`${c.name} can't be a commander: it was never printed at common.`);
  for (const c of others) p.push(`${c.name} can't be a commander: it is neither a creature nor a legendary Equipment.`);
  size(p, commanders, main);
  singleton(p, commanders, main);
  identity(p, commanders, main);
  const notCommon = [], banned = [];
  for (const c of main) {
    if (bannedAnywhere(c) || !c.legalInCommander) banned.push(c.name);
    else if (!c.basic && !c.common && !c.arenaCommon) notCommon.push(c.name);
  }
  for (const c of commanders) if (bannedAnywhere(c) || !c.legalInCommander) banned.push(c.name);
  if (notCommon.length) p.push(`Not printed at common: ${notCommon.join(', ')}.`);
  if (banned.length) p.push(`Not legal in Commander: ${banned.join(', ')}.`);
  return p.length ? p.join('\n') : null;
}

/** Whether a card can be one of the deck's other cards in the format (the deck editor's search). */
export function inPool(format, c) {
  if (bannedAnywhere(c)) return false;
  if (format === 'pendragon') return !!c.legalInCommander && (!!c.basic || !!c.common || !!c.arenaCommon);
  return !PDH_BANNED.has(c.name) && (!!c.basic || !!c.common);
}

/** Whether a card can be a commander in the format, alone or with a partner (the search's "Commanders only"). */
export function canLead(format, c) {
  if (bannedAnywhere(c)) return false;
  if (format === 'pendragon') {
    if (!c.legalInCommander) return false;
    return excalibur(c) || c.name === FACELESS_ONE || (((c.creature && !c.land) || !!c.background) && (!!c.common || !!c.arenaCommon));
  }
  if (PDH_BANNED.has(c.name) || !c.uncommon) return false;
  return (c.creature && !c.land) || !!c.background;
}

/** Exactly 100 cards with the commanders (CR 903.5a). */
function size(p, commanders, main) {
  const n = count(commanders) + count(main);
  if (n !== 100) p.push(`Has ${n} cards with its commanders; needs exactly 100.`);
}

/** One of each card by name, but basic lands and cards that allow any number. */
function singleton(p, commanders, main) {
  const by = new Map(), card = new Map();
  for (const c of commanders) { by.set(c.name, (by.get(c.name) ?? 0) + c.count); card.set(c.name, c); }
  for (const c of main) { by.set(c.name, (by.get(c.name) ?? 0) + c.count); if (!card.has(c.name)) card.set(c.name, c); }
  const extra = [];
  for (const [name, n] of by) { const c = card.get(name); if (n > 1 && !c.basic && !c.anyNumber) extra.push(`${n} ${name}`); }
  if (extra.length) p.push(`Singleton: more than one of ${extra.join(', ')}.`);
}

/** Every card within the commanders' combined colour identity. */
function identity(p, commanders, main) {
  if (!commanders.length) return;
  const id = commanders.map(c => c.identity ?? '').join('');
  const outside = main.filter(c => [...(c.identity ?? '')].some(ch => !id.includes(ch))).map(c => c.name);
  if (outside.length) p.push(`Outside the commanders' colour identity: ${outside.join(', ')}.`);
}
