<script setup>
import { cardImage } from './images.js';

// An ability as the stack draws it: the source's art over an "Ability" bar and the ability's text.
// Used on the stack and when putting triggers in order.
const props = defineProps({ source: { type: Object, default: null }, text: { type: String, default: '' } });
const art = () => props.source && cardImage(props.source, 'art_crop');
</script>

<template>
  <div class="abilitycard">
    <div class="aart" :style="art() ? { backgroundImage: `url(${JSON.stringify(art())})` } : null"></div>
    <b>{{ source?.name ?? 'Ability' }}</b><i>Ability</i><small>{{ text }}</small>
  </div>
</template>
