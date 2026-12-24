<script setup>
import { computed, ref } from 'vue';
import CardArt from '../cards/CardArt.vue';
import { findTokens, setToken, tokenCount, tokensIn } from './hordeTokens.js';

// A Horde deck's tokens (hordeTokens.js): how many of each it has and the printing each is shown in,
// and every other token of Forge's to add.
const props = defineProps({
  deck: { type: Object, required: true },
  // The deck's tokens and those its cards make (hordeTokenRows).
  rows: { type: Array, required: true },
  // Forge's tokens, or null while they load.
  all: { type: Array, default: null },
});
defineEmits(['art', 'close']);
const typed = ref('');
const SHOWN = 60;
const shown = ref(SHOWN);
const found = computed(() => { const has = new Set(props.rows.map(t => t.script)); return findTokens(props.all, typed.value).filter(t => !has.has(t.script)); });
const facts = t => [t.pt, t.type?.replace(/ - /, ' — ')].filter(Boolean).join(' ');
const step = (t, n) => setToken(props.deck, t.script, tokensIn(props.deck, t.script) + n);
</script>

<template>
  <div class="mpanel ht-dialog" role="dialog" aria-label="The Horde's tokens">
    <div class="ht-head"><span>Tokens · {{ tokenCount(deck) }}</span><button @click="$emit('close')">Done</button></div>
    <div class="ht-body">
      <div class="msub">Tokens in the Horde's library, and the ones its cards make. Click a picture to choose its printing.</div>
      <div v-if="!rows.length" class="msub">None yet. Add one below.</div>
      <div class="ht-tokens">
        <div v-for="t in rows" :key="t.script" class="ht-token" :class="{ on: t.count }">
          <button class="ht-img" :title="`${t.name}: choose a printing`" @click="$emit('art', t)"><CardArt :card="{ name: t.name, img: t.img, type: t.type ?? 'Token', text: t.text }" :alt="t.name" lazy /></button>
          <span class="ht-name">{{ t.name }}</span>
          <span class="msub">{{ facts(t) }}</span>
          <span class="msub">{{ t.set ? `${t.set} · ${t.number}` : "Forge's choice of printing" }}</span>
          <span class="ht-count">
            <button :aria-label="`One fewer ${t.name}`" :disabled="!t.count" @click="step(t, -1)">−</button>
            <input type="number" min="0" max="999" :value="t.count" :aria-label="`How many ${t.name} tokens`" @change="setToken(deck, t.script, $event.target.value); $event.target.value = tokensIn(deck, t.script)">
            <button :aria-label="`One more ${t.name}`" @click="step(t, 1)">+</button>
          </span>
          <span v-if="!t.count" class="msub">Made by its cards</span>
        </div>
      </div>
      <div class="ht-add"><span>Add a token</span>
        <input v-model="typed" type="search" placeholder="Name, type, color or text" aria-label="Find a token" autocomplete="off" @input="shown = SHOWN"></div>
      <div v-if="!all" class="msub">Loading Forge's tokens…</div>
      <div v-else-if="!found.length" class="msub">No other token matches.</div>
      <div v-else class="ht-tokens">
        <button v-for="t in found.slice(0, shown)" :key="t.script" class="ht-token" :title="t.text || t.name" @click="step(t, 1)">
          <CardArt :card="{ name: t.name, img: t.img, type: t.type, text: t.text }" :alt="t.name" lazy />
          <span class="ht-name">{{ t.name }}</span>
          <span class="msub">{{ facts(t) }}</span>
        </button>
      </div>
      <button v-if="found.length > shown" @click="shown += SHOWN">More ({{ found.length - shown }} left)</button>
    </div>
  </div>
</template>

<style scoped>
.ht-dialog { width: min(920px, 100%); max-height: min(86vh, 900px); display: flex; flex-direction: column; gap: 12px; padding: 18px; }
.ht-head, .ht-add { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
.ht-head > span, .ht-add > span { font-family: var(--m-display); font-weight: 700; font-size: 17px; }
.ht-add input { flex: 0 1 420px; }
.ht-body { flex: 1; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 12px; padding: 2px; }
.ht-tokens { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 12px; }
.ht-token { display: flex; flex-direction: column; gap: 4px; padding: 6px; text-align: left; font-size: 13px; height: auto; border: 1px solid var(--m-line); border-radius: 8px; }
.ht-token.on { border-color: var(--m-accent); }
.ht-token .cart { flex: none; border-radius: 6px; }
.mui .ht-img { padding: 0; min-height: 0; border: none; display: block; }
.ht-name { font-weight: 700; }
.ht-count { display: flex; gap: 4px; margin-top: auto; }
.mui .ht-count button { width: 30px; min-height: 30px; padding: 0; flex: none; }
.ht-count input { flex: 1; min-width: 0; text-align: center; }
</style>
