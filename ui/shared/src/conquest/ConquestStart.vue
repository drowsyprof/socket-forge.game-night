<script setup>
import { computed, ref } from 'vue';
import { store } from '../store.js';
import { attempt } from '../connection.js';
import { cardImage } from '../cards/images.js';
import { confirmed } from '../app/confirm.js';

// Forge's Planar Conquest: its saved conquests (Forge's own saves, made here or in Forge), and a new
// one as Forge's New Conquest wizard makes it: a plane, a commander from it, a planeswalker for it.
// Forge then asks for the conquest's name.
const c = store.conquest;
const step = ref(null); // null (the saved conquests) | 'plane' | 'commander' | 'planeswalker'
const pick = ref({ plane: null, commander: null, planeswalker: null });
const planes = computed(() => c.planes?.planes ?? []);
const commanders = computed(() => c.commanders?.plane === pick.value.plane?.name ? c.commanders.cards : null);
const walkers = computed(() => c.planeswalkers?.commander === pick.value.commander?.name ? c.planeswalkers.cards : null);

function open(conquest) { attempt('loadConquest', { name: conquest.name }); store.conquest.tab = 'map'; store.screen = 'conquest'; }
async function remove(conquest) { if (await confirmed(`Delete the conquest ${conquest.name}? Forge's save goes too.`)) attempt('deleteConquest', { name: conquest.name }); }
function startNew() { pick.value = { plane: null, commander: null, planeswalker: null }; c.planes = null; attempt('conquestPlanes'); step.value = 'plane'; }
function choosePlane(p) { pick.value = { plane: p, commander: null, planeswalker: null }; attempt('conquestStartCommanders', { plane: p.name }); step.value = 'commander'; }
function chooseCommander(card) { pick.value.commander = card; pick.value.planeswalker = null; attempt('conquestStartPlaneswalkers', { plane: pick.value.plane.name, commander: card.name, set: card.set }); step.value = 'planeswalker'; }
function begin(pw) {
  const p = pick.value;
  attempt('newConquest', { plane: p.plane.name, commander: p.commander.name, commanderSet: p.commander.set, planeswalker: pw.name, planeswalkerSet: pw.set });
}
function back() {
  if (step.value === 'planeswalker') step.value = 'commander';
  else if (step.value === 'commander') step.value = 'plane';
  else if (step.value === 'plane') step.value = null;
  else store.screen = 'tiles';
}
const TITLES = { plane: 'Choose your starting plane', commander: 'Choose your starting commander', planeswalker: 'Choose your planeswalker' };
</script>

<template>
  <header class="mhead">
    <button class="mback" @click="back"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>Back</button>
    <h1>{{ step ? TITLES[step] : 'Planar Conquest' }}</h1>
    <span class="msub">{{ step === 'commander' ? pick.plane?.label : step === 'planeswalker' ? `${pick.plane?.label} · ${pick.commander?.name}` : 'Travel the planes and conquer them, with commanders you unlock on the way.' }}</span>
  </header>
  <div class="mbody" style="flex-direction: column; gap: 18px">
    <template v-if="!step">
      <section>
        <button class="primary" :disabled="!store.connected" @click="startNew">New conquest</button>
      </section>
      <section>
        <h2 class="lim-h">Your conquests</h2>
        <div v-if="c.list === null" class="mempty">Loading Forge's conquests…</div>
        <div v-else-if="!c.list.length" class="mempty">No conquests yet. The ones you start in Forge show here too.</div>
        <div v-for="q in c.list ?? []" :key="q.name" class="lim-event">
          <img v-if="q.commander" class="cq-thumb" :src="cardImage(q.commander, 'art_crop')" alt="">
          <div class="lim-name"><span class="lim-kind">{{ q.current ? 'Current · ' : '' }}{{ q.plane }}</span><b>{{ q.name }}</b>
            <span class="msub">{{ q.progress }} conquered · {{ q.cards }} cards · {{ q.shards }} shards{{ q.commander ? ' · ' + q.commander.name : '' }}</span>
          </div>
          <button class="primary" @click="open(q)">Play</button>
          <button @click="remove(q)">Delete</button>
        </div>
      </section>
    </template>
    <div v-else-if="step === 'plane'" class="sealed-grid">
      <div v-if="!planes.length" class="mempty">Loading the planes…</div>
      <button v-for="p in planes" :key="p.name" class="sealed-choice cq-plane" @click="choosePlane(p)">
        <img v-if="p.art?.[0]" :src="cardImage(p.art[0], 'art_crop')" alt="">
        <b>{{ p.label }}</b><span>{{ p.description }}</span>
      </button>
    </div>
    <template v-else>
      <div v-if="!(step === 'commander' ? commanders : walkers)" class="mempty">Forge is looking…</div>
      <div v-else-if="!(step === 'commander' ? commanders : walkers).length" class="mempty">Forge offers none here.</div>
      <div v-else class="draft-cards">
        <button v-for="card in (step === 'commander' ? commanders : walkers)" :key="card.name + card.set" class="draft-card" :title="card.name"
          @click="step === 'commander' ? chooseCommander(card) : begin(card)"><img :src="cardImage(card)" :alt="card.name" draggable="false"></button>
      </div>
    </template>
  </div>
</template>
