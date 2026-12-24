<script setup>
import { store } from '../store.js';
import { saveSettings } from './actions.js';

// Options → Experimental LLM Content (llmContent.js): whether the app offers anything of LLMs. Off by
// default. An LLM runs on the player's own computer, so only the desktop app can start one.
function set(on) { store.settings.llmContent = on; saveSettings(); }
function back() { store.screen = 'tiles'; }
</script>

<template>
  <header class="mhead">
    <button class="mback" @click="back"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>Back</button>
    <h1>Experimental LLM Content</h1>
    <span class="msub">Large language models at the table. Off unless you turn it on.</span>
  </header>
  <div class="mbody access" style="flex-direction: column; gap: 16px; overflow-y: auto">
    <section class="mpanel">
      <label class="atoggle"><input type="checkbox" :checked="store.settings.llmContent" @change="set($event.target.checked)">
        <strong>Show experimental LLM content</strong></label>
      <span class="msub">On, the desktop app can add an LLM (Claude, Codex or a local Ollama model) to your lobby as a player, and Options → Accessibility has AI annotations: an AI's advice at each of your decisions. They run on this computer, with your own sign-in.</span>
      <span class="msub">Off, the app offers none of it. A lobby always says which of its players are LLMs.</span>
    </section>
  </div>
</template>
