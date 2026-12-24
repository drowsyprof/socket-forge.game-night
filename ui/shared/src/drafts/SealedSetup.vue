<script setup>
import { ref, computed, watch } from 'vue';
import { store } from '../store.js';
import { startSealed } from './actions.js';
import SceneChoice from '../lobby/SceneChoice.vue';

// Jumpstart: one of Forge's products, whose packets make the decks. Forge asks the player for theirs.
const choices = computed(() => store.blocks.map(b => ({ name: b.name, sub: `Choose ${b.packs} of ${b.packets} packets` + (b.missingPackets ? ` (${b.missingPackets} listed by Forge but not defined, left out)` : '') })));
const block = ref(null);
const oppCount = ref(1);
watch(choices, c => { if (!block.value && c.length) block.value = c[0].name; }, { immediate: true });
const start = () => startSealed(block.value, Array(oppCount.value).fill(block.value));
</script>

<template>
  <header class="mhead">
    <button class="mback" @click="store.screen = 'tiles'"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>Back</button>
    <h1>Jumpstart</h1>
    <span class="msub">Choose a Jumpstart product. Forge asks you to choose two themed packets; computer opponents get random ones from the same product.</span>
  </header>
  <div class="mbody" style="flex-direction: column">
    <div v-if="!choices.length" class="mempty">Loading from Forge…</div>
    <div v-else class="sealed-grid" role="group" aria-label="Product">
      <button v-for="c in choices" :key="c.name" class="sealed-choice" :class="{ on: c.name === block }" :aria-pressed="c.name === block" @click="block = c.name">
        <b>{{ c.name }}</b><span>{{ c.sub }}</span>
      </button>
    </div>
  </div>
  <footer class="mfoot">
    <span class="msub">Opponents</span>
    <div class="mseg" role="group" aria-label="Opponents"><button v-for="n in [1, 2, 3]" :key="n" :class="{ on: n === oppCount }" :aria-pressed="n === oppCount" @click="oppCount = n">{{ n }}</button></div>
    <span class="grow"></span>
    <SceneChoice />
    <button class="primary" :disabled="!block || !store.connected" @click="start">Deal packets</button>
  </footer>
</template>
