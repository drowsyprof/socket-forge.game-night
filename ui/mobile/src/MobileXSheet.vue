<script setup>
// The mobile view's X sheet (xsheet.js), in place of AskDialog's X form: a spell's X chosen with the
// thumb. It sits at the bottom over the match; while the number is being typed it moves to the top,
// so the keyboard never covers Pay.
import { ref, computed, watch, nextTick } from 'vue';
import { store } from '../../shared/src/store.js';
import { answer, isWatching, canCountX, countX } from '../../shared/src/game/match.js';
import { fullImage } from '../../shared/src/cards/images.js';
import { xQuestion } from '../../shared/src/game/xpay.js';
import { xRange, startX, nudgeX, xChips, answerFor, costWithX, maxNote } from './xsheet.js';

const ask = computed(() => isWatching() ? null : xQuestion(store.asks[0]));
const card = computed(() => ask.value?.card ?? ask.value?.source ?? null);
const range = computed(() => xRange(ask.value));
const chips = computed(() => xChips(ask.value));
const x = ref(0);
const typing = ref(false), typed = ref(''), box = ref(null);
watch(() => ask.value?.id, () => { if (ask.value) { x.value = startX(ask.value); typing.value = false; } }, { immediate: true });
const pick = computed(() => answerFor(ask.value, x.value));
const cost = computed(() => costWithX(card.value?.cost, x.value));
const note = computed(() => maxNote(ask.value));
// Past what helps: more than the seat can pay now, or more than the card gains anything from.
const over = computed(() => {
  const a = ask.value?.affordable;
  if (typeof a === 'number' && x.value > a) return `You can pay at most ${a} now.`;
  if (range.value.capped && x.value > range.value.most) return `More than ${range.value.most} gains this card nothing.`;
  return '';
});

function nudge(d) { x.value = nudgeX(ask.value, x.value, d); }
function pay() { if (typing.value) doneTyping(); if (pick.value) answer(ask.value.id, pick.value); }
function cancel() { answer(ask.value.id, []); } // no X: Forge cancels the cast
function manual() { countX(ask.value); }

// Typing: only after a tap on the number.
function keepFocus(e) { if (typing.value && e.target.closest('button')) e.preventDefault(); }
async function startTyping() { typed.value = String(x.value); typing.value = true; await nextTick(); box.value?.focus(); box.value?.select(); }
// The number follows the box as it is typed, so Pay always says what it pays.
watch(typed, t => { if (typing.value && /^\d+$/.test(String(t).trim())) x.value = nudgeX(ask.value, Number(String(t).trim()), 0); });
function doneTyping() {
  const n = Number(String(typed.value).trim());
  if (/^\d+$/.test(String(typed.value).trim())) x.value = nudgeX(ask.value, n, 0);
  typing.value = false;
}
</script>

<template>
  <div v-if="ask" class="mx-veil">
    <!-- While typing, a press on a button doesn't take the focus from the box: the sheet would move back down under the finger. -->
    <div class="mx-sheet" :class="{ typing }" role="dialog" aria-label="Choose X" @pointerdown="keepFocus">
      <div class="mx-head">
        <img v-if="card && fullImage(card)" :src="fullImage(card)" alt="">
        <div><b>{{ card?.name ?? 'Choose X' }}</b><small v-if="!card">{{ ask.message }}</small>
          <span v-if="cost" class="mx-cost">Pays {{ cost }}</span></div>
      </div>

      <div class="mx-pick">
        <button class="mx-step" aria-label="One less" :disabled="x <= range.lo" @click="nudge(-1)">−</button>
        <input v-if="typing" ref="box" v-model="typed" class="mx-num" inputmode="numeric" aria-label="X" @blur="doneTyping" @keydown.enter="doneTyping">
        <button v-else class="mx-num" aria-label="Type X" @click="startTyping"><small>X =</small>{{ x }}</button>
        <button class="mx-step" aria-label="One more" @click="nudge(1)">+</button>
      </div>
      <input v-if="range.hi > range.lo" v-model.number="x" class="mx-slider" type="range" :min="range.lo" :max="range.hi" step="1" aria-label="X">
      <div class="mx-chips">
        <button v-for="n in chips" :key="n" :class="{ on: n === x, max: n === range.most }" @click="x = n">{{ n === range.most ? `Max ${n}` : n }}</button>
      </div>
      <p v-if="note" class="mx-note">{{ note }}</p>
      <p v-if="over" class="mx-note warn">{{ over }}</p>

      <button v-if="canCountX(ask)" class="mx-manual" @click="manual">Pay X manually: tap your lands and pick the mana</button>
      <div class="mx-foot">
        <button @click="cancel">Cancel</button>
        <button class="primary" :disabled="!pick" @click="pay">Pay X = {{ x }}</button>
      </div>
    </div>
  </div>
</template>
