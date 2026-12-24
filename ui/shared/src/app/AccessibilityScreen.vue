<script setup>
import { onMounted, ref } from 'vue';
import { store } from '../store.js';
import { saveSettings } from './actions.js';
import { desktop } from './desktop.js';
import { llmOn } from './llmContent.js';
import LlmChoice from '../llm/LlmChoice.vue';

// Options → Accessibility: AI annotations (annotations/), where the desktop app can run an LLM, and the
// turn and priority markers on the table (Portrait.vue, waiting.js).
function set(key, value) { store.settings[key] = value; saveSettings(); }
function setLlm({ offer, model, effort }) {
  Object.assign(store.settings, { aiDriver: offer ?? '', aiModel: model ?? '', aiEffort: effort ?? '' });
  saveSettings();
}
const found = ref(null);
onMounted(async () => { found.value = await desktop?.llm?.found() ?? null; });
function back() { store.screen = 'tiles'; }
</script>

<template>
  <header class="mhead">
    <button class="mback" @click="back"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>Back</button>
    <h1>Accessibility</h1>
    <span class="msub">Make games easier to follow. These are yours, on any server.</span>
  </header>
  <div class="mbody access" style="flex-direction: column; gap: 16px; overflow-y: auto">
    <!-- AI annotations are LLM content: shown only with Options → Experimental LLM Content on (llmContent.js). -->
    <section v-if="desktop?.llm && llmOn(store.settings)" class="mpanel">
      <label class="atoggle"><input type="checkbox" :checked="store.settings.aiAnnotations" @change="set('aiAnnotations', $event.target.checked)">
        <strong>AI annotations</strong></label>
      <span class="msub">Whenever you have a decision to make, an AI looks at the game and advises you in plain words, in large type in a banner across the bottom of the screen: what is going on, what you can do, what it would do, and which cards and buttons to click. It sees only what you can see. The table gets smaller to make room. You can also turn it on or off from the menu (⚙) during a game.</span>
      <strong>Your AI</strong>
      <span class="msub">The app runs it on this computer, with your own Codex or Claude sign-in, or a local Ollama model. Low reasoning is usually enough. Every decision uses some of your Codex or Claude usage, or this computer's time with Ollama.</span>
      <div v-if="!found?.seatDrivers?.length" class="mempty">No AI found on this computer. Install Codex, Claude Code or Ollama, then open the app again.</div>
      <div v-else class="achoices llm"><LlmChoice :found="found" :offer="store.settings.aiDriver" :model="store.settings.aiModel" :effort="store.settings.aiEffort" label="Adviser" explainer @change="setLlm" /></div>
    </section>
    <section class="mpanel">
      <label class="atoggle"><input type="checkbox" :checked="store.settings.turnMarkers" @change="set('turnMarkers', $event.target.checked)">
        <strong>Turn and priority markers</strong></label>
      <span class="msub">A gold ribbon ("Your turn", "Bo's turn") and ring on the active player's portrait and a gold edge around their board; a blue chip ("Your move", "Choosing blockers") on whoever the game is waiting on. The line under the pass button names whose turn it is. Off, the active player's portrait shows only the step's name.</span>
    </section>
  </div>
</template>

<style>
.access .mpanel { display: flex; flex-direction: column; gap: 8px; max-width: 980px; }
.access .atoggle { display: flex; align-items: center; gap: 12px; font-size: 18px; cursor: pointer; }
.access .atoggle.sub { margin-top: 8px; font-size: 16px; }
.access .atoggle input { width: 24px; height: 24px; }
.access .achoices { display: flex; flex-wrap: wrap; gap: 8px; }
.access .achoices button { font-size: 16px; padding: 8px 16px; border: 2px solid transparent; }
.access .achoices button.on { border-color: var(--accent, #ffd400); box-shadow: 0 0 0 2px var(--accent, #ffd400); }
.access .achoices.llm select { font-size: 16px; padding: 6px 10px; }
</style>
