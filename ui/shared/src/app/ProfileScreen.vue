<script setup>
import { ref, watch } from 'vue';
import { store } from '../store.js';
import { saveProfile } from './actions.js';
import { profileOf, cleanName, MAX_NAME } from './profile.js';
import PortraitPicker from './PortraitPicker.vue';

// Options → Profile: the name this person plays under and their portrait, one of Forge's player
// avatars. Kept in this browser (profile.js); every lobby seats them with it.
const start = profileOf(store.settings.profile);
const name = ref(start.name);
const portrait = ref(start.portrait);
function keep() { saveProfile({ name: name.value, portrait: portrait.value }); }
watch(portrait, keep);
function back() { store.screen = 'tiles'; }
</script>

<template>
  <header class="mhead">
    <button class="mback" @click="back"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>Back</button>
    <h1>Profile</h1>
    <span class="msub">The name and portrait you sit down with, here and at other people's tables.</span>
  </header>
  <div class="mbody" style="flex-direction: column; gap: 16px; overflow-y: auto">
    <label class="mpanel" style="display: flex; flex-direction: column; gap: 8px; max-width: 420px">
      <strong>Name</strong>
      <input v-model="name" :maxlength="MAX_NAME" placeholder="Your name" aria-label="Your name" @change="keep" @blur="name = cleanName(name); keep()">
      <span class="msub">Left empty, the server gives you a name such as "Player 3".</span>
    </label>
    <section class="mpanel" aria-label="Portrait" style="display: flex; flex-direction: column; gap: 8px">
      <strong>Portrait</strong>
      <span class="msub">Forge's player avatars. Your seat shows it in a game where you have no commander.</span>
      <div v-if="!store.welcome?.portraits?.length" class="mempty">Waiting for Forge's avatars…</div>
      <PortraitPicker v-else v-model="portrait" :portraits="store.welcome.portraits" inline label="Your portrait" />
    </section>
  </div>
</template>
