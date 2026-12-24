<script setup>
import { clickCard, payWithMana } from './seatActions.js';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { cardImage } from '../cards/images.js';
import { store } from '../store.js';
import { isWatching, pickX } from './match.js';
import { manualOrbs } from './xpay.js';
import { combatRole, isLand, isCreature, targetSet, chosenSet, meId, input, blockPick, blockOn, players, actionableSet } from './game.js';
import { pauseAutopass } from './priority.js';
import { groupPermanents, groupLands, pickStateOf, attachmentsByHost, shownInRows } from './grouping.js';
import CardTile from '../cards/CardTile.vue';
import ManaOrbs from './ManaOrbs.vue';
import { poolTotal, PAY_INPUTS } from './manaPool.js';
import { fieldCardHeight, landsGap, fitsIn, gapRoom } from './layout.js';
import WaitingRow from './WaitingRow.vue';

// mate: a teammate's board beside yours; its piles are left out (their counts are in its name tag).
// compact: an opponent's column in a 4+ player game; piles above the lands, permanents below.
const props = defineProps({ player: { type: Object, required: true }, opp: Boolean, mate: Boolean, compact: Boolean });
const emit = defineEmits(['zone', 'press']);

// Attackers and blockers are drawn in the combat lane (combat.js). The creature picked to block
// is raised, waiting for the attacker it should block.
// An attached card is drawn beside its host, on whichever battlefield that is (grouping.js attachmentsByHost).
const allPlayers = computed(() => players.value.length ? players.value : [props.player]);
const visible = computed(() => props.player.zones.Battlefield.filter(c => !combatRole.value.attackers.has(c.id) && !combatRole.value.blockers.has(c.id) && shownInRows(c, allPlayers.value)));
const picking = c => blockPick.picking === c.id;
const attachments = computed(() => attachmentsByHost(allPlayers.value));
// Identical permanents share a tile with a count; see grouping.js for when they don't.
const pickState = c => pickStateOf(c, targetSet.value, chosenSet.value) + (picking(c) ? 'p' : '');
const hasAttachments = c => attachments.value.has(c.id);
const creatures = computed(() => groupPermanents(visible.value.filter(c => isCreature(c) && !isLand(c)), { hasAttachments, pickState }));
const others = computed(() => groupPermanents(visible.value.filter(c => !isCreature(c) && !isLand(c)), { hasAttachments, pickState }));
const lands = computed(() => groupLands(visible.value.filter(isLand), { pickState }));
// A pile glows when the current prompt can pick a card from it; clicking opens it to pick.
const hasTarget = z => (props.player.zones[z] || []).some(c => targetSet.value.has('card:' + c.id));
const top = z => { const cards = props.player.zones[z] || []; return cards[cards.length - 1]; };
// The library's top card, when the server sends it: this seat may look at it (Realmwalker, Future
// Sight). The pile shows it, glows when it can be played, and opens it like the graveyard.
const libraryTop = computed(() => props.player.zones.Library?.[0] ?? null);
const libraryPlayable = computed(() => !!libraryTop.value && actionableSet.value.has(libraryTop.value.id));
function click(c) { pauseAutopass(); if (!blockOn(c.id)) clickCard(c.id); }
// Your own pool: the mana you've put towards the cost you're paying, and paying with a click on an orb.
const mine = computed(() => props.player.id === meId.value);
// While you count a spell's X out (xpay.js), your picked mana is drawn as mana being paid with, and a click on an orb picks or puts back one.
const counting = computed(() => mine.value && !isWatching() ? store.xManual : null);
const orbs = computed(() => counting.value ? manualOrbs(props.player.mana, counting.value) : { mana: props.player.mana, paying: mine.value ? store.state?.paying ?? null : null });
const paying = computed(() => orbs.value.paying);
const spendable = computed(() => mine.value && (!!counting.value || PAY_INPUTS.has(input.value)));
function spend(color, picked) { pauseAutopass(); if (counting.value) pickX(color, picked ? -1 : 1); else payWithMana(color); }

