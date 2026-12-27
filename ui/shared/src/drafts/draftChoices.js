// The booster draft lobby's setup (TableDraftScreen): what to draft, cards from each pack and the
// timers, chosen before the draft starts. The server lists what Forge offers for each pool (the
// draftChoices message, protocol.md "Table drafts") and answers Forge's own setup questions from
// the lobby's `setup`, so the draft starts without asking anything.

/** Groups for Forge's blocks and sets, by their first set's edition type (CardEdition.Type). */
export const SET_GROUPS = [
  { id: 'EXPANSION', name: 'Expansions' },
  { id: 'CORE', name: 'Core sets' },
  { id: 'DRAFT', name: 'Masters and draft sets' },
  { id: 'ONLINE', name: 'Digital' },
  { id: 'OTHER', name: 'Other' },
];
const GROUP_OF = { EXPANSION: 'EXPANSION', CORE: 'CORE', DRAFT: 'DRAFT', REPRINT: 'DRAFT', ONLINE: 'ONLINE' };

/** How many cards each player takes from each pack (Forge's DraftOptions.DoublePick); SET is the set's own rule. */
export const PICK_RULES = [
  { id: 'SET', name: "The set's rule" },
  { id: 'NEVER', name: 'One card' },
  { id: 'FIRST_PICK', name: 'Two from your first pack' },
  { id: 'ALWAYS', name: 'Two from every pack' },
];

/** A set's own rule (the block's setPicks), in words; null when the server didn't say. */
export function setRuleText(rule) {
  switch (rule) {
    case 'NEVER': return 'one card from each pack';
    case 'FIRST_PICK': return 'two cards from your first pack of each round';
    case 'ALWAYS': return 'two cards from every pack';
    case 'WHEN_POD_SIZE_IS_4': return 'two cards from every pack at a table of four, else one';
    default: return null;
  }
}

/** The pools whose product is chosen from a list the server sends, and which list it is. */
const LISTS = { Block: 'blocks', FantasyBlock: 'fantasy', Custom: 'cubes', Chaos: 'chaos' };

/** Whether a pool needs something chosen before the draft starts: a list item, or a cube's id (Import). */
export function needsProduct(pool) { return pool in LISTS || pool === 'Import'; }

/** Whether a pool's product is chosen from a list (Block, Fantasy block, a cube, a chaos theme). */
export function listed(pool) { return pool in LISTS; }

/** The draftChoices message as the store keeps it. */
export function readChoices(m) {
  const list = k => Array.isArray(m?.[k]) ? m[k] : [];
  return { blocks: list('blocks'), fantasy: list('fantasy'), cubes: list('cubes'), chaos: list('chaos'), lastCube: typeof m?.lastCube === 'string' ? m.lastCube : '' };
}

/**
 * A pool's choices as the picker shows them, newest first where they have dates: `id` (the name
 * Forge's question offers, which the server answers with), `name`, `sub`, `icon` (a Scryfall set
 * code), `group` and `year`; `block` is the server's block for the packs.
 */
export function choiceItems(choices, pool) {
  const list = choices?.[LISTS[pool]] ?? [];
  if (pool === 'Custom') {
    return list.map(c => ({ id: c.name, name: c.name, sub: [c.singleton ? 'Singleton' : null, c.packs ? `${c.packs} packs` : null, c.players ? `${c.players} drafters` : null].filter(Boolean).join(' · ') }));
  }
  if (pool === 'Chaos') return list.map(t => ({ id: t.name, name: t.name, sub: '' }));
  const items = list.map(b => {
    const codes = (b.sets ?? []).map(s => s.code);
    const year = b.date ? b.date.slice(0, 4) : '';
    const sub = codes.length > 1 ? (b.sets ?? []).map(s => s.code).join(' · ') : (codes[0] ?? '');
    return { id: b.name, name: b.name, sub, icon: b.icon ?? b.sets?.[0]?.icon ?? null, pack: b.pack ?? b.sets?.[0]?.pack ?? null, group: GROUP_OF[b.kind] ?? 'OTHER', year, date: b.date ?? '', codes, block: b };
  });
  return items.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
}

/** The groups a pool's items fall in, with how many each has (empty for lists without groups). */
export function groupsOf(items) {
  if (!items.some(i => i.group)) return [];
  return SET_GROUPS.map(g => ({ ...g, count: items.filter(i => i.group === g.id).length })).filter(g => g.count);
}

/** The items matching a search (name, or any of a block's set codes) and a group ('' for any). A search looks in every group. */
export function filterChoices(items, { query = '', group = '' } = {}) {
  const q = query.trim().toLowerCase();
  if (q) return items.filter(i => i.name.toLowerCase().includes(q) || (i.codes ?? []).some(c => c.toLowerCase() === q));
  return group ? items.filter(i => i.group === group) : items;
}

/** The item Enter chooses in a search: the only match, else the one named exactly as typed; null when unclear. */
export function enterChoice(shown, query = '') {
  if (shown.length === 1) return shown[0];
  const q = query.trim().toLowerCase();
  return q ? shown.find(i => i.name.toLowerCase() === q || (i.codes ?? []).some(c => c.toLowerCase() === q) && i.codes.length === 1) ?? null : null;
}

