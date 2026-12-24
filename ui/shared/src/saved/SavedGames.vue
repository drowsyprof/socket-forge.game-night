<script setup>
import { ref, computed } from 'vue';
import { store } from '../store.js';
import { openReview, openSavedGames, deleteSavedGame } from './actions.js';
import { filterGames, resultLabel, seatName, seatPlayer, duration, finished } from './review.js';

// Saved Games: the games the server has saved that this player may see, newest first.
const query = ref('');
const status = ref('all');
const STATUSES = [['all', 'All'], ['finished', 'Finished'], ['unfinished', 'Not finished']];
const shown = computed(() => filterGames(store.savedGames ?? [], { query: query.value, status: status.value }));
const when = g => new Date(g.started).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const length = g => duration(g.ended - g.started);
const deleting = ref(null);
</script>

<template>
  <header class="mhead">
    <button class="mback" @click="store.screen = 'menu'"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>Back</button>
    <h1>Saved Games</h1>
    <span class="msub">Your games on this server, to review</span>
    <div class="mright"><button @click="openSavedGames">Refresh</button></div>
  </header>
  <div class="mbody saved">
    <section class="gal" aria-label="Saved games">
      <div class="gal-bar">
        <input v-model="query" type="search" placeholder="Search players or decks" aria-label="Search saved games">
        <div class="mseg" role="group" aria-label="Show">
          <button v-for="[id, label] in STATUSES" :key="id" :class="{ on: status === id }" :aria-pressed="status === id" @click="status = id">{{ label }}</button>
        </div>
        <span class="msub">{{ shown.length }} {{ shown.length === 1 ? 'game' : 'games' }}</span>
      </div>
      <div v-if="store.savedGames === null" class="mempty">Loading saved games…</div>
      <div v-else-if="!store.savedGames.length" class="mempty">No saved games yet. Every game you start is saved here.</div>
      <div v-else-if="!shown.length" class="mempty">No saved game matches.</div>
      <ul v-else class="saved-list">
        <li v-for="g in shown" :key="g.game">
          <button class="saved-game" @click="openReview(g.game)">
            <span class="saved-when">{{ when(g) }}<template v-if="length(g)"> · {{ length(g) }}</template></span>
            <span class="saved-result" :class="{ done: finished(g) }">{{ resultLabel(g) }}</span>
            <span class="saved-seats">
              <span v-for="s in g.seats" :key="s.seat" class="saved-seat">
                <b>{{ seatName(s) }}</b> <span class="msub">{{ seatPlayer(s) }}<template v-if="s.deck"> · {{ s.deck }}</template></span>
              </span>
            </span>
          </button>
          <div v-if="store.welcome?.admin" class="saved-delete">
            <button v-if="deleting !== g.game" @click="deleting = g.game">Delete…</button>
            <template v-else><button class="danger" @click="deleteSavedGame(g.game); deleting = null">Delete for good</button><button @click="deleting = null">Keep</button></template>
          </div>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.saved-list li { display: flex; gap: 10px; align-items: center; }
.saved-game { flex: 1; }
.saved-delete { display: flex; gap: 6px; }
.saved { display: block; overflow: auto; }
.saved-list { list-style: none; margin: 14px 0 0; padding: 0; display: grid; gap: 10px; }
.saved-game { width: 100%; display: grid; grid-template-columns: 220px 200px 1fr; gap: 16px; align-items: center; text-align: left; padding: 14px 16px; }
.saved-when { color: var(--m-soft); font-size: 14px; }
.saved-result { font-weight: 600; }
.saved-result:not(.done) { color: var(--m-dim); }
.saved-seats { display: flex; flex-wrap: wrap; gap: 4px 18px; }
.saved-seat { white-space: nowrap; }
@media (max-width: 800px) { .saved-game { grid-template-columns: 1fr; gap: 6px; } }
</style>
