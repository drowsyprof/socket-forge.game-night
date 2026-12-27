<script setup>
import { ref, computed, watch } from 'vue';
import { store } from '../store.js';
import { attempt } from '../connection.js';
import { forgeReady, openMenu } from './navigation.js';
import TileArt from './TileArt.vue';
import { menuTree, menuBack } from './menu.js';
import { uiAt } from '../app/uiMode.js';

// One branch of the menu tree (menu.js menuTree: Play, its groups, Campaign) as a
// row of tiles. A click opens a tile, and the panel below says what the one under the pointer or in
// focus is. A click on one that can't open shows why.
const node = computed(() => menuTree({
  ui: uiAt(location.pathname),
  desktop: !!window.gameNight,
  modes: store.welcome?.modes ?? [],
  startsAdventure: !!store.welcome?.startsAdventure,
  decks: store.decks.length ? store.decks : null,
  updates: !!window.gameNight?.checkForUpdates,
})[store.menu] ?? { title: 'Menu', sub: '', entries: [] });
const entries = computed(() => node.value.entries);
function back() { const up = menuBack(store.menu); if (up) store.menu = up; else store.screen = 'menu'; }
// While the server starts Adventure: what to say on its tile's panel.
const ADVENTURE_STATUS = {
  asked: 'Asking the server to start Adventure…',
  starting: "Starting Forge's Adventure. The first start can take a few minutes.",
  ready: "Opening Adventure…",
};
const adventureStatus = computed(() => {
  const a = store.adventureStart;
  if (!a) return null;
  return a.state === 'failed' ? a.message : ADVENTURE_STATUS[a.state];
});
const focusId = ref(null);
const busy = e => !store.connected || (e.id === 'adventure' && ['asked', 'starting', 'ready'].includes(store.adventureStart?.state));
function choose(e) { focusId.value = e.id; if (e.go && !busy(e)) openMenu(e.go); }
watch(() => store.menu, () => { focusId.value = null; });
const current = computed(() => entries.value.find(e => e.id === focusId.value) ?? entries.value[0]);
// The server lists our sets and Forge's blocks when asked; ask once it can answer.
// The format tiles unlock with the decks legal in them, so ask for the deck list too.
watch(forgeReady, ready => { if (ready) { attempt('listBlocks'); if (!store.decks.length) attempt('listDecks'); } }, { immediate: true });
</script>

<template>
  <header class="mhead">
    <button class="mback" @click="back"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>Back</button>
    <h1>{{ node.title }}</h1>
    <span class="msub">{{ node.sub }}</span>
  </header>
  <div class="mbody sp">
    <div class="sp-row" :class="{ many: entries.length > 4 }">
      <button v-for="e in entries" :key="e.id" class="sp-tile" :data-pad-home="e === current ? '' : null" :class="{ on: e === current, off: !e.go, soon: e.soon, needs: e.needsDeck }" :aria-disabled="!e.go || busy(e)"
        @mouseenter="focusId = e.id" @focus="focusId = e.id" @click="choose(e)">
        <div class="mart"><TileArt :entry="e" />
          <span v-if="e.soon" class="sp-flag">Coming soon…</span>
          <span v-else-if="e.needsDeck" class="sp-flag">{{ e.needsDeck }}</span>
        </div>
        <div class="sp-text">
          <span class="mtag" :class="{ ours: e.tag.startsWith('Our') }">{{ e.tag }}</span>
          <span class="sp-name">{{ e.label }}</span>
        </div>
      </button>
    </div>
    <section v-if="current" class="mpanel sp-detail" aria-live="polite">
      <div style="flex: 1">
        <div class="sp-name">{{ current.label }}</div>
        <p v-if="current.players" class="sp-players">{{ current.players }}</p>
        <p>{{ current.about ?? current.sub }}</p>
        <p v-if="current.id === 'adventure' && adventureStatus" class="sp-status" :class="{ bad: store.adventureStart?.state === 'failed' }">{{ adventureStatus }}</p>
      </div>
      <span v-if="!current.go" class="mlock">{{ current.lock }}</span>
    </section>
  </div>
</template>
