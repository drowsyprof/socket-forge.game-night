// The deck editor's deck: its name, kind and cards by section, and the changes the editor makes to
// it. Whether a deck is legal is for Forge and our formats' rules to say (`deckCheck`); nothing here
// checks it. What Game Night keeps in a deck is in its tags: @game-night/formats/tags has our formats,
// credits and token art, and @game-night/horde/rules a Horde deck's own rules and tokens (hordeTokens.js).
import { forServer, formatsOf, creditsOf, tokenArtOf as tokenTags } from '@game-night/formats/tags';
import { deckRules, tokensOf, withDeckRules, withTokens } from '@game-night/horde/rules';
import { formatsOfKinds, primaryOf } from './deckFormats.js';
import { defaultDeckRules } from '../modes/horde.js';

/** The kinds of deck, as the server names them, with Forge's folder for each. */
export const KINDS = [
  { id: 'constructed', name: 'Constructed', commander: false },
  { id: 'commander', name: 'Commander', commander: true },
  { id: 'brawl', name: 'Brawl', commander: true },
  { id: 'oathbreaker', name: 'Oathbreaker', commander: true },
  { id: 'tinyleaders', name: 'Tiny Leaders', commander: true },
  // A Horde deck: the deck the Horde plays, with its own rules (horde.js) and no deck rules.
  { id: 'hordedeck', name: 'Horde deck', commander: false },
];

/**
 * The formats whose card pool and size the editor can build to (the server's DeckFormats codes), by
 * kind, first the kind itself (''). Pauper Commander and Pendragon are Commander decks with rules
 * of their own. The deck's formats (deckFormats.js) choose which: primaryOf.
 */
export const TARGETS = {
  constructed: [['', 'Constructed'], ['standard', 'Standard'], ['pioneer', 'Pioneer'], ['historic', 'Historic'], ['modern', 'Modern'],
    ['premodern', 'Premodern'], ['legacy', 'Legacy'], ['vintage', 'Vintage'], ['pauper', 'Pauper'], ['creaturefeature', 'Creature Feature']],
  commander: [['', 'Commander'], ['duelcommander', 'Duel Commander'], ['predh', 'PreDH'], ['paupercommander', 'Pauper Commander'], ['pendragon', 'Pendragon']],
};

/** The formats a kind of deck can be built for, or [] when it is only its kind (Brawl, Oathbreaker...). */
export function targetsFor(kind) { return TARGETS[kind] ?? []; }

/**
 * The format the editor builds the deck for (its search's card pool, main deck size and the deck
 * bar's check): the first of its formats its kind can be built to (deckFormats.primaryOf), else '' (the kind itself).
 */
export function targetOf(deck) {
  const p = primaryOf((deck?.formats ?? []).filter(c => targetsFor(deck?.kind).some(([code]) => code === c)), deck?.kind);
  return p;
}

/** The formats the editor offers a kind of deck: its family's (deckFormats.js); a Horde deck is only for Horde. */
export function formatsFor(kind) { return kind === 'hordedeck' ? ['hordedeck'] : formatsOfKinds([kindOf(kind).commander ? 'commander' : 'constructed']); }

/** The deck's formats after its kind changes: those the new kind can be for. */
export function formatsAfterKind(deck) {
  const offer = formatsFor(deck.kind);
  return (deck.formats ?? []).filter(c => offer.includes(c));
}

/** Sets the deck's formats (codes): the player has chosen them, so saving writes them. */
export function setFormats(deck, codes) {
  deck.formats = [...codes];
  deck.formatsSet = true;
}

/**
 * The search's card pool for a target: the name of Forge's format (Duel Commander's and PreDH's
 * with Commander's commanders), or one of ours the server's
 * search knows (Pauper Commander, Pendragon); '' for none (Creature Feature's is Constructed's).
 */
