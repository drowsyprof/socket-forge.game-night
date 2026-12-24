<script setup>
import { fullImage } from './images.js';
import DrawnCard from './DrawnCard.vue';

// A card large, with Forge's current text beside it: right-click on a card, on the board or in a
// question (AskDialog). A face-down card of the player's shows its face (matchView.lookUnder).
// Outside a game (`inGame` false: a card in a pack) the text is the card's printed Oracle text,
// with `pt` as the server's deck lists send it. Clicking outside it or Close closes it.
defineProps({ card: { type: Object, required: true }, inGame: { type: Boolean, default: true } });
const emit = defineEmits(['close']);
</script>

<template>
  <div class="veil zoomveil" @click.self="emit('close')" @contextmenu.prevent="emit('close')">
    <div class="modal"><div class="zoom">
      <DrawnCard v-if="card.artOnly" :card="card" />
      <img v-else-if="fullImage(card)" :src="fullImage(card)" alt="">
      <div class="txt"><h2>{{ card.flavorName ?? card.name }}</h2><div v-if="card.flavorName && !card.oracleName" class="sub"><i>{{ card.name }}</i></div><div v-if="card.oracleName" class="sub"><i>{{ card.oracleName }}</i></div><div class="sub">{{ card.cost }}</div>
        <pre>{{ card.type }}

{{ card.text }}<template v-if="card.power != null">

{{ card.power }}/{{ card.toughness }}</template><template v-else-if="card.pt">

{{ card.pt }}</template><template v-if="card.tapped">

Tapped</template><template v-if="card.damage">
Damage marked: {{ card.damage }}</template></pre>
        <div v-if="card.lookingUnder" class="sub">Face down. Other players see only its back.</div>
        <div v-if="inGame" class="sub">Current text from Forge, including gained and lost abilities.</div></div>
    </div><div class="foot"><button @click="emit('close')">Close</button></div></div>
  </div>
</template>
