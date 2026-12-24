<script setup>
// Adventure's own screen, streamed by its server (welcome.adventureScreen). Our mouse and keys go
// back to Adventure as adventureInput messages. Duels still open on the match screen.
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { attempt, fileUrl } from '../connection.js';
import { pointOn, modsOf, keyInput, typedText, keepsKey } from './adventure.js';

const img = ref(null);
const loaded = ref(false);
// A new URL each time the screen opens, so the browser asks for a fresh stream. While the page is
// hidden (window minimized, another tab) there is no stream, so Forge stops reading frames.
// Chromium keeps a stream's connection open after its img is removed, until the src goes; null
// makes Vue remove the attribute.
const streamUrl = () => fileUrl(`/adventure/screen?open=${Date.now()}`);
const src = ref(document.hidden ? null : streamUrl());
let asked = Date.now();
function reopen() {
  src.value = document.hidden ? null : streamUrl();
  asked = Date.now();
}
function visibility() {
  reopen();
  if (document.hidden) loaded.value = false;
}
// A stream that failed (the server still starting) or has sent no frame yet is asked for again.
const RETRY_MS = 5000;

function point(e) {
  const el = img.value;
  return pointOn(el.getBoundingClientRect(), el.naturalWidth, el.naturalHeight, e.clientX, e.clientY);
}
const input = msg => attempt('adventureInput', msg);

function down(e) {
  img.value.setPointerCapture?.(e.pointerId);
  input({ kind: 'down', button: e.button, mods: modsOf(e), ...point(e) });
}
function up(e) { input({ kind: 'up', button: e.button, mods: modsOf(e), ...point(e) }); }
function move(e) { input({ kind: 'move', ...point(e) }); }
function wheel(e) { input({ kind: 'wheel', dx: e.deltaX, dy: e.deltaY, ...point(e) }); }

function keydown(e) {
  if (keepsKey(e)) return;
  e.preventDefault();
  input(keyInput(e, 'down'));
  const text = typedText(e);
  if (text) input({ kind: 'text', text });
}
function keyup(e) {
  if (keepsKey(e)) return;
  e.preventDefault();
  input(keyInput(e, 'up'));
}
const focus = () => input({ kind: 'focus', focused: true });
const blur = () => input({ kind: 'focus', focused: false });

onMounted(() => {
  window.addEventListener('keydown', keydown);
  window.addEventListener('keyup', keyup);
  window.addEventListener('focus', focus);
  window.addEventListener('blur', blur);
  document.addEventListener('visibilitychange', visibility);
  if (document.hasFocus()) focus();
  // A stream's img may not fire load, so watch for its first frame, and ask again while none comes.
  waiting = setInterval(() => {
    if (loaded.value || !src.value) return;
    if (img.value?.naturalWidth) loaded.value = true;
    else if (Date.now() - asked > RETRY_MS) reopen();
  }, 200);
});
let waiting;
onBeforeUnmount(() => {
  // Ends the stream when a duel opens or the page leaves Adventure.
  img.value?.removeAttribute('src');
  clearInterval(waiting);
  document.removeEventListener('visibilitychange', visibility);
  window.removeEventListener('keydown', keydown);
  window.removeEventListener('keyup', keyup);
  window.removeEventListener('focus', focus);
  window.removeEventListener('blur', blur);
});
</script>

<template>
  <div class="adventure-screen">
    <img ref="img" :src="src" alt="Adventure" draggable="false"
      @pointerdown="down" @pointerup="up" @pointermove="move"
      @wheel.prevent="wheel" @contextmenu.prevent />
    <div v-if="!loaded" class="adventure-wait">Forge is starting Adventure…</div>
  </div>
</template>

<style scoped>
.adventure-screen { position: fixed; inset: 0; background: #000; }
.adventure-screen img { width: 100%; height: 100%; object-fit: contain; display: block; user-select: none; cursor: default; }
.adventure-wait { position: absolute; inset: 0; display: grid; place-items: center; color: #ccc; font-size: 18px; pointer-events: none; }
</style>