export function targetPool(format) {
  const sanctioned = { standard: 'Standard', pioneer: 'Pioneer', historic: 'Historic', modern: 'Modern', premodern: 'Premodern', legacy: 'Legacy',
    vintage: 'Vintage', pauper: 'Pauper', duelcommander: 'Duel Commander', predh: 'PreDH' };
  if (sanctioned[format]) return sanctioned[format];
  return format === 'paupercommander' || format === 'pendragon' ? format : '';
}

export const SECTIONS = ['Commander', 'Main', 'Sideboard'];

/** Card groups in the order the deck list shows them (the server's `group`). */
export const GROUPS = [
  ['creature', 'Creatures'], ['planeswalker', 'Planeswalkers'], ['battle', 'Battles'], ['instant', 'Instants'],
  ['sorcery', 'Sorceries'], ['artifact', 'Artifacts'], ['enchantment', 'Enchantments'], ['land', 'Lands'], ['other', 'Other'],
];

export function kindOf(id) { return KINDS.find(k => k.id === id) ?? KINDS[0]; }

/** The sections a kind of deck shows: Commander only when it has commanders. */
export function sectionsOf(kind) { return kindOf(kind).commander ? SECTIONS : SECTIONS.filter(s => s !== 'Commander'); }

/** A new, empty deck. */
export function newDeck(kind = 'constructed') {
  const k = kindOf(kind).id;
  return { id: null, from: null, name: '', kind: k, formats: [], formatsSet: false, sections: { Commander: [], Main: [], Sideboard: [] }, tokenArt: {}, horde: k === 'hordedeck' ? defaultDeckRules() : null, hordeTokens: {},
    authors: [], sources: [], tags: [] };
}

/**
 * The editor's deck from the server's `deck` reply. One of the player's own decks (editable) is
 * edited in place unless `copy`; any other is a copy, saved as a new deck that keeps the
 * original's other contents (`from`).
 */
export function fromHost(m, { copy = false } = {}) {
  const tags = m.tags ?? [], named = formatsOf(tags), { authors, sources } = creditsOf(tags);
  const kind = named.includes('hordedeck') ? 'hordedeck' : m.kind;
  const sections = {};
  for (const s of SECTIONS) sections[s] = (m.sections?.[s] ?? []).map(c => ({ ...c }));
  // A deck from an Adventure save (the server's `campaign`): edited in its save, from the character's cards.
  // Its kind is Adventure's deck rules (`adventure`), or a commander deck's.
  if (m.campaign && !copy) return { id: m.id, from: null, name: m.name, kind: m.kind === 'commander' ? 'commander' : 'adventure', sections, campaign: { ...m.campaign } };
  const own = m.editable && !copy;
  return {
    id: own ? m.id : null,
    from: own ? null : m.id,
    name: own || !m.editable ? m.name : `${m.name} copy`,
    kind: kindOf(kind).id,
    // The formats the deck is for: those its tags name, else those Forge finds it legal in.
    formats: named.length ? named : (m.formats ?? []).filter(c => formatsFor(kindOf(kind).id).includes(c)),
    formatsSet: named.length > 0,
    sections,
    tokenArt: Object.fromEntries(Object.entries(tokenTags(tags)).map(([script, p]) => [script, { set: p.split('|')[0], number: p.split('|')[1] }])),
    horde: kind === 'hordedeck' ? hordeRules(tags) : null,
    hordeTokens: kind === 'hordedeck' ? hordeTokens(tags) : {},
    // Who made it and where it comes from (free text), kept with a copy too.
    authors, sources,
    // Every tag as it was, so that saving keeps those that aren't ours.
    tags: [...tags],
    // The card its tile shows (Forge's KeyCards=): the first the deck plays; none, the server picks one.
    keyCards: [...(m.keyCards ?? [])],
  };
}

/** The deck's chosen key card, when the deck still plays it, or null (the server picks one: the commander, else its costliest creature). */
export function keyCardOf(deck) {
  const k = deck.keyCards?.[0];
  if (!k) return null;
  const plays = ['Commander', 'Main'].some(s => (deck.sections[s] ?? []).some(c => c.name.toLowerCase() === k.toLowerCase()));
  return plays ? k : null;
}

