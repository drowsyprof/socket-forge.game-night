<script setup>
import { computed } from 'vue';
import { store } from '../store.js';
import { savePersonal, saveSettings } from './actions.js';
import { INTERRUPTS, GRAVEYARD_ORDERS, promptsFrom } from './forgePrefs.js';

// Options → Prompts: each player's own (forgePrefs.js), kept in their browser. The server applies them
// to the player's seat in every game; the lost-mana warning is this app's (priority.js).
const prompts = computed(() => promptsFrom(store.settings.prompts));

function setPrompts(change) {
  store.settings.prompts = { ...prompts.value, ...change };
  savePersonal();
}
function setInterrupt(k, on) { setPrompts({ interrupts: { ...prompts.value.interrupts, [k]: on } }); }
function setWarning(on) { store.settings.manaWarning = on; saveSettings(); }
function back() { store.screen = 'tiles'; }
</script>

<template>
  <header class="mhead">
    <button class="mback" @click="back"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>Back</button>
    <h1>Prompts</h1>
    <span class="msub">When the game stops to ask you. These are yours, at any table.</span>
  </header>
  <div class="mbody access rules" style="flex-direction: column; gap: 16px; overflow-y: auto">
    <section class="mpanel">
      <strong>What stops a yield</strong>
      <span class="msub">While you yield (pass until the end of the turn, until the stack is empty, or until a step), Forge passes for you until one of these happens. It still asks anything that needs a decision, such as blockers.</span>
      <label v-for="[k, words] in INTERRUPTS" :key="k" class="atoggle sub"><input type="checkbox" :checked="prompts.interrupts[k]" @change="setInterrupt(k, $event.target.checked)">
        {{ words }}</label>
    </section>
    <section class="mpanel">
      <label class="atoggle"><input type="checkbox" :checked="store.settings.manaWarning !== false" @change="setWarning($event.target.checked)">
        <strong>Warn before floating mana is lost</strong></label>
      <span class="msub">When passing would empty mana you haven't spent, the pass button says so and waits for a second press, and the game doesn't pass for you.</span>
    </section>
    <section class="mpanel">
      <strong>Ordering cards going to your graveyard</strong>
      <span class="msub">When several of your cards go to the graveyard at once, Forge can ask you their order. It matters only for cards that care about the graveyard's order. An effect that reorders a graveyard always asks.</span>
      <label class="rrow">Ask me
        <select :value="prompts.graveyardOrder" @change="setPrompts({ graveyardOrder: $event.target.value })">
          <option v-for="[k, words] in GRAVEYARD_ORDERS" :key="k" :value="k">{{ words }}</option>
        </select></label>
    </section>
  </div>
</template>
