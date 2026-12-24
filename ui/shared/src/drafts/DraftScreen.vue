<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { store } from '../store.js';
import { cardImage } from '../cards/images.js';
import { cancelSetup, pickCard, takePile } from './actions.js';
import { deckOne, draftNotes, draftPicks, draftTitle, packKey, previewSpot, roundStart, secondsLeft, sideboardOne, splitPicks, tableSeats } from './limited.js';
import { costSymbols } from '../decks/deckEdit.js';
import PickColumns from '../cards/PickColumns.vue';
import ManaCurve from '../cards/ManaCurve.vue';
import CardFloat from '../cards/CardFloat.vue';

// A draft in progress (the server's `draft` message), laid out as Arena lays one out: the pack (in a
// Winston draft, the pile) across the top, the picks below in mana value columns, and a bar between
// with the deck's count and curve and Confirm Pick. Click a card to choose it, then Confirm Pick
// (or double-click it). Forge's AI drafters pick in between. Picks go to the deck; click one to send
// it to the sideboard, and back (limited.js); the deck builder starts from that split.
const d = computed(() => store.draft);
const winston = computed(() => d.value?.draft === 'winston');
const picks = computed(() => draftPicks(d.value));
const split = computed(() => splitPicks(picks.value, store.limited.side));
const total = list => list.reduce((n, c) => n + c.count, 0);
const sideSorted = computed(() => [...split.value.side].sort((a, b) => (a.mv ?? 0) - (b.mv ?? 0) || a.name.localeCompare(b.name)));

// The large preview of the card under the pointer.
const preview = ref(null);
const at = ref(null);
function hover(c, e) { preview.value = c; at.value = previewSpot(e.currentTarget.getBoundingClientRect(), { width: window.innerWidth, height: window.innerHeight }); }
function unhover() { preview.value = null; }

// The card chosen in this pack, and the round's banner when a pack opens.
const chosen = ref(null);
const banner = ref(false);
let bannerTimer = 0;
watch(() => packKey(d.value), () => {
  chosen.value = null;
  preview.value = null;
  if (roundStart(d.value)) {
    banner.value = true;
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => { banner.value = false; }, 1800);
  }
}, { immediate: true });
onBeforeUnmount(() => clearTimeout(bannerTimer));

function choose(c) { if (!winston.value) chosen.value = chosen.value === c.i ? null : c.i; }
function pick(i = chosen.value) {
  if (winston.value || i == null) return;
  chosen.value = null;
  preview.value = null;
  pickCard(i);
}
function pile(take) { preview.value = null; takePile(take); }
function toSide(c) { sideboardOne(store.limited.side, picks.value, c.name); }
function toDeck(c) { deckOne(store.limited.side, c.name); }
function onKey(e) {
  if (store.screen !== 'draft' || e.target?.tagName === 'INPUT') return;
  if (e.key === 'Enter' && chosen.value != null) { e.preventDefault(); pick(); }
}
onMounted(() => window.addEventListener('keydown', onKey));
onBeforeUnmount(() => window.removeEventListener('keydown', onKey));

// Conspiracy's draft-matters cards: what the player has noted (the server's `notes`), and the draft log.
const notes = computed(() => draftNotes(d.value));
// Drafting with people (the server's `table`): the seats in passing order, and this pick's timer.
const seats = computed(() => tableSeats(d.value));
const now = ref(Date.now());
let ticker = 0;
onMounted(() => { ticker = setInterval(() => { now.value = Date.now(); }, 250); });
onBeforeUnmount(() => clearInterval(ticker));
const left = computed(() => secondsLeft(d.value, now.value));
const timerShare = computed(() => left.value == null || !d.value?.pickSeconds ? 0 : Math.min(1, left.value / d.value.pickSeconds));
// Stopping a lobby's draft is its leader's to do, in the lobby.
const canStop = computed(() => !d.value?.lobby);
const passing = computed(() => d.value?.pass === 'left' ? 'Passing left' : d.value?.pass === 'right' ? 'Passing right' : '');
</script>

