<script setup>
// The minimal main menu: entries as large plain text, no art.
defineProps({ entries: { type: Array, required: true } });
const emit = defineEmits(['open']);
</script>

<template>
  <nav class="minimal" aria-label="Main menu">
    <button v-for="e in entries" :key="e.id" class="minimal-item" :disabled="!e.go" @click="emit('open', e)">
      <b>{{ e.label }}</b><span>{{ e.go ? e.sub : e.lock }}</span>
    </button>
  </nav>
</template>
