<script setup>
// The dice a game rolls, over the middle of the table: they tumble, land on the server's results,
// and stay a moment with who rolled them. One roll at a time, from store.dice (dice.js).
import { ref, computed, watch, onBeforeUnmount } from 'vue';
import { store } from '../store.js';
import { players, me } from './game.js';
import { points, shape, shown, tumbleFace, rollCaption, rollTotal, PLANAR } from './dice.js';
import { sfx } from '../app/sound.js';

const TUMBLE_MS = 900, HOLD_MS = 1900, FADE_MS = 300;

const roll = ref(null);      // the roll being shown
const faces = ref([]);       // what each die shows now
const landed = ref(false);
const leaving = ref(false);
let timers = [];
const later = (ms, f) => timers.push(setTimeout(f, ms));
const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

const view = computed(() => roll.value ? shown(roll.value) : { dice: [], more: 0 });
const caption = computed(() => roll.value ? rollCaption(roll.value, players.value, me.value?.id) : '');
const total = computed(() => roll.value ? rollTotal(roll.value) : '');

function start(r) {
  roll.value = r;
  landed.value = false;
  leaving.value = false;
  const land = () => {
    faces.value = shown(r).dice;
    landed.value = true;
    sfx.dieLand();
    later(HOLD_MS, () => { leaving.value = true; later(FADE_MS, done); });
  };
  if (reduced()) { land(); return; }
  sfx.rattle();
  const spin = setInterval(() => { faces.value = shown(r).dice.map(() => tumbleFace(r)); }, 75);
  faces.value = shown(r).dice.map(() => tumbleFace(r));
  later(TUMBLE_MS, () => { clearInterval(spin); land(); });
  timers.push(spin);
}

function done() {
  roll.value = null;
  store.dice = store.dice.slice(1);
}

// done() clears the roll before taking it off the queue, so the next one starts here.
watch(() => store.dice[0], r => {
  if (r && !roll.value) start(r);
  if (!r && roll.value) { timers.forEach(clearTimeout); timers = []; roll.value = null; }
}, { immediate: true });
onBeforeUnmount(() => timers.forEach(t => { clearTimeout(t); clearInterval(t); }));

const planarFace = f => PLANAR[f] ?? { label: f, glyph: '' };
</script>

<template>
  <div v-if="roll" class="diceroll" :class="{ landed, leaving }" aria-live="polite">
    <div class="dicecap">{{ caption }}</div>
    <div class="dicerow">
      <div v-for="(f, i) in faces" :key="i" class="die" :class="[roll.planar ? 'planar' : shape(roll.sides), roll.planar && landed ? f : null]" :style="{ '--i': i }">
        <svg viewBox="0 0 100 100" aria-hidden="true"><polygon :points="roll.planar ? points(6) : points(roll.sides)" /></svg>
        <b v-if="roll.planar">{{ planarFace(f).glyph }}</b>
        <b v-else>{{ f }}</b>
      </div>
      <span v-if="view.more" class="dicemore">+{{ view.more }}</span>
    </div>
    <div v-if="landed && total" class="dicetotal">{{ total }}</div>
    <span class="sr-only" v-if="landed">{{ roll.planar ? planarFace(roll.planar).label : roll.results.join(', ') }}</span>
  </div>
</template>

<style scoped>
.diceroll { position: absolute; left: 50%; top: 42%; transform: translate(-50%, -50%); z-index: 25; pointer-events: none;
  display: flex; flex-direction: column; align-items: center; gap: 10px; padding: 14px 26px 16px;
  background: radial-gradient(ellipse at center, rgba(8,12,20,.85) 0%, rgba(8,12,20,.6) 60%, transparent 100%);
  border-radius: 18px; transition: opacity .3s ease; }
.diceroll.leaving { opacity: 0; }
.dicecap { font-size: 13px; letter-spacing: .08em; text-transform: uppercase; color: #b9c6dc; text-shadow: 0 1px 3px #000; }
.dicerow { display: flex; gap: 14px; align-items: center; }
.die { position: relative; width: 74px; height: 74px; display: grid; place-items: center; animation: tumble .18s linear infinite; animation-delay: calc(var(--i) * -.05s); }
.die svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
.die polygon { fill: #f3efe4; stroke: #2a2f3a; stroke-width: 3; stroke-linejoin: round; filter: drop-shadow(0 4px 6px rgba(0,0,0,.6)); }
.die b { position: relative; font-size: 28px; font-weight: 800; color: #1b2130; font-variant-numeric: tabular-nums; }
.die.d4 b { margin-top: 18px; font-size: 22px; }
.die.d20 b, .die.d12 b, .die.d10 b { font-size: 24px; }
.die.planar polygon { fill: #1d2433; stroke: #8fa3c8; }
.die.planar b { color: #e9eefc; font-size: 34px; }
.die.planar.planeswalk polygon { stroke: #7fb0ff; filter: drop-shadow(0 0 10px rgba(90,150,255,.9)); }
.die.planar.chaos polygon { stroke: #ffb85a; filter: drop-shadow(0 0 10px rgba(255,150,40,.9)); }
.landed .die { animation: land .35s cubic-bezier(.2,1.6,.4,1) both; animation-delay: calc(var(--i) * .03s); }
.landed .die polygon { stroke: #ffd889; }
.landed .die.planar.blank polygon { stroke: #8fa3c8; }
.dicemore { font-size: 18px; font-weight: 700; color: #e9eefc; }
.dicetotal { font-size: 18px; font-weight: 800; letter-spacing: .06em; color: #ffd889; text-shadow: 0 0 12px rgba(255,170,60,.7), 0 2px 3px #000; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
@keyframes tumble {
  0% { transform: rotate(0deg) translateY(0) scale(1); }
  25% { transform: rotate(80deg) translateY(-8px) scale(.94); }
  50% { transform: rotate(180deg) translateY(0) scale(1); }
  75% { transform: rotate(260deg) translateY(-6px) scale(.96); }
  100% { transform: rotate(360deg) translateY(0) scale(1); }
}
@keyframes land { 0% { transform: scale(1.3); } 100% { transform: scale(1); } }
</style>
