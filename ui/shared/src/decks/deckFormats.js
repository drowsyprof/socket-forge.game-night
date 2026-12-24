// The formats a deck is for: what the player says it is for (the server's DeclaredFormats, a deck's
// `formats`), apart from whether Forge finds it legal (its `valid`, those of its formats whose check
// it passes). A deck can be for several formats, and for one it doesn't pass yet. The pickers
// take the decks for the formats the player accepts there: Horde's survivors may be Commander
// decks but not Pendragon or Tiny Leaders ones.
// Protocol: docs/Socket Forge's protocol, Formats a deck is for.

/** Every format a deck can be for, as the server lists them (code, name, kind: 'constructed', 'commander' or 'hordedeck'). */
export const DECK_FORMATS = [
  { code: 'constructed', name: 'Constructed', kind: 'constructed' },
  { code: 'standard', name: 'Standard', kind: 'constructed' },
  { code: 'pioneer', name: 'Pioneer', kind: 'constructed' },
  { code: 'historic', name: 'Historic', kind: 'constructed' },
  { code: 'modern', name: 'Modern', kind: 'constructed' },
  { code: 'premodern', name: 'Premodern', kind: 'constructed' },
  { code: 'legacy', name: 'Legacy', kind: 'constructed' },
  { code: 'vintage', name: 'Vintage', kind: 'constructed' },
  { code: 'pauper', name: 'Pauper', kind: 'constructed' },
  { code: 'creaturefeature', name: 'Creature Feature', kind: 'constructed' },
  { code: 'commander', name: 'Commander', kind: 'commander' },
  { code: 'duelcommander', name: 'Duel Commander', kind: 'commander' },
  { code: 'predh', name: 'PreDH', kind: 'commander' },
  { code: 'brawl', name: 'Brawl', kind: 'commander' },
  { code: 'oathbreaker', name: 'Oathbreaker', kind: 'commander' },
  { code: 'tinyleaders', name: 'Tiny Leaders', kind: 'commander' },
  { code: 'paupercommander', name: 'Pauper Commander', kind: 'commander' },
  { code: 'pendragon', name: 'Pendragon', kind: 'commander' },
  // A Horde deck: the deck the Horde plays (horde.js), a kind of its own, with no deck rules.
  { code: 'hordedeck', name: 'Horde deck', kind: 'hordedeck' },
];

const BY_CODE = new Map(DECK_FORMATS.map(f => [f.code, f]));

/**
 * The formats in families, as the deck editor's For menu and Manage Decks list them: the main menu's
 * branches (menu.js: Play → Constructed, Commander, Challenges), in the menu's order. Every format is
 * in one family.
 */
export const FAMILIES = [
  { id: 'constructed', name: 'Constructed', codes: ['constructed', 'standard', 'pioneer', 'historic', 'modern', 'premodern', 'legacy', 'vintage', 'pauper', 'creaturefeature'] },
  { id: 'commander', name: 'Commander', codes: ['commander', 'duelcommander', 'brawl', 'oathbreaker', 'tinyleaders', 'predh', 'paupercommander', 'pendragon'] },
  { id: 'challenges', name: 'Challenges', codes: ['hordedeck'] },
];

/** The family a format is in, or null when it isn't one of ours. */
export function familyOf(code) { return FAMILIES.find(f => f.codes.includes(code)) ?? null; }

// The formats kept in a Forge deck folder of their own (the server's DeckFiles.FOLDERS).
const OWN_FOLDER = ['brawl', 'oathbreaker', 'tinyleaders', 'hordedeck'];

/**
 * The kind of deck (deckEdit.js KINDS: 'constructed', 'commander', 'brawl'...) a format's decks
 * are, or null for one that takes either (Horde's survivors).
 */
export function deckKindOf(code) {
  const f = BY_CODE.get(code);
  if (!f || f.kind === 'any') return null;
  return OWN_FOLDER.includes(code) ? code : f.kind;
}

/**
 * Whether a deck for these formats (codes) can also be for `code`: all its formats must be decks
 * of one kind, as a deck is one shape (60 cards, or 100 with a commander...). Horde goes with any.
 */
