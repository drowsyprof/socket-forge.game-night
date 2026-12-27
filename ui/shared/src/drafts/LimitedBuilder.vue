<script setup>
import { computed, reactive, ref, watch } from 'vue';
import { store } from '../store.js';
import { attempt } from '../connection.js';
import { building, finishDeck } from './draftEnd.js';
import { cardImage } from '../cards/images.js';
import { BASICS, MIN_DECK, POOL_COLORS, addToDeck, chooseCommander, choosePartner, commandersOf, deckCards, fitsPool, mainCount, newBuilder, partnerChoices, poolLeft, previewSpot, removeFromDeck, limitedDeck, startDeck, toggleCommander } from './limited.js';
import { deckBuilder, conquestMain, mainSize } from '../conquest/conquest.js';
import PickColumns from '../cards/PickColumns.vue';
import ManaCurve from '../cards/ManaCurve.vue';
import CardFloat from '../cards/CardFloat.vue';
import { confirmed } from '../app/confirm.js';

// Building the deck for a limited event (limited.js), laid out as the draft is: the pool across the
// top (click a card to put it in the deck), the deck below in mana value columns (click a card to
// put it back), and basic lands in any number between them. A just-drafted event starts with the
// picks the player kept out of the sideboard while drafting. Saving keeps the deck in Forge's copy
// of the event, the rest of the pool in its sideboard.
// With `conquest`, a Planar Conquest commander's deck (conquest.js): the pool is the conquest's
// unlocked cards, the commander stays, and the deck is saved in the conquest's decks.
const props = defineProps({ conquest: { type: Boolean, default: false } });
const source = computed(() => props.conquest ? store.conquest.deck : store.limited.event);
const b = ref(null);
const dirty = ref(false);
watch(source, e => {
  if (!e) return;
  b.value = props.conquest ? deckBuilder(e) : newBuilder(e);
  dirty.value = !props.conquest && !!e.new && startDeck(b.value, store.limited.side);
}, { immediate: true });
const filter = reactive({ query: '', colors: [] });
function toggleColor(c) { const i = filter.colors.indexOf(c); if (i < 0) filter.colors.push(c); else filter.colors.splice(i, 1); }
const poolAll = computed(() => b.value ? poolLeft(b.value).filter(c => !BASICS.includes(c.name)) : []);
const pool = computed(() => poolAll.value.filter(c => fitsPool(c, filter)));
const deck = computed(() => b.value ? deckCards(b.value) : []);
// The main deck against its rules' minimum (the server's mainMin: 40, or 59 and a commander in a Commander draft).
const size = computed(() => !b.value ? 0 : props.conquest ? mainSize(b.value) : mainCount(b.value));
const minMain = computed(() => b.value?.mainMin ?? MIN_DECK);
// A Commander draft: Forge's candidates (the server's `commanders`), and the partners the chosen one can take.
const candidates = computed(() => b.value?.candidates ?? null);
const chosen = computed(() => b.value ? commandersOf(b.value) : []);
const partners = computed(() => b.value && chosen.value.length ? partnerChoices(b.value) : []);
function pickCommander(name) { if (chooseCommander(b.value, name)) dirty.value = true; }
function pickPartner(name) { if (choosePartner(b.value, name)) dirty.value = true; }
const commanders = computed(() => b.value ? Object.keys(b.value.commander).map(n => b.value.cards[n] ?? { name: n }) : []);
function add(name) { if (addToDeck(b.value, name)) dirty.value = true; }
function drop(name) { if (removeFromDeck(b.value, name)) dirty.value = true; }
function command(name) { if (!b.value.fixedCommander && toggleCommander(b.value, name)) dirty.value = true; }
const legendary = c => !props.conquest && !candidates.value && /Legendary/.test(c.type ?? '') && /Creature|Planeswalker/.test(c.type ?? '');
const saving = ref(false);
async function save() {
  saving.value = true;
  try { await keep(); } finally { saving.value = false; }
}
async function keep() {
  const v = b.value;
  if (props.conquest) await attempt('saveConquestDeck', { commander: v.commanderCard.name, set: v.commanderCard.set, main: conquestMain(v) });
  else if (source.value.lobby) {
    if (await finishDeck({ name: v.name, ...limitedDeck(v) })) store.screen = 'lobby';
    return;
  }
  else await attempt('saveLimited', { kind: v.kind, name: v.name, ...limitedDeck(v) });
  dirty.value = false;
}
// A conquest commander's deck goes back to the conquest; a Quest Draft's tournament deck to the quest's tournaments.
async function back() {
  if (dirty.value && !await confirmed('Leave without saving the deck?')) return;
  if (props.conquest) { attempt('conquest'); store.conquest.tab = 'commanders'; store.screen = 'conquest'; return; }
  if (b.value?.kind === 'questDraft') { attempt('questDrafts'); store.quest.tab = 'drafts'; store.screen = 'quest'; return; }
  if (source.value?.lobby) { store.screen = 'lobby'; return; }
  attempt('limitedEvents'); store.screen = store.limited.returnTo ?? 'limited';
}
const LAND_PIP = { Plains: 'W', Island: 'U', Swamp: 'B', Mountain: 'R', Forest: 'G', Wastes: 'C' };