<template>
  <header class="mhead">
    <button v-if="canStop" class="mback" @click="cancelSetup">Stop</button>
    <button v-else class="mback" @click="store.screen = 'lobby'">Lobby</button>
    <h1>{{ d?.product ?? 'Draft' }}</h1>
    <span class="msub">{{ draftTitle(d) }}</span>
    <span v-if="passing" class="dr-pass" :class="d.pass" :title="`This pack's cards go to the drafter on your ${d.pass}${d.players ? `; ${d.players} drafters` : ''}`">
      <span v-if="d.pass === 'left'" aria-hidden="true">◀◀</span>{{ passing }}<span v-if="d.pass === 'right'" aria-hidden="true">▶▶</span>
    </span>
  </header>
  <div v-if="d" class="mbody dr">
    <ol v-if="seats.length" class="dr-table" aria-label="The table, in passing order">
      <li v-for="(s, i) in seats" :key="i" :class="{ me: s.me, ai: s.ai, away: s.away || s.auto }"
        :title="s.me ? 'You' : s.next ? 'Your packs go to this seat' : s.from ? 'Your packs come from this seat' : ''">
        <span class="dr-tname">{{ s.me ? 'You' : s.name }}</span>
        <span class="dr-tpacks" :aria-label="`${s.packs} packs waiting`"><span v-for="n in Math.min(s.packs, 4)" :key="n" class="dr-tpack"></span></span>
        <small v-if="s.away">away</small><small v-else-if="s.auto">Forge picks</small><small v-else-if="s.next">{{ d.pass === 'left' ? '◀' : '▶' }} next</small>
      </li>
    </ol>
    <section class="dr-pack" :aria-label="winston ? 'The pile' : 'The pack'">
      <div v-if="d.waiting" class="dr-wait">Waiting for {{ seats.find(s => s.from)?.name ?? 'the next drafter' }} to pass a pack…</div>
      <div class="dr-cards">
        <button v-for="c in d.pack" :key="c.i" class="dr-card" :class="{ on: chosen === c.i, still: winston }" :title="winston ? c.name : `${c.name}: click to choose, double-click to pick`"
          :aria-pressed="winston ? undefined : chosen === c.i" @click="choose(c)" @dblclick="pick(c.i)" @mouseenter="hover(c, $event)" @mouseleave="unhover">
          <img :src="cardImage(c)" :alt="c.name" draggable="false">
        </button>
      </div>
      <div v-if="banner" class="dr-banner" @click="banner = false">
        <b>Pack {{ d.round }}</b>
        <span v-if="passing">{{ passing }} <span aria-hidden="true">{{ d.pass === 'left' ? '◀◀' : '▶▶' }}</span></span>
      </div>
    </section>

    <div class="dr-bar">
      <div class="dr-count"><strong>{{ total(split.deck) }}</strong><span class="msub">in the deck</span></div>
      <ManaCurve :cards="split.deck" />
      <span v-if="d.error" class="lim-problem">{{ d.error }}</span>
      <span class="grow"></span>
      <template v-if="winston">
        <button @click="pile(false)">{{ d.pile === d.piles ? 'Pass, and take the top card of the deck' : 'Pass to the next pile' }}</button>
        <button class="primary" @click="pile(true)">Take this pile</button>
      </template>
      <div v-else-if="left != null" class="dr-timer" :class="{ low: left <= 10 }" :aria-label="`${left} seconds left to pick`">
        <span class="dr-time">0:{{ String(left).padStart(2, '0') }}</span>
        <span class="dr-tbar"><span :style="{ width: `${timerShare * 100}%` }"></span></span>
      </div>
      <button v-if="!winston" class="primary dr-confirm" :disabled="chosen == null || d.waiting" @click="pick()">Confirm Pick</button>
    </div>

    <div class="dr-picks">
      <section class="dr-deck" aria-label="Your deck">
        <PickColumns :cards="split.deck" empty="Your picks go here." hint="click to move it to the sideboard" @pick="toSide" @hover="hover" @unhover="unhover" />
      </section>
      <aside class="dr-side" aria-label="Sideboard">
        <div class="dr-sidehead">Sideboard <span>{{ total(split.side) }}</span></div>
        <div v-if="!sideSorted.length" class="dr-none">Click a pick to move it here.</div>
        <button v-for="c in sideSorted" :key="c.name + c.set" class="dr-strip" :class="c.colors?.length > 1 ? 'multi' : c.colors || 'C'"
          :title="`${c.name}: click to move it back to the deck`" @click="toDeck(c)" @mouseenter="hover(c, $event)" @mouseleave="unhover">
          <span class="dr-n">{{ c.count }}×</span><span class="dr-cname">{{ c.name }}</span>
          <span class="dr-cost"><span v-for="(sym, i) in costSymbols(c.cost)" :key="i" class="mpip dr-sym" :class="'WUBRG'.includes(sym) && sym.length === 1 ? sym : 'plain'">{{ sym }}</span></span>
        </button>
        <template v-if="notes.length">
          <div class="dr-sidehead dr-gap">Draft notes</div>
          <div v-for="n in notes" :key="n.card" class="dr-note"><b>{{ n.card }}</b> {{ n.text }}</div>
        </template>
        <template v-if="d.log?.length">
          <div class="dr-sidehead dr-gap">Draft log <span>{{ d.log.length }}</span></div>
          <ol class="dr-log" aria-label="Draft log">
            <li v-for="(line, i) in [...d.log].reverse()" :key="d.log.length - i">{{ line }}</li>
          </ol>
        </template>
      </aside>
    </div>
  </div>
  <div v-else class="mempty" style="margin: 40px">Waiting for Forge…</div>
  <CardFloat :card="preview" :at="at" />
</template>

