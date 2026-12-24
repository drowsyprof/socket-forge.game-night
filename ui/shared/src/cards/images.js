// Where a card's picture comes from: the server, which keeps Forge's picture cache. Forge downloads
// each picture once. A token that Forge has no picture for is looked up on Scryfall.
import { reactive } from 'vue';
import { fileUrl } from '../connection.js';

/**
 * The address of a card's picture, or null without one. `version` 'art_crop' is the art alone.
 * Cards in a game have Forge's picture key (`img`). Others are found by name and set. A card with only
 * its art (`artOnly`) has no whole picture: DrawnCard.vue draws it.
 */
export function cardImage(card, version = 'normal') {
  if (!card || card.hidden || !card.name || (card.artOnly && version !== 'art_crop')) return null;
  const key = card.img ?? (card.token ? null : `c:${card.name}${card.set ? `|${card.set}` : ''}`);
  if (!key) return null;
  return fileUrl(`/img?key=${encodeURIComponent(key)}${version === 'art_crop' ? '&crop=1' : ''}`);
}

const KEPT = 'gn-token-art';
const found = reactive({});
let kept = {};
try { kept = JSON.parse(localStorage.getItem(KEPT) ?? '{}'); } catch { /* this browser keeps nothing */ }

/** A token's picture from Scryfall, or null while it is looked for and when there is none. */
export function tokenImage(card, version = 'normal') {
  if (!card?.token || card.hidden || !card.name) return null;
  const name = card.name.replace(/ Token$/i, '');
  const key = `${name}|${card.power ?? ''}|${card.toughness ?? ''}`;
  if (!(key in found)) {
    found[key] = kept[key];
    if (!found[key]) findToken(key, name, card.power, card.toughness);
  }
  return found[key]?.[version] ?? null;
}

/** Scryfall finds no tokens by name alone, so this searches for one with the name, and the size when it is known. */
async function findToken(key, name, power, toughness) {
  const searches = [...(power != null ? [`t:token !"${name}" pow=${power} tou=${toughness}`] : []), `t:token !"${name}"`];
  for (const search of searches) {
    try {
      const reply = await fetch(`https://api.scryfall.com/cards/search?unique=art&order=released&dir=desc&q=${encodeURIComponent(search)}`);
      if (!reply.ok) continue;
      const card = (await reply.json()).data?.[0];
      const at = card?.image_uris ?? card?.card_faces?.[0]?.image_uris;
      if (!at) continue;
      found[key] = kept[key] = { normal: at.normal, art_crop: at.art_crop };
      try { localStorage.setItem(KEPT, JSON.stringify(kept)); } catch { /* this browser keeps nothing */ }
      return;
    } catch { /* offline */ }
  }
  found[key] = null;
}

/** The picture of a whole card, tokens included. */
export const fullImage = card => cardImage(card) ?? tokenImage(card);

/** The address of one of Forge's player pictures, by its number, or null for none. */
export const portraitUrl = index => (Number.isInteger(index) && index >= 0 ? fileUrl(`/portrait?i=${index}`) : null);
