<script setup>
// What shows for something that needs Forge while it is still loading. It opens by itself (navigation.js).
import { store } from '../store.js';
import { stopOpening } from './navigation.js';
</script>

<template>
  <div class="mempty floading" role="status">
    <div>
      <strong>{{ store.connected ? 'Starting Forge…' : 'Waiting for the server…' }}</strong>
      <p>What you chose opens as soon as Forge is ready.</p>
      <div class="floading-bar" aria-hidden="true"></div>
      <button data-pad-home @click="stopOpening">Back</button>
    </div>
  </div>
</template>