const preview = ref(null);
const at = ref(null);
function hover(c, e) { preview.value = c; at.value = previewSpot(e.currentTarget.getBoundingClientRect(), { width: window.innerWidth, height: window.innerHeight }); }
function unhover() { preview.value = null; }
</script>

<template>
  <header class="mhead">
    <button class="mback" @click="back"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>Back</button>
    <input v-if="source?.lobby && b" v-model="b.name" class="lb-name" maxlength="90" aria-label="The deck's name" title="The name your deck is saved under" @input="dirty = true">
    <h1 v-else>{{ source?.name ?? 'Deck' }}</h1>
    <span class="msub">{{ source?.problem && !dirty && size >= minMain ? source.problem : '' }}</span>
    <div class="mright">
      <span class="msub">{{ dirty || (source?.lobby && building()) ? 'Not finished yet' : source?.lobby ? 'The lobby has your deck' : 'Saved in Forge' }}</span>
      <button class="primary" :disabled="!b || saving || !store.connected" @click="save">{{ saving ? 'Saving…' : source?.lobby ? 'Finish deck' : 'Save deck' }}</button>
    </div>
  </header>
  <div v-if="b" class="mbody lb">
    <div class="lb-filters" aria-label="Filter the pool">
      <input v-model="filter.query" type="search" placeholder="Name or type" :aria-label="conquest ? 'Search your cards' : 'Search the pool'">
      <div class="lb-pips" role="group" aria-label="Colours">
        <button v-for="[c, name] in POOL_COLORS" :key="c" class="cpip" :class="filter.colors.includes(c) ? ['mpip', c] : ''" :title="name" :aria-label="name" :aria-pressed="filter.colors.includes(c)" @click="toggleColor(c)">{{ c }}</button>
      </div>
      <span class="msub">{{ conquest ? 'Your unlocked cards' : 'Pool' }} · {{ pool.length === poolAll.length ? `${poolAll.length} card${poolAll.length === 1 ? '' : 's'}` : `${pool.length} of ${poolAll.length}` }} · click to add</span>
    </div>
    <section class="lb-pool" :aria-label="conquest ? 'Collection' : 'Pool'">
      <div v-if="!pool.length" class="mempty">{{ poolAll.length ? 'No card in the pool matches.' : 'Every card is in the deck.' }}</div>
      <div class="lb-cards">
        <div v-for="c in pool" :key="c.name" class="lb-card">
          <button class="lb-img" :title="`${c.name}: click to add it to the deck`" @click="add(c.name)" @mouseenter="hover(c, $event)" @mouseleave="unhover"><img :src="cardImage(c)" :alt="c.name" draggable="false" loading="lazy"></button>
          <span v-if="c.count > 1" class="lb-count">×{{ c.count }}</span>
          <button v-if="legendary(c) && b.kind !== 'questDraft'" class="lb-cmd" title="Make this your commander (a commander draft)" @click="command(c.name)">♛</button>
        </div>
      </div>
    </section>

    <section v-if="candidates" class="lb-cmdpick" aria-label="Commander">
      <div class="lb-head">Commander <span class="msub">· drafted, or free</span></div>
      <div class="lb-cands">
        <button v-for="c in candidates" :key="c.name" class="lb-cand" :class="{ on: chosen[0] === c.name }" :aria-pressed="chosen[0] === c.name"
          :title="`${c.name}${c.free ? ' (free)' : ''}${c.partner ? ': can take a partner' : ''}`" @click="pickCommander(c.name)" @mouseenter="hover(c, $event)" @mouseleave="unhover">
          <img :src="cardImage(c)" :alt="c.name" draggable="false" loading="lazy"><span v-if="c.free" class="lb-free">Free</span>
        </button>
      </div>
      <template v-if="partners.length">
        <div class="lb-head">Partner</div>
        <div class="lb-cands">
          <button class="lb-nopartner" :class="{ on: chosen.length < 2 }" @click="pickPartner(null)">None</button>
          <button v-for="c in partners" :key="c.name" class="lb-cand" :class="{ on: chosen[1] === c.name }" :aria-pressed="chosen[1] === c.name"
            :title="c.name" @click="pickPartner(c.name)" @mouseenter="hover(c, $event)" @mouseleave="unhover">
            <img :src="cardImage(c)" :alt="c.name" draggable="false" loading="lazy"><span v-if="c.free" class="lb-free">Free</span>
          </button>
        </div>
      </template>
    </section>

    <div class="lb-bar">
      <div class="lb-size" :class="{ short: size < minMain }"><strong>{{ size }}</strong><span class="msub">/ {{ minMain }} cards{{ conquest || candidates ? ' and a commander' : '' }}</span></div>
      <ManaCurve :cards="deck" />
      <div class="lb-basics" aria-label="Basic lands">
        <span v-for="land in BASICS" :key="land" class="lb-basic" :title="land">
          <button :aria-label="`One fewer ${land}`" :disabled="!b.deck[land]" @click="drop(land)">−</button>
          <span class="mpip" :class="LAND_PIP[land]">{{ LAND_PIP[land] }}</span>
          <b>{{ b.deck[land] ?? 0 }}</b>
          <button :aria-label="`One more ${land}`" @click="add(land)">+</button>
        </span>
      </div>
    </div>

    <div class="lb-deck">
      <div v-if="commanders.length" class="lb-cmdcol">
        <div class="lb-head">Commander</div>
        <button v-for="c in commanders" :key="c.name" class="lb-img" :disabled="conquest || !!candidates" :title="conquest || candidates ? c.name : `${c.name}: click to put it back in the pool`"
          @click="command(c.name)" @mouseenter="hover(c, $event)" @mouseleave="unhover"><img :src="cardImage(c)" :alt="c.name" draggable="false"></button>
      </div>
      <PickColumns :cards="deck" empty="Click a card in the pool to add it." hint="click to take one out" @pick="c => drop(c.name)" @hover="hover" @unhover="unhover" />
    </div>
  </div>
  <div v-else class="mempty" style="margin: 40px">Loading the deck…</div>
  <CardFloat :card="preview" :at="at" />
