<script setup>
import { ref, computed, watch, onBeforeUnmount, nextTick } from 'vue';
import { store } from '../store.js';
import { openSavedGames } from './actions.js';
import { resultLabel, seatName, seatPlayer, duration, timeline, turnStarts, turnLabel as labelFor, deckSections } from './review.js';
import { groupLands, groupPermanents } from '../game/grouping.js';
import CardTile from '../cards/CardTile.vue';

// One saved game, to review: step through its boards with Forge's log beside them, and the decks each
// seat played. The server shows a player only the cards they may see.
const g = computed(() => store.review?.info ?? null);
const states = computed(() => store.review?.boards ?? []);
const last = computed(() => Math.max(0, states.value.length - 1));
const pos = computed({ get: () => Math.min(store.reviewPos, last.value), set: v => { store.reviewPos = Math.max(0, Math.min(last.value, v)); } });
const board = computed(() => states.value[pos.value] ?? null);
const items = computed(() => timeline(states.value));
const turns = computed(() => turnStarts(states.value));
const tab = ref('replay');

// ---------- Playing ----------
const SPEEDS = [['Slow', 900], ['Normal', 400], ['Fast', 120]];
const speed = ref(400);
const playing = ref(false);
let timer = null;
function stop() { playing.value = false; clearInterval(timer); timer = null; }
function play() {
  if (pos.value >= last.value) pos.value = 0;
  playing.value = true;
  clearInterval(timer);
  timer = setInterval(() => { if (pos.value >= last.value) stop(); else pos.value++; }, speed.value);
}
watch(speed, () => { if (playing.value) play(); });
onBeforeUnmount(stop);
function seek(p) { stop(); pos.value = p; }

// ---------- The timeline beside the board ----------
const listEl = ref(null);
watch(pos, () => nextTick(() => listEl.value?.querySelector('.now')?.scrollIntoView({ block: 'nearest' })));
const turnLabel = computed(() => {
  const b = board.value;
  if (!b) return '';
  const active = b.players?.find(p => p.id === b.activePlayer)?.name;
  return `${labelFor(b.turn, active)}${b.phase ? ` · ${b.phase.replaceAll('_', ' ').toLowerCase()}` : ''}`;
});

// ---------- The board ----------
const seatOf = p => g.value?.seats?.find(s => s.name === p.name);
const lands = p => (p.zones?.Battlefield ?? []).filter(c => /\bLand\b/.test(c.type ?? ''));
const others = p => (p.zones?.Battlefield ?? []).filter(c => !/\bLand\b/.test(c.type ?? ''));
const names = cards => (cards ?? []).map(c => c.name).join(', ');

const when = computed(() => g.value ? new Date(g.value.started).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '');
const back = () => { stop(); openSavedGames(); };

