<script setup>
import { clickCard } from './seatActions.js';
import { computed } from 'vue';
import { blockOn } from './game.js';
import { pauseAutopass } from './priority.js';
import { waitingInExile, waitingLabel, perRow, crowded } from './exiled.js';
import CardTile from '../cards/CardTile.vue';

// A player's exiled cards that wait to be played or to come back (exiled.js), as small cards in up
// to two rows that fill the width they are given: under the piles (Battlefield), or in a side
// board's name tag (SeatBoard). They are still in exile, and counted in the exile pile.
const props = defineProps({ player: { type: Object, required: true } });
const waiting = computed(() => waitingInExile(props.player));
const style = computed(() => ({ '--per': perRow(waiting.value.length) }));
function click(c) { pauseAutopass(); if (!blockOn(c.id)) clickCard(c.id); }
</script>

<template>
  <div v-if="waiting.length" class="waiting" :class="{ crowded: crowded(waiting.length) }" :style="style" title="In exile">
    <div v-for="c in waiting" :key="c.id" class="host exiled" :class="c.exiledFor" :title="waitingLabel(c)">
      <CardTile :card="c" variant="tile" @click="click(c)" />
      <span class="why">{{ waitingLabel(c) }}</span>
    </div>
  </div>
</template>
