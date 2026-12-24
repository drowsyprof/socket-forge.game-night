<script setup>
import { computed, onMounted, ref } from 'vue';
import { store } from '../store.js';
import { desktop } from '../app/desktop.js';
import { llmOn } from '../app/llmContent.js';
import { chooseLlm } from './drivers.js';
import LlmChoice from './LlmChoice.vue';
import LlmPersona from './LlmPersona.vue';

// Adding an LLM to the lobby, in the desktop app. The app starts it as a program of its own
// (llm-player/), which joins with the lobby's code as any player does and takes a free seat.
const shown = computed(() => !!desktop?.llm && llmOn(store.settings));
const found = ref(null);
const choice = ref({ offer: '', model: '', effort: '' });
const persona = ref('');
const problem = ref('');
const starting = ref(false);

onMounted(async () => {
  if (!shown.value) return;
  found.value = await desktop.llm.found();
  choice.value = chooseLlm(found.value, null, { offer: found.value.seatDrivers[0] ?? '' });
});

async function add() {
  problem.value = '';
  starting.value = true;
  const { offer: driver, model, effort } = choice.value;
  try { await desktop.llm.join({ code: store.lobby.code, driver, model, effort, persona: persona.value }); } catch (e) { problem.value = e.message; }
  starting.value = false;
}
</script>

<template>
  <section v-if="shown" class="add-llm" aria-label="Add an LLM">
    <h3>Add an LLM</h3>
    <div v-if="!found?.seatDrivers.length" class="sub">{{ found ? 'No LLM found on this computer. Install Codex, Claude Code or Ollama, then open the app again.' : 'Looking for LLMs on this computer…' }}</div>
    <template v-else>
      <div class="add-llm-row">
        <LlmChoice :found="found" :offer="choice.offer" :model="choice.model" :effort="choice.effort" label="LLM player" @change="c => { choice = c; }" />
        <LlmPersona :persona="persona" @change="p => { persona = p; }" />
        <button :disabled="starting || !choice.offer" @click="add">{{ starting ? 'Starting…' : 'Add to the lobby' }}</button>
      </div>
      <div class="sub">It runs on this computer, with your own sign-in, and takes a free seat.</div>
      <div v-if="problem" class="sub">{{ problem }}</div>
    </template>
  </section>
</template>

<style scoped>
h3 { margin: 12px 0 6px; font-size: 15px; }
.add-llm-row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
</style>