/** Chooses the deck's key card (a card it plays), or with null leaves it to the server. */
export function setKeyCard(deck, name) {
  deck.keyCards = name ? [name] : [];
}

/** The cards the key card can be: the commanders' and main deck's, each name once, creatures first. */
export function keyCardChoices(deck) {
  const seen = new Set(), out = [];
  for (const s of ['Commander', 'Main']) {
    for (const c of deck.sections[s] ?? []) {
      if (seen.has(c.name) || isBasic(c)) continue;
      seen.add(c.name);
      out.push({ name: c.name, creature: /\bCreature\b/.test(c.type ?? '') });
    }
  }
  return out.sort((a, b) => (b.creature - a.creature) || a.name.localeCompare(b.name));
}

/** saveDeck's keyCards: the chosen key card, if the deck plays it; an empty list clears the file's. */
export function keyCardsMessage(deck) {
  const k = keyCardOf(deck);
  return { keyCards: k ? [k] : [] };
}

/** A Horde deck's rules from its tags, or the defaults where they can't be read. */
function hordeRules(tags) {
  try { return deckRules(tags); } catch { return defaultDeckRules(); }
}

/** How many of each token a Horde deck has, from its tags, or none where they can't be read. */
function hordeTokens(tags) {
  try { return tokensOf(tags); } catch { return {}; }
}

/** Chooses a printing of a token for the deck (one of the server's `tokenPrintings`), or Forge's default with null. */
export function chooseTokenArt(deck, script, printing) {
  deck.tokenArt = { ...(deck.tokenArt ?? {}) };
  if (printing) deck.tokenArt[script] = { set: printing.set, number: printing.number, img: printing.img };
  else delete deck.tokenArt[script];
}

/**
 * The tokens the deck makes, as the editor lists them: the server's list (from its latest deck check),
 * each with the deck's chosen printing and its picture, else Forge's default.
 */
export function tokenRows(tokens, deck) {
  return (tokens ?? []).map(t => {
    const chosen = deck?.tokenArt?.[t.script];
    return { script: t.script, name: t.name, set: chosen?.set ?? null, number: chosen?.number ?? null, img: chosen ? chosen.img ?? null : t.img ?? null };
  });
}

/** The saveDeck message's tokenArt: { script: "SET|number" } for each chosen printing. */
export function tokenArtMessage(deck) {
  const out = {};
  for (const [script, p] of Object.entries(deck?.tokenArt ?? {}).sort(([a], [b]) => a.localeCompare(b))) out[script] = `${p.set}|${p.number}`;
  return out;
}

/** A basic land: free in a campaign deck, as in Adventure's deck editor. */
export function isBasic(card) {
  return card?.free === true || /\bBasic\b/.test(card?.type ?? '') && /\bLand\b/.test(card?.type ?? '');
}

/**
 * Whether the deck may take n more copies of a card. A campaign deck holds each card at most as
 * many times as the character owns it, across its sections; basic lands freely. Any other deck, always.
 */
export function canTake(deck, card, n = 1) {
  const c = deck?.campaign;
  if (!c || isBasic(card)) return true;
  return copies(deck, card.name) + n <= (c.owned?.[card.name] ?? 0);
}

/** How many of a card the character owns, for a campaign deck; null for any other deck. */
export function owned(deck, name) {
  return deck?.campaign ? (deck.campaign.owned?.[name] ?? 0) : null;
}

/**
 * A printing's key: name, set and Forge's art index. One row of a section is one printing, so a
 * deck can hold a card in two printings.
 */
export function keyOf(card) {
  return `${card.name}|${card.set ?? ''}|${card.art ?? 0}`;
}

/** One copy's price in US dollars, from the server's deckCheck `prices` (Scryfall's), or null when unknown. */
export function priceOf(check, card) {
  const p = check?.prices?.[keyOf(card)];
  return typeof p === 'number' ? p : null;
}