</template>

<style scoped>
.lb { flex-direction: column; gap: 10px; padding-top: 12px; padding-bottom: 14px; }
.lb-name { flex: 0 1 340px; font-size: 16px; }
.lb-filters { flex: none; display: flex; flex-wrap: wrap; gap: 10px 16px; align-items: center; }
.lb-filters input { flex: 0 1 260px; }
.lb-pips { display: flex; gap: 5px; }
.mui .lb-pips .cpip { width: 34px; height: 34px; min-height: 34px; font-size: 13px; }
.lb-pool { flex: 0 1 auto; max-height: 44vh; overflow-y: auto; padding: 2px; }
.lb-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(128px, 1fr)); gap: 10px; }
.lb-card { position: relative; }
.mui .lb-img { padding: 0; min-height: 0; border: none; background: none; border-radius: 8px; line-height: 0; cursor: pointer; width: 100%; }
.lb-img img { width: 100%; aspect-ratio: 488 / 680; object-fit: cover; border-radius: 8px; background: var(--m-line); }
.lb-img:hover:not(:disabled) img { outline: 2px solid var(--m-accent); }
.lb-count { position: absolute; right: 6px; top: 6px; background: rgba(10, 10, 14, .85); color: #f0e3c2; border-radius: 9px; padding: 0 7px; font-size: 12px; font-weight: 700; }
.mui .lb-cmd { position: absolute; left: 6px; top: 6px; min-height: 0; padding: 2px 6px; font-size: 13px; background: rgba(10, 10, 14, .85); }

.lb-cmdpick { flex: none; display: flex; flex-direction: column; gap: 4px; }
.lb-cands { display: flex; gap: 8px; overflow-x: auto; padding: 4px 2px; align-items: center; }
.mui .lb-cand { position: relative; flex: 0 0 86px; padding: 0; min-height: 0; border: none; background: none; border-radius: 6px; line-height: 0; cursor: pointer; }
.lb-cand img { width: 100%; aspect-ratio: 488 / 680; object-fit: cover; border-radius: 6px; background: var(--m-line); opacity: .75; }
.lb-cand.on img { opacity: 1; outline: 3px solid var(--m-accent); }
.lb-cand:hover img { opacity: 1; }
.lb-free { position: absolute; left: 4px; bottom: 4px; line-height: 1.3; background: rgba(10, 10, 14, .85); color: #f0e3c2; border-radius: 8px; padding: 0 6px; font-size: 11px; font-weight: 700; }
.mui .lb-nopartner { flex: none; min-height: 34px; }
.lb-nopartner.on { border-color: var(--m-accent); }
.lb-bar { flex: none; display: flex; align-items: center; gap: 18px; flex-wrap: wrap; padding: 8px 12px; border: 1px solid var(--m-line); border-radius: 10px; background: var(--m-panel); }
.lb-size strong { font-family: var(--m-display); font-size: 22px; margin-right: 4px; }
.lb-size.short strong { color: #e0565b; }
.lb-basics { display: flex; flex-wrap: wrap; gap: 4px 12px; margin-left: auto; }
.lb-basic { display: inline-flex; align-items: center; gap: 4px; }
.lb-basic b { min-width: 1.6em; text-align: center; }
.mui .lb-basic button { min-height: 26px; width: 26px; padding: 0; line-height: 1; }

.lb-deck { flex: 1 1 auto; min-height: 220px; overflow-y: auto; display: flex; gap: 10px; align-items: flex-start; }
.lb-cmdcol { flex: 0 0 132px; display: flex; flex-direction: column; gap: 4px; }
.lb-head { font-size: 12px; letter-spacing: .08em; text-transform: uppercase; color: var(--m-dim); padding: 0 4px; }
</style>
