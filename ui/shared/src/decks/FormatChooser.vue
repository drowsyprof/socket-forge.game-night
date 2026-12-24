<script setup>
import { computed } from 'vue';
import { DECK_FORMATS, formatName, toggled } from './deckFormats.js';

// Which formats' decks a gallery takes (deckFormats.js): a box for each format offered, grouped by
// the kind of deck. modelValue: the codes ticked. Emits the new list; at least one stays ticked.
const props = defineProps({ offer: { type: Array, required: true }, modelValue: { type: Array, required: true }, label: { type: String, default: 'Formats' } });
const emit = defineEmits(['update:modelValue']);
const GROUPS = [['constructed', 'Constructed decks'], ['commander', 'Commander decks'], ['any', 'Either']];
const groups = computed(() => GROUPS.map(([kind, name]) => ({ name, codes: DECK_FORMATS.filter(f => f.kind === kind && props.offer.includes(f.code)).map(f => f.code) }))
  .filter(g => g.codes.length));
const showNames = computed(() => groups.value.length > 1);
function flip(code) {
  const next = toggled(props.modelValue, code);
  if (next.length) emit('update:modelValue', next);
}
</script>

<template>
  <div class="fc" role="group" :aria-label="label">
    <div v-for="g in groups" :key="g.name" class="fc-group">
      <div v-if="showNames" class="msub">{{ g.name }}</div>
      <div class="fc-codes">
        <label v-for="code in g.codes" :key="code" class="fc-box">
          <input type="checkbox" :checked="modelValue.includes(code)" :disabled="modelValue.length === 1 && modelValue.includes(code)" @change="flip(code)">
          {{ formatName(code) }}
        </label>
      </div>
    </div>
  </div>
</template>

<style scoped>
.fc { display: flex; flex-direction: column; gap: 8px; }
.fc-codes { display: flex; flex-wrap: wrap; gap: 4px 14px; }
.fc-box { display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; }
</style>
