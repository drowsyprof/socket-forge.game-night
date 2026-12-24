<script setup>
import { computed } from 'vue';
import { poolOrbs, poolLabel } from './manaPool.js';

// A player's floating mana, as small fireballs with rising sparks, at the end of their lands row (manaPool.js).
// paying: the mana this seat has put towards the cost it is paying (the server's `paying`); those orbs flare.
// spendable: a click on an orb pays one point of that mana (while paying; the board decides); a
// grouped orb then splits into the point being paid with and the rest (manaPool.js). Otherwise the
// orbs take no clicks, so they never cover a land's.
// pickable: while counting a spell's X out (xpay.js), the paying orbs are the picked mana; a click
// on any orb picks or puts back one point, and spend says which it was.
const props = defineProps({ mana: { type: Object, default: () => ({}) }, paying: { type: Object, default: null }, spendable: Boolean, pickable: Boolean });
const emit = defineEmits(['spend']);
const orbs = computed(() => poolOrbs(props.mana, { paying: props.paying }));
const label = computed(() => poolLabel(props.mana, props.paying));
const NAMES = { W: 'white', U: 'blue', B: 'black', R: 'red', G: 'green', C: 'colorless' };
const canClick = o => props.spendable && (props.pickable || !o.paying);
function orbTitle(o) {
  const name = NAMES[o.color] ?? o.color;
  if (!canClick(o)) return undefined;
  if (!props.pickable) return `Pay with ${name} mana`;
  return o.paying ? `Put one ${name} back: not for this spell` : `Pick one ${name} for the spell`;
}
// How long an orb kindles and bursts (style.css). Given here because the burst runs on the orb's
// parts, which Vue doesn't wait for on its own. None with reduce motion.
const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const motion = reduced ? 0 : { enter: 380, leave: 460 };
</script>

<template>
  <TransitionGroup tag="div" name="orb" :duration="motion" class="manaorbs" :class="{ empty: !orbs.length }" role="group" :aria-label="label || undefined" :aria-hidden="orbs.length ? undefined : 'true'" :title="label || undefined">
    <span v-for="o in orbs" :key="o.key" class="orb" :class="['m' + o.color, { paying: o.paying, spendable: canClick(o) }]"
      :role="canClick(o) ? 'button' : undefined" :tabindex="canClick(o) ? 0 : undefined"
      :title="orbTitle(o)"
      @click="canClick(o) && emit('spend', o.color, o.paying)" @keydown.enter.prevent="canClick(o) && emit('spend', o.color, o.paying)">
      <em /><i /><i /><i /><i /><i /><i /><b v-if="o.count > 1">{{ o.count }}</b>
    </span>
  </TransitionGroup>
</template>
