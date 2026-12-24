// What choosing a card would do now, in words, for the UIs where the player sees it before they do it:
// the mobile one's zoomed card and the controller one's focused card. Mana abilities aren't in Forge's
// `actionable` list, so the server lists them apart (selection.mana).
import { PAY_INPUTS } from './manaPool.js';

/**
 * What a click on the card would do now, or null for nothing.
 * `chosen` is selection.chosen as a Set; `zone` the card's zone.
 */
export function actionLabel(card, { input, targets = new Set(), chosen = new Set(), actionable = new Set(), attackers = new Set(), picking = null, mana = new Set() } = {}) {
  if (!card || card.hidden) return null;
  const ref = 'card:' + card.id;
  // Combat: Forge lists the creatures that can block or attack in `actionable`, or as targets.
  const candidate = targets.has(ref) || actionable.has(card.id);
  if (input === 'InputBlock') {
    if (attackers.has(card.id)) return picking != null ? 'Block this attacker' : null;
    if (picking === card.id) return 'Put back';
    return candidate ? 'Block with this' : null;
  }
  if (input === 'InputAttack' && (candidate || attackers.has(card.id))) return attackers.has(card.id) ? 'Don\'t attack' : 'Attack';
  if (chosen.has(ref) && targets.has(ref)) return 'Unchoose';
  if (targets.has(ref)) return input === 'InputSelectTargets' ? 'Target this' : 'Choose';
  if (actionable.has(card.id)) {
    if (PAY_INPUTS.has(input)) return 'Pay with this';
    // The planar die has no picture; its action rolls it (variants.js pieceLabel).
    if (card.piece === 'planarDie') return 'Roll the planar die';
    // Your own face-down card: a morph or manifest turns face up, a foretold card is cast from exile.
    if (card.faceDown) return card.zone === 'Battlefield' ? 'Turn face up' : 'Cast';
    if (card.zone !== 'Battlefield' && /\bLand\b/.test(card.type || '')) return 'Play land';
    if (card.zone === 'Hand') return 'Cast';
    return card.zone === 'Battlefield' ? 'Activate' : 'Play';
  }
  // A mana ability: Forge asks which one when the card has more than one.
  if (mana.has(card.id)) return 'Add mana';
  return null;
}

/**
 * The card that a click acts on. The screen shows the front of your own face-down card
 * (matchView.js lookUnder), but what Forge lets you do is the face-down card's: test that one.
 */
export function actingCard(raw) {
  if (!raw) return null;
  return raw.hidden && raw.face ? { ...raw, hidden: false } : raw;
}
