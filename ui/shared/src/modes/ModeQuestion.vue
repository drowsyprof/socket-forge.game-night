<script setup>
import { computed, ref, watch } from 'vue';
import { store } from '../store.js';
import { attempt } from '../connection.js';
import BlitzPiles from './BlitzPiles.vue';

// A question from the lobby's extension mode, over whatever screen the player is on. Any mode's
// questions can be answered here. Booster Blitz's piles have a screen of their own.
const question = computed(() => store.mode.questions[0] ?? null);
const chosen = ref([]);
watch(() => question.value?.id, () => { chosen.value = []; });
const piles = computed(() => question.value?.id === 'piles' && Array.isArray(question.value.data?.cards));
const pile = computed(() => (question.value?.id === 'pile' && Array.isArray(question.value.data?.theirs) ? question.value.data : null));
const single = computed(() => question.value.min === 1 && question.value.max === 1);
const ready = computed(() => chosen.value.length >= question.value.min && chosen.value.length <= question.value.max);

function choose(id) {
  if (single.value) return answer([id]);
  if (chosen.value.includes(id)) chosen.value = chosen.value.filter(c => c !== id);
  else if (chosen.value.length < question.value.max) chosen.value = [...chosen.value, id];
}
function answer(choices) { attempt('answerMode', { question: question.value.id, choices }); }
</script>

<template>
  <div v-if="question" class="veil modequestion" :class="{ mui: piles }">
    <BlitzPiles v-if="piles" :question="question" @done="answer" />
    <div v-else class="modal" role="dialog" :aria-label="question.title">
      <h2>{{ question.title }}</h2>
      <p v-if="question.text" class="modetext">{{ question.text }}</p>
      <p v-if="!single" class="msub">Choose {{ question.min === question.max ? question.min : `${question.min} to ${question.max}` }}. The order you choose in counts.</p>
      <div class="modechoices">
        <button v-for="c in question.choices" :key="c.id" :class="{ on: chosen.includes(c.id) }" :aria-pressed="chosen.includes(c.id)" @click="choose(c.id)">
          <b v-if="chosen.includes(c.id)">{{ chosen.indexOf(c.id) + 1 }}.</b> {{ c.label }}</button>
      </div>
      <div v-if="pile" class="msub">
        <div v-for="(p, i) in pile.theirs" :key="i"><template v-if="p">Their pile {{ i + 1 }}, played: {{ p.join(', ') }}</template></div>
        <div v-for="(p, i) in pile.mine" :key="`m${i}`">Your pile {{ i + 1 }}{{ p.played ? ', played' : '' }}: {{ p.cards.join(', ') }}</div>
      </div>
      <div v-if="!single" class="foot"><button class="primary" :disabled="!ready" @click="answer(chosen)">Done</button></div>
    </div>
  </div>
</template>

<style>
.modequestion { z-index: 70; }
.modequestion .modal { width: min(560px, 94vw); max-height: 90vh; overflow-y: auto; }
.modetext { white-space: pre-line; }
.modechoices { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 8px; margin: 12px 0; }
.modechoices .on { border-color: var(--m-accent, #e0b050); }
</style>
