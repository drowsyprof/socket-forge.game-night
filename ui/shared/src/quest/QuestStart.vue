<script setup>
import { computed, reactive, ref } from 'vue';
import { store } from '../store.js';
import { attempt } from '../connection.js';
import { startQuest } from './actions.js';
import { DIFFICULTIES, POOLS, DISTRIBUTIONS, COLORS, newQuestForm, formProblem, newQuest, questLine } from './quest.js';
import { confirmed } from '../app/confirm.js';

// Forge's quests (Forge's quest folder): load one, delete one, or make a new one with the options of
// Forge's New Quest screen (quest.js). Forge makes it; the hub opens once the server sends it.
const q = store.quest;
const f = reactive(newQuestForm());
const making = ref(false);
const problem = computed(() => formProblem(f));
const opts = computed(() => q.options ?? { worlds: [], formats: [], precons: [], decks: {} });
const worldHasFormat = computed(() => opts.value.worlds.find(w => w.name === f.world)?.format);
function openNew() { making.value = true; if (!q.options) attempt('questOptions'); }
function make() { if (!problem.value) startQuest({ create: newQuest(f) }); }
function load(name) { startQuest({ load: name }); }
async function remove(name) { if (await confirmed(`Delete the quest ${name}? Forge's save goes too, and this can't be undone.`)) attempt('questDelete', { name }); }
function toggleColor(c) { const i = f.colors.indexOf(c); if (i >= 0) f.colors.splice(i, 1); else f.colors.push(c); }
</script>

