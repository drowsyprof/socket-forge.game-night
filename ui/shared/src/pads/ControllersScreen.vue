<script setup>
// Options → Controllers, in the controller UI: sets a controller up again, or forgets its layout.
import { computed } from 'vue';
import { store } from '../store.js';
import { padName } from './layouts.js';
import { controllers, forget, startSetup } from './setup.js';

const rows = computed(() => {
  const here = controllers.here.map(pad => ({ id: pad.id, name: pad.name, pad, saved: !!controllers.layouts[pad.id] }));
  const away = Object.keys(controllers.layouts).filter(id => !here.some(r => r.id === id)).map(id => ({ id, name: padName(id), pad: null, saved: true }));
  return [...here, ...away];
});
const about = r => [r.saved ? 'Set up by you' : r.pad.known ? 'Works without setting up' : "Not set up: we guess where its buttons are", ...(r.pad ? [] : ['not connected'])].join(' · ');
</script>

<template>
  <header class="mhead">
    <button class="mback" @click="store.screen = 'tiles'">Back</button>
    <h1>Controllers</h1>
    <span class="msub">Does a button do the wrong thing? Set the controller up.</span>
  </header>
  <div class="mbody padlist">
    <div v-if="!rows.length" class="mempty">No controller yet. Connect one and press a button on it.</div>
    <section v-for="r in rows" :key="r.id + (r.pad?.index ?? '')" class="mpanel">
      <div class="grow"><b>{{ r.name }}</b><div class="msub">{{ about(r) }}</div></div>
      <button v-if="r.saved" @click="forget(r.id)">Forget</button>
      <button v-if="r.pad" class="primary" @click="startSetup(r.pad)">{{ r.saved ? 'Set up again' : 'Set up' }}</button>
    </section>
  </div>
</template>

<style scoped>
.padlist { display: flex; flex-direction: column; gap: 12px; overflow-y: auto; }
.padlist .mpanel { display: flex; align-items: center; gap: 12px; padding: 12px 16px; max-width: 980px; }
.grow { flex: 1; }
</style>
