<script setup>
import { computed, reactive } from 'vue';
import { store } from '../store.js';
import { attempt } from '../connection.js';
import { startLimited, playLimited } from './actions.js';
import { NEW_EVENTS, POOLS, EVENT_KINDS } from './limited.js';
import SceneChoice from '../lobby/SceneChoice.vue';
import { confirmed } from '../app/confirm.js';

// Forge's limited events (limited.js): make a new one of the kind the menu opened (store.limited.kind),
// and the saved events of every kind, Forge's own included, to build a deck for and play.
const lim = store.limited;
const making = computed(() => NEW_EVENTS[lim.kind] ?? null);
const events = computed(() => lim.kind && NEW_EVENTS[lim.kind]
  ? [...lim.events].sort((a, b) => (b.kind === NEW_EVENTS[lim.kind].store) - (a.kind === NEW_EVENTS[lim.kind].store))
  : lim.events);
// Each event's play choices: an opponent ('' for random) or a run of rounds.
const choice = reactive({});
const opts = e => (choice[e.kind + '/' + e.name] ??= { mode: 'one', opponent: '', rounds: Math.min(3, e.opponents) });
function build(e) { lim.event = null; attempt('getLimited', { kind: e.kind, name: e.name }); store.screen = 'limitedBuild'; }
function play(e) {
  const o = opts(e);
  if (o.mode === 'one') playLimited(e.kind, e.name, o.opponent === '' ? {} : { opponent: Number(o.opponent) });
  else playLimited(e.kind, e.name, { rounds: Number(o.rounds) });
}
async function remove(e) { if (await confirmed(`Delete ${e.name}? Forge's copy goes too.`)) attempt('deleteLimited', { kind: e.kind, name: e.name }); }
function anyway() { const msg = lim.illegal?.msg; if (msg) { const { kind, name, ...options } = msg; playLimited(kind, name, { ...options, allowIllegal: true }); }; }
</script>

<template>
  <header class="mhead">
    <button class="mback" @click="store.screen = 'tiles'"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>Back</button>
    <h1>{{ making ? making.title : 'Limited events' }}</h1>
    <span class="msub">{{ making ? 'Choose what to open. Forge asks the rest: the block, the packs, the cube.' : 'Sealed pools and drafts, as Forge keeps them.' }}</span>
  </header>
  <div v-if="lim.illegal" class="millegal">
    <span>{{ lim.illegal.message }}</span>
    <button @click="lim.illegal = null">Build the deck</button>
    <button class="primary" @click="anyway">Start anyway</button>
  </div>
  <div class="mbody" style="flex-direction: column; gap: 18px">
    <section v-if="making">
      <div class="sealed-grid" role="group" aria-label="What to open">
        <button v-for="p in making.pools" :key="p" class="sealed-choice" :disabled="!store.connected" @click="startLimited(lim.kind, p)">
          <b>{{ POOLS[p].name }}</b><span>{{ POOLS[p].sub }}</span>
        </button>
      </div>
    </section>
    <section>
      <h2 class="lim-h">Saved events</h2>
      <div v-if="!events.length" class="mempty">No events yet. Forge keeps each one you make, and the ones made in Forge show here too.</div>
      <div v-for="e in events" :key="e.kind + '/' + e.name" class="lim-event">
        <div class="lim-name"><span class="lim-kind">{{ EVENT_KINDS[e.kind] }}</span><b>{{ e.name }}</b>
          <span class="msub">Deck {{ e.deck }} of {{ e.pool }} cards · {{ e.opponents }} {{ e.opponents === 1 ? 'opponent' : 'opponents' }}{{ e.commander ? ' · commander' : '' }}</span>
          <span v-if="e.problem" class="lim-problem">{{ e.problem }}</span>
        </div>
        <button @click="build(e)">Build deck</button>
        <div class="mseg" role="group" aria-label="How to play">
          <button :class="{ on: opts(e).mode === 'one' }" @click="opts(e).mode = 'one'">One game</button>
          <button :class="{ on: opts(e).mode === 'run' }" :disabled="e.opponents < 2" @click="opts(e).mode = 'run'">Gauntlet</button>
        </div>
        <select v-if="opts(e).mode === 'one'" v-model="opts(e).opponent" aria-label="Opponent">
          <option value="">Random opponent</option>
          <option v-for="n in e.opponents" :key="n" :value="n - 1">Opponent {{ n }}</option>
        </select>
        <select v-else v-model="opts(e).rounds" aria-label="Rounds">
          <option v-for="n in e.opponents - 1" :key="n" :value="n + 1">{{ n + 1 }} rounds</option>
        </select>
        <button class="primary" :disabled="!store.connected" @click="play(e)">Play</button>
        <button @click="remove(e)">Delete</button>
      </div>
    </section>
  </div>
  <footer class="mfoot"><span class="grow"></span><SceneChoice /></footer>
</template>
