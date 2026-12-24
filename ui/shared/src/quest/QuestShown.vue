<script setup>
import { computed } from 'vue';
import { store } from '../store.js';
import { cardImage } from '../cards/images.js';

// The cards Forge shows outside a game in Quest mode (questCards): a booster bought in the shop,
// a tournament's prizes. One at a time, oldest first.
const shown = computed(() => store.quest.shown[0] ?? null);
</script>

<template>
  <div v-if="shown" class="veil quest-veil">
    <div class="modal">
      <h2>{{ shown.title ?? 'Cards' }}</h2>
      <p v-if="shown.message" class="msub">{{ shown.message }}</p>
      <div class="draft-cards">
        <div v-for="c in shown.cards" :key="c.name + c.set" class="lim-card">
          <img class="draft-card" :src="cardImage(c)" :alt="c.name" :title="c.name">
          <span v-if="c.count > 1" class="lim-count">×{{ c.count }}</span>
        </div>
      </div>
      <div class="foot"><button class="primary" @click="store.quest.shown.shift()">{{ store.quest.shown.length > 1 ? 'Next' : 'Close' }}</button></div>
    </div>
  </div>
</template>
