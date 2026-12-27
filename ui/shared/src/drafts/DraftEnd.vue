<script setup>
import { computed, nextTick, onMounted, ref } from 'vue';
import { store } from '../store.js';
import { lobbyGame } from '../lobby/lobbies.js';
import { LENGTHS } from '../lobby/games.js';
import { SYSTEMS } from '../tournament/tournament.js';
import { EVENT_LENGTH } from './limited.js';
import { notNow, offers, playDrafted } from './draftEnd.js';

// What the leader is asked once everyone's drafted deck is in (draftEnd.js): an event with them, chosen
// here, or back to the lobby. The usual event is chosen already, so one press starts it.
const offered = computed(() => offers(store.lobby, lobbyGame()));
const has = what => offered.value.includes(what);
const system = ref('swiss'), games = ref(EVENT_LENGTH), busy = ref(false), first = ref(null);
const title = computed(() => (has('match') ? 'Play a best-of-three match with these decks?' : has('table') ? 'What do you want to play with these decks?' : 'Play an event with these decks?'));
onMounted(async () => { await nextTick(); first.value?.focus(); });
async function play(kind) {
  busy.value = true;
  try { await playDrafted({ kind, system: system.value, games: games.value }); } finally { busy.value = false; }
}
</script>

<template>
  <div class="mpanel draft-end" role="dialog" :aria-label="title">
    <h2>{{ title }}</h2>
    <p class="msub">Every deck is in and saved. If you go back to the lobby, you can still play with them from there.</p>
    <template v-if="has('event')">
      <h3 v-if="has('table')">If you play an event</h3>
      <div class="draft-systems" role="radiogroup" aria-label="Kind of event">
        <button v-for="s in SYSTEMS" :key="s.id" role="radio" :aria-checked="system === s.id" :class="{ on: system === s.id }" @click="system = s.id"><b>{{ s.label }}</b><span class="msub">{{ s.sub }}</span></button>
      </div>
      <label class="draft-length">Each match
        <select v-model="games" aria-label="How many games a match has"><option v-for="[n, label] in LENGTHS" :key="n" :value="n">{{ label }}</option></select>
      </label>
    </template>
    <div class="foot">
      <button data-pad-home :disabled="busy" @click="notNow">Back to the lobby</button>
      <button v-if="has('event')" :ref="el => { if (!has('table')) first = el; }" :class="{ primary: !has('table') }" :disabled="busy || !store.connected" @click="play('event')">Start the event</button>
      <button v-if="has('table')" :ref="el => { first = el; }" class="primary" :disabled="busy || !store.connected" @click="play('table')">Play one table</button>
      <button v-if="has('match')" :ref="el => { first = el; }" class="primary" :disabled="busy || !store.connected" @click="play('match')">Start the match</button>
    </div>
  </div>
</template>

<style scoped>
.draft-end { width: min(560px, 92vw); max-height: 86vh; overflow-y: auto; padding: 18px 20px; color: var(--m-text); display: grid; gap: 12px; }
.draft-end h2 { margin: 0; font-size: 18px; }
.draft-end h3 { margin: 0; font-size: 14px; }
.draft-end p { margin: 0; }
.draft-systems { display: grid; gap: 8px; }
.mui .draft-systems button { display: grid; gap: 2px; text-align: left; padding: 10px 12px; }
.mui .draft-systems button.on { border-color: var(--m-accent); }
.draft-length { display: flex; align-items: center; gap: 10px; }
.foot { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; }
</style>
