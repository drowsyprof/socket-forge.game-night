/**
 * The deck editor's card search, run in the page against the card list Socket Forge serves at
 * /cards.json (DeckEditing.cardList in Socket Forge). Forge says what each card is, which formats take
 * it and which decks it can lead; this module only matches a search (deckEdit.searchMessage) against
 * those facts. The query mode reads Scryfall's syntax (`t:elf c:g mv<=3 o:"draw a card"`); nothing is
 * sent to Scryfall. Pauper Commander's and Pendragon's card pools and commanders are Game Night's
 * deck rules (extensions/formats/src/rules.mjs), from each card's facts (`r`).
 */
import { formatOf, inPool, canLead } from '@game-night/formats/rules';
import { ruleFacts } from '@game-night/formats/cardFacts';

export const PAGE = 60;
/** Card groups, in the order the deck list shows them. */
export const GROUPS = ['creature', 'planeswalker', 'battle', 'instant', 'sorcery', 'artifact', 'enchantment', 'land', 'other'];
/** Forge's CardRarity names a search can keep to. */
export const RARITIES = ['Common', 'Uncommon', 'Rare', 'MythicRare', 'Special', 'BasicLand'];
export const MAX_QUERY = 500;
/** The keys a term can have, for the message when one is unknown. */
export const KEYS = 't: o: name: c: id: mv pow tou loy r: set: is: not: kw:';

const fail = msg => { throw new Error(msg); };

/** The words of a type line, lower case: "Legendary Creature — Elf Druid" is legendary, creature, elf, druid. */
export function typeWords(typeLine) {
  return (typeLine ?? '').toLowerCase().split(/[\s—/]+/).filter(w => w && w !== '-');
}

// ---------- The search fields (searchMessage) ----------

/**
 * Reads a searchCards message into a search, as Socket Forge did: throws an Error with a message for
 * the player when it can't be read. setCode maps a typed set code to Forge's, or null.
 */
export function readSearch(m, setCode = c => c.toUpperCase()) {
  const words = (m.text ?? '').toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (words.length > 12) fail('Search for at most 12 words.');
  // type: whole words the card's type line must have; a word after "!" it must not have ("Elf !Shapeshifter").
  const typed = m.type ? typeWords(m.type) : [];
  if (typed.length > 6) fail('Search for at most 6 types.');
  const types = typed.filter(w => !w.startsWith('!'));
  const notTypes = typed.filter(w => w.startsWith('!') && w.length > 1).map(w => w.slice(1));
  const q = m.query?.trim();
  const query = q ? parseQuery(q, setCode) : null;
  const colors = letters(m.colors, 'WUBRGC', 'colors');
  const identity = m.identity != null ? letters(m.identity, 'WUBRG', 'identity') : null;
  const groups = new Set(m.groups ?? []);
  for (const g of groups) if (!GROUPS.includes(g)) fail('Unknown card group: ' + g);
  const rarities = new Set(m.rarities ?? []);
  for (const r of rarities) if (!RARITIES.includes(r)) fail('Unknown rarity: ' + r);
  if (m.colorMatch != null && m.colorMatch !== 'all' && m.colorMatch !== 'within') fail('colorMatch is all or within.');
  return {
    words, types, notTypes, typed, query, colors, identity, groups, rarities,
    within: m.colorMatch === 'within', multicolor: !!m.multicolor,
    minMv: num(m.minMv, 'minMv'), maxMv: num(m.maxMv, 'maxMv'),
    format: m.format || null, commanders: m.commanders || null, offset: num(m.offset, 'offset') ?? 0,
    campaign: m.campaign || null, minOwned: num(m.minOwned, 'minOwned') ?? 0, alchemy: !!m.alchemy,
  };
}

function letters(s, allowed, key) {
  const up = (s ?? '').toUpperCase();
  for (const ch of up) if (!allowed.includes(ch)) fail(`${key} takes only the letters ${allowed}.`);
  return up;
}