/** US dollars as the editor shows them: $1,234.50, whole dollars without cents. */
export function dollars(n) {
  return '$' + n.toLocaleString('en-US', Number.isInteger(n) ? { maximumFractionDigits: 0 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** Adds n copies of a printing (a search result or deck card) to a section. */
export function add(deck, section, card, n = 1) {
  const list = deck.sections[section];
  const key = keyOf(card);
  const row = list.find(c => keyOf(c) === key);
  if (row) row.count += n;
  else {
    const { count: _drop, ...facts } = card;
    list.push({ ...facts, count: n });
  }
}

/** Takes n copies of a printing (by keyOf) out of a section; returns the card taken, or null when it had none. */
export function remove(deck, section, key, n = 1) {
  const list = deck.sections[section];
  const i = list.findIndex(c => keyOf(c) === key);
  if (i < 0) return null;
  const row = list[i];
  const taken = Math.min(n, row.count);
  row.count -= taken;
  if (row.count <= 0) list.splice(i, 1);
  return { ...row, count: taken };
}

/** Moves n copies of a printing (by keyOf) from one section to another. */
export function move(deck, from, to, key, n = 1) {
  const taken = remove(deck, from, key, n);
  if (taken) add(deck, to, taken, taken.count);
}

/** Changes every copy of a printing in a section to another printing of the card (the server's `printings`). */
export function setPrinting(deck, section, key, printing) {
  const row = deck.sections[section].find(c => keyOf(c) === key);
  if (!row || printing.name !== row.name || keyOf(printing) === key) return;
  const taken = remove(deck, section, key, row.count);
  add(deck, section, printing, taken.count);
}

/** Cards in a section, counting copies. */
export function count(deck, section) {
  return deck.sections[section].reduce((n, c) => n + c.count, 0);
}

/** Copies of a card across the deck's sections, in any printing. */
export function copies(deck, name) {
  return SECTIONS.reduce((n, s) => n + deck.sections[s].filter(c => c.name === name).reduce((m, c) => m + c.count, 0), 0);
}

/** A section's cards by group (GROUPS order), each sorted by mana value then name: [{ group, label, cards, count }]. */
export function grouped(cards) {
  const out = [];
  for (const [group, label] of GROUPS) {
    const list = cards.filter(c => (GROUPS.some(g => g[0] === c.group) ? c.group : 'other') === group)
      .sort((a, b) => (a.mv ?? 0) - (b.mv ?? 0) || a.name.localeCompare(b.name) || keyOf(a).localeCompare(keyOf(b)));
    if (list.length) out.push({ group, label, cards: list, count: list.reduce((n, c) => n + c.count, 0) });
  }
  return out;
}

/** The deck view's mana value columns, as Arena lays a deck out: [id, label, lowest, highest]. */
export const MV_COLUMNS = [['mv1', '0–1', 0, 1], ['mv2', '2', 2, 2], ['mv3', '3', 3, 3], ['mv4', '4', 4, 4], ['mv5', '5', 5, 5], ['mv6', '6+', 6, Infinity]];

const byMvThenName = (a, b) => (a.mv ?? 0) - (b.mv ?? 0) || a.name.localeCompare(b.name) || keyOf(a).localeCompare(keyOf(b));

/**
 * A section's cards in columns: one per mana value (MV_COLUMNS) for the cards that aren't lands,
 * then the lands. Only columns with cards: [{ id, label, cards, count }].
 */
export function columns(cards) {
  const out = [];
  const spells = cards.filter(c => c.group !== 'land');
  for (const [id, label, lo, hi] of MV_COLUMNS) {
    const list = spells.filter(c => (c.mv ?? 0) >= lo && (c.mv ?? 0) <= hi).sort(byMvThenName);
    if (list.length) out.push({ id, label, cards: list, count: list.reduce((n, c) => n + c.count, 0) });
  }
  const lands = cards.filter(c => c.group === 'land').sort((a, b) => a.name.localeCompare(b.name) || keyOf(a).localeCompare(keyOf(b)));
  if (lands.length) out.push({ id: 'land', label: 'Lands', cards: lands, count: lands.reduce((n, c) => n + c.count, 0) });
  return out;
}

/** The mana curve of a section's cards that aren't lands: copies at mana value 0, 1... 6, then 7 or more. */
export function curve(cards) {
  const out = new Array(8).fill(0);
  for (const c of cards) if (c.group !== 'land') out[Math.min(7, Math.max(0, c.mv ?? 0))] += c.count;
  return out;
}

/** The main deck's size under the deck's own rules, from the server's deckCheck: { min, max? }, or null before a check. */
export function mainSize(kind, checks = [], target = null) {
  return target?.main ?? checks.find(c => c.rules === 'deck' && c.format === kind)?.main ?? null;
}

/** The deckCheck's check for the format the editor builds to (targetOf), or null. */
export function primaryCheck(deck, check) {
  const t = targetOf(deck);
  return t ? check?.targets?.find(c => c.format === t) ?? null : null;
}

/** The deck's main count against its size, as Arena's header shows it: "57/60", "99/99", "61/60+". */
export function sizeLabel(n, size) {
  if (!size) return String(n);
  if (size.max == null) return n > size.min ? `${n}/${size.min}+` : `${n}/${size.min}`;
  return `${n}/${size.max}`;
}

/** The deck's cards as the server takes them: the sections its kind shows, each card { name, set, count }. */
export function sectionsMessage(deck) {
  const out = {};
  for (const s of sectionsOf(deck.kind)) {
    out[s] = deck.sections[s].map(c => ({ name: c.name, ...(c.set ? { set: c.set } : {}), ...(c.set && c.art ? { art: c.art } : {}), count: c.count }));
  }
  return out;
}

/** What `saveDeck` takes. `replace` saves over another deck with the same name. */
export function saveMessage(deck, { replace = false } = {}) {
  return {
    name: deck.name.trim(), sections: sectionsMessage(deck), ...tagsMessage(deck), ...keyCardsMessage(deck),
    kind: deck.kind === 'hordedeck' ? 'constructed' : deck.kind,
    ...(deck.id ? { id: deck.id } : {}), ...(deck.from ? { from: deck.from } : {}), ...(replace ? { replace: true } : {}),
  };
}

/** What `saveCampaignDeck` takes: a deck in its slot of an Adventure save. */
export const saveCampaignMessage = deck => ({ id: deck.id, name: deck.name.trim(), version: deck.campaign.version, sections: sectionsMessage(deck) });

/** The deck's tags: those it has, with what the player chose in place of ours. */
function tagsMessage(deck) {
  const { tags } = forServer({ ...formatsMessage(deck), ...creditsMessage(deck), tokenArt: tokenArtMessage(deck) }, deck.tags ?? []);
  return { tags: deck.kind === 'hordedeck' ? withTokens(withDeckRules(tags, deck.horde ?? defaultDeckRules()), deck.hordeTokens) : tags };
}

/** What saving would write, to tell whether the deck has changes since it was opened or saved. */
export function snapshot(deck) {
  return JSON.stringify({ name: deck.name.trim(), kind: deck.kind, ...formatsMessage(deck), sections: sectionsMessage(deck), tokenArt: tokenArtMessage(deck), ...hordeMessage(deck), ...creditsMessage(deck), ...keyCardsMessage(deck) });
}

/** The deck's authors and sources: the editor's lines, blanks dropped; an empty list clears them. */
export function creditsMessage(deck) {
  const clean = l => (l ?? []).map(s => String(s ?? '').replace(/\s+/g, ' ').trim()).filter(Boolean);
  return { authors: clean(deck.authors), sources: clean(deck.sources) };
}

/** A Horde deck's rules, the defaults until the player sets them, and its tokens; nothing for another kind. */
function hordeMessage(deck) {
  return deck.kind === 'hordedeck' ? { horde: JSON.parse(JSON.stringify(deck.horde ?? defaultDeckRules())), hordeTokens: withTokens([], deck.hordeTokens) } : {};
}

/** The deck's formats, once the player has chosen them; a Horde deck always says so. Left out, its tags stay as they are. */
function formatsMessage(deck) {
  if (deck.kind === 'hordedeck') return { formats: ['hordedeck'] };
  return deck.formatsSet ? { formats: [...(deck.formats ?? [])] } : {};
}

/** After a save: the deck is now the player's own, at the id the server gave it. */
export function saved(deck, id) {
  deck.id = id;
  deck.from = null;
}

/**
 * The checks to show for the deck, from the server's deckCheck: its kind's deck rules first, then for
 * Constructed decks our own formats (rules 'format', Creature Feature) and the card pools.
 */
export function checksFor(kind, checks = []) {
  const rules = checks.filter(c => c.rules === 'deck' && c.format === kind);
  const ours = kind === 'constructed' ? checks.filter(c => c.rules === 'format') : [];
  const pools = kind === 'constructed' ? checks.filter(c => c.rules === 'cards') : [];
  return [...rules, ...ours, ...pools];
}

/**
 * The deck bar's Creature Feature count, from the server's deckCheck `creatureFeature`: creature
 * cards against the half needed, and the best shared type against the two thirds needed.
 */
export function creatureLine(cf) {
  if (!cf) return null;
  const type = cf.type ?? 'no shared type';
  return { creatures: `${cf.creatures}/${cf.needCreatures} creatures`, shared: `${cf.shared}/${cf.needShared} ${type}`,
    ok: cf.creatures > 0 && cf.creatures >= cf.needCreatures && cf.shared >= cf.needShared };
}

/**
 * The search (cardSearch.js readSearch) for the editor's search fields. In query mode (f.mode 'query') the query
 * stands in for the name, type, colour, mana value, rarity and card-type fields; the format, the
 * commander filters and a campaign's collection still apply.
 */
export function searchMessage(f, { identity = null, offset = 0 } = {}) {
  const m = { t: 'searchCards' };
  if (f.mode === 'query') {
    // A search in Scryfall's syntax, read by cardSearch.js against Forge's card list (`t:elf c:g mv<=3`).
    if (f.query?.trim()) m.query = f.query.trim();
  } else fieldTerms(f, m);
  if (f.minOwned && f.campaign) m.minOwned = f.minOwned;
  if (f.format) m.format = f.format;
  // Commanders only: by the deck's format where it has its own commanders (Pauper Commander, Pendragon), else its kind's.
  if (f.commanders && f.kind && kindOf(f.kind).commander) m.commanders = f.target === 'paupercommander' || f.target === 'pendragon' ? f.target : f.kind;
  if (f.fitsCommander && identity != null) m.identity = identity;
  if (f.campaign) m.campaign = f.campaign;
  // Alchemy's rebalanced ("A-") cards: the search leaves them out unless asked for.
  if (f.alchemy) m.alchemy = true;
  if (offset) m.offset = offset;
  return m;
}

function fieldTerms(f, m) {
  if (f.text?.trim()) m.text = f.text.trim();
  // A type or subtype, matched as whole words of the type line ("Elf", "Human Wizard", "Equipment"); "!Shapeshifter" leaves one out.
  if (f.type?.trim()) m.type = f.type.trim();
  if (f.colors?.length) {
    m.colors = f.colors.join('');
    if (f.colorMatch === 'within') m.colorMatch = 'within';
  }
  if (f.multicolor) m.multicolor = true;
  if (f.rarities?.length) m.rarities = [...f.rarities];
  if (f.groups?.length) m.groups = [...f.groups];
  if (f.mv != null && f.mv !== '') {
    if (String(f.mv).endsWith('+')) m.minMv = parseInt(f.mv, 10);
    else { m.minMv = Number(f.mv); m.maxMv = Number(f.mv); }
  }
}

/**
 * The type field's suggestions: each of the search's typeSuggestions in place of the word being
 * typed, keeping a "!" before it ("Elf !sha" → "Elf !Shapeshifter").
 */
export function typeOptions(typed, suggestions = []) {
  const before = (typed ?? '').match(/^(.*?)!?[^\s!]*$/s)?.[1] ?? '';
  const bang = /!\S*$/.test(typed ?? '') ? '!' : '';
  return suggestions.map(w => before + bang + w);
}

/** The symbols of a mana cost the server sends ("{2}{W}{U}" → ['2', 'W', 'U']), for drawing pips. */
export function costSymbols(cost) {
  return [...(cost ?? '').matchAll(/\{([^}]+)\}/g)].map(m => m[1]);
}

/**
 * Puts a decklist the server read (its deckImport) into the deck: in place of its cards, or added to
 * them. A list with commanders makes a Constructed deck a Commander deck; a list's name names a
 * deck that has none.
 */
export function applyImport(deck, imported, { replace = false } = {}) {
  if (replace) for (const s of SECTIONS) deck.sections[s] = [];
  for (const s of SECTIONS) for (const c of imported.sections?.[s] ?? []) add(deck, s, c, c.count);
  if (deck.sections.Commander.length && !kindOf(deck.kind).commander) deck.kind = 'commander';
  if (imported.name && !deck.name.trim()) deck.name = imported.name;
  return SECTIONS.reduce((n, s) => n + (imported.sections?.[s] ?? []).reduce((m, c) => m + c.count, 0), 0);
}

/** The exportDeck request: the deck as text, with each card's printing or not. */
export function exportDeck(deck) {
  return { name: deck.name.trim(), sections: sectionsMessage(deck) };
}

/** A file name for a deck's text export. */
export function exportFileName(deck) {
  return `${deck.name.trim().replace(/[\\/:*?"<>|]/g, '') || 'Deck'}.txt`;
}

/** The deck editor's layouts, as Arena's: the collection above the deck in columns, or beside the deck as a list. */
export const LAYOUTS = ['columns', 'list'];
const LAYOUT_KEY = 'gn.deckLayout';

/** The layout the player last chose; columns when none, or when storage can't be read. */
export function savedLayout(storage = globalThis.localStorage) {
  try { const v = storage?.getItem(LAYOUT_KEY); return LAYOUTS.includes(v) ? v : 'columns'; } catch { return 'columns'; }
}

export function saveLayout(layout, storage = globalThis.localStorage) {
  try { if (LAYOUTS.includes(layout)) storage?.setItem(LAYOUT_KEY, layout); } catch { /* not kept */ }
}

/** The search's modes: the fields, or a query in Scryfall's syntax. */
export const SEARCH_MODES = ['fields', 'query'];
const SEARCH_MODE_KEY = 'gn.deckSearchMode';

/** The search mode the player last chose; the fields when none, or when storage can't be read. */
export function savedSearchMode(storage = globalThis.localStorage) {
  try { const v = storage?.getItem(SEARCH_MODE_KEY); return SEARCH_MODES.includes(v) ? v : 'fields'; } catch { return 'fields'; }
}

const ALCHEMY_KEY = 'gn.deckEditor.alchemy';

/** Whether the search includes Alchemy's rebalanced cards, as last chosen; off at first. */
export function savedAlchemy(storage = globalThis.localStorage) {
  try { return storage?.getItem(ALCHEMY_KEY) === '1'; } catch { return false; }
}

export function saveAlchemy(on, storage = globalThis.localStorage) {
  try { storage?.setItem(ALCHEMY_KEY, on ? '1' : '0'); } catch { /* not kept */ }
}

export function saveSearchMode(mode, storage = globalThis.localStorage) {
  try { if (SEARCH_MODES.includes(mode)) storage?.setItem(SEARCH_MODE_KEY, mode); } catch { /* not kept */ }
}
