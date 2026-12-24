<script setup>
import { computed } from 'vue';
import { llmProviders, codexWays, providerOf, driverOptions, modelOf, chooseLlm, effortLabel } from './drivers.js';

// Which LLM plays or advises, one dropdown after another: the LLM, for Codex its CLI or app-server, then
// the model and its reasoning level. `found` is what the desktop app found on this computer (drivers.js).
// With no model or level chosen, the LLM's program uses its own. Emits `change` with the new
// { offer, model, effort }. `explainer`: for AI annotations, which always use Codex's app-server.
const props = defineProps({ found: Object, offer: String, model: String, effort: String, label: { type: String, default: 'Player' }, explainer: Boolean });
const emit = defineEmits(['change']);

const choice = computed(() => ({ offer: props.offer ?? '', model: props.model ?? '', effort: props.effort ?? '' }));
const providers = computed(() => llmProviders(props.found));
const provider = computed(() => providerOf(choice.value.offer));
const ways = computed(() => codexWays(props.found));
const options = computed(() => driverOptions(props.found, choice.value.offer));
const model = computed(() => modelOf(props.found, choice.value.offer, choice.value.model));
const pick = change => emit('change', chooseLlm(props.found, choice.value, change));
</script>

<template>
  <select v-if="providers.length" class="seat-offer" :value="provider" :aria-label="`${label} LLM`" @change="pick({ provider: $event.target.value })">
    <option v-if="!provider" value="">Choose an LLM</option>
    <option v-for="p in providers" :key="p.id" :value="p.id">{{ p.label }}</option>
  </select>
  <select v-if="provider === 'codex' && ways.length && !explainer" class="seat-offer" :value="choice.offer" :aria-label="`${label} Codex`" @change="pick({ offer: $event.target.value })">
    <option v-for="w in ways" :key="w.id" :value="w.id">{{ w.label }}</option>
  </select>
  <select v-if="options?.models?.length" class="seat-offer" :value="choice.model" :aria-label="`${label} model`" @change="pick({ model: $event.target.value })">
    <option v-if="!choice.model" value="">Default model</option>
    <option v-for="m in options.models" :key="m.id" :value="m.id">{{ m.label }}</option>
  </select>
  <select v-if="model?.efforts?.length" class="seat-offer" :value="choice.effort" :aria-label="`${label} ${(options.effortLabel ?? 'reasoning').toLowerCase()}`" @change="pick({ effort: $event.target.value })">
    <option v-if="!choice.effort" value="">{{ options.effortLabel ?? 'Reasoning' }}: default</option>
    <option v-for="e in model.efforts" :key="e" :value="e">{{ effortLabel(options, e) }}</option>
  </select>
</template>
