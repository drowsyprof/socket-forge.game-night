// Manage Decks' deck list (DeckManager.vue): the server's decks in collapsible groups by format, and
// within each format by source (My decks, Game Night precons, Forge precons...), searched, filtered
// by colour and sorted.
import { DECK_FORMATS, FAMILIES, formatName } from './deckFormats.js';

export const MINE = 'My decks';
export const CAMPAIGN = 'Campaign';

export const SORTS = [['modified', 'Last modified'], ['name', 'Name'], ['colors', 'Colours']];

const WUBRG = 'WUBRG';
const colourOrder = d => {
  const c = d.colors ?? '';
  // Mono-coloured first in WUBRG order, then pairs and so on; colourless last.
  return c ? `${c.length}${[...c].map(x => WUBRG.indexOf(x)).join('')}` : '9';
};

/** True when a deck fits the search (its name or a commander's) and has each chosen colour. */
export function fits(d, { query = '', colors = [] } = {}) {
  const q = query.trim().toLowerCase();
  if (q && !matchesQuery(d, q)) return false;
  return colors.every(c => (d.colors ?? '').includes(c));
}

/** Whether a search (lower case) finds a deck: by its name, its commanders, its authors or its sources. */
export function matchesQuery(d, q) {
  return [d.name, ...(d.commanders ?? []), ...(d.authors ?? []), ...(d.sources ?? [])].some(t => String(t ?? '').toLowerCase().includes(q));
}

/**
 * A deck's credit line: its sources, then its authors after "by", e.g. "Open Source · by @wobbles".
 * Authors and sources are the deck's own free text (the server's `authors` and `sources`); '' for none.
 */
export function creditLine(d) {
  const authors = (d?.authors ?? []).filter(Boolean), sources = (d?.sources ?? []).filter(Boolean);
  return [...sources, ...(authors.length ? [`by ${authors.join(', ')}`] : [])].join(' · ');
}

/** Sorts decks: by name, by colours (then name), or last modified first (decks with no time after, by name). */
export function sorted(decks, sort = 'modified') {
  const byName = (a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
  const list = [...decks];
  if (sort === 'name') return list.sort(byName);
  if (sort === 'colors') return list.sort((a, b) => colourOrder(a).localeCompare(colourOrder(b)) || byName(a, b));
  return list.sort((a, b) => (b.modified ?? -1) - (a.modified ?? -1) || byName(a, b));
}

/** Sources in the order a format's sections list them; any other source after, in the server's order. */
export const SOURCE_ORDER = [MINE, 'Your decks', 'Game Night precons', 'Forge precons', 'Forge Commander precons'];

/**
 * The formats a deck is listed under: those it is for (the server's `formats`; an older server's: its
 * kind and those it is legal in), less plain Constructed when it is for a constructed format with
 * rules of its own, so Constructed holds the decks for no format but Constructed's deck rules.
 */
export function listedFormats(d) {
  const all = d.formats ?? [d.format ?? 'constructed', ...(d.legal ?? [])];
  const constructed = DECK_FORMATS.filter(f => f.kind === 'constructed' && f.code !== 'constructed').map(f => f.code);
  const specific = all.some(c => constructed.includes(c));
  return specific ? all.filter(c => c !== 'constructed') : all;
}

/** Names a deck's formats for the deck list's footer. */
export function formatsLabel(d) { return listedFormats(d).map(formatName).join(', '); }

/**
 * The deck list by format: campaign decks first (they are a character's, not a format's), then each
 * format in the families' order (deckFormats.FAMILIES), then any format the server named that isn't
 * one of ours. A deck is under every format it is listed for (listedFormats). Each group:
 * { id, name, total, count, sources: [{ source, decks, total }] } — total counts the format's decks,
 * count those that fit the search; sources are in SOURCE_ORDER, empty ones left out. Formats with
 * no decks are left out.
 */
export function formatGroups(decks, { query = '', colors = [], sort = 'modified' } = {}) {
  const groups = [];
  const bySources = (id, name, list) => {
    if (!list.length) return;
    const present = [...new Set(list.map(d => d.source))];
    const order = [...SOURCE_ORDER.filter(s => present.includes(s)), ...present.filter(s => !SOURCE_ORDER.includes(s))];
    const sources = order.map(source => {
      const all = list.filter(d => d.source === source);
      return { source, total: all.length, decks: sorted(all.filter(d => fits(d, { query, colors })), sort) };
    });
    groups.push({ id, name, total: list.length, count: sources.reduce((n, x) => n + x.decks.length, 0), sources });
  };
  bySources(CAMPAIGN, CAMPAIGN, decks.filter(d => d.source === CAMPAIGN));
  const rest = decks.filter(d => d.source !== CAMPAIGN).map(d => ({ d, codes: listedFormats(d) }));
  const ours = FAMILIES.flatMap(f => f.codes);
  const others = [...new Set(rest.flatMap(x => x.codes))].filter(c => !ours.includes(c));
  for (const code of [...ours, ...others]) {
    bySources(code, code === 'constructed' ? 'Constructed, no format' : formatName(code), rest.filter(x => x.codes.includes(code)).map(x => x.d));
  }
  return groups;
}

export const OTHER = 'Other formats';

/**
 * The deck list as the main menu nests it: each family (deckFormats.FAMILIES: Constructed,
 * Commander, Challenges) holding its formats' groups (formatGroups), with campaign decks first as a
 * group of their own and formats that aren't ours last, under Other formats. Each family:
 * { id, name, flat, total, count, formats } — total and count are its distinct decks (a deck for
 * Modern and Legacy counts once), all of them and those that fit the search; `flat` is true for
 * Campaign, whose one group is the family itself. Families with no decks are left out.
 */
export function familyGroups(decks, opts = {}) {
  const groups = formatGroups(decks, opts);
  const distinct = list => new Set(list.flatMap(g => g.sources.flatMap(s => s.decks.map(d => d.id)))).size;
  const family = (id, name, formats, flat = false) => {
    if (!formats.length) return null;
    const ids = new Set();
    for (const g of formats) for (const d of decks) if (formatHolds(g.id, d)) ids.add(d.id);
    return { id, name, flat, total: ids.size, count: distinct(formats), formats };
  };
  const ours = FAMILIES.flatMap(f => f.codes);
  return [
    family(CAMPAIGN, CAMPAIGN, groups.filter(g => g.id === CAMPAIGN), true),
    ...FAMILIES.map(f => family(f.id, f.name, groups.filter(g => f.codes.includes(g.id)))),
    family('other', OTHER, groups.filter(g => g.id !== CAMPAIGN && !ours.includes(g.id))),
  ].filter(Boolean);
}

/** Whether a format group (by id) holds a deck, as formatGroups places them. */
function formatHolds(id, d) {
  if (id === CAMPAIGN) return d.source === CAMPAIGN;
  return d.source !== CAMPAIGN && listedFormats(d).includes(id);
}

/** What the deck list's actions do with a deck: edit it in place, or copy it to edit. */
export function actionsFor(d) {
  if (!d) return { edit: false, copy: false, remove: false };
  return { edit: !!(d.editable || d.campaign), copy: true, remove: !!d.editable };
}