// The board's own card height: the window's, or smaller when its rows wouldn't fit its width
// (layout.js). A compact opponent column's size comes from its parent; its rows shrink from there.
const fieldEl = ref(null);
const size = ref({ width: 0, base: 0 });
let observer = null;
function measure() {
  const el = fieldEl.value;
  if (!el) return;
  const base = parseFloat(getComputedStyle(el.parentElement ?? el).getPropertyValue('--ch')) || 0;
  size.value = { width: el.clientWidth, base };
  measureGap();
}

// Your portrait, with your commanders beside it, sits across your lands row: the row leaves a gap
// there (layout.js landsGap), so neither covers a land or your floating mana.
const backEl = ref(null);
const gap = ref(null);   // { left, right } px from the row's left edge, or null
function portraitRect() {
  const p = document.querySelector('.portrait.mine');
  if (!p) return null;
  let r = null;
  for (const el of p.children) {
    if (el.matches('.handcount, .phasename, .ptags')) continue;
    const b = el.getBoundingClientRect();
    if (!b.width || !b.height) continue;
    r = r ? { left: Math.min(r.left, b.left), right: Math.max(r.right, b.right), top: Math.min(r.top, b.top), bottom: Math.max(r.bottom, b.bottom) }
      : { left: b.left, right: b.right, top: b.top, bottom: b.bottom };
  }
  return r;
}
function measureGap() {
  const row = ownRow.value && backEl.value ? backEl.value.getBoundingClientRect() : null;
  const found = row ? landsGap(row, portraitRect()) : null;
  // after: the row's room past the gap (gapRoom).
  const g = found ? { ...found, after: Math.round(row.width) - found.right } : null;
  if (JSON.stringify(g) !== JSON.stringify(gap.value)) gap.value = g;
}
onMounted(() => {
  measure();
  if (typeof ResizeObserver === 'function' && fieldEl.value) { observer = new ResizeObserver(measure); observer.observe(fieldEl.value); }
  window.addEventListener('resize', measure);
});
onBeforeUnmount(() => { observer?.disconnect(); window.removeEventListener('resize', measure); });
// The portrait group changes with the game (a commander cast or back in the command zone, counters).
watch(() => store.state, () => nextTick(() => requestAnimationFrame(measureGap)));
const piles = computed(() => props.mate ? 0 : 3 + (props.player.counts.Command ? 1 : 0));
const ownRow = computed(() => mine.value && !props.opp && !props.mate && !props.compact);
const pooled = computed(() => !!(poolTotal(props.player.mana) || poolTotal(paying.value)));
// The card height this board's rows fit in. A compact column (side by side) has its piles above
// its rows, not beside them, so only its rows shrink, each column on its own.
// Where your portrait crosses the lands row: the px the lands can't use, and whether they all go before it.
const room = computed(() => gapRoom(gap.value, gap.value?.after ?? 0, size.value.base * 0.95));
const cardH = computed(() => size.value.base ? fieldCardHeight({ base: size.value.base, width: size.value.width, front: creatures.value.length + others.value.length,
  lands: lands.value.length + (pooled.value ? 1 : 0), piles: props.compact ? 0 : piles.value, skip: room.value.skip }) : 0);
const fitted = computed(() => {
  const c = cardH.value;
  return c && c < size.value.base ? { '--ch': c + 'px', '--chs': c * 0.6 + 'px' } : null;
});
// With a gap: the lands (and then the mana, counted as one more land) that fit before it, the rest after it.
const ROW_GAP = 8;   // .row's gap (style.css)
const beforeGap = computed(() => !gap.value ? 0 : room.value.allBefore ? lands.value.length + (pooled.value ? 1 : 0)
  : fitsIn(lands.value.length + (pooled.value ? 1 : 0), gap.value.left, cardH.value * 0.95, ROW_GAP));
const landsBefore = computed(() => lands.value.slice(0, beforeGap.value));
const landsAfter = computed(() => lands.value.slice(beforeGap.value));
const orbsBefore = computed(() => pooled.value && beforeGap.value > lands.value.length);
const fieldStyle = computed(() => props.compact ? null : fitted.value);
const rowsStyle = computed(() => props.compact ? fitted.value : null);
</script>

