<script setup>
import { payWithMana } from '../../shared/src/game/seatActions.js';
// One player's battlefield on the mobile view: creatures, other permanents and lands in rows that
// wrap and scroll, with the player's piles in a bar along the edge. Cards take no clicks here:
// the match screen's touch handling (lift.js) zooms or lifts whatever data-card is pressed.
import { computed, nextTick, ref, watch } from 'vue';
import { store } from '../../shared/src/store.js';
import { isWatching, pickX } from '../../shared/src/game/match.js';
import { combatRole, isLand, isCreature, targetSet, chosenSet, actionableSet, meId, input, blockPick, players } from '../../shared/src/game/game.js';
import { waitingInExile, waitingLabel } from '../../shared/src/game/exiled.js';
import { rulesCards, variantDecks, commandPieces } from '../../shared/src/lobby/variants.js';
import { pieceChip, steadyLands } from '../../shared/src/game/oneBoard.js';
import { lookUnder } from '../../shared/src/game/matchView.js';
import { groupPermanents, groupLands, pickStateOf, attachmentsByHost, shownInRows } from '../../shared/src/game/grouping.js';
import { manualOrbs } from '../../shared/src/game/xpay.js';
import { PAY_INPUTS } from '../../shared/src/game/manaPool.js';
import { pauseAutopass } from '../../shared/src/game/priority.js';
import CardTile from '../../shared/src/cards/CardTile.vue';
import ManaOrbs from '../../shared/src/game/ManaOrbs.vue';

const props = defineProps({ player: { type: Object, required: true }, top: Boolean });
const emit = defineEmits(['zone']);

const all = computed(() => players.value.length ? players.value : [props.player]);
const visible = computed(() => props.player.zones.Battlefield.filter(c => !combatRole.value.attackers.has(c.id) && !combatRole.value.blockers.has(c.id) && shownInRows(c, all.value)));
const attachments = computed(() => attachmentsByHost(all.value));
const pickState = c => pickStateOf(c, targetSet.value, chosenSet.value) + (blockPick.picking === c.id ? 'p' : '');
const hasAttachments = c => attachments.value.has(c.id);
const creatures = computed(() => groupPermanents(visible.value.filter(c => isCreature(c) && !isLand(c)), { hasAttachments, pickState }));
const others = computed(() => groupPermanents(visible.value.filter(c => !isCreature(c) && !isLand(c)), { hasAttachments, pickState }));
const lands = computed(() => steadyLands(groupLands(visible.value.filter(isLand), { pickState })));
const rows = computed(() => {
  const r = [{ key: 'creatures', groups: creatures.value, variant: 'tile' }, { key: 'others', groups: others.value, variant: 'tile' }, { key: 'lands', groups: lands.value, variant: 'land' }];
  // Both boards lay their rows out bottom-up (mobile.css, column-reverse), so a board that overflows
  // starts scrolled to its first row: on your board your lands and mana, beside your hand; on the
  // top board the other player's creatures, beside the middle, with their lands at the far edge.
  return props.top ? r : r.reverse();
});

// Your floating mana, and paying with a tap on an orb (as Battlefield.vue).
const mine = computed(() => props.player.id === meId.value);
const counting = computed(() => mine.value && !isWatching() ? store.xManual : null);
const orbs = computed(() => counting.value ? manualOrbs(props.player.mana, counting.value) : { mana: props.player.mana, paying: mine.value ? store.state?.paying ?? null : null });
const spendable = computed(() => mine.value && (!!counting.value || PAY_INPUTS.has(input.value)));
// The orbs show with no lands too: Spirit Guides, Lotus Petal and rituals float mana without one.
const showOrbs = computed(() => mine.value && (Object.keys(orbs.value.mana ?? {}).length > 0 || !!counting.value));
function spend(color, picked) { pauseAutopass(); if (counting.value) pickX(color, picked ? -1 : 1); else payWithMana(color); }

