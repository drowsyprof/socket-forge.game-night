<script setup>
import { computed } from 'vue';
import { store } from '../store.js';
import { backdropChoices, chooseScene, musicChoices } from '../game/scene.js';

// The picture behind this player's games, and their music (scene.js). Nobody else sees or hears it.
const backdrops = computed(() => backdropChoices());
const music = computed(() => musicChoices());
</script>

<template>
  <label class="backdrop-choice">
    <span class="msub">Background</span>
    <select :value="store.scene.background" aria-label="Background" @change="e => chooseScene({ background: e.target.value })">
      <option v-for="[id, label] in backdrops" :key="id" :value="id">{{ label }}</option>
    </select>
  </label>
  <label class="backdrop-choice">
    <span class="msub">Music</span>
    <select :value="store.scene.music" aria-label="Music" @change="e => chooseScene({ music: e.target.value })">
      <template v-for="g in music" :key="g.label">
        <optgroup v-if="g.label" :label="g.label"><option v-for="[id, label] in g.options" :key="id" :value="id">{{ label }}</option></optgroup>
        <template v-else><option v-for="[id, label] in g.options" :key="id" :value="id">{{ label }}</option></template>
      </template>
    </select>
  </label>
</template>
