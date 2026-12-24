// What the board shows of Garruk's side in Hunted by Garruk.
import { rulesCards } from '../lobby/variants.js';

/** Our rules card for the challenge, in Garruk's command zone. */
export const GARRUK_RULES = 'Hunted by Garruk';

/** Whether a player in a game's state is Garruk's: our rules card is in their command zone. */
export const isGarrukPlayer = player => rulesCards(player).some(c => c.name === GARRUK_RULES);

/** Garruk the Slayer's loyalty on a player's battlefield, which is what counts on Garruk's side; 0 once he has left. */
export function garrukLoyalty(player) {
  const g = (player?.zones?.Battlefield ?? []).find(c => c.name === 'Garruk the Slayer');
  const key = Object.keys(g?.counters ?? {}).find(k => /^loyal/i.test(k));
  return key ? g.counters[key] : 0;
}
