<script setup>
import { computed, ref, watch } from 'vue';
import { cardImage } from '../cards/images.js';
import { artCard } from './menu.js';
import { scryfallArt } from './tileArt.js';

// A menu tile's picture: the art of the card that the tile names. It comes from the server, as any
// card's picture does, and from Scryfall when Forge doesn't have the card. The app has no copy of it.
const props = defineProps({ entry: { type: Object, required: true } });
const failed = ref(0);
const card = computed(() => artCard(props.entry));
watch(() => props.entry.art, () => { failed.value = 0; });
const src = computed(() => card.value && [cardImage(card.value, 'art_crop'), scryfallArt(card.value)][failed.value]);
</script>

<template>
  <img v-if="src" :src="src" :style="{ objectPosition: entry.artAt }" alt="" draggable="false" @error="failed++">
</template>