function num(v, key) {
  if (v == null) return null;
  if (typeof v !== 'number' || !Number.isFinite(v)) fail(key + ' must be a number.');
  const n = Math.trunc(v);
  if (n < 0 || n > 100000) fail(key + ' is out of range.');
  return n;
}

/**
 * True when a card fits everything but the format, commander, collection and rarity filters. A type
 * is a word printed on the type line: a changeling is a Shapeshifter here.
 */
export function matches(s, c) {
  const all = (c.name + '\n' + c.type + '\n' + c.q.text).toLowerCase();
  for (const w of s.words) if (!all.includes(w)) return false;
  if (s.types.length || s.notTypes.length) {
    const has = typeWords(c.type);
    for (const t of s.types) if (!has.includes(t)) return false;
    for (const t of s.notTypes) if (has.includes(t)) return false;
  }
  if (s.query && !s.query(c)) return false;
  if (s.within) {
    // Within: every colour of the card is a chosen one; a colourless card when C is chosen.
    if (s.colors && (c.colors === '' ? !s.colors.includes('C') : ![...c.colors].every(ch => s.colors.includes(ch)))) return false;
  } else {
    // All: the card has each chosen colour; C asks for colourless cards.
    for (const ch of s.colors) if (ch === 'C' ? c.colors !== '' : !c.colors.includes(ch)) return false;
  }
  if (s.multicolor && c.colors.length < 2) return false;
  if (s.identity != null) for (const ch of c.identity) if (!s.identity.includes(ch)) return false;
  if (s.groups.size && !s.groups.has(c.group)) return false;
  if (s.minMv != null && c.mv < s.minMv) return false;
  if (s.maxMv != null && c.mv > s.maxMv) return false;
  return true;
}

/**
 * Up to `max` of Forge's type words that start with the last word typed, for the type field's
 * suggestions: words not yet typed, in the vocabulary's order. A "!" before the word is kept by the client.
 */
export function suggest(vocabulary, done, max = 8) {
  if (!done.length) return [];
  const last = done[done.length - 1].replace(/^!/, '');
  if (!last) return [];
  const typed = done.map(w => w.replace(/^!/, ''));
  const out = [];
  for (const v of vocabulary) {
    const lv = v.toLowerCase();
    if (lv.startsWith(last) && lv !== last && !typed.includes(lv)) out.push(v);
    if (out.length >= max) break;
  }
  return out;
}

const isBasicLand = c => { const w = typeWords(c.type); return w.includes('basic') && w.includes('land'); };

/**
 * Runs a search over the card list ({ cards, types }): the cardResults Socket Forge sent,
 * { cards, total, offset, typeSuggestions? }. For a campaign deck, `collection` is the character's
 * (campaignCards: owned and printings by name): only cards it owns and basic lands, shown as the
 * printing it owns, with `owned` and, for basic lands, `free`.
 */
export function runSearch(list, s, collection = null) {
  if (s.campaign && !collection) fail('This host has no Adventure saves.');
  // Pauper Commander and Pendragon: our rules' pool and commanders. A commander search of one skips its
  // pool: a commander needn't be in it.
  const own = code => !!formatOf(code)?.ownRules;
  const skipPool = s.commanders && own(s.commanders) && own(s.format);
  const facts = card => ({ ...ruleFacts(card.f), name: card.name });
  const found = [];
  let total = 0;
  for (const card of list.cards) {
    if (!s.alchemy && card.alchemy) continue;
    if (!matches(s, card)) continue;
    const basic = isBasicLand(card);
    let shown = card;
    if (collection) {
      const n = collection.owned[card.name] ?? 0;
      if (!n && !basic) continue;
      if (s.minOwned > 0 && (basic || n < s.minOwned)) continue;
      const own = collection.printings[card.name];
      shown = { ...(own ? { ...card, ...own } : card), owned: n };
      if (basic) shown.free = true;
    }
    if (s.format && !skipPool && !(own(s.format) ? inPool(s.format, facts(card)) : card.legal.includes(s.format))) continue;
    if (s.commanders && !(own(s.commanders) ? canLead(s.commanders, facts(card)) : card.leads.includes(s.commanders))) continue;
    if (s.rarities.size && !s.rarities.has(shown.rarity)) continue;
    if (total >= s.offset && found.length < PAGE) {
      const { q, r, legal, leads, alchemy, ...out } = shown;
      found.push(out);
    }
    total++;
  }
  const r = { type: 'cardResults', total, offset: s.offset, cards: found };
  if (s.typed.length) r.typeSuggestions = suggest(list.types ?? [], s.typed, 8);
  return r;
}