export function compatible(code, codes) {
  const k = deckKindOf(code);
  if (!k) return true;
  return codes.every(c => { const o = deckKindOf(c); return !o || o === k; });
}

/** The kind of deck for these formats: the current kind while they allow it, else the first kind they name. */
export function kindForFormats(codes, current) {
  const kinds = codes.map(deckKindOf).filter(Boolean);
  return !kinds.length || kinds.includes(current) ? current : kinds[0];
}

/** A format's name, or its code when it isn't one of ours. */
export function formatName(code) { return BY_CODE.get(code)?.name ?? code; }

/** The codes of every format a deck of these kinds ('constructed', 'commander') can be for, Horde's too, in the list's order. */
export function formatsOfKinds(kinds) {
  return DECK_FORMATS.filter(f => f.kind === 'any' || kinds.includes(f.kind)).map(f => f.code);
}

/** Adds or removes a format from a list of codes, keeping the list's order. */
export function toggled(codes, code) {
  const set = new Set(codes);
  if (set.has(code)) set.delete(code); else set.add(code);
  return DECK_FORMATS.map(f => f.code).filter(c => set.has(c));
}

/**
 * A deck's standing in a picker that takes `accept` (codes): `for`, the accepted formats it is
 * for; `ok`, those it passes. A deck the server sent no formats for (an older server's, a guest's own)
 * is for its kind and the formats it is legal in.
 */
export function standing(deck, accept) {
  const formats = deck?.formats ?? [deck?.format ?? 'constructed', ...(deck?.legal ?? [])];
  const fits = formats.filter(c => accept.includes(c));
  const valid = deck?.valid ?? [];
  return { for: fits, ok: fits.filter(c => valid.includes(c)) };
}

/** Whether a deck passes the check of at least one accepted format it is for. */
export function passes(deck, accept) { return standing(deck, accept).ok.length > 0; }

/**
 * What a picker lets the player accept (menu.js `accepts`): the formats it offers and those ticked
 * at first. A picker for one format (`filter`) offers none: it takes the decks for that format.
 * Returns null when the picker has no choice.
 */
export function acceptsOf(picker) {
  if (!picker || picker.filter || picker.allowIllegal || !picker.accepts) return null;
  const offer = picker.accepts.offer ?? [];
  const first = (picker.accepts.first ?? offer).filter(c => offer.includes(c));
  return { offer, first };
}

const KEY = 'gn-accept';
const acceptKey = picker => picker.accepts.key ?? picker.title ?? '';

/** The formats the player last accepted in a picker (by its `accepts.key`, else its title), or its first ones. */
export function savedAccept(picker, storage = globalThis.localStorage) {
  const a = acceptsOf(picker);
  if (!a) return null;
  try {
    const all = JSON.parse(storage?.getItem(KEY) ?? '{}');
    const mine = all?.[acceptKey(picker)];
    if (Array.isArray(mine)) {
      const kept = mine.filter(c => a.offer.includes(c));
      if (kept.length) return kept;
    }
  } catch { /* the first ones */ }
  return [...a.first];
}

/** Keeps the formats the player accepts in a picker, for next time. */
export function saveAccept(picker, accept, storage = globalThis.localStorage) {
  if (!acceptsOf(picker)) return;
  try {
    const all = JSON.parse(storage?.getItem(KEY) ?? '{}') ?? {};
    all[acceptKey(picker)] = accept;
    storage?.setItem(KEY, JSON.stringify(all));
  } catch { /* not kept */ }
}

/**
 * The format the deck editor builds for: its card pool, main deck size and the check the deck bar
 * shows. The first of the deck's formats that isn't a kind's own (Constructed, Commander, Horde, or
 * the folder's: Brawl for a Brawl deck), as it is the stricter; '' for the kind itself.
 */
export function primaryOf(formats = [], kind = 'constructed') {
  return formats.find(c => c !== 'constructed' && c !== 'commander' && c !== 'hordedeck' && c !== kind && BY_CODE.has(c)) ?? '';
}
