<script setup>
import { computed } from 'vue';
import { cardImage } from './images.js';
import { columns, keyOf } from '../decks/deckEdit.js';

// Cards in mana value columns, lands last, each column a stack of card images showing their title
// bars, as Arena lays out a draft's picks and a limited deck. Used by the draft (DraftScreen) and
// the limited deck builder (LimitedBuilder); the columns come from deckEdit.js, as in the deck editor.
const props = defineProps({
  cards: { type: Array, default: () => [] },  // [{ ...card, count }]
  empty: { type: String, default: '' },
  hint: { type: String, default: '' },       // the title of each card: what clicking it does
});
const emit = defineEmits(['pick', 'hover', 'unhover']);
const cols = computed(() => columns(props.cards));
</script>

<template>
  <div class="pc-cols">
    <div v-if="!cols.length" class="pc-none">{{ empty }}</div>
    <div v-for="col in cols" :key="col.id" class="pc-col">
      <div class="pc-head">{{ col.label }} <span>{{ col.count }}</span></div>
      <div class="pc-stack">
        <button v-for="c in col.cards" :key="keyOf(c)" class="pc-card" :title="hint ? `${c.name}: ${hint}` : c.name"
          @click="emit('pick', c)" @mouseenter="emit('hover', c, $event)" @mouseleave="emit('unhover')">
          <img :src="cardImage(c)" :alt="c.name" draggable="false" loading="lazy">
          <span v-if="c.count > 1" class="pc-n">×{{ c.count }}</span>
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.pc-cols { display: flex; gap: 10px; align-items: flex-start; overflow-x: auto; padding-bottom: 6px; }
.pc-none { color: var(--m-dim); font-size: 13px; padding: 8px 4px; }
.pc-col { flex: 0 0 var(--pc-w, 132px); display: flex; flex-direction: column; gap: 4px; }
.pc-head { display: flex; justify-content: space-between; font-size: 12px; letter-spacing: .08em; text-transform: uppercase; color: var(--m-dim); padding: 0 4px; }
.pc-stack { display: flex; flex-direction: column; }
/* Each card shows its title bar; the last shows whole. A hovered card comes to the front. */
.mui .pc-card { position: relative; padding: 0; min-height: 0; border: none; background: none; border-radius: 7px; line-height: 0; cursor: pointer; }
.pc-card + .pc-card { margin-top: calc(var(--pc-w, 132px) * -1.393 + 26px); }
.pc-card img { width: 100%; aspect-ratio: 488 / 680; object-fit: cover; border-radius: 7px; background: var(--m-line); box-shadow: 0 -2px 6px rgba(0, 0, 0, .45); }
.pc-card:hover { z-index: 2; }
.pc-card:hover img { outline: 2px solid var(--m-accent); }
.pc-n { position: absolute; right: 6px; top: 4px; line-height: 1.3; background: rgba(10, 10, 14, .85); color: #f0e3c2; border-radius: 9px; padding: 0 6px; font-size: 12px; font-weight: 700; }
</style>
