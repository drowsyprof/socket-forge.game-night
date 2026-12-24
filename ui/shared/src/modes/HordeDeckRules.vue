<script setup>
import { computed } from 'vue';
import { cardImage } from '../cards/images.js';
import { WAVES, BLOCKS, TOKEN_TYPES, LIBRARY, deckRuleCards, deckRulesProblems } from './horde.js';

// A Horde deck's own rules (horde.js), edited in the deck editor and saved in the deck's tags: how
// it reveals and casts its cards, how many it uses, whether its creatures block, whether it has a
// hand, and the type of its token cards. The rules cards they put in the Horde's command zone show
// beside them. The table's rules (life, setup turns, when the Horde falls) are the lobby's.
const props = defineProps({ rules: { type: Object, required: true } });
const emit = defineEmits(['close']);
const r = computed(() => props.rules);
const cards = computed(() => deckRuleCards(r.value));
const issues = computed(() => deckRulesProblems(r.value));
function setLibrary(i, v) {
  const n = Math.round(Number(v));
  r.value.library = r.value.library.map((x, j) => j === i ? (Number.isFinite(n) ? n : x) : x);
}
</script>

<template>
  <div class="modal settings horde-deckrules" role="dialog" aria-label="This Horde deck's rules">
    <h2>Horde deck rules</h2>
    <div class="sub">The rules this deck is built for. Every game with it uses them; the Horde lobby sets the rest.</div>
    <div class="hd-cards">
      <figure v-for="c in cards" :key="c"><img :src="cardImage({ name: c, set: 'SFHO' }, 'art_crop')" alt="" draggable="false"><figcaption>{{ c }}</figcaption></figure>
    </div>
    <label>Wave
      <select v-model="r.wave" aria-label="Wave">
        <option v-for="[v, n] in WAVES" :key="v" :value="v">{{ n }}</option>
      </select></label>
    <label>Blocking
      <select v-model="r.block" aria-label="Blocking">
        <option v-for="[v, n] in BLOCKS" :key="v" :value="v">{{ n }}</option>
      </select></label>
    <label :title="'A draw casts the top card; a returned permanent goes on top of its library (HordeMagic.com).'">The Horde has no hand
      <input v-model="r.noHand" type="checkbox" aria-label="The Horde has no hand"></label>
    <label>Token cards are
      <select v-model="r.tokenType" aria-label="Type of the token cards">
        <option v-for="t in TOKEN_TYPES" :key="t" :value="t">{{ t }} cards{{ t === 'Creature' ? ' (ours)' : '' }}</option>
      </select></label>
    <div class="sub">A token card becomes its token as it enters, or as it resolves for an instant or sorcery. Its type matters only to cards that look for one, such as Oath of Druids.</div>
    <h3>{{ LIBRARY[1] }}, by number of survivors</h3>
    <table class="hd-table">
      <thead><tr><th v-for="n in 4" :key="n">{{ n }}</th></tr></thead>
      <tbody><tr>
        <td v-for="(v, i) in r.library" :key="i">
          <input type="number" :min="LIBRARY[2]" :max="LIBRARY[3]" :value="v" :aria-label="`Horde cards used, ${i + 1} survivor${i ? 's' : ''}`" @change="setLibrary(i, $event.target.value)">
        </td>
      </tr></tbody>
    </table>
    <div class="sub">The Horde shuffles the deck and sets cards aside at random until this many remain.</div>
    <div v-for="p in issues" :key="p" class="sub hd-bad">{{ p }}</div>
    <div class="foot"><button class="primary" @click="emit('close')">Done</button></div>
  </div>
</template>

<style scoped>
.horde-deckrules { width: min(560px, 94vw); }
.horde-deckrules h3 { margin: 14px 0 4px; font-size: 13px; text-transform: uppercase; letter-spacing: .06em; opacity: .7; }
.hd-cards { display: flex; gap: 6px; margin: 8px 0; }
.hd-cards figure { width: 130px; margin: 0; font-size: 12px; text-align: center; }
.hd-cards img { width: 100%; aspect-ratio: 4/3; object-fit: cover; border-radius: 5px; }
.hd-table { border-collapse: collapse; }
.hd-table thead th { text-align: center; font-weight: normal; opacity: .7; }
.hd-table input { width: 64px; }
.hd-bad { color: #e88; }
</style>