<template>
  <header class="mhead">
    <button class="mback" @click="store.quest.hub?.active ? store.screen = 'quest' : (store.menu = 'campaign', store.screen = 'tiles')"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>Back</button>
    <h1>Quest</h1>
    <span class="msub">Forge's quests, in Forge's quest folder: the ones made in Forge show here too.</span>
  </header>
  <div class="mbody" style="flex-direction: column; gap: 18px; overflow-y: auto">
    <section v-if="!making">
      <div style="display: flex; gap: 10px; align-items: center; margin-bottom: 10px">
        <h2 class="lim-h" style="margin: 0; flex: 1">Your quests</h2>
        <button class="primary" :disabled="!store.connected" @click="openNew">New quest</button>
      </div>
      <div v-if="!q.list" class="mempty">Asking Forge for its quests…</div>
      <div v-else-if="!q.list.quests.length" class="mempty">No quests yet. Start one.</div>
      <div v-for="x in q.list?.quests ?? []" :key="x.name" class="lim-event">
        <div class="lim-name"><b>{{ x.name }}</b><span class="msub">{{ questLine(x) }}{{ x.rank ? ' · ' + x.rank : '' }}</span></div>
        <span v-if="x.name === q.list.current" class="lim-kind">Current</span>
        <button class="primary" :disabled="!!x.problem" @click="load(x.name)">{{ x.name === q.list.current ? 'Open' : 'Load' }}</button>
        <button @click="remove(x.name)">Delete</button>
      </div>
    </section>
    <section v-else class="quest-form">
      <h2 class="lim-h">New quest</h2>
      <label>Name <input v-model="f.name" maxlength="60" placeholder="Letters, digits, spaces"></label>
      <label>Difficulty
        <select v-model.number="f.difficulty"><option v-for="(d, i) in DIFFICULTIES" :key="d" :value="i">{{ d }}</option></select>
      </label>
      <div class="mseg" role="group" aria-label="Mode">
        <button :class="{ on: f.mode === 'classic' }" @click="f.mode = 'classic'">Classic</button>
        <button :class="{ on: f.mode === 'fantasy' }" @click="f.mode = 'fantasy'">Fantasy</button>
      </div>
      <span class="msub">Fantasy adds life points, challenges, pets and the bazaar.</span>
      <label class="quest-check"><input v-model="f.commander" type="checkbox"> Commander quest: 100-card singleton decks with a commander</label>
      <label>Starting world
        <select v-model="f.world"><option value="">Main world</option><option v-for="w in opts.worlds" :key="w.name" :value="w.name">{{ w.name }}</option></select>
      </label>
      <template v-if="!worldHasFormat">
        <h3 class="lim-h">Starting pool</h3>
        <div class="sealed-grid" style="flex: none">
          <button v-for="p in POOLS" :key="p.id" class="sealed-choice" :class="{ on: f.pool === p.id }" @click="f.pool = p.id"><b>{{ p.name }}</b><span>{{ p.sub }}</span></button>
        </div>
        <label v-if="f.pool === 'Sanctioned'">Format
          <select v-model="f.format"><option value="" disabled>Choose…</option><option v-for="x in opts.formats" :key="x" :value="x">{{ x }}</option></select>
        </label>
        <label v-if="f.pool === 'Casual'">Set codes <input v-model="f.sets" placeholder="M20, ELD (none: every set)"></label>
        <label v-if="f.pool === 'Precon'">Starter deck
          <select v-model="f.precon"><option value="" disabled>Choose…</option><option v-for="x in opts.precons" :key="x" :value="x">{{ x }}</option></select>
        </label>
        <label v-if="['DraftDeck', 'SealedDeck', 'Cube'].includes(f.pool)">Deck
          <select v-model="f.deck"><option value="" disabled>Choose…</option><option v-for="x in opts.decks?.[f.pool] ?? []" :key="x" :value="x">{{ x }}</option></select>
        </label>
      </template>
      <span v-else class="msub">This world sets the starting pool's format.</span>
      <template v-if="!['Precon', 'DraftDeck', 'SealedDeck', 'Cube'].includes(f.pool) || worldHasFormat">
        <h3 class="lim-h">How Forge deals the pool</h3>
        <div class="mseg" role="group" aria-label="Distribution">
          <button v-for="d in DISTRIBUTIONS" :key="d.id" :class="{ on: f.distribution === d.id }" @click="f.distribution = d.id">{{ d.name }}</button>
        </div>
        <label v-if="f.distribution === 'boosters'">Boosters <input v-model.number="f.boosters" type="number" min="1" max="99"></label>
        <div v-if="f.distribution === 'balanced'" class="mseg" role="group" aria-label="Colours">
          <button v-for="[c, n] in COLORS" :key="c" :class="{ on: f.colors.includes(c) }" @click="toggleColor(c)">{{ n }}</button>
        </div>
        <label class="quest-check"><input v-model="f.artifacts" type="checkbox" :disabled="f.distribution === 'surprise'"> Include artifacts</label>
        <label class="quest-check"><input v-model="f.completeSet" type="checkbox"> Start with every card of the pool's sets</label>
        <label class="quest-check"><input v-model="f.duplicates" type="checkbox"> Allow duplicates in the pool</label>
      </template>
      <h3 class="lim-h">Prizes</h3>
      <label>Prized cards
        <select v-model="f.prizes"><option value="">The same as the starting pool</option><option value="Complete">Every card</option><option value="Sanctioned">A format</option><option value="Casual">Chosen sets</option></select>
      </label>
      <label v-if="f.prizes === 'Sanctioned'">Format
        <select v-model="f.prizeFormat"><option value="" disabled>Choose…</option><option v-for="x in opts.formats" :key="x" :value="x">{{ x }}</option></select>
      </label>
      <label v-if="f.prizes === 'Casual'">Set codes <input v-model="f.prizeSets" placeholder="M20, ELD"></label>
      <label v-if="f.prizes !== 'Complete'" class="quest-check"><input v-model="f.unlocks" type="checkbox"> Allow unlocking more sets</label>
    </section>
  </div>
  <footer v-if="making" class="mfoot">
    <span class="grow">{{ problem ?? '' }}</span>
    <button @click="making = false">Cancel</button>
    <button class="primary" :disabled="!!problem || !store.connected" @click="make">Embark</button>
  </footer>
</template>
