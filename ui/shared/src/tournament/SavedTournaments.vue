<script setup>
import { ref } from 'vue';
import { store } from '../store.js';
import { deleteTournament, listTournaments, resumeTournament, savedTournaments } from './saved.js';
import { savedLine } from './tournament.js';

// The tournaments that weren't played to the end, for the admin: go on with one, or delete it.
const emit = defineEmits(['close']);
listTournaments();
const deleting = ref(null);
const when = t => new Date(t.saved).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const modeName = t => store.welcome?.modes?.find(m => m.id === t.mode)?.name;
async function goOn(t) { if (await resumeTournament(t.id)) emit('close'); }
</script>

<template>
  <div class="mpanel saved-trn" role="dialog" aria-label="Saved tournaments">
    <h2>Saved tournaments</h2>
    <span class="msub">A tournament is saved after every game. Going on with one closes this lobby and opens another with its places: whoever sits in a place plays on with its deck.</span>
    <div v-if="!savedTournaments" class="msub">Loading the tournaments…</div>
    <div v-else-if="!savedTournaments.length" class="msub">There is no unfinished tournament.</div>
    <ul v-else>
      <li v-for="t in savedTournaments" :key="t.id">
        <div class="saved-trn-one"><b>{{ t.name }}</b><div class="msub">{{ savedLine(t, modeName(t)) }}</div><div class="msub">{{ when(t) }}</div></div>
        <button class="primary" :disabled="!store.connected" @click="goOn(t)">Go on</button>
        <button v-if="deleting !== t.id" @click="deleting = t.id">Delete…</button>
        <template v-else><button class="danger" @click="deleteTournament(t.id); deleting = null">Delete for good</button><button @click="deleting = null">Keep</button></template>
      </li>
    </ul>
    <div class="foot"><button @click="emit('close')">Close</button></div>
  </div>
</template>

<style scoped>
.saved-trn { width: min(640px, 92vw); max-height: 86vh; overflow-y: auto; padding: 16px 18px; color: var(--m-text); }
.saved-trn h2 { margin: 0 0 4px; font-size: 16px; }
.saved-trn ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
.saved-trn li { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 10px 0; border-top: 1px solid var(--m-line); }
.saved-trn-one { color: var(--m-text); flex: 1 1 260px; }
.foot { display: flex; justify-content: flex-end; margin-top: 8px; }
</style>