const hasTarget = z => (props.player.zones[z] || []).some(c => targetSet.value.has('card:' + c.id));
// A pile with a card you can play now (flashback, a commander, the library's top card) is lit.
const hasPlay = z => (props.player.zones[z] || []).some(c => actionableSet.value.has(c.id));
// The format's rules cards (the Horde's) are a pile of their own, out of the Command count.
const rules = computed(() => rulesCards(props.player).length);
const libraryTop = computed(() => props.player.zones.Library?.[0] ?? null);
const piles = computed(() => [
  ['Library', props.player.counts.Library], ['Graveyard', props.player.counts.Graveyard], ['Exile', props.player.counts.Exile],
  ...(props.player.counts.Command - rules.value > 0 ? [['Command', props.player.counts.Command - rules.value]] : []),
  ...(rules.value ? [['Rules', rules.value]] : []),
]);
const decksLeft = computed(() => variantDecks(props.player));
// The plane you're on, schemes in motion, the Vanguard avatar and the planar die, in view as chips
// (the desktop's pieces beside the portrait). A tap opens one, with Roll or Play when Forge allows it.
// The plane or phenomenon sits in its planar controller's command zone, but every player is on it:
// your own bar shows it too, whoever's zone holds it.
const pieces = computed(() => {
  const own = commandPieces(props.player);
  if (!mine.value) return own;
  const shared = all.value.filter(p => p.id !== props.player.id).flatMap(p => commandPieces(p)).filter(c => c.piece === 'plane' || c.piece === 'phenomenon');
  return [...shared, ...own];
});
// Exiled cards that wait to be played or to come back: suspended, foretold, plotted, on an adventure.
const waiting = computed(() => waitingInExile(props.player));
const empty = computed(() => !visible.value.length);

// Your board scrolls to the row the decision is about: creatures to attack or block with, lands to pay.
const rowEls = ref({});
const FOCUS_ROW = { InputAttack: 'creatures', InputBlock: 'creatures', InputPayMana: 'lands', InputPayManaOfCostPayment: 'lands' };
watch(input, async i => {
  const key = mine.value && FOCUS_ROW[i];
  if (!key) return;
  await nextTick();
  rowEls.value[key]?.scrollIntoView?.({ block: 'nearest' });
}, { immediate: true });
</script>

<template>
  <div class="mb-board" :class="{ top }" data-drop="table">
    <div class="mb-rows">
      <template v-for="r in rows" :key="r.key">
        <div v-if="r.groups.length || (r.key === 'lands' && showOrbs)" :ref="el => { rowEls[r.key] = el; }" class="mb-row" :class="r.key">
          <div v-for="g in r.groups" :key="g.cards[0].id" class="host mb-host">
            <CardTile v-for="a in attachments.get(g.cards[0].id) || []" :key="a.id" :card="a" variant="land" class="attached" />
            <CardTile :card="g.cards[0]" :count="g.cards.length" :variant="r.variant" :class="{ picking: blockPick.picking === g.cards[0].id }" />
          </div>
          <ManaOrbs v-if="r.key === 'lands' && mine" :mana="orbs.mana" :paying="orbs.paying" :spendable="spendable" :pickable="!!counting" @spend="spend" />
        </div>
      </template>
      <div v-if="empty && !showOrbs" class="mb-empty">No permanents</div>
    </div>
    <div class="mb-piles">
      <!-- Cards waiting in exile, with why and a suspended card's time counters (exiled.js): a tap opens
           the card (lift.js reads data-card), with Play or Cast when Forge allows it. -->
      <button v-for="c in pieces" :key="'p' + c.id" class="mb-pile mb-piece" :class="[c.piece, { playable: actionableSet.has(c.id) }]" :data-card="c.id">
        <em>{{ pieceChip(c).kind }}</em>{{ pieceChip(c).name }}</button>
      <button v-for="c in waiting" :key="c.id" class="mb-pile mb-wait" :class="[c.exiledFor, { playable: actionableSet.has(c.id) }]" :data-card="c.id">
        <em>{{ waitingLabel(c) }}</em>{{ lookUnder(c).name || 'a card' }}</button>
      <button v-for="[z, n] in piles" :key="z" class="mb-pile" :class="{ valid: hasTarget(z), playable: hasPlay(z), seen: z === 'Library' && libraryTop, shut: z === 'Library' && !libraryTop }"
        :disabled="z === 'Library' && !libraryTop" :title="z === 'Library' && libraryTop ? 'The top card: tap to read it' : null" @click="emit('zone', z)">
        <b>{{ n }}</b>{{ z === 'Graveyard' ? 'Grave' : z }}<em v-if="z === 'Library' && libraryTop" class="top">{{ libraryTop.name }}</em></button>
      <span v-for="d in decksLeft" :key="d.zone" class="mb-pile shut"><b>{{ d.n }}</b>{{ d.label }}</span>
    </div>
  </div>
</template>
