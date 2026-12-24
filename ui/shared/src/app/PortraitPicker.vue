<script setup>
import { ref } from 'vue';
import { portraitUrl } from '../cards/images.js';

// A person's portrait: one of Forge's player avatars (welcome.portraits), or none. A button with the
// chosen picture opens the grid; `inline` shows the grid itself (the Profile screen).
defineProps({
  modelValue: { type: Number, default: -1 },
  portraits: { type: Array, default: () => [] },
  inline: { type: Boolean, default: false },
  label: { type: String, default: 'Portrait' },
});
const emit = defineEmits(['update:modelValue']);
const open = ref(false);
function choose(i) { emit('update:modelValue', i); open.value = false; }
</script>

<template>
  <div class="pp" :class="{ inline }">
    <button v-if="!inline" type="button" class="pp-now" :aria-label="`${label}: change`" :title="`${label}: change`" :aria-expanded="open" @click="open = !open">
      <img v-if="portraitUrl(modelValue)" :src="portraitUrl(modelValue)" alt="" draggable="false">
      <span v-else>?</span>
    </button>
    <div v-if="inline || open" class="pp-grid" role="listbox" :aria-label="label">
      <button type="button" class="pp-cell none" role="option" :aria-selected="modelValue < 0" :class="{ on: modelValue < 0 }" @click="choose(-1)">None</button>
      <button v-for="p in portraits" :key="p.index" type="button" class="pp-cell" role="option" :aria-selected="modelValue === p.index" :aria-label="`Avatar ${p.index + 1}`"
        :class="{ on: modelValue === p.index }" @click="choose(p.index)"><img :src="portraitUrl(p.index)" alt="" loading="lazy" draggable="false"></button>
    </div>
  </div>
</template>

<style scoped>
.pp { position: relative; display: flex; justify-content: center; }
.pp-now { width: 44px; height: 44px; padding: 0; border-radius: 50%; overflow: hidden; display: grid; place-items: center; }
.pp-now img { width: 100%; height: 100%; object-fit: cover; }
.pp-grid { position: absolute; top: 50px; z-index: 30; width: 296px; max-height: 300px; overflow-y: auto; display: grid; grid-template-columns: repeat(5, 52px); gap: 6px;
  padding: 8px; background: var(--m-panel, #1d1a17); border: 1px solid var(--m-line, #444); border-radius: 10px; box-shadow: 0 8px 24px rgba(0, 0, 0, 0.5); }
.pp.inline { display: block; }
.pp.inline .pp-grid { position: static; width: auto; max-height: none; grid-template-columns: repeat(auto-fill, minmax(64px, 1fr)); box-shadow: none; }
.pp-cell { width: 100%; aspect-ratio: 1; padding: 0; border-radius: 8px; overflow: hidden; border: 2px solid transparent; }
.pp-cell.on { border-color: var(--m-gold, #d8b35a); }
.pp-cell img { width: 100%; height: 100%; object-fit: cover; display: block; }
.pp-cell.none { font-size: 11px; }
</style>
