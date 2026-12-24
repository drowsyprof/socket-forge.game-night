<script setup>
import { ref, computed, watch, onBeforeUnmount } from 'vue';
import { cardImage } from './images.js';
import { costSymbols } from '../decks/deckEdit.js';
import { retryDelay, tryUrl, plateLines } from './cardArt.js';

// A card's whole image from the server, over its text plate. The plate shows while the image loads
// and stays when there is none: Scryfall hasn't got Alchemy's rebalanced cards or custom cards,
// and a download can fail. A failed image is asked for again a few seconds later (cardArt.js).
const props = defineProps({
  card: { type: Object, required: true },
  lazy: Boolean,
  alt: { type: String, default: null },
});
const failures = ref(0);
const waiting = ref(false);
const loaded = ref(false);
let timer = null;
const base = computed(() => cardImage(props.card));
watch(base, () => { clearTimeout(timer); failures.value = 0; waiting.value = false; loaded.value = false; });
onBeforeUnmount(() => clearTimeout(timer));
const gaveUp = computed(() => failures.value > 0 && retryDelay(failures.value) == null);
const src = computed(() => waiting.value || gaveUp.value ? null : tryUrl(base.value, failures.value));
const plate = computed(() => plateLines(props.card));

function failed() {
  failures.value++;
  const wait = retryDelay(failures.value);
  if (wait == null) return;
  waiting.value = true;
  timer = setTimeout(() => { waiting.value = false; }, wait);
}
</script>

<template>
  <span class="cart">
    <span v-if="!loaded" class="cart-plate" :class="{ none: gaveUp || !base }" :aria-hidden="!!src">
      <span class="cart-head"><b>{{ plate.name }}</b><span v-if="plate.cost" class="cart-cost"><span v-for="(sym, i) in costSymbols(plate.cost)" :key="i" class="mpip cart-sym" :class="'WUBRG'.includes(sym) && sym.length === 1 ? sym : 'C'">{{ sym }}</span></span></span>
      <span class="cart-type">{{ plate.type }}</span>
      <span class="cart-text">{{ plate.text }}</span>
      <span v-if="plate.pt" class="cart-pt">{{ plate.pt }}</span>
    </span>
    <img v-if="src" :src="src" :alt="alt ?? card.name" :loading="lazy ? 'lazy' : 'eager'" draggable="false"
      :class="{ shown: loaded }" @load="loaded = true" @error="failed">
  </span>
</template>

<style scoped>
.cart { position: relative; display: block; width: 100%; aspect-ratio: 5/7; overflow: hidden; border-radius: inherit; container-type: inline-size; }
.cart img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; display: block; opacity: 0; }
.cart img.shown { opacity: 1; }
.cart-plate { position: absolute; inset: 0; display: flex; flex-direction: column; gap: 3cqw; padding: 6cqw; text-align: left;
  background: linear-gradient(160deg, #3a4253, #1d2230); color: #dfe6f2; font-size: clamp(8px, 6.5cqw, 15px); line-height: 1.3; border: 2px solid #5b6578; border-radius: inherit; }
.cart-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 4cqw; }
.cart-head b { font-size: 1.1em; }
.cart-cost { display: inline-flex; flex-wrap: wrap; justify-content: flex-end; gap: 1px; flex: none; max-width: 45%; }
.cart-sym { width: 1.35em; height: 1.35em; font-size: .75em; }
.cart-type { font-style: italic; border-bottom: 1px solid #5b6578; padding-bottom: 2cqw; }
.cart-text { flex: 1; min-height: 0; overflow: hidden; white-space: pre-line; mask-image: linear-gradient(#000 80%, transparent); }
.cart-pt { align-self: flex-end; font-weight: 700; }
</style>
