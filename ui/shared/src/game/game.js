// Derived views of the latest game state for the current seat.
import { clickCard } from './seatActions.js';
import { combatRoles, blockClick } from './combat.js';
import { computed, reactive, watch } from 'vue';
import { store } from '../store.js';

export const PHASES = [
  ['UNTAP', 'Untap'], ['UPKEEP', 'Upkeep'], ['DRAW', 'Draw'], ['MAIN1', 'Main 1'],
  ['COMBAT_BEGIN', 'Beginning of combat'], ['COMBAT_DECLARE_ATTACKERS', 'Declare attackers'],
  ['COMBAT_DECLARE_BLOCKERS', 'Declare blockers'], ['COMBAT_FIRST_STRIKE_DAMAGE', 'First strike damage'],
  ['COMBAT_DAMAGE', 'Combat damage'], ['COMBAT_END', 'End of combat'], ['MAIN2', 'Main 2'],
  ['END_OF_TURN', 'End step'], ['CLEANUP', 'Cleanup'],
];
export const PHASE_NAME = Object.fromEntries(PHASES);
export const COLORS = ['#3d6fb8', '#b8523d', '#6a9b3f', '#8a5bb8', '#b8913d', '#3db8a6'];

export const game = computed(() => store.state?.board ?? null);
export const meId = computed(() => store.state?.me ?? null);
export const players = computed(() => game.value?.players ?? []);
export const me = computed(() => players.value.find(p => p.id === meId.value) ?? null);
// Forge says who each player's opponents are. In team games the rest are teammates.
export const opponents = computed(() => {
  const ids = me.value?.opponents;
  return players.value.filter(p => p.id !== meId.value && (!ids || ids.includes(p.id)));
});
export const teammates = computed(() => {
  const ids = me.value?.opponents;
  return ids ? players.value.filter(p => p.id !== meId.value && !ids.includes(p.id)) : [];
});

// Commander games: every commander's card id, and its owner, for crowns, tax and commander damage.
export const commanderOwner = computed(() => {
  const map = new Map();
  for (const p of players.value) for (const id of p.commanders ?? []) map.set(id, p);
  return map;
});
/** Commander tax: {2} more for each time the commander was cast from the command zone. */
export function commanderTax(card) {
  const owner = commanderOwner.value.get(card.id);
  return owner ? 2 * (owner.commanderCasts?.[card.id] ?? 0) : 0;
}
/** Commander damage a player has taken, by commander, largest first: [{ card, owner, n }]. */
export function commanderDamage(player) {
  return Object.entries(player.commanderDamage ?? {})
    .map(([id, n]) => ({ card: cardsById.value.get(+id) ?? { id: +id, name: 'Commander' }, owner: commanderOwner.value.get(+id), n }))
    .sort((a, b) => b.n - a.n);
}
export const playerColor = id => COLORS[Math.max(0, players.value.findIndex(p => p.id === id)) % COLORS.length];

export const cardsById = computed(() => {
  const map = new Map();
  for (const p of players.value) for (const z of Object.values(p.zones)) for (const c of z) map.set(c.id, c);
  for (const s of game.value?.stack ?? []) if (s.source) map.set(s.source.id, s.source);
  return map;
});

export const selection = computed(() => game.value?.selection ?? { targets: [], chosen: [], actionable: [] });
// While declaring attackers, Forge marks only the player being attacked, but clicking any
// opponent (or their planeswalker or battle) makes it the one new attackers go at, as in Forge's
// desktop client. So every opponent still in the game is a target.
export const targetSet = computed(() => {
  const set = new Set(selection.value.targets);
  if (input.value === 'InputAttack') for (const p of opponents.value) if (!p.lost) set.add('player:' + p.id);
  return set;
});
export const chosenSet = computed(() => new Set(selection.value.chosen));
export const actionableSet = computed(() => new Set(selection.value.actionable));

/** The current Forge input for this seat, from the prompt. */
export const input = computed(() => store.prompt?.input ?? null);
const SELECTING = new Set(['InputSelectTargets', 'InputSelectCardsFromList', 'InputSelectEntitiesFromList', 'InputBlock', 'InputSelectCardsForConvokeOrImprovise']);
export const selecting = computed(() => SELECTING.has(input.value) && selection.value.targets.length > 0);

export function cardClasses(c) {
  const ref = 'card:' + c.id;
  return {
    tapped: c.tapped,
    sick: c.sick && c.zone === 'Battlefield',
    back: c.hidden,
    valid: targetSet.value.has(ref) && !chosenSet.value.has(ref),
    chosen: chosenSet.value.has(ref),
    actionable: !selecting.value && actionableSet.value.has(c.id) && !targetSet.value.has(ref),
  };
}

export function isLand(c) { return /\bLand\b/.test(c.type || ''); }
export function isCreature(c) { return c.power != null; }

/** Attackers and blockers (combat.js): both move to the lane, each blocker beside its attacker. */
export const combatRole = computed(() => combatRoles(game.value?.combat));

// Declaring blockers (combat.js blockClick): the creature picked to block, waiting for its attacker,
// and an attacker clicked first, as Forge's own order has it. Both clear when the prompt moves on.
export const blockPick = reactive({ picking: null, attacker: null });
watch(() => store.prompt?.input, i => { if (i !== 'InputBlock') { blockPick.picking = null; blockPick.attacker = null; } });

/** A click on a card while declaring blockers. Returns false when it isn't one, for a plain click. */
export function blockOn(id) {
  if (store.prompt?.input !== 'InputBlock') return false;
  const mine = me.value?.zones.Battlefield ?? [];
  const r = blockClick({
    attackers: (game.value?.combat?.attackers ?? []).map(a => a.card),
    blockers: combatRole.value.blockers,
    own: c => mine.some(x => x.id === c && isCreature(x)),
    picking: blockPick.picking, attacker: blockPick.attacker,
  }, id);
  blockPick.picking = r.picking;
  blockPick.attacker = r.attacker;
  for (const c of r.send) clickCard(c);
  return true;
}
