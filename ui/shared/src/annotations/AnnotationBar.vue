<script setup>
import { computed, watch, onMounted, onBeforeUnmount } from 'vue';
import '@fontsource/atkinson-hyperlegible/400.css';
import '@fontsource/atkinson-hyperlegible/700.css';
import { store } from '../store.js';
import { hasAdviser, syncAnnotation } from './advice.js';

// AI annotations (Options → Accessibility): a banner across the bottom of the window with the AI's
// advice on this player's decision (advice.js). It takes its own share of
// the window: the table and Forge's question frame end above it (--annot-h).
const HEIGHT = 'max(20vh, 180px)';

watch(() => [store.prompt, store.state, store.asks.length, store.settings.aiAnnotations, store.settings.aiDriver], syncAnnotation);

const a = computed(() => store.annotation);
const yourMove = computed(() => !!a.value?.key);

// The table makes room: the match screen's fit() runs on resize.
onMounted(() => {
  document.documentElement.style.setProperty('--annot-h', HEIGHT);
  window.dispatchEvent(new Event('resize'));
  syncAnnotation();
});
onBeforeUnmount(() => {
  document.documentElement.style.removeProperty('--annot-h');
  window.dispatchEvent(new Event('resize'));
});
</script>

<template>
  <section class="annotbar" :style="{ height: HEIGHT }" aria-live="polite" aria-label="AI advice">
    <div class="a-head">
      <b v-if="yourMove" class="a-tag">Your move</b>
      <span class="a-who">AI advice</span>
      <span v-if="a?.waiting" class="a-wait">Thinking…</span>
    </div>
    <p v-if="a?.error && !a.waiting" class="a-err">{{ a.error }}</p>
    <p v-if="a?.text" class="a-text" :class="{ earlier: a.earlier }"><span v-if="a.earlier" class="a-earlier">Earlier: </span>{{ a.text }}</p>
    <p v-else-if="!hasAdviser()" class="a-idle">Choose an AI in Options → Accessibility to get advice here.</p>
    <p v-else-if="!a" class="a-idle">Advice shows here when it's your turn to decide.</p>
  </section>
</template>

<style>
/* Big, plain type for low vision and dyslexia: Atkinson Hyperlegible, white on black, no italics or
   capitals, left aligned, extra spacing between letters, words and lines. */
.annotbar { position: fixed; left: 0; right: 0; bottom: 0; z-index: 70; box-sizing: border-box; overflow-y: auto;
  padding: 14px 28px 16px; background: #000; color: #fff; border-top: 4px solid #ffd400;
  font-family: 'Atkinson Hyperlegible', Verdana, sans-serif; font-size: clamp(20px, 2.7vh, 36px); font-style: normal;
  letter-spacing: .03em; word-spacing: .12em; line-height: 1.4; text-align: left; }
.annotbar p { margin: 0; max-width: 90ch; }
.annotbar .a-head { display: flex; align-items: center; gap: 14px; margin-bottom: 6px; font-size: .8em; }
.annotbar .a-tag { padding: 0 .45em; border-radius: 4px; background: #ffd400; color: #000; }
.annotbar .a-who { opacity: .75; }
.annotbar .a-wait { color: #ffd400; }
.annotbar .a-text { font-weight: 700; white-space: pre-line; }
.annotbar .a-text.earlier { font-weight: 400; opacity: .7; }
.annotbar .a-earlier { font-weight: 700; }
.annotbar .a-err, .annotbar .a-idle { opacity: .8; }
</style>
