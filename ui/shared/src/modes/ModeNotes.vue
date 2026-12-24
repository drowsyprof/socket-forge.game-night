<script setup>
import { computed, ref } from 'vue';
import { store } from '../store.js';
import { bangOf } from './bang.js';

// What the lobby's extension mode tells this player, besides the game: its notes, as buttons that
// open them. BANG! Magic's role has a card of its own in a game (BangRole.vue).
const props = defineProps({ match: Boolean });
const notes = computed(() => (props.match && bangOf(store.mode.notes) ? store.mode.notes.filter(n => n.id !== 'role') : store.mode.notes));
const openId = ref(null);
const open = computed(() => notes.value.find(n => n.id === openId.value) ?? null);
</script>

<template>
  <div v-if="notes.length" class="modenotes" :class="{ match: props.match }">
    <button v-for="n in notes" :key="n.id" :title="n.text" @click="openId = n.id">{{ n.title }}</button>
    <div v-if="open" class="veil" @click.self="openId = null">
      <div class="modal modenote" role="dialog" :aria-label="open.title">
        <h2>{{ open.title }}</h2>
        <p v-if="open.text">{{ open.text }}</p>
        <div class="foot"><button class="primary" @click="openId = null">Close</button></div>
      </div>
    </div>
  </div>
</template>

<style>
.modenotes { display: flex; flex-wrap: wrap; gap: 8px; align-items: flex-start; }
.modenotes.match { position: absolute; left: 10px; top: 46%; z-index: 7; flex-direction: column; }
.modenote { max-width: min(520px, 92vw); }
.modenote p { white-space: pre-line; }
</style>