/** Saves the game with its boards as a file. */
function download() {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(store.review)], { type: 'application/json' }));
  a.download = `game-${g.value.game}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
</script>

<template>
  <header class="mhead">
    <button class="mback" @click="back"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>Saved Games</button>
    <h1>{{ g ? resultLabel(g) : 'Loading…' }}</h1>
    <span v-if="g" class="msub">{{ when }} · {{ duration(g.ended - g.started) }} · {{ g.format ?? g.mode }}</span>
    <div v-if="g" class="mright">
      <div class="mseg" role="tablist" aria-label="Review">
        <button role="tab" :class="{ on: tab === 'replay' }" :aria-selected="tab === 'replay'" @click="tab = 'replay'">Replay</button>
        <button role="tab" :class="{ on: tab === 'decks' }" :aria-selected="tab === 'decks'" @click="tab = 'decks'; stop()">Decks</button>
      </div>
      <button @click="download">Download</button>
    </div>
  </header>

  <div v-if="!g" class="mbody"><div class="mempty">Loading the saved game…</div></div>

  <div v-else-if="tab === 'replay'" class="mbody rv">
    <section class="rv-main" aria-label="Board">
      <div class="rv-controls">
        <button aria-label="First board" @click="seek(0)">⏮</button>
        <button aria-label="Previous board" @click="seek(pos - 1)">◀</button>
        <button class="primary" :aria-label="playing ? 'Pause' : 'Play'" @click="playing ? stop() : play()">{{ playing ? 'Pause' : 'Play' }}</button>
        <button aria-label="Next board" @click="seek(pos + 1)">▶</button>
        <button aria-label="Last board" @click="seek(last)">⏭</button>
        <input type="range" min="0" :max="last" :value="pos" aria-label="Board" @input="e => seek(Number(e.target.value))">
        <select :value="''" aria-label="Jump to a turn" @change="e => { if (e.target.value !== '') seek(Number(e.target.value)); e.target.value = ''; }">
          <option value="">Jump to turn…</option>
          <option v-for="t in turns" :key="t.pos" :value="t.pos">{{ t.label }}</option>
        </select>
        <select v-model.number="speed" aria-label="Speed">
          <option v-for="[label, ms] in SPEEDS" :key="ms" :value="ms">{{ label }}</option>
        </select>
      </div>
      <div class="rv-where"><b>{{ turnLabel }}</b> <span class="msub">Board {{ pos + 1 }} of {{ states.length }}</span></div>
      <div v-if="!board" class="mempty">This game has no saved boards.</div>
      <div v-else class="rv-board">
        <div v-for="p in board.players" :key="p.id" class="rv-player" :class="{ active: p.id === board.activePlayer, lost: p.lost }">
          <div class="rv-who">
            <b>{{ p.name }}</b>
            <span class="msub">{{ seatOf(p) ? seatPlayer(seatOf(p)) : '' }}</span>
            <span class="rv-life">{{ p.life }} life</span>
            <span v-for="(n, k) in p.counters ?? {}" :key="k" class="msub">{{ n }} {{ k }}</span>
            <span class="msub">Hand {{ p.counts?.Hand ?? 0 }} · Library {{ p.counts?.Library ?? 0 }}</span>
            <span v-if="p.zones?.Graveyard?.length" class="msub" :title="names(p.zones.Graveyard)">Graveyard {{ p.zones.Graveyard.length }}</span>
            <span v-if="p.zones?.Exile?.length" class="msub" :title="names(p.zones.Exile)">Exile {{ p.zones.Exile.length }}</span>
          </div>
          <div class="rv-row">
            <CardTile v-for="grp in groupPermanents(others(p))" :key="grp.key" :card="grp.cards[0]" :count="grp.cards.length" variant="tile" plain />
          </div>
          <div class="rv-row lands">
            <CardTile v-for="grp in groupLands(lands(p))" :key="grp.key" :card="grp.cards[0]" :count="grp.cards.length" variant="land" plain />
          </div>
          <div v-if="p.zones?.Hand?.length" class="rv-row hand" aria-label="Hand">
            <CardTile v-for="c in p.zones.Hand" :key="c.id" :card="c" plain />
          </div>
        </div>
        <div v-if="board.stack?.length" class="rv-stack" aria-label="Stack">
          <div class="msub">Stack</div>
          <div v-for="s in board.stack" :key="s.id" class="rv-stackitem">{{ s.text }}</div>
        </div>
      </div>
    </section>
    <aside class="mpanel rv-side" aria-label="What happened">
      <ol ref="listEl" class="rv-timeline">
        <li v-for="(it, k) in items" :key="k" :class="[it.kind, { now: it.pos === pos, future: it.pos > pos }]">
          <button @click="seek(it.pos)">
            <span class="rv-text">{{ it.text }}</span>
          </button>
        </li>
      </ol>
    </aside>
  </div>

  <div v-else class="mbody rv-decks">
    <section v-for="s in g.seats" :key="s.seat" class="mpanel rv-deck">
      <h2>{{ seatName(s) }} <span class="msub">{{ seatPlayer(s) }}</span></h2>
      <div class="msub">{{ s.deck }}</div>
      <div v-if="!deckSections(s).length" class="msub">No deck list was saved.</div>
      <div v-for="sec in deckSections(s)" :key="sec.name">
        <h3>{{ sec.name }} <span class="msub">{{ sec.total }}</span></h3>
        <ul><li v-for="c in sec.cards" :key="c.name">{{ c.count }}× {{ c.name }}</li></ul>
      </div>
    </section>
  </div>
</template>

<style scoped>
.rv { overflow: hidden; }
.rv-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 10px; overflow: auto; }
.rv-controls { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.rv-controls input[type=range] { flex: 1; min-width: 160px; }
.rv-where { display: flex; gap: 12px; align-items: baseline; }
.rv-board { display: flex; flex-direction: column; gap: 14px; }
.rv-player { border: 1px solid var(--m-line); border-radius: 10px; padding: 10px; }
.rv-player.active { border-color: var(--m-accent); }
.rv-player.lost { opacity: .55; }
.rv-who { display: flex; flex-wrap: wrap; gap: 4px 14px; align-items: baseline; margin-bottom: 8px; }
.rv-life { font-weight: 600; }
.rv-row { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 8px; --ch: 110px; }
.rv-row.lands { --ch: 96px; }
.rv-row.hand { --ch: 120px; opacity: .92; }
.rv-row:empty { display: none; }
.rv-row :deep(.card) { cursor: default; }
.rv-stack { border: 1px dashed var(--m-line); border-radius: 10px; padding: 8px 10px; }
.rv-side { width: 380px; flex: none; display: flex; flex-direction: column; gap: 10px; overflow: hidden; }
.rv-timeline { list-style: none; margin: 0; padding: 0; overflow: auto; flex: 1; }
.rv-timeline li button { all: unset; display: block; width: 100%; box-sizing: border-box; padding: 4px 8px; border-radius: 6px; cursor: pointer; font-size: 13px; }
.rv-timeline li button:hover { background: var(--m-line2); }
.rv-timeline li.turn { margin-top: 8px; font-weight: 600; }
.rv-timeline li.log { color: var(--m-soft); }
.rv-timeline li.llm .rv-text, .rv-timeline li.fallback .rv-text { font-weight: 600; }
.rv-timeline li.chat .rv-text { color: var(--m-accent); }
.rv-timeline li.callout .rv-text { font-weight: 700; font-size: 14px; }
.rv-timeline li.now button { background: var(--m-line2); outline: 1px solid var(--m-accent); }
.rv-timeline li.future { opacity: .45; }
.rv-decks { display: flex; flex-wrap: wrap; gap: 16px; overflow: auto; align-content: flex-start; }
.rv-deck { min-width: 260px; }
.rv-deck h2 { margin: 0 0 4px; font-size: 18px; }
.rv-deck h3 { margin: 12px 0 4px; font-size: 15px; }
.rv-deck ul { margin: 0; padding-left: 18px; }
.rv-answer { display: flex; gap: 8px; flex-wrap: wrap; }
@media (max-width: 900px) { .rv { flex-direction: column; overflow: auto; } .rv-side { width: auto; max-height: 50vh; } }
</style>
