<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { store } from '../store.js';
import TileArt from './TileArt.vue';
import { fanSlots, step, TIPS } from './menu.js';

// The card fan: menu entries as tall art cards, the focused one raised in the middle.
// Arrow keys or a click on a side card move the focus; Enter or a click on the middle card opens it.
const props = defineProps({ entries: { type: Array, required: true } });
const emit = defineEmits(['open']);
const focus = ref(0);
const slots = computed(() => fanSlots(props.entries.length, focus.value).map(s => ({ ...s, entry: props.entries[s.index] })));
const current = computed(() => props.entries[focus.value]);
const tip = TIPS[Math.floor(Math.random() * TIPS.length)];

function move(d) { focus.value = step(focus.value, d, props.entries.length); }
function click(s) {
  if (s.offset !== 0) { focus.value = s.index; return; }
  if (s.entry.go) emit('open', s.entry);
}
function onKey(e) {
  if (store.asks.length) return;
  if (e.key === 'ArrowLeft') move(-1);
  else if (e.key === 'ArrowRight') move(1);
  else if (e.key === 'Enter' && current.value.go && !(e.target instanceof HTMLButtonElement)) emit('open', current.value);
  else return;
  e.preventDefault();
}
onMounted(() => window.addEventListener('keydown', onKey));
onUnmounted(() => window.removeEventListener('keydown', onKey));
</script>

<template>
  <div class="fan">
    <div class="fan-row" data-pad-keys="left right">
      <button class="fan-arrow" aria-label="Previous" @click="move(-1)">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
      </button>
      <button v-for="s in slots" :key="s.entry.id" class="fan-card" :class="'d' + Math.abs(s.offset)"
        :aria-label="s.offset === 0 ? (s.entry.go ? `Open ${s.entry.label}` : `${s.entry.label}: ${s.entry.lock}`) : `Show ${s.entry.label}`"
        :aria-disabled="s.offset === 0 && !s.entry.go" :data-pad-home="s.offset === 0 ? '' : null" @click="click(s)">
        <div class="mart"><TileArt :entry="s.entry" /></div>
        <span v-if="s.offset === 0 && !s.entry.go" class="fan-lock">{{ s.entry.lock }}</span>
        <span class="fan-label">{{ s.entry.label }}</span>
      </button>
      <button class="fan-arrow" aria-label="Next" @click="move(1)">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18l6-6-6-6" /></svg>
      </button>
    </div>
    <div class="fan-sub">{{ current.go ? current.sub : `${current.sub} · ${current.lock}` }}</div>
    <div class="fan-tip"><span class="mtag">Tip</span><span>{{ tip }}</span></div>
  </div>
</template>
