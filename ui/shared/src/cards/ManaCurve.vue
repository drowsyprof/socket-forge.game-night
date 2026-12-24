<script setup>
import { computed } from 'vue';
import { curve } from '../decks/deckEdit.js';

// A small mana curve of cards that aren't lands (deckEdit.js curve): copies at 0, 1... 6 and 7+.
const props = defineProps({ cards: { type: Array, default: () => [] } });
const bars = computed(() => curve(props.cards));
const top = computed(() => Math.max(1, ...bars.value));
const label = i => (i === 7 ? '7+' : String(i));
</script>

<template>
  <div class="mc" :title="`Mana curve: ${bars.map((n, i) => `${label(i)}: ${n}`).join(', ')}`" aria-hidden="true">
    <span v-for="(n, i) in bars" :key="i" class="mc-bar"><span :style="{ height: `${(n / top) * 100}%` }"></span><small>{{ label(i) }}</small></span>
  </div>
</template>

<style scoped>
.mc { display: flex; align-items: flex-end; gap: 3px; height: 36px; }
.mc-bar { width: 12px; height: 100%; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; }
.mc-bar span { width: 100%; background: var(--m-accent); border-radius: 2px 2px 0 0; min-height: 1px; }
.mc-bar small { font-size: 9px; color: var(--m-dim); line-height: 1.2; }
</style>
