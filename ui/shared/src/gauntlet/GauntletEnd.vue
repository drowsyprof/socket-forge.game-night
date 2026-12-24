<script setup>
import { computed } from 'vue';
import { store } from '../store.js';
import { sendGauntlet, leaveGauntlet } from './actions.js';
import { progressRows, endActions, endHeadline, actionLabel } from './gauntlet.js';

// After a gauntlet's game, on the end screen: the run of opponents with each round's record, and
// what comes next (gauntlet.js endActions): the round's next game, the next round, or the end.
const g = computed(() => store.gauntlet);
const rows = computed(() => progressRows(g.value));
const actions = computed(() => endActions(g.value?.outcome));
const STATE = { won: 'Won', lost: 'Lost', playing: 'This round', next: 'Next', ahead: '' };
function act(a) {
  if (a === 'nextGame' || a === 'nextRound') sendGauntlet({ play: { name: g.value.name } });
  else leaveGauntlet();
}
</script>

<template>
  <div class="gnt-end">
    <div class="gnt-end-head">{{ endHeadline(g) }}</div>
    <ol class="gnt-rows">
      <li v-for="r in rows" :key="r.n" :class="r.state">
        <span class="gnt-n">{{ r.n }}.</span><span class="gnt-name">{{ r.name }}</span>
        <span class="gnt-rec">{{ r.record ?? '' }}</span><span class="gnt-state">{{ STATE[r.state] }}</span>
      </li>
    </ol>
    <div v-if="g.outcome === 'nextGame'" class="endsub">Quitting before the round's match is over starts the gauntlet over.</div>
    <div class="endbtns">
      <button v-for="(a, i) in actions" :key="a" :class="{ primary: i === 0 }" :disabled="!store.connected && i === 0" @click="act(a)">{{ actionLabel(a, g) }}</button>
    </div>
  </div>
</template>

<style scoped>
.gnt-end { display: flex; flex-direction: column; align-items: center; gap: 8px; margin-top: 10px; }
.gnt-end-head { font-size: 22px; font-weight: 700; color: #e7ecf5; }
.gnt-rows { list-style: none; margin: 0; padding: 10px 16px; display: grid; gap: 4px; min-width: 380px; max-height: 40vh; overflow: auto; background: rgba(0,0,0,.35); border-radius: 10px; }
.gnt-rows li { display: grid; grid-template-columns: 32px 1fr 52px 84px; gap: 8px; color: #b9c6dc; }
.gnt-rows li.playing, .gnt-rows li.next { color: #fff; font-weight: 600; }
.gnt-rows li.won .gnt-state { color: #8fd18f; }
.gnt-rows li.lost .gnt-state { color: #e08a7a; }
.gnt-rec { text-align: right; font-variant-numeric: tabular-nums; }
.gnt-state { text-align: right; font-size: 13px; }
</style>
