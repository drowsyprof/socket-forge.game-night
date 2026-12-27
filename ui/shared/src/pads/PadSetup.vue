<script setup>
// Setting up a controller that the browser doesn't know (setup.js): the offer, and then each control in turn.
import { computed } from 'vue';
import { CONTROLS, describe } from './layouts.js';
import { controllers, decline, skipControl, startSetup, stopSetup } from './setup.js';

const setup = computed(() => controllers.setup);
const status = computed(() => {
  const s = setup.value;
  if (s.lost) return 'The controller is disconnected. Connect it again to go on.';
  if (s.phase === 'still') return 'Let go of every button and stick.';
  return s.phase === 'release' ? `${describe(s.heard)}. Let go.` : 'Waiting…';
});
</script>

<template>
  <div v-if="setup" class="veil padsetup">
    <div class="modal" role="dialog" aria-label="Controller setup">
      <h2>{{ setup.name }} · {{ setup.at + 1 }} of {{ CONTROLS.length }}</h2>
      <p class="ask">{{ setup.control.ask }}</p>
      <p class="msub">{{ status }}</p>
      <p v-if="setup.layout.a" class="msub">Doesn't your controller have it? Press A again to skip it.{{ setup.layout.b ? ' Press B again to go back one.' : '' }}</p>
      <div class="foot"><button @click="stopSetup">Cancel</button><button data-pad-home @click="skipControl">Skip</button></div>
    </div>
  </div>
  <div v-else-if="controllers.offered" class="veil padsetup">
    <div class="modal" role="dialog" aria-label="Set up this controller?">
      <h2>Set up this controller?</h2>
      <p>We don't know where <b>{{ controllers.offered.name }}</b> has its buttons, so some may do the wrong thing. Press each one when asked, and this browser remembers it.</p>
      <div class="foot"><button @click="decline">Not now</button><button class="primary" data-pad-home @click="startSetup(controllers.offered)">Set up</button></div>
    </div>
  </div>
</template>

<style scoped>
.padsetup { position: fixed; z-index: 220; }
.modal { width: min(620px, 92vw); font-size: 18px; }
.modal h2 { font-size: 20px; }
.ask { font-size: 26px; font-weight: 600; margin: 18px 0; }
</style>
