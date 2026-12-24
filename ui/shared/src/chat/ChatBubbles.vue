<script setup>
import { ref, watch, onBeforeUnmount } from 'vue';
import { store } from '../store.js';

// The newest chat lines from other players, shown for a few seconds while the chat is closed, so a
// taunt across the table is seen without opening it. Clicking one opens the chat (emits `open`).
const emit = defineEmits(['open']);
const props = defineProps({ hidden: Boolean });
const SHOW_MS = 7000;
const shown = ref([]);
const timers = new Set();

// Lines already in the chat when the table opened (the welcome's) are history, not news. (Comparing
// with the previous last id missed the table's first line, which has none before it.)
let seenId = store.chat.at(-1)?.id ?? 0;
watch(() => store.chat.at(-1)?.id, id => {
  const l = store.chat.at(-1);
  const fresh = l && l.id > seenId;
  seenId = id ?? seenId;
  if (!fresh || props.hidden) return;
  if (l.from?.id === store.player) return;
  shown.value = [...shown.value, l].slice(-3);
  const t = setTimeout(() => { shown.value = shown.value.filter(x => x.id !== l.id); timers.delete(t); }, SHOW_MS);
  timers.add(t);
});
watch(() => props.hidden, h => { if (h) shown.value = []; });
onBeforeUnmount(() => { for (const t of timers) clearTimeout(t); });
</script>

<template>
  <div class="chatbubbles" aria-live="polite">
    <button v-for="l in shown" :key="l.id" class="chatbubble" title="Open the chat" @click="emit('open')"><b>{{ l.from?.name }}</b> {{ l.text }}</button>
  </div>
</template>

<style>
.chatbubbles { display: flex; flex-direction: column; gap: 6px; align-items: flex-start; pointer-events: none; }
.chatbubble { pointer-events: auto; max-width: 340px; text-align: left; font-size: 13px; line-height: 1.35; padding: 6px 10px; border-radius: 12px; background: rgba(12,17,27,.92); border: 1px solid rgba(255,210,122,.5); box-shadow: 0 4px 14px rgba(0,0,0,.4); animation: chatin .2s ease-out; }
.chatbubble b { color: #ffd27a; margin-right: 4px; }
@keyframes chatin { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
</style>
