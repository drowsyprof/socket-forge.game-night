// The mobile view's own settings on this device: how big the board's cards are.
import { reactive, watch } from 'vue';

export const CARD_SIZES = [48, 60, 74, 92];
const KEY = 'gn-mobile';

/** The settings kept, with anything missing or unknown put back to its default. */
export function prefsFrom(saved) {
  const size = CARD_SIZES.includes(saved?.cardH) ? saved.cardH : CARD_SIZES[1];
  return { cardH: size };
}

/** One step bigger (+1) or smaller (-1), staying within the sizes. */
export function stepSize(h, dir) {
  const i = Math.max(0, CARD_SIZES.indexOf(h));
  return CARD_SIZES[Math.min(CARD_SIZES.length - 1, Math.max(0, i + dir))];
}

function load() {
  try { return prefsFrom(JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { return prefsFrom(null); }
}
export const mobilePrefs = reactive(load());
watch(mobilePrefs, p => { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* storage unavailable */ } });
