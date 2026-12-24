// What our deck tags mean. Socket Forge keeps a deck's Forge tags and comment as they are;
// the UI sees and sets them as fields:
//   formats            format:<code>, the formats a player says a deck is for (rules.mjs, DECLARED)
//   authors, sources   author:<n>:<text>, source:<n>:<text>, numbered in order, as Forge keeps tags sorted
//   tokenArt           token:<script>=<SET>|<number>, the printing of each token the deck's cards make
//   featured           a Creature Feature precon's featured type: its comment line "Featured type: <type>"
// Forge splits a deck's tags at commas, so a comma in a value is written %2C (and % as %25).
import { declaredOf, parseFormats, DECLARED } from './rules.mjs';

export const FORMAT = 'format:', AUTHOR = 'author:', SOURCE = 'source:', TOKEN = 'token:';
/** The survivor deck mark we no longer have; a save drops it. */
const RETIRED = 'format:horde';
/** The most authors or sources a deck keeps, and the longest each may be. */
export const MAX_CREDITS = 20, MAX_CREDIT_LENGTH = 200;
export const FEATURED = 'Featured type: ';

const starts = (t, prefix) => t.toLowerCase().startsWith(prefix);
const encode = s => s.replaceAll('%', '%25').replaceAll(',', '%2C');
const decode = s => s.replace(/%2C/gi, ',').replaceAll('%25', '%').trim();

/** The format codes a deck's tags name, in DECLARED's order. */
export function formatsOf(tags = []) {
  const named = new Set(tags.filter(t => starts(t, FORMAT)).map(t => t.slice(FORMAT.length).trim().toLowerCase()));
  return DECLARED.filter(f => named.has(f.code)).map(f => f.code);
}

/** Tags with their format tags replaced by these codes (none: the deck goes back to its defaults). Throws RangeError for an unknown code. */
export function withFormats(tags, codes) {
  const clean = parseFormats(codes ?? []);
  const kept = tags.filter(t => !(starts(t, FORMAT) && declaredOf(t.slice(FORMAT.length).trim().toLowerCase())) && t.trim().toLowerCase() !== RETIRED);
  return [...kept, ...clean.map(c => FORMAT + c)];
}

/** The values of one prefix's numbered tags, in order; a tag with no number comes after the numbered ones. */
function values(tags, prefix) {
  const found = [];
  tags.forEach((t, i) => {
    if (!starts(t, prefix)) return;
    let rest = t.slice(prefix.length), n = Infinity;
    const m = /^(\d+):([\s\S]*)$/.exec(rest);
    if (m) { n = Number(m[1]); rest = m[2]; }
    const v = decode(rest);
    if (v) found.push({ n, i, v });
  });
  return found.sort((a, b) => a.n - b.n || a.i - b.i).map(f => f.v);
}

/** A deck's authors and sources. */
export const creditsOf = (tags = []) => ({ authors: values(tags, AUTHOR), sources: values(tags, SOURCE) });

/** Values trimmed, blanks dropped; throws RangeError for too many or too long a value. */
function cleanCredits(list, what) {
  if (!Array.isArray(list)) throw new RangeError(`${what}s is a list of text.`);
  const out = list.map(v => String(v ?? '').replace(/\s+/g, ' ').trim()).filter(Boolean);
  if (out.some(v => v.length > MAX_CREDIT_LENGTH)) throw new RangeError(`A deck's ${what} can be at most ${MAX_CREDIT_LENGTH} characters.`);
  if (out.length > MAX_CREDITS) throw new RangeError(`A deck can have at most ${MAX_CREDITS} ${what}s.`);
  return out;
}

/** Tags with their authors replaced (when `authors` isn't null) and their sources (when `sources` isn't null). */
export function withCredits(tags, authors, sources) {
  let out = tags;
  for (const [prefix, list, what] of [[AUTHOR, authors, 'author'], [SOURCE, sources, 'source']]) {
    if (list == null) continue;
    const clean = cleanCredits(list, what);
    out = [...out.filter(t => !starts(t, prefix)), ...clean.map((v, i) => `${prefix}${i + 1}:${encode(v)}`)];
  }
  return out;
}

const PRINTING = /^[A-Za-z0-9_]{1,12}\|[A-Za-z0-9_\-*★]{1,12}$/;

/** A deck's token art: { script: "SET|number" }. */
export function tokenArtOf(tags = []) {
  const out = {};
  for (const t of tags) {
    if (!t.startsWith(TOKEN)) continue;
    const eq = t.indexOf('=');
    if (eq <= TOKEN.length) continue;
    const v = t.slice(eq + 1);
    if (PRINTING.test(v)) out[t.slice(TOKEN.length, eq)] = v;
  }
  return out;
}

/** Tags with their token art replaced by `art` ({ script: "SET|number" }; a null entry is left out). Throws RangeError for a bad one. */
export function withTokenArt(tags, art) {
  const add = [];
  for (const [script, p] of Object.entries(art ?? {}).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    if (p == null) continue;
    if (!/^[a-z0-9_]+$/.test(script)) throw new RangeError(`Not a token script: ${script}`);
    if (!PRINTING.test(String(p))) throw new RangeError(`Not a token printing: ${p}`);
    add.push(`${TOKEN}${script}=${p}`);
  }
  return [...tags.filter(t => !t.startsWith(TOKEN)), ...add];
}

/** The featured type a deck's comment names, or null. */
export function featuredOf(comment) {
  for (const line of String(comment ?? '').split(/\r?\n/)) {
    const m = /^\s*Featured type:\s*(.+?)\s*$/i.exec(line);
    if (m) return m[1];
  }
  return null;
}

/** A Creature Feature precon's comment for its featured type: undefined (keep the deck's) unless the deck is for Creature Feature alone. */
export function commentFor(formats, featured) {
  if (!(formats?.length === 1 && formats[0] === 'creaturefeature') || featured == null || !String(featured).trim()) return undefined;
  return FEATURED + String(featured).trim();
}

/** A deck as pages see it, from Socket Forge's: tags and comment become the fields they mean. */
export function forPage(d) {
  if (!d || typeof d !== 'object' || !Array.isArray(d.tags)) return d;
  const { tags, comment, ...rest } = d;
  const { authors, sources } = creditsOf(tags);
  const out = { ...rest };
  if (authors.length) out.authors = authors;
  if (sources.length) out.sources = sources;
  const featured = featuredOf(comment);
  if (featured != null) out.featured = featured;
  return out;
}

/**
 * A page's saveDeck, savePrecon or precon check as Socket Forge takes it: `formats`, `authors`, `sources`,
 * `tokenArt` and `featured` become the deck's `tags` (and `comment`), starting from `base`, the tags the deck
 * has now. A field left out keeps the deck's own. Throws RangeError for a bad value.
 */
export function forServer(m, base = []) {
  const { formats, authors, sources, tokenArt, featured, ...rest } = m;
  let tags = [...base];
  if (formats !== undefined) tags = withFormats(tags, formats);
  tags = withCredits(tags, authors ?? null, sources ?? null);
  if (tokenArt !== undefined && tokenArt !== null) tags = withTokenArt(tags, tokenArt);
  const out = { ...rest, tags };
  const comment = commentFor(formats ?? formatsOf(tags), featured);
  if (comment !== undefined) out.comment = comment;
  return out;
}
