<script setup>
import { computed, ref, watch } from 'vue';
import { store, toast } from '../store.js';
import { attempt } from '../connection.js';
import { cardImage } from '../cards/images.js';
import { BASICS } from '../drafts/limited.js';
import { newQuestBuilder, questAdd, questRemove, questPool, questSection, questDeckSize, questDeck } from './quest.js';
import { confirmed } from '../app/confirm.js';

// The quest deck editor (Forge's quest deck editor): the deck takes cards from the player's
// collection, as many of each as owned, and basic lands freely. Click a card in the collection to
// add it to the deck (or, with Sideboard on, the sideboard); click one in the deck to put it back.
const b = ref(null);
const dirty = ref(false);
const filter = ref('');
const target = ref('deck');
watch(() => store.quest.deck, d => { if (d) { b.value = newQuestBuilder(d); dirty.value = false; } }, { immediate: true });
const pool = computed(() => b.value ? questPool(b.value, filter.value) : []);
const deck = computed(() => b.value ? questSection(b.value, 'deck') : []);
const side = computed(() => b.value ? questSection(b.value, 'sideboard') : []);
const cmd = computed(() => b.value ? questSection(b.value, 'commander') : []);
const size = computed(() => b.value ? questDeckSize(b.value) : 0);
const legendary = c => /Legendary/.test(c.type ?? '') && /Creature|Planeswalker/.test(c.type ?? '');
function add(name, section = target.value) { if (questAdd(b.value, name, section)) dirty.value = true; }
function drop(name, section) { if (questRemove(b.value, name, section)) dirty.value = true; }
function save() { if (!b.value.name.trim()) { toast('Name the deck.', 'error'); return; } attempt('questSaveDeck', questDeck(b.value)); b.value.oldName = b.value.name.trim(); dirty.value = false; }
async function back() { if (!dirty.value || await confirmed('Leave without saving the deck?')) { store.quest.tab = 'decks'; store.screen = 'quest'; } }
</script>

<template>
  <header class="mhead">
    <button class="mback" @click="back"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>Back</button>
    <input v-if="b" v-model="b.name" class="quest-deckname" placeholder="Deck name" aria-label="Deck name" @input="dirty = true">
    <span class="msub">Deck {{ size }} cards{{ store.quest.deck?.problem && !dirty ? ' · ' + store.quest.deck.problem : '' }}</span>
  </header>
  <div v-if="b" class="mbody limbuild">
    <section class="lim-pool" aria-label="Collection">
      <div style="display: flex; gap: 10px; align-items: center; margin-bottom: 10px">
        <h2 class="lim-h" style="margin: 0">Collection · click to add</h2>
        <input v-model="filter" placeholder="Name or type" aria-label="Filter the collection">
        <div class="mseg" role="group" aria-label="Add to">
          <button :class="{ on: target === 'deck' }" @click="target = 'deck'">Deck</button>
          <button :class="{ on: target === 'sideboard' }" @click="target = 'sideboard'">Sideboard</button>
        </div>
      </div>
      <div class="draft-cards">
        <div v-for="c in pool.slice(0, 400)" :key="c.name" class="lim-card">
          <button class="draft-card" :title="c.name" @click="add(c.name)"><img :src="cardImage(c)" :alt="c.name" loading="lazy" draggable="false"></button>
          <span v-if="c.count > 1" class="lim-count">×{{ c.count }}</span>
          <button v-if="b.commanderQuest && legendary(c)" class="lim-cmd" title="Make this your commander" @click="add(c.name, 'commander')">♛</button>
        </div>
      </div>
      <p v-if="pool.length > 400" class="msub">{{ pool.length - 400 }} more: filter to find them.</p>
    </section>
    <aside class="lim-deck" aria-label="Deck">
      <template v-if="b.commanderQuest">
        <h2 class="lim-h">Commander</h2>
        <div v-for="c in cmd" :key="'c' + c.name" class="draft-line cmd"><span>♛</span> <button class="linkish" @click="drop(c.name, 'commander')">{{ c.name }}</button></div>
      </template>
      <h2 class="lim-h">Deck · click to remove</h2>
      <div v-for="c in deck" :key="c.name" class="draft-line"><span>{{ c.count }}</span> <button class="linkish" @click="drop(c.name, 'deck')">{{ c.name }}</button></div>
      <template v-if="side.length">
        <h2 class="lim-h">Sideboard</h2>
        <div v-for="c in side" :key="'s' + c.name" class="draft-line"><span>{{ c.count }}</span> <button class="linkish" @click="drop(c.name, 'sideboard')">{{ c.name }}</button></div>
      </template>
      <h2 class="lim-h">Basic lands</h2>
      <div v-for="land in BASICS.slice(0, 5)" :key="land" class="lim-basic">
        <span>{{ land }}</span>
        <button :aria-label="`One fewer ${land}`" @click="drop(land, 'deck')">−</button>
        <b>{{ b.deck[land] ?? 0 }}</b>
        <button :aria-label="`One more ${land}`" @click="add(land, 'deck')">+</button>
      </div>
    </aside>
  </div>
  <div v-else class="mempty" style="margin: 40px">Loading your collection…</div>
  <footer class="mfoot">
    <span class="grow">{{ dirty ? 'Not saved yet.' : 'Saved in the quest.' }}</span>
    <button class="primary" :disabled="!b || !store.connected" @click="save">Save deck</button>
  </footer>
</template>
