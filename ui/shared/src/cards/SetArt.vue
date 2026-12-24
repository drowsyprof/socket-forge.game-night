<script setup>
import { ref, watch } from 'vue';
import { fileUrl } from '../connection.js';
import { iconUrl } from '../drafts/draftChoices.js';

// A set's picture for a set choice: its booster pack, where the server has one (`pack`, Forge's
// booster pictures), else its Scryfall set symbol (`icon`), else the name's first letter.
const props = defineProps({
  pack: { type: String, default: null },
  icon: { type: String, default: null },
  name: { type: String, default: '' },
});
const failed = ref(false);
watch(() => props.pack, () => { failed.value = false; });
</script>

<template>
  <span class="set-art" aria-hidden="true">
    <img v-if="pack && !failed" :src="fileUrl(pack)" alt="" loading="lazy" draggable="false" @error="failed = true">
    <span v-else-if="icon" class="set-art-icon" :style="{ '--icon': `url(${iconUrl(icon)})` }"></span>
    <span v-else class="set-art-letter">{{ name.slice(0, 1) }}</span>
  </span>
</template>

<style scoped>
.set-art { display: flex; align-items: center; justify-content: center; width: 100%; height: 100%; }
.set-art img { display: block; width: 100%; height: 100%; object-fit: contain; filter: drop-shadow(0 4px 8px rgba(0, 0, 0, 0.45)); }
.set-art-icon { width: 56%; height: 56%; background: currentColor; -webkit-mask: var(--icon) center / contain no-repeat; mask: var(--icon) center / contain no-repeat; opacity: 0.85; }
.set-art-letter { font-family: var(--m-display); font-size: 2.4em; color: var(--m-dim); }
</style>