/** Items in runs by year, for headings: [{ year, items }], in the items' order. Undated items have year ''. */
export function byYear(items) {
  const out = [];
  for (const i of items) {
    const last = out[out.length - 1];
    if (last && last.year === (i.year ?? '')) last.items.push(i);
    else out.push({ year: i.year ?? '', items: [i] });
  }
  return out;
}

/** A Scryfall set symbol's address, for a set code; null without one. */
export function iconUrl(code) {
  return code ? `https://svgs.scryfall.io/sets/${encodeURIComponent(code.toLowerCase())}.svg` : null;
}

// ---------- Packs of a block with more than one set ----------

/** Whether a block's packs are chosen: more than one set to open. */
export function hasPackChoice(block) { return (block?.sets?.length ?? 0) > 1; }

/** The packs Forge lists first: its first combination, else its first set for every pack. */
export function defaultPacks(block) {
  if (!hasPackChoice(block)) return [];
  if (block.combos?.length) return block.combos[0].split('/');
  return Array.from({ length: block.packs ?? 3 }, () => block.sets[0].code);
}

/** Whether Forge offers these packs for the block: one set of the block for each pack, and one of its combinations when it has them. */
export function packsAllowed(block, packs) {
  if (!hasPackChoice(block)) return true;
  if (!Array.isArray(packs) || packs.length !== (block.packs ?? 3)) return false;
  const codes = block.sets.map(s => s.code);
  if (!packs.every(p => codes.includes(p))) return false;
  return !block.combos || block.combos.includes(packs.join('/'));
}

/** A set's name in a block, by code (a meta set's name is its code). */
export function setName(block, code) {
  return block?.sets?.find(s => s.code === code)?.name ?? code;
}

// ---------- What the lobby sends, and keeps ----------

/** Seconds in a timer field: a whole number from 0 to an hour, else the default. */
export function seconds(v, otherwise) {
  const n = Number(v);
  if (v === '' || v == null || !Number.isFinite(n) || n < 0) return otherwise;
  return Math.min(3600, Math.floor(n));
}

export const DEFAULT_OPTIONS = { pool: 'Block', products: {}, packs: {}, picks: 'SET', pickSeconds: 60, graceSeconds: 120, recent: {} };

/**
 * The startTableDraft message's `setup` for the lobby's options, or null when the pool still needs
 * its product chosen (or its block's packs aren't ones Forge offers). Timers go only with other
 * people or LLMs at the table; alone, the server uses none.
 */
export function setupFor(pool, options, { block = null, others = true } = {}) {
  const product = (options.products?.[pool] ?? '').trim();
  if (needsProduct(pool) && !product) return null;
  const s = {};
  if (pool !== 'Full') s.product = product;
  if (hasPackChoice(block)) {
    const packs = options.packs?.[block.name] ?? defaultPacks(block);
    if (!packsAllowed(block, packs)) return null;
    s.packs = [...packs];
  }
  s.picks = PICK_RULES.some(r => r.id === options.picks) ? options.picks : 'SET';
  if (others) {
    s.pickSeconds = seconds(options.pickSeconds, 60);
    s.graceSeconds = seconds(options.graceSeconds, 120);
  }
  return s;
}

/**
 * What a new lobby drafts before its leader has chosen: the pool they drafted from last, and from it the
 * tile's product, else what they drafted last, else the first that Forge has.
 */
export function firstDraft(choices, { pool, product }, options) {
  const last = needsProduct(options.pool) && !setupFor(options.pool, options) ? 'Block' : options.pool;
  pool ??= last;
  if (!listed(pool)) return { pool, ...setupFor(pool, options) };
  const items = choiceItems(choices, pool);
  const item = [product, options.products[pool]].map(id => items.find(i => i.id === id)).find(Boolean) ?? items[0];
  const block = item?.block ?? null;
  return { pool, ...setupFor(pool, { ...options, products: { [pool]: item?.id } }, { block }) };
}

/** Puts a choice first in the pool's recent list (at most `max`), returning the new options. */
export function remember(options, pool, id, max = 6) {
  if (!id) return options;
  const was = (options.recent?.[pool] ?? []).filter(x => x !== id);
  return { ...options, recent: { ...options.recent, [pool]: [id, ...was].slice(0, max) } };
}

/** The pool's recently drafted items that the server still offers, most recent first. */
export function recentItems(items, options, pool) {
  return (options.recent?.[pool] ?? []).map(id => items.find(i => i.id === id)).filter(Boolean);
}

const OPTIONS_KEY = 'gn-draft-options';

/** The lobby's kept options, or the defaults. */
export function savedOptions(storage = globalThis.localStorage) {
  try {
    const v = JSON.parse(storage?.getItem(OPTIONS_KEY) ?? 'null');
    if (!v || typeof v !== 'object') return structuredClone(DEFAULT_OPTIONS);
    const obj = k => v[k] && typeof v[k] === 'object' && !Array.isArray(v[k]) ? v[k] : {};
    return { ...structuredClone(DEFAULT_OPTIONS), ...v, products: obj('products'), packs: obj('packs'), recent: obj('recent') };
  } catch { return structuredClone(DEFAULT_OPTIONS); }
}

export function saveOptions(options, storage = globalThis.localStorage) {
  try { storage?.setItem(OPTIONS_KEY, JSON.stringify(options)); } catch { /* not kept */ }
}
