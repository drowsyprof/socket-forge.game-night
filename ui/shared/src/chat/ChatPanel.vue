<script setup>
import { ref, computed, watch, nextTick, onMounted } from 'vue';
import { store } from '../store.js';
import { sendChat } from './actions.js';
import { chatTime, CHAT_MAX } from './chat.js';

// The lobby's chat (chat.js): every line so far, newest at the bottom, and a field
// to say something. The player's own lines are marked. While it is open, everything in it
// counts as seen (store.chatSeenId). Emits `close`.
const props = defineProps({ title: { type: String, default: 'Chat' } });
const emit = defineEmits(['close']);
const draft = ref('');
const list = ref(null);
const field = ref(null);
const lines = computed(() => store.chat);
const mine = l => l.from?.id === store.player;

function seen() { const last = lines.value.at(-1); if (last) store.chatSeenId = Math.max(store.chatSeenId ?? 0, last.id); }
async function toBottom() { await nextTick(); if (list.value) list.value.scrollTop = list.value.scrollHeight; }
watch(() => lines.value.length, () => { seen(); toBottom(); });
onMounted(() => { seen(); toBottom(); field.value?.focus(); });

function submit() {
  if (sendChat(draft.value)) draft.value = '';
}
</script>

<template>
  <div class="chatpanel" role="dialog" :aria-label="props.title" @keydown.stop>
    <h3><span>{{ props.title }}</span><button class="chatclose" aria-label="Close the chat" @click="emit('close')">×</button></h3>
    <div ref="list" class="chatlines" aria-live="polite">
      <div v-if="!lines.length" class="chatempty">No one has said anything yet.</div>
      <div v-for="l in lines" :key="l.id" class="chatline" :class="{ mine: mine(l) }">
        <span class="chatfrom">{{ l.from?.name }}</span><span class="chattime">{{ chatTime(l.at) }}</span>
        <div class="chattext">{{ l.text }}</div>
      </div>
    </div>
    <form class="chatform" @submit.prevent="submit">
      <input ref="field" v-model="draft" type="text" :maxlength="CHAT_MAX" placeholder="Say something to the table" aria-label="Say something to the table" @keydown.esc="emit('close')">
      <button class="primary" type="submit" :disabled="!draft.trim() || !store.connected">Send</button>
    </form>
  </div>
</template>

<style>
.chatpanel { display: flex; flex-direction: column; background: rgba(12,17,27,.97); border: 1px solid var(--line, #2a3242); border-radius: 10px; min-height: 0; }
.chatpanel h3 { display: flex; justify-content: space-between; align-items: center; margin: 0; padding: 8px 12px; font-size: 14px; border-bottom: 1px solid var(--line, #2a3242); }
.chatpanel .chatclose { padding: 0 8px; }
.chatlines { flex: 1; overflow-y: auto; padding: 8px 12px; display: flex; flex-direction: column; gap: 6px; min-height: 0; }
.chatempty { opacity: .6; font-size: 13px; }
.chatline { font-size: 13px; line-height: 1.35; }
.chatline .chatfrom { font-weight: 700; color: #ffd27a; margin-right: 6px; }
.chatline.mine .chatfrom { color: #8fd0ff; }
.chatline .chattime { font-size: 11px; opacity: .5; }
.chatline .chattext { white-space: pre-wrap; overflow-wrap: anywhere; }
.chatform { display: flex; gap: 6px; padding: 8px; border-top: 1px solid var(--line, #2a3242); }
.chatform input { flex: 1; min-width: 0; font-size: 14px; padding: 6px 8px; }
</style>