/** A set code as typed to Forge's edition code, from the list's editions ([code, scryfallCode]); null when Forge has none. */
export function setCodes(editions) {
  const byCode = new Map(), byScryfall = new Map();
  for (const [code, sf] of editions ?? []) {
    byCode.set(code.toUpperCase(), code);
    if (sf && !byScryfall.has(sf.toLowerCase())) byScryfall.set(sf.toLowerCase(), code);
  }
  return typed => byCode.get(typed.toUpperCase()) ?? byScryfall.get(typed.toLowerCase()) ?? null;
}

// ---------- Query mode: Scryfall's syntax ----------

const COLOR_NAMES = {
  white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G',
  azorius: 'WU', dimir: 'UB', rakdos: 'BR', gruul: 'RG', selesnya: 'GW',
  orzhov: 'WB', izzet: 'UR', golgari: 'BG', boros: 'RW', simic: 'GU',
  bant: 'GWU', esper: 'WUB', grixis: 'UBR', jund: 'BRG', naya: 'RGW',
  abzan: 'WBG', jeskai: 'URW', sultai: 'BGU', mardu: 'RWB', temur: 'GUR',
};
const RARITY_ORDER = ['common', 'uncommon', 'rare', 'mythic', 'special'];
const RARITY_WORDS = { c: 'common', common: 'common', u: 'uncommon', uncommon: 'uncommon', r: 'rare', rare: 'rare', m: 'mythic', mythic: 'mythic', s: 'special', special: 'special' };
const TYPE_WORDS = new Set(['legendary', 'basic', 'snow', 'world', 'ongoing', 'token',
  'artifact', 'battle', 'creature', 'enchantment', 'instant', 'kindred', 'tribal', 'land', 'planeswalker', 'sorcery',
  'aura', 'equipment', 'vehicle', 'saga', 'class', 'room', 'case', 'background', 'shrine', 'food', 'treasure', 'clue']);
const PERMANENT = new Set(['artifact', 'battle', 'creature', 'enchantment', 'land', 'planeswalker']);
const MULTI = ['m', 'multicolor', 'multicolored', 'multicolour', 'multicoloured'];
const TERM = /^([a-zA-Z]+)(<=|>=|!=|:|=|<|>)(.*)$/s;

/**
 * Reads a query into a test of a card. Terms side by side must all match; `or` between them, `-`
 * before one and parentheses work as Scryfall's do. A term this module doesn't know is refused with
 * a message, never skipped.
 */
export function parseQuery(query, setCode = c => c.toUpperCase()) {
  if (query.length > MAX_QUERY) fail(`A query is at most ${MAX_QUERY} characters.`);
  const tokens = lex(query);
  let at = 0;
  const peek = () => tokens[at]?.kind ?? null;
  const or = () => {
    let e = and();
    while (peek() === 'or') {
      at++;
      if (peek() == null || peek() === 'close' || peek() === 'or') fail('"or" needs a term after it.');
      const a = e, b = and();
      e = c => a(c) || b(c);
    }
    return e;
  };
  const and = () => {
    if (peek() === 'or') fail('"or" needs a term before it.');
    const parts = [];
    while (peek() != null && peek() !== 'or' && peek() !== 'close') parts.push(unary());
    if (!parts.length && peek() === 'close') fail('Empty parentheses.');
    return c => parts.every(p => p(c));
  };
  const unary = () => {
    const t = tokens[at++];
    if (t.kind === 'not') {
      if (peek() == null || peek() === 'close' || peek() === 'or') fail('"-" needs a term after it.');
      const e = unary();
      return c => !e(c);
    }
    if (t.kind === 'open') {
      const e = or();
      if (peek() !== 'close') fail('A "(" has no ")" after it.');
      at++;
      return e;
    }
    return term(t.text, setCode);
  };
  const e = or();
  if (at < tokens.length) fail('A ")" has no "(" before it.');
  return e;
}

