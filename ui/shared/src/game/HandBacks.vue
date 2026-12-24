<script setup>
import { computed } from 'vue';

// An opponent's hand as a fan of card backs, with the count when there are more than shown.
// compact: always show the count, since the fan is small.
const props = defineProps({ player: { type: Object, required: true }, compact: Boolean });
const backs = computed(() => Math.min(props.player.counts.Hand ?? 0, 9));
</script>

<template>
  <div class="handbacks" :class="{ compact }" :data-pile="`${player.id}:Hand`" :title="`${player.counts.Hand} cards in hand`">
    <span v-for="i in backs" :key="i" class="back" :style="{ transform: `rotate(${(i - (backs + 1) / 2) * 5}deg)` }"></span>
    <b v-if="compact || player.counts.Hand > 9">{{ player.counts.Hand }}</b>
  </div>
</template>
