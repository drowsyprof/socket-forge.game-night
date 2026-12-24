<script setup>
import { ref, computed, watch } from 'vue';
import { cardImage, tokenImage } from './images.js';
import DrawnCard from './DrawnCard.vue';
import { cardClasses, commanderOwner } from '../game/game.js';

// variant: 'card' shows the whole card (hand, dialogs, stack); 'tile' an art-forward battlefield
// tile with a name strip and P/T badge; 'land' a short strip for lands. Hover shows the whole card.
const props = defineProps({
  card: { type: Object, required: true },
  count: { type: Number, default: 0 },
  plain: Boolean,
  variant: { type: String, default: 'card' },
});
const attempt = ref(0);
watch(() => props.card.name + '|' + props.card.set, () => { attempt.value = 0; });
const version = computed(() => props.variant === 'card' ? 'normal' : 'art_crop');
const src = computed(() => {
  // The server's image first; for a token the server can't find, Scryfall's token search.
  if (attempt.value === 0) return cardImage(props.card, version.value) ?? (props.card.token ? tokenImage(props.card, version.value) : null);
  return attempt.value === 1 && props.card.token ? tokenImage(props.card, version.value) : null;
});
const hit = ref(false);
// Shake when the card takes damage.
watch(() => props.card.damage || 0, (n, o) => {
  if (n > o) { hit.value = false; requestAnimationFrame(() => { hit.value = true; setTimeout(() => { hit.value = false; }, 500); }); }
});
const classes = computed(() => ({ ...(props.plain ? { back: props.card.hidden } : cardClasses(props.card)), hit: hit.value }));
const showPT = computed(() => props.card.power != null && props.card.zone !== 'Hand' && props.variant !== 'land');
// Raised stats show blue, lowered red, compared with the printed card.
const ptShift = computed(() => {
  const c = props.card;
  if (c.basePower == null) return '';
  const d = (c.power - c.basePower) + (c.toughness - c.baseToughness);
  return d > 0 ? 'up' : d < 0 || c.damage ? 'down' : '';
});
// Forge names counters by display name ("+1/+1", "-1/-1", "Loyalty", "Charge"...).
const counters = computed(() => Object.entries(props.card.counters || {}).map(([name, n]) => {
  const kind = name === '+1/+1' ? 'P1P1' : name === '-1/-1' ? 'M1M1' : /^loyalty$/i.test(name) ? 'LOYALTY' : 'OTHER';
  return { key: name, n, kind, label: name, text: kind === 'P1P1' ? `+${n}` : kind === 'M1M1' ? `-${n}` : String(n) };
}));
</script>

<template>
  <div class="card" :class="[variant, classes, { stacked: count > 1 }]" :data-card="card.id">
    <DrawnCard v-if="card.artOnly && variant === 'card'" :card="card" />
    <img v-else-if="src" :src="src" :alt="card.name" loading="lazy" draggable="false" @error="attempt++">
    <div v-else-if="!card.hidden" class="nameplate"><template v-if="variant === 'card'"><b>{{ card.name }}</b><br></template>{{ card.type }}</div>
    <div v-if="variant !== 'card' && !card.hidden" class="strip">{{ card.name }}</div>
    <span v-if="variant !== 'card' && card.tapped" class="tapmark" title="Tapped">↻</span>
    <span v-if="showPT" class="pt" :class="[ptShift, { hurt: card.damage }]">{{ card.power }}/{{ card.toughness - (card.damage || 0) }}</span>
    <span v-if="counters.length" class="counters"><span v-for="c in counters" :key="c.key" class="counter" :class="c.kind" :title="`${c.n} ${c.label} counter${c.n > 1 ? 's' : ''}`">{{ c.text }}</span></span>
    <span v-if="count > 1" class="cnt">x{{ count }}</span>
    <span v-if="variant !== 'card' && card.zone === 'Battlefield' && commanderOwner.has(card.id)" class="crown" title="Commander">♛</span>
  </div>
</template>