function lex(s) {
  const out = [];
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) { i++; continue; }
    if (ch === '(') { out.push({ kind: 'open' }); i++; continue; }
    if (ch === ')') { out.push({ kind: 'close' }); i++; continue; }
    if (ch === '-') { out.push({ kind: 'not' }); i++; continue; }
    let b = '', quoted = false;
    while (i < s.length) {
      const c = s[i];
      if (c === '"') { quoted = !quoted; b += c; i++; continue; }
      if (!quoted && (/\s/.test(c) || c === '(' || c === ')')) break;
      b += c;
      i++;
    }
    if (quoted) fail('A quote has no closing quote.');
    if (b.toLowerCase() === 'or') out.push({ kind: 'or' });
    else if (b.toLowerCase() !== 'and') out.push({ kind: 'term', text: b });
  }
  return out;
}

const unquote = s => s.replaceAll('"', '');

/** One term of a query, as a test of a card. */
export function term(raw, setCode = c => c.toUpperCase()) {
  const m = TERM.exec(raw);
  if (!m) {
    // Text with no key: part of the card's name, as Scryfall's bare words.
    const w = unquote(raw).toLowerCase().trim();
    if (!w) fail('Empty quotes.');
    return c => c.name.toLowerCase().includes(w);
  }
  const key = m[1].toLowerCase(), op = m[2];
  const value = unquote(m[3]).trim();
  const lv = value.toLowerCase();
  if (!value) fail(`"${raw}" needs a value after ${key}${op}`);
  switch (key) {
    case 't': case 'type': equality(raw, op); return type(lv);
    case 'o': case 'oracle': equality(raw, op); return c => c.q.text.toLowerCase().includes(lv.replaceAll('~', c.name.toLowerCase()));
    case 'name': case 'n': equality(raw, op); return c => c.name.toLowerCase().includes(lv);
    case 'c': case 'color': case 'colors': case 'colour': case 'colours': return colors(raw, op, lv, false);
    case 'id': case 'identity': case 'ci': return colors(raw, op, lv, true);
    case 'mv': case 'cmc': case 'manavalue': { const n = number(raw, value); return c => compare(c.mv, op, n); }
    case 'pow': case 'power': { const n = number(raw, value); return c => c.q.power != null && compare(c.q.power, op, n); }
    case 'tou': case 'toughness': { const n = number(raw, value); return c => c.q.toughness != null && compare(c.q.toughness, op, n); }
    case 'loy': case 'loyalty': { const n = number(raw, value); return c => c.q.loyalty != null && compare(c.q.loyalty, op, n); }
    case 'r': case 'rarity': return rarity(raw, op, lv);
    case 'set': case 's': case 'e': case 'edition': {
      equality(raw, op);
      const code = setCode(value);
      if (code == null) fail(`Forge has no set "${value}".`);
      return c => c.q.sets.includes(code);
    }
    case 'is': equality(raw, op); return is(raw, lv);
    case 'not': { equality(raw, op); const e = is(raw, lv); return c => !e(c); }
    case 'kw': case 'keyword': equality(raw, op); return c => c.q.keywords.some(k => k === lv || k.startsWith(lv + ' '));
    default: return fail(`Unknown search term "${raw}". Terms: ${KEYS}, or a part of a name.`);
  }
}

function equality(raw, op) {
  if (op !== ':' && op !== '=') fail(`"${raw}": this term takes : or =, not ${op}.`);
}