<style scoped>
.dr-pass { display: inline-flex; gap: 6px; align-items: center; padding: 3px 12px; border: 1px solid var(--m-line); border-radius: 999px; color: var(--m-accent); font-size: 14px; letter-spacing: .04em; }
.dr { flex-direction: column; gap: 10px; padding-top: 14px; padding-bottom: 14px; }
.dr-pack { position: relative; flex: 0 1 auto; max-height: 58vh; overflow-y: auto; padding: 4px; }
.dr-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 12px; }
.mui .dr-card { padding: 0; min-height: 0; border: none; background: none; border-radius: 9px; line-height: 0; cursor: pointer; transition: transform .12s ease; }
.dr-card img { width: 100%; aspect-ratio: 488 / 680; object-fit: cover; border-radius: 9px; background: var(--m-line); }
.dr-card:hover img { outline: 2px solid var(--m-soft); }
.dr-card.on { transform: translateY(-6px); }
.dr-card.on img { outline: 4px solid var(--m-accent); box-shadow: 0 0 22px rgba(224, 168, 74, .55); }
.dr-card.still { cursor: default; }
.dr-banner { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; background: rgba(10, 9, 8, .78); cursor: pointer; animation: dr-fade 1.8s ease forwards; }
.dr-banner b { font-family: var(--m-display); font-size: 44px; letter-spacing: .06em; color: var(--m-accent); }
.dr-banner > span { font-size: 18px; color: var(--m-text); letter-spacing: .06em; }
@keyframes dr-fade { 0%, 75% { opacity: 1; } 100% { opacity: 0; } }

.dr-bar { flex: none; display: flex; align-items: center; gap: 16px; flex-wrap: wrap; padding: 8px 12px; border: 1px solid var(--m-line); border-radius: 10px; background: var(--m-panel); }
.dr-count strong { font-family: var(--m-display); font-size: 22px; margin-right: 6px; }
.grow { flex: 1; }
.dr-confirm { min-width: 180px; }

.dr-picks { flex: 1 1 auto; min-height: 220px; display: flex; gap: 14px; overflow: hidden; }
.dr-deck { flex: 1; min-width: 0; overflow-y: auto; }
.dr-side { flex: 0 0 230px; overflow-y: auto; display: flex; flex-direction: column; gap: 3px; }
.dr-sidehead { display: flex; justify-content: space-between; font-size: 12px; letter-spacing: .08em; text-transform: uppercase; color: var(--m-dim); padding: 0 4px 2px; }
.dr-none { color: var(--m-dim); font-size: 13px; padding: 4px; }
.mui .dr-strip { min-height: 30px; padding: 0 6px; display: flex; align-items: center; gap: 5px; font-size: 13px; text-align: left; border: none; border-left: 4px solid #b9b2a8; border-radius: 5px; background: var(--m-panel2); }
.dr-strip.W { border-left-color: #e9e2c8; } .dr-strip.U { border-left-color: #4a8fd6; } .dr-strip.B { border-left-color: #6b6075; }
.dr-strip.R { border-left-color: #d0573f; } .dr-strip.G { border-left-color: #4f9a5a; } .dr-strip.multi { border-left-color: #d4b24c; }
.dr-n { font-weight: 700; color: var(--m-accent); }
.dr-cname { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dr-cost { display: inline-flex; gap: 2px; flex: none; }
.dr-sym { width: 15px; height: 15px; font-size: 9px; }
.dr-sym.plain { background: #b9b2a8; color: #12100e; }
.dr-gap { margin-top: 12px; }
.dr-table { flex: none; list-style: none; margin: 0; padding: 0; display: flex; gap: 6px; flex-wrap: wrap; }
.dr-table li { display: flex; align-items: center; gap: 6px; padding: 4px 10px; border: 1px solid var(--m-line); border-radius: 999px; font-size: 13px; }
.dr-table li.me { border-color: var(--m-accent); color: var(--m-accent); }
.dr-table li.ai { color: var(--m-dim); }
.dr-table li.away { border-style: dashed; }
.dr-table small { color: var(--m-dim); font-size: 11px; }
.dr-tpacks { display: inline-flex; gap: 2px; }
.dr-tpack { width: 7px; height: 10px; border-radius: 2px; background: var(--m-accent); opacity: .8; }
.dr-wait { padding: 60px 0; text-align: center; color: var(--m-soft); font-size: 17px; }
.dr-timer { display: flex; align-items: center; gap: 8px; min-width: 180px; }
.dr-time { font-variant-numeric: tabular-nums; font-weight: 600; }
.dr-tbar { flex: 1; height: 6px; border-radius: 3px; background: var(--m-line); overflow: hidden; }
.dr-tbar span { display: block; height: 100%; background: var(--m-accent); transition: width .25s linear; }
.dr-timer.low .dr-time { color: #e0565b; }
.dr-timer.low .dr-tbar span { background: #e0565b; }
.dr-note { font-size: 13px; color: var(--m-soft); padding: 2px 4px; }
.dr-note b { color: var(--m-text); font-weight: 600; }
.dr-log { margin: 0; padding: 0 4px 0 20px; font-size: 12px; color: var(--m-soft); display: flex; flex-direction: column; gap: 3px; }
@media (max-width: 760px) { .dr-picks { flex-direction: column; } .dr-side { flex-basis: auto; } }
</style>
