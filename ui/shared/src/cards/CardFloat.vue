<script setup>
import { cardImage } from './images.js';

// The card under the pointer, shown large beside it (limited.js previewSpot places it).
defineProps({ card: { type: Object, default: null }, at: { type: Object, default: null } });
</script>

<template>
  <div v-if="card && at" class="cf" :style="{ left: `${at.left}px`, top: `${at.top}px` }" aria-hidden="true">
    <img :src="cardImage(card)" :alt="card.name" draggable="false">
  </div>
</template>

<style scoped>
.cf { position: fixed; width: 300px; height: 420px; z-index: 60; pointer-events: none; border-radius: 14px; overflow: hidden; box-shadow: 0 12px 40px rgba(0, 0, 0, .6); }
.cf img { width: 100%; height: 100%; object-fit: cover; display: block; }
</style>
