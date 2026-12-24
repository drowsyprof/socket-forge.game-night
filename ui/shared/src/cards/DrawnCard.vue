<script setup>
import { computed } from 'vue';
import { cardImage } from './images.js';
import { paragraphs, textSize } from './cardArt.js';

// A card whose only picture is its art (the server's `artOnly`), such as a mode's rules card: the art
// with the card's name, type and text drawn around it. As wide as its place; everything in it is in
// proportion (cqw). The art is a background, so it isn't styled or sized as a whole card's picture is.
const props = defineProps({ card: { type: Object, required: true } });
const art = computed(() => cardImage(props.card, 'art_crop'));
const type = computed(() => props.card.piece === 'rules' ? 'Rules' : props.card.type);
</script>

<template>
  <div class="drawn"><div class="drawn-in">
    <b class="drawn-bar">{{ card.name }}</b>
    <div class="drawn-art" :style="art ? { backgroundImage: `url('${art}')` } : {}"></div>
    <span class="drawn-bar drawn-type">{{ type }}</span>
    <div class="drawn-text" :style="{ fontSize: `${textSize(card.text)}cqw` }"><p v-for="(p, i) in paragraphs(card.text)" :key="i">{{ p }}</p></div>
  </div></div>
</template>

<style scoped>
.drawn { aspect-ratio: 63/88; container-type: inline-size; text-align: left; font-style: normal; }
.drawn-in { box-sizing: border-box; height: 100%; display: flex; flex-direction: column; gap: 1.2cqw; padding: 4cqw; border-radius: 4.5cqw; background: #0d0f14; color: #15171c; box-shadow: 0 3cqw 12cqw rgba(0, 0, 0, .7); }
.drawn-bar { flex: none; padding: 1.4cqw 3cqw; border-radius: 2cqw; background: #c9ced8; font-size: 5.4cqw; line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.drawn-type { font-size: 4.4cqw; font-weight: 600; }
.drawn-art { flex: none; height: 42cqw; border-radius: 1cqw; background: #2a303d center 25% / cover; }
.drawn-text { flex: 1; min-height: 0; padding: 2.5cqw 3cqw; border-radius: 1cqw; background: #e9ebf0; line-height: 1.25; overflow: hidden; }
.drawn-text p { margin: 0 0 .5em; }
</style>
