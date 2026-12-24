<script setup>
import { PERSONAS } from '@game-night/shared/personas.mjs';

// An LLM player's personality: how it talks in the chat (@game-night/shared/personas.mjs).
// '' is Random: the LLM takes one of them, all but Quiet. Emits `change` with the id.
const props = defineProps({ persona: String });
const emit = defineEmits(['change']);
const line = id => PERSONAS.find(p => p.id === id)?.line ?? 'One of the personalities below, picked at random.';
</script>

<template>
  <label class="seat-limit" :title="line(props.persona)">
    <span>Personality</span>
    <select class="seat-offer" :value="props.persona ?? ''" aria-label="Personality" @change="emit('change', $event.target.value)">
      <option value="">Random</option>
      <option v-for="p in PERSONAS" :key="p.id" :value="p.id">{{ p.name }}</option>
    </select>
  </label>
</template>
