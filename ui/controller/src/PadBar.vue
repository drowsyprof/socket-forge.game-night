<script setup>
// The bar under every screen: what each of the controller's buttons does now. And the ring around what
// is in focus, which is drawn here, over the page, so that no screen has to know about it.
import { computed } from 'vue';
import { pad } from './controller.js';
import { focused } from './focus.js';

/** What A does, when the screen says so. The match knows what a card would do. */
const props = defineProps({ press: { type: String, default: null } });
const GLYPHS = { a: 'A', b: 'B', x: 'X', y: 'Y', lb: 'LB', rb: 'RB', lt: 'LT', rt: 'RT', ls: 'L3', view: '⧉', menu: '☰' };
const onCard = computed(() => !!focused.value?.matches('[data-card]') || !!focused.value?.querySelector('[data-card]'));
const shown = computed(() => [
  ...(focused.value ? [['a', props.press ?? (onCard.value ? 'Choose' : 'Select')]] : []),
  ...(onCard.value ? [['y', 'Read']] : []),
  ...pad.hints,
]);
// The words are often a sentence ("Back to the lobby"), and never the way to tell two buttons apart.
const short = words => words.length > 26 ? words.slice(0, 25) + '…' : words;
</script>

<template>
  <div v-if="pad.box" class="pad-ring" :style="pad.box"></div>
  <footer class="pad-bar" data-pad-skip>
    <span v-for="[button, words] in shown" :key="button" class="pad-hint"><b :class="'g-' + button">{{ GLYPHS[button] }}</b>{{ short(words) }}</span>
    <span v-if="!pad.seen" class="pad-note">Press a button on your controller. The arrow keys, Enter and Esc work too.</span>
  </footer>
</template>
