<script setup>
import { computed, ref } from 'vue';
import { cardImage } from '../cards/images.js';
import { emptyPiles, toggleCard, placeCard, pilesReady, fillPiles, pileOf, pileCards } from './blitz.js';
import CardZoom from '../cards/CardZoom.vue';

// Booster Blitz: splitting the opened packs into piles (blitz.js). The question's `data` has the
// cards, how many `piles` to make and how many cards go in a `pile`. It is answered with the cards'
// places in the pack, a pile at a time.
const props = defineProps({ question: { type: Object, required: true } });
const emit = defineEmits(['done']);
const cards = computed(() => props.question.data.cards.map((c, i) => ({ ...c, i })));
const size = computed(() => props.question.data.pile);
const piles = ref(emptyPiles(props.question.data.piles));
const target = ref(0);

function pick(i) {
  piles.value = toggleCard(piles.value, i, size.value, target.value);
  // The chosen pile filled up: move on to the next with room.
  if (piles.value[target.value]?.length >= size.value) {
    const next = piles.value.findIndex(p => p.length < size.value);
    if (next >= 0) target.value = next;
  }
}
const ready = computed(() => pilesReady(piles.value, size.value));

// Dragging a card to a pile, or out of the piles back to the pack. `over` is the pile under it
// (-1 the pack). Double-click does what a click used to: the chosen pile, or out again.
const dragging = ref(-1);
const over = ref(null);
function dragStart(e, i) {
  dragging.value = i;
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', String(i));
}
function dragEnd() { dragging.value = -1; over.value = null; }
function dropOn(to) {
  const i = dragging.value;
  if (i >= 0) {
    piles.value = placeCard(piles.value, i, size.value, to);
    if (to >= 0) target.value = piles.value[to].length >= size.value ? Math.max(0, piles.value.findIndex(p => p.length < size.value)) : to;
  }
  dragEnd();
}
const roomIn = k => piles.value[k]?.length < size.value || pileOf(piles.value, dragging.value) === k;

// The card whose details are open (CardZoom), from a click on it. The click waits a moment, so
// that a double-click places the card without opening them.
const zoomed = ref(null);
let clickTimer = null;
function clickCard(c) {
  clearTimeout(clickTimer);
  clickTimer = setTimeout(() => { zoomed.value = c; }, 250);
}
function doubleClickCard(c) {
  clearTimeout(clickTimer);
  pick(c.i);
}

function fill() { piles.value = fillPiles(piles.value, cards.value, size.value); }
function clear() { piles.value = emptyPiles(props.question.data.piles); target.value = 0; }
const label = c => c.flavorName ?? c.name;
</script>

<template>
  <div class="mg-screen" role="dialog" :aria-label="question.title">
    <h2>{{ question.title }}</h2>
    <p class="msub">Drag a card onto a pile, or double-click it to put it in the chosen pile. Drag it back to the pack to take it out. Click a card to read it. Mana is unlimited, so lands do nothing.</p>
    <div class="mg-piles">
      <div v-for="(p, k) in piles" :key="k" class="mg-pile" :class="{ on: k === target, over: over === k && dragging >= 0 && roomIn(k), full: over === k && dragging >= 0 && !roomIn(k) }"
        role="button" tabindex="0" :aria-pressed="k === target" @click="target = k" @keydown.enter.space.prevent="target = k"
        @dragover.prevent="over = k" @dragleave="over === k && (over = null)" @drop.prevent="dropOn(k)">
        <b>Pile {{ k + 1 }}</b>
        <span class="mg-slots">
          <img v-for="c in pileCards(cards, p)" :key="c.i" :src="cardImage(c, 'art_crop')" :alt="label(c)" :title="`${label(c)}: drag it to another pile or back to the pack`"
            draggable="true" :class="{ lifted: dragging === c.i }" @dragstart="dragStart($event, c.i)" @dragend="dragEnd" @click.stop="clickCard(c)" @dblclick.stop="doubleClickCard(c)">
          <span v-for="n in size - p.length" :key="'e' + n" class="mg-empty"></span>
        </span>
      </div>
    </div>
    <div class="mg-pack" :class="{ over: over === -1 && dragging >= 0 && pileOf(piles, dragging) >= 0 }" @dragover.prevent="over = -1" @drop.prevent="dropOn(-1)">
      <button v-for="c in cards" :key="c.i" class="mg-card" :class="{ placed: pileOf(piles, c.i) >= 0, lifted: dragging === c.i }" :title="label(c)"
        draggable="true" @dragstart="dragStart($event, c.i)" @dragend="dragEnd" @click="clickCard(c)" @dblclick="doubleClickCard(c)">
        <img :src="cardImage(c)" :alt="label(c)" loading="lazy" draggable="false">
        <span v-if="pileOf(piles, c.i) >= 0" class="mg-badge">Pile {{ pileOf(piles, c.i) + 1 }}</span>
      </button>
    </div>
    <CardZoom v-if="zoomed" :card="zoomed" :in-game="false" @close="zoomed = null" />
    <footer class="mfoot">
      <button @click="clear">Clear</button>
      <button @click="fill">Fill the rest at random</button>
      <span class="grow"></span>
      <button class="primary" :disabled="!ready" @click="emit('done', piles.flat().map(String))">These are my piles</button>
    </footer>
  </div>
</template>

<style scoped>
.mg-screen { display: flex; flex-direction: column; gap: 14px; width: 96vw; height: 94vh; padding: 16px 20px; box-sizing: border-box; background: var(--m-bg, #10151f); border-radius: 12px; }
.mg-screen h2 { margin: 0; }
.mg-piles { display: flex; flex-wrap: wrap; gap: 12px; }
.mg-pile { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; padding: 10px 12px !important; border: 1px solid var(--m-line); border-radius: 10px; }
.mg-pile { cursor: pointer; transition: border-color 0.1s, background 0.1s; }
.mg-pile.on { border-color: var(--m-accent); background: var(--m-panel2); }
.mg-pile.over { border-color: var(--m-accent); background: var(--m-panel2); box-shadow: 0 0 0 2px var(--m-accent); }
.mg-pile.full { border-color: var(--m-bad, #b44); }
.mg-slots img { cursor: grab; }
.mg-slots img.lifted, .mg-card.lifted { opacity: 0.3; }
.mg-slots { display: flex; gap: 6px; }
.mg-slots img, .mg-empty { width: 84px; height: 62px; border-radius: 6px; object-fit: cover; }
.mg-empty { border: 1px dashed var(--m-line); }
.mg-pack { flex: 1; min-height: 0; overflow-y: auto; display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); grid-auto-rows: max-content; gap: 10px; align-content: start; padding: 16px; margin: 0 -16px; border-radius: 10px; }
.mg-pack.over { outline: 2px dashed var(--m-accent); outline-offset: -12px; }
.mg-card { position: relative; padding: 0 !important; border: 2px solid transparent !important; border-radius: 8px; min-height: 0 !important; cursor: grab; transition: transform 0.15s ease, box-shadow 0.15s ease; }
/* A little larger under the pointer, over its neighbours. */
.mg-card:hover { transform: scale(1.18); z-index: 2; box-shadow: 0 10px 28px rgba(0, 0, 0, 0.6); }
.mg-card img { width: 100%; display: block; border-radius: 6px; }
.mg-card.placed img { opacity: 0.45; }
.mg-card.placed { border-color: var(--m-accent) !important; }
.mg-badge { position: absolute; left: 50%; top: 45%; transform: translate(-50%, -50%); background: var(--m-accent); color: var(--m-on-accent); font-weight: 600; padding: 4px 10px; border-radius: 6px; }
</style>