function type(lv) {
  // One word is a whole word of the type line; several are a run of the type line ("legendary creature").
  if (lv.includes(' ')) { const run = typeWords(lv).join(' '); return c => typeWords(c.type).join(' ').includes(run); }
  return c => typeWords(c.type).includes(lv);
}

function number(raw, value) {
  if (!/^[+-]?\d+$/.test(value)) fail(`"${raw}" needs a number.`);
  return parseInt(value, 10);
}

function compare(a, op, b) {
  switch (op) {
    case ':': case '=': return a === b;
    case '!=': return a !== b;
    case '<': return a < b;
    case '>': return a > b;
    case '<=': return a <= b;
    default: return a >= b;
  }
}

/**
 * c: and id:. For colours `c:gu` is "at least green and blue", as `c>=gu`; for identity `id:gu` is
 * "fits within green and blue", as `id<=gu`. `c` or `colorless` is no colour, `m` two or more.
 */
function colors(raw, op, lv, identity) {
  const of = c => identity ? c.identity : c.colors;
  if (MULTI.includes(lv)) { equality(raw, op); return c => of(c).length >= 2; }
  let want;
  if (lv === 'c' || lv === 'colorless' || lv === 'colourless') want = '';
  else if (COLOR_NAMES[lv]) want = COLOR_NAMES[lv];
  else if ([...lv].every(ch => 'wubrg'.includes(ch))) want = lv.toUpperCase();
  else fail(`"${raw}": colours are letters from WUBRG, a colour or guild name, c (colourless) or m (multicoloured).`);
  let o = op === ':' ? (identity ? '<=' : '>=') : op;
  // Colourless as a colour: c:c and id:c ask for no colour at all.
  if (want === '' && op === ':') o = '=';
  return c => {
    const has = of(c);
    const sub = [...has].every(ch => want.includes(ch));   // card within the colours asked for
    const sup = [...want].every(ch => has.includes(ch));   // card has each colour asked for
    switch (o) {
      case '=': return sub && sup;
      case '!=': return !(sub && sup);
      case '<=': return sub;
      case '>=': return sup;
      case '<': return sub && !sup;
      default: return sup && !sub;
    }
  };
}

/** Forge's CardRarity name as Scryfall's rank. */
export function rank(forgeRarity) {
  return { Uncommon: 1, Rare: 2, MythicRare: 3, Special: 4 }[forgeRarity] ?? 0;   // Common, BasicLand, Token: 0
}

/** r: by Scryfall's order (common < uncommon < rare < mythic < special), true when any printing fits. */
function rarity(raw, op, lv) {
  const r = RARITY_WORDS[lv];
  if (!r) fail(`"${raw}": rarities are common, uncommon, rare, mythic and special.`);
  const want = RARITY_ORDER.indexOf(r);
  return c => c.q.rarities.some(fr => compare(rank(fr), op, want));
}

function is(raw, lv) {
  if (TYPE_WORDS.has(lv)) return type(lv);
  switch (lv) {
    case 'permanent': return c => typeWords(c.type).some(w => PERMANENT.has(w));
    case 'spell': return c => !typeWords(c.type).includes('land');
    case 'historic': return c => { const w = typeWords(c.type); return w.includes('legendary') || w.includes('artifact') || w.includes('saga'); };
    case 'vanilla': return c => typeWords(c.type).includes('creature') && !c.q.text.trim();
    case 'multicolor': case 'multicolored': case 'multicolour': case 'multicoloured': return c => c.colors.length >= 2;
    case 'colorless': case 'colourless': return c => c.colors === '';
    case 'monocolor': case 'monocolored': case 'monocolour': case 'monocoloured': return c => c.colors.length === 1;
    default: return fail(`"${raw}": is: takes a card type or supertype (is:legendary, is:creature), `
      + 'or permanent, spell, historic, vanilla, multicolor, monocolor, colorless.');
  }
}
