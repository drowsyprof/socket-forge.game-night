<script setup>
import { computed } from 'vue';
import { store } from '../store.js';
import { attempt } from '../connection.js';
import { saveSettings } from './actions.js';

// Options → Sound: the match menu's Sound and Music volume (sound.js, music.js), the same settings.
// The admin's also set Forge's own sounds and music, for Adventure's screen.
const admin = computed(() => !!store.welcome?.admin);
function set(key, value) {
  store.settings[key] = value;
  saveSettings();
  const { sound, volume, musicVolume } = store.settings;
  if (admin.value) attempt('soundPrefs', { settings: { sound, volume, musicVolume } });
}
function back() { store.screen = 'tiles'; }
</script>

<template>
  <header class="mhead">
    <button class="mback" @click="back"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>Back</button>
    <h1>Sound</h1>
    <span class="msub">The same settings as the match menu's.</span>
  </header>
  <div class="mbody access rules" style="flex-direction: column; gap: 16px; overflow-y: auto">
    <section class="mpanel">
      <label class="atoggle"><input type="checkbox" :checked="store.settings.sound" @change="set('sound', $event.target.checked)">
        <strong>Sound effects</strong></label>
      <label class="rrow">Volume
        <input type="range" min="0" max="1" step="0.05" :value="store.settings.volume" :disabled="!store.settings.sound" aria-label="Sound effects volume" @change="set('volume', Number($event.target.value))"></label>
    </section>
    <section class="mpanel">
      <label class="rrow"><strong>Music</strong>
        <input type="range" min="0" max="1" step="0.05" :value="store.settings.musicVolume" aria-label="Music volume" @change="set('musicVolume', Number($event.target.value))"></label>
      <span class="msub">All the way down turns the music off.</span>
    </section>
    <span v-if="admin" class="msub">Adventure's screen plays Forge's own sounds and music, and takes these settings too the next time Adventure starts.</span>
  </div>
</template>