<template>
  <div ref="fieldEl" class="field" :class="{ opp, mate, compact }" :style="fieldStyle">
    <div class="rows" :class="{ opp }" :style="rowsStyle">
      <div class="row front">
        <div class="creatures">
          <div v-for="g in creatures" :key="g.cards[0].id" class="host">
            <CardTile v-for="a in attachments.get(g.cards[0].id) || []" :key="a.id" :card="a" variant="land" class="attached" @click="click(a)" />
            <CardTile :card="g.cards[0]" :count="g.cards.length" variant="tile" :class="{ picking: picking(g.cards[0]) }" @click="click(g.cards[0])" @pointerdown="e => emit('press', g.cards[0], e)" />
          </div>
        </div>
        <div class="others">
          <div v-for="g in others" :key="g.cards[0].id" class="host">
            <CardTile v-for="a in attachments.get(g.cards[0].id) || []" :key="a.id" :card="a" variant="land" class="attached" @click="click(a)" />
            <CardTile :card="g.cards[0]" :count="g.cards.length" variant="tile" @click="click(g.cards[0])" />
          </div>
        </div>
      </div>
      <div v-if="gap" ref="backEl" class="row back split">
        <div class="landside" :style="{ width: `${gap.left}px` }">
          <CardTile v-for="g in landsBefore" :key="g.cards[0].id" :card="g.cards[0]" :count="g.cards.length" variant="land" @click="click(g.cards[0])" />
          <ManaOrbs v-if="orbsBefore" :mana="orbs.mana" :paying="paying" :spendable="spendable" :pickable="!!counting" @spend="spend" />
        </div>
        <div class="landside" :style="{ marginLeft: `${gap.right - gap.left - ROW_GAP}px` }">
          <CardTile v-for="g in landsAfter" :key="g.cards[0].id" :card="g.cards[0]" :count="g.cards.length" variant="land" @click="click(g.cards[0])" />
          <ManaOrbs v-if="!orbsBefore" :mana="orbs.mana" :paying="paying" :spendable="spendable" :pickable="!!counting" @spend="spend" />
        </div>
      </div>
      <div v-else ref="backEl" class="row back">
        <CardTile v-for="g in lands" :key="g.cards[0].id" :card="g.cards[0]" :count="g.cards.length" variant="land" @click="click(g.cards[0])" />
        <ManaOrbs :mana="orbs.mana" :paying="paying" :spendable="spendable" :pickable="!!counting" @spend="spend" />
      </div>
    </div>
    <div v-if="!mate" class="pilecol">
      <div class="piles">
        <div class="pile library" :class="{ top: libraryTop, actionable: libraryPlayable, valid: hasTarget('Library') }" :data-pile="`${player.id}:Library`" :title="libraryTop ? `Library: ${libraryTop.name} on top` : 'Library'"
          :style="cardImage(libraryTop) ? { backgroundImage: `url(${cardImage(libraryTop)})` } : {}" @click="libraryTop && emit('zone', 'Library')"><b>{{ player.counts.Library }}</b><span>Library</span></div>
        <div class="pile" :class="{ valid: hasTarget('Graveyard') }" :data-pile="`${player.id}:Graveyard`" :style="cardImage(top('Graveyard')) ? { backgroundImage: `url(${cardImage(top('Graveyard'))})` } : {}" @click="emit('zone', 'Graveyard')"><b>{{ player.counts.Graveyard }}</b><span>Graveyard</span></div>
        <div class="pile" :class="{ valid: hasTarget('Exile') }" :data-pile="`${player.id}:Exile`" @click="emit('zone', 'Exile')"><b>{{ player.counts.Exile }}</b><span>Exile</span></div>
        <div v-if="player.counts.Command" class="pile" :data-pile="`${player.id}:Command`" @click="emit('zone', 'Command')"><b>{{ player.counts.Command }}</b><span>Command</span></div>
      </div>
      <WaitingRow :player="player" />
    </div>
  </div>
</template>
