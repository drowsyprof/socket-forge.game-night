<script setup>
// A yes or no question over whatever screen the player is on (confirm.js).
import { nextTick, ref, watch } from 'vue';
import { asking } from './confirm.js';

const yes = ref(null);
watch(asking, async question => { if (question) { await nextTick(); yes.value?.focus(); } });
</script>

<template>
  <div v-if="asking" class="veil confirmveil" @click.self="asking.answer(false)" @keydown.esc.stop="asking.answer(false)">
    <div class="modal" role="alertdialog" :aria-label="asking.text">
      <p>{{ asking.text }}</p>
      <div class="foot"><button data-pad-home @click="asking.answer(false)">Cancel</button><button ref="yes" class="primary" @click="asking.answer(true)">Yes</button></div>
    </div>
  </div>
</template>

<style scoped>
.confirmveil { z-index: 200; }
.modal { max-width: 520px; }
</style>
