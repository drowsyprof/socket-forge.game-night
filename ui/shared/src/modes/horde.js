// A Horde deck's own rules, which are kept in its tags and set in the deck editor: its wave, how many
// of its cards it uses, whether its creatures block, whether it has a hand, and the type of its token
// cards. The table's rules are the Horde mode's options, which the lobby shows as it does any mode's.
import { rulesCards } from '../lobby/variants.js';

export const WAVES = [['tokens', 'Reveal until a non-token card'], ['uncommon', 'Reveal until an uncommon or better']];
export const BLOCKS = [['none', "Horde creatures can't block"], ['defenders', 'Only Horde creatures with defender block'], ['any', 'Horde creatures may block']];
/** The deck's card counts by number of survivors: 0 for all of them. */
export const LIBRARY = ['library', 'Horde cards used (0: all)', 0, 999];
/** The types a Horde deck's token cards can have (extensions/horde). Creature is ours, the default. */
export const TOKEN_TYPES = ['Creature', 'Artifact', 'Enchantment', 'Instant', 'Sorcery'];

/** A new Horde deck's rules. */
export function defaultDeckRules() {
  return { library: [0, 0, 0, 0], wave: 'tokens', block: 'none', noHand: false, tokenType: 'Creature' };
}

/** The rules cards a Horde deck's rules put in the Horde's command zone (extensions/horde/cards). */
export function deckRuleCards(r) {
  if (!r) return [];
  const out = [r.wave === 'uncommon' ? 'Horde Wave: Until Uncommon' : 'Horde Wave: Tokens and a Card'];
  if (r.block === 'none') out.push("Horde Can't Block");
  if (r.block === 'defenders') out.push('Horde Blocks with Defenders');
  if (r.noHand) out.push('Horde Has No Hand');
  return out;
}

/** A Horde deck's rules in words, one line each. */
export function deckRulesLines(r) {
  if (!r) return [];
  const lib = r.library.every(n => !n) ? 'Uses all its cards' : `Uses ${r.library.map(n => n || 'all').join(', ')} cards for 1, 2, 3, 4 survivors`;
  return [
    WAVES.find(w => w[0] === r.wave)?.[1] ?? r.wave,
    BLOCKS.find(b => b[0] === r.block)?.[1] ?? r.block,
    r.noHand ? 'The Horde has no hand' : 'The Horde has a hand',
    `${r.tokenType} token cards`,
    lib,
  ];
}

/** A Horde deck's rules are whole numbers in range for each number of survivors, and a known token type. */
export function deckRulesProblems(r) {
  const out = [];
  if (!(r?.library?.length === 4 && r.library.every(v => Number.isInteger(v) && v >= LIBRARY[2] && v <= LIBRARY[3]))) out.push(`${LIBRARY[1]}: a whole number from ${LIBRARY[2]} to ${LIBRARY[3]} for each number of survivors.`);
  if (!TOKEN_TYPES.includes(r?.tokenType)) out.push('Choose a type for the token cards.');
  return out;
}

/** Whether a player in a game's state is the Horde: its rules cards (named "Horde ...") are in its command zone. */
export const isHordePlayer = player => rulesCards(player).some(c => c.name?.startsWith('Horde '));
