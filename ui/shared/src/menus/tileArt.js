// Menu tile art chosen in the tile art editor (tile-art.html), kept in tile-art.json.
// menu.js names each tile's card (`art`); the file overrides it by '<menu path>/<entry id>'
// ('main/campaign', 'play/commander/brawl'), with another card (`art`, 'Name|SET') and the
// point of the art to keep in view (`at`, a CSS object-position such as '30% 50%').
// The tiles crop the art to fill them (object-fit: cover), so `at` decides what the crop keeps.

const AT = /^(\d{1,3}(?:\.\d+)?)% (\d{1,3}(?:\.\d+)?)%$/;
const ART = /^[^|]+(\|[A-Za-z0-9]+)?$/;

/** A tile's key in tile-art.json. The main menu's path is 'main'. */
export const tileKey = (path, id) => `${path}/${id}`;

/** The entries with their overrides applied: `art` replaced, `artAt` set. Entries are not changed. */
export function applyTileArt(path, entries, tileArt = {}) {
  return entries.map(e => {
    const o = tileArt[tileKey(path, e.id)];
    if (!o) return e;
    return { ...e, ...(o.art ? { art: o.art } : {}), ...(o.at ? { artAt: o.at } : {}) };
  });
}

/** An `at` as [x, y] percentages; the centre for none or one that isn't 'x% y%'. */
export function parseAt(at) {
  const m = AT.exec(at ?? '');
  return m ? [clamp(+m[1]), clamp(+m[2])] : [50, 50];
}

/** [x, y] as an `at`, rounded; null for the centre, which needs no override. */
export function formatAt([x, y]) {
  const rx = Math.round(clamp(x)), ry = Math.round(clamp(y));
  return rx === 50 && ry === 50 ? null : `${rx}% ${ry}%`;
}

function clamp(n) { return Math.min(100, Math.max(0, n)); }

/**
 * The focus after dragging the art by (dx, dy) pixels in a frame, starting from `at`. The art
 * covers the frame (object-fit: cover), so it overflows on at most one axis; object-position p puts
 * the art's p point at the frame's p point, so moving it by d pixels moves p by d / overflow.
 * An axis that doesn't overflow keeps its value. frame and image are { w, h } in pixels.
 */
export function dragAt(at, dx, dy, frame, image) {
  let [x, y] = parseAt(at);
  if (!image.w || !image.h) return [x, y];
  const s = Math.max(frame.w / image.w, frame.h / image.h);
  const ow = image.w * s - frame.w, oh = image.h * s - frame.h;
  if (ow > 0.5) x = clamp(x - (dx / ow) * 100);
  if (oh > 0.5) y = clamp(y - (dy / oh) * 100);
  return [x, y];
}

/**
 * tile-art.json as the editor sends it, checked: only keys shaped like 'path/id', and only a valid
 * `art` and `at`. Anything else is dropped. Throws when it isn't an object at all.
 */
export function cleanTileArt(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('tile art must be an object');
  const out = {};
  for (const key of Object.keys(data).sort()) {
    const o = data[key];
    if (!/^[\w:.-]+(\/[\w:.-]+)+$/.test(key) || !o || typeof o !== 'object') continue;
    const clean = {};
    if (typeof o.art === 'string' && ART.test(o.art.trim())) clean.art = o.art.trim();
    if (typeof o.at === 'string' && AT.test(o.at) && formatAt(parseAt(o.at))) clean.at = formatAt(parseAt(o.at));
    if (clean.art || clean.at) out[key] = clean;
  }
  return out;
}

/**
 * The overrides worth keeping against menu.js's own art (defaults: key -> 'Name|SET'): an `art`
 * equal to the default is dropped, and so is an override left with nothing.
 */
export function trimTileArt(tileArt, defaults) {
  const out = {};
  for (const [key, o] of Object.entries(cleanTileArt(tileArt))) {
    const clean = { ...o };
    if (clean.art && clean.art === defaults[key]) delete clean.art;
    if (clean.art || clean.at) out[key] = clean;
  }
  return out;
}

/**
 * Scryfall's address for the art of a tile's card ({ name, set }), for a card that Forge doesn't have.
 * It answers with the picture itself.
 */
export function scryfallArt({ name, set }) {
  const of = new URLSearchParams({ exact: name, ...(set ? { set: set.toLowerCase() } : {}), format: 'image', version: 'art_crop' });
  return `https://api.scryfall.com/cards/named?${of}`;
}

const STOP = new Set(['with', 'from', 'your', 'game', 'games', 'deck', 'decks', 'play', 'the', 'and', 'for', 'one', 'own']);

/**
 * Searches the editor offers for a tile (Scryfall syntax): the card's other printings, then each
 * word of the tile's name in card names and in Scryfall's illustration tags (art:).
 */
export function searchIdeas(label, art) {
  const ideas = [];
  const name = art?.split('|')[0];
  if (name) ideas.push({ label: `Other art for ${name}`, q: `!"${name}"` });
  const words = [...new Set((label ?? '').toLowerCase().match(/[a-z]+/g) ?? [])].filter(w => w.length > 2 && !STOP.has(w));
  for (const w of words) ideas.push({ label: `"${w}" in the name`, q: `name:${w}` }, { label: `art shows ${w}`, q: `art:${w}` });
  return ideas;
}
