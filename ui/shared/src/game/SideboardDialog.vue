<script setup>
import { ref, computed, watch } from 'vue';
import { store } from '../store.js';
import { answer, isWatching } from './match.js';
import { cardImage } from '../cards/images.js';
import { startCounts, moveCard, totals, changed, rows } from './sideboard.js';
import CardZoom from '../cards/CardZoom.vue';

// Sideboarding between a match's games (the server's `sideboard` question): the main deck on the
// left, the sideboard on the right. Click a card to move one copy across; Done sends how many of
// each card are in the main deck, and Keep my deck sends the deck as it was.
const ask = computed(() => {
  const a = store.asks[0];
  return a?.kind === 'sideboard' && !isWatching() ? a : null;
});
const cards = computed(() => ask.value?.cards ?? []);
const counts = ref([]);
const hover = ref(null);
// A phone has no mouse-over and no room for the preview: each row's 👁 opens the card large.
const looking = ref(null);
watch(ask, a => { counts.value = startCounts(a?.cards); hover.value = null; }, { immediate: true });
const sum = computed(() => totals(counts.value, cards.value));
const mainRows = computed(() => rows(counts.value, cards.value, 'main'));
const sideRows = computed(() => rows(counts.value, cards.value, 'side'));
const move = (i, delta) => { counts.value = moveCard(counts.value, cards.value, i, delta); };
const done = () => answer(ask.value.id, counts.value);
const keep = () => answer(ask.value.id, startCounts(cards.value));
</script>

<template>
  <div v-if="ask" class="sb-veil" role="dialog" aria-label="Sideboarding">
    <div class="mpanel sb">
      <div class="sb-head">
        <h2>Sideboard</h2>
        <span class="msub">Change your deck before the next game of the match.</span>
      </div>
      <div v-if="ask.error" class="sb-error">{{ ask.error }}</div>
      <div class="sb-cols">
        <section aria-label="Main deck">
          <div class="sb-colhead"><b>Main deck</b> <span class="msub">{{ sum.main }} cards · {{ ask.mainSize }} last game</span></div>
          <div v-for="r in mainRows" :key="r.i" class="sb-line">
            <button class="sb-row" :title="`Move one ${r.card.name} to the sideboard`"
              @click="move(r.i, -1)" @mouseenter="hover = r.card" @mouseleave="hover = null">
              <span class="sb-n">{{ r.n }}</span><span class="sb-name">{{ r.card.name }}</span><span class="msub">{{ r.card.cost }}</span><span class="sb-arrow" aria-hidden="true">→</span>
            </button>
            <button class="sb-look" :aria-label="`See ${r.card.name}`" @click="looking = r.card">👁</button>
          </div>
        </section>
        <section aria-label="Sideboard">
          <div class="sb-colhead"><b>Sideboard</b> <span class="msub">{{ sum.side }} cards</span></div>
          <div v-for="r in sideRows" :key="r.i" class="sb-line">
            <button class="sb-row" :title="`Move one ${r.card.name} to the main deck`"
              @click="move(r.i, 1)" @mouseenter="hover = r.card" @mouseleave="hover = null">
              <span class="sb-arrow" aria-hidden="true">←</span><span class="sb-n">{{ r.n }}</span><span class="sb-name">{{ r.card.name }}</span><span class="msub">{{ r.card.cost }}</span>
            </button>
            <button class="sb-look" :aria-label="`See ${r.card.name}`" @click="looking = r.card">👁</button>
          </div>
          <div v-if="!sideRows.length" class="msub">No cards in the sideboard.</div>
        </section>
        <aside class="sb-preview" aria-hidden="true">
          <img v-if="hover" :src="cardImage(hover)" :alt="hover.name" draggable="false">
        </aside>
      </div>
      <div class="sb-foot">
        <span class="msub">Click a card to move one copy across.</span>
        <CardZoom v-if="looking" :card="looking" :in-game="false" @close="looking = null" />
        <button @click="keep">Keep my deck</button>
        <button class="primary" @click="done">{{ changed(counts, cards) ? 'Done' : 'Play as it is' }}</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.sb-veil { position: fixed; inset: 0; z-index: 60; display: grid; place-items: center; background: rgba(0, 0, 0, .65); }
.sb { background: rgb(22, 24, 30); width: min(1100px, 94vw); max-height: 90vh; display: flex; flex-direction: column; gap: 12px; padding: 18px; }
.sb-head { display: flex; align-items: baseline; gap: 12px; flex-wrap: wrap; }
.sb-head h2 { margin: 0; }
.sb-error { color: #ff8a80; }
.sb-cols { display: grid; grid-template-columns: 1fr 1fr 240px; gap: 14px; min-height: 0; overflow: hidden; flex: 1; }
.sb-cols section { display: flex; flex-direction: column; gap: 2px; overflow-y: auto; min-height: 0; }
.sb-colhead { position: sticky; top: 0; padding: 4px 0 6px; background: rgb(22, 24, 30); }
.sb-row { display: grid; grid-template-columns: auto 2.2em 1fr auto; align-items: center; gap: 6px; text-align: left; padding: 4px 8px; }
section[aria-label="Main deck"] .sb-row { grid-template-columns: 2.2em 1fr auto auto; }
.sb-n { font-variant-numeric: tabular-nums; font-weight: 700; }
.sb-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sb-arrow { opacity: .6; }
.sb-preview img { width: 100%; border-radius: 10px; }
.sb-foot { display: flex; align-items: center; gap: 8px; justify-content: flex-end; }
.sb-foot .msub { margin-right: auto; }
.sb-line { display: flex; }
.sb-line .sb-row { flex: 1; min-width: 0; }
.sb-look { display: none; padding: 4px 10px; }
@media (max-width: 800px) { .sb-cols { grid-template-columns: 1fr 1fr; } .sb-preview { display: none; } .sb-look { display: block; } }
/* A phone: one column after the other, rows tall enough for a finger, the whole screen. */
@media (max-width: 520px) {
  .sb { width: 100vw; max-height: 100dvh; height: 100dvh; padding: 12px; border-radius: 0; }
  .sb-cols { grid-template-columns: 1fr; overflow-y: auto; }
  .sb-cols section { overflow: visible; }
  .sb-row, .sb-look { min-height: 44px; }
  .sb-foot { flex-wrap: wrap; }
  .sb-foot button { flex: 1; min-height: 48px; }
  .sb-foot .msub { flex-basis: 100%; }
}
</style>
