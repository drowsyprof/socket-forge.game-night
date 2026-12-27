<script setup>
import { computed } from 'vue';
import { store } from '../store.js';
import { attempt } from '../connection.js';
import { leads, me, nextGame } from '../lobby/lobbies.js';
import { nextGameWaits, ordinal, progress, roundRows, roundTitle, standingRows, systemLabel } from './tournament.js';

// The lobby's tournament: the standings and each round's matches, those being played with their
// games so far. A bracket's rounds stand side by side. Between rounds everyone says they are ready.
const t = computed(() => store.lobby?.tournament ?? null);
const player = computed(() => store.player);
const bracket = computed(() => t.value.system === 'elimination');
const rounds = computed(() => {
  const out = t.value.matches.map((_, r) => ({ r, title: roundTitle(t.value, r), rows: roundRows(t.value, r, player.value) }));
  // A Swiss or round robin shows the round being played first.
  return bracket.value ? out : out.reverse();
});
const standings = computed(() => standingRows(t.value, player.value));
const between = computed(() => store.lobby.state === 'between');
const mine = computed(() => me());
const waits = computed(() => nextGameWaits(t.value, player.value));
const pct = v => (v === undefined ? '' : `${Math.round(v)}%`);
</script>

<template>
  <header class="mhead">
    <button class="mback" @click="store.screen = 'lobby'">Back to the lobby</button>
    <h1>{{ store.lobby?.name ?? 'Event' }}</h1>
    <span v-if="t" class="msub">{{ systemLabel(t.system) }} · {{ t.players.length }} players · {{ t.games === 1 ? '1 game a match' : `best of ${t.games}` }} · {{ t.over ? 'finished' : `round ${t.round} of ${t.rounds}` }}</span>
  </header>
  <div v-if="!t" class="mbody"><div class="mempty">There is no event in this lobby.</div></div>
  <div v-else class="mbody trh">
    <section class="mpanel trh-next" aria-label="Next">
      <b class="grow">{{ progress(t) }}</b>
      <button v-if="store.state && !store.gameOver" class="primary" @click="store.screen = 'match'">Back to your game</button>
      <button v-if="waits && mine" class="primary" :disabled="mine.ready || !store.connected" @click="attempt('ready', { ready: true })">{{ mine.ready ? 'Waiting for your opponent' : 'Play the next game' }}</button>
      <button v-if="between && mine && !leads()" :class="{ primary: !mine.ready }" @click="attempt('ready', { ready: !mine.ready })">{{ mine.ready ? 'Ready: waiting for the others' : 'Ready for the next round' }}</button>
      <button v-if="between && leads()" class="primary" :disabled="!store.connected" @click="nextGame">Play the next round</button>
    </section>
    <div class="trh-cols">
      <section class="mpanel trh-standings" aria-label="Standings">
        <h2>Standings</h2>
        <table>
          <thead><tr><th></th><th>Player</th><th title="Wins–losses(–draws)">Record</th><th>Points</th>
            <th title="Opponents' match-win percentage">OMW</th><th title="Game-win percentage">GW</th><th title="Opponents' game-win percentage">OGW</th></tr></thead>
          <tbody>
            <tr v-for="r in standings" :key="r.player" :class="{ you: r.you, out: r.left || (bracket && r.out) }">
              <td>{{ ordinal(r.rank) }}</td>
              <td><b>{{ r.name }}</b><span v-if="r.you" class="msub"> · you</span><span v-if="r.left" class="msub"> · left</span><div v-if="r.deck && r.deck !== r.name" class="msub">{{ r.deck }}</div></td>
              <td>{{ r.record }}<span v-if="r.byes" class="msub"> ({{ r.byes }} {{ r.byes > 1 ? 'byes' : 'bye' }})</span></td>
              <td>{{ r.points }}</td><td>{{ pct(r.opponentMatchWins) }}</td><td>{{ pct(r.gameWins) }}</td><td>{{ pct(r.opponentGameWins) }}</td>
            </tr>
          </tbody>
        </table>
      </section>
      <section class="trh-rounds" :class="{ bracket }" aria-label="Rounds">
        <div v-for="rd in rounds" :key="rd.r" class="mpanel trh-round">
          <h2>{{ rd.title }}</h2>
          <ul>
            <li v-for="(m, i) in rd.rows" :key="i" :class="{ yours: m.yours, live: m.live, done: m.done }">
              <template v-if="m.bye"><span class="win">{{ m.a }}</span><span class="msub">bye</span></template>
              <template v-else>
                <span :class="{ win: m.winner === m.a }">{{ m.a }}</span>
                <span class="trh-score">{{ m.score ?? 'vs' }}</span>
                <span :class="{ win: m.winner === m.b }">{{ m.b }}</span>
                <span class="msub trh-how">{{ m.how }}</span>
              </template>
            </li>
          </ul>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.trh { flex-direction: column; align-items: stretch; overflow: auto; gap: 12px; }
.trh-next { display: flex; align-items: center; gap: 12px; padding: 12px 16px; }
.grow { flex: 1; }
.trh-cols { display: flex; gap: 12px; align-items: flex-start; flex-wrap: wrap; }
.trh-standings { flex: 1 1 420px; padding: 12px 14px; overflow-x: auto; }
.trh-standings h2, .trh-round h2 { margin: 0 0 8px; font-size: 16px; }
.trh-standings table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
.trh-standings th { text-align: left; font-size: 12px; opacity: .75; font-weight: 600; padding: 4px 6px; }
.trh-standings td { padding: 5px 6px; border-top: 1px solid var(--m-line); vertical-align: top; }
.trh-standings tr.you td { background: rgba(255, 210, 120, .08); }
.trh-standings tr.out td { opacity: .7; }
.trh-rounds { flex: 1 1 420px; display: grid; gap: 10px; }
.trh-rounds.bracket { grid-auto-flow: column; grid-auto-columns: minmax(220px, 1fr); overflow-x: auto; align-items: center; }
.trh-round { padding: 12px 14px; }
.trh-round ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
.trh-round li { display: grid; grid-template-columns: 1fr auto 1fr; gap: 4px 8px; align-items: center; padding: 6px 8px; border-radius: 8px; background: rgba(0, 0, 0, .18); }
.trh-round li > span:nth-child(3) { text-align: right; }
.trh-round li.yours { outline: 1px solid var(--m-accent); }
.trh-round li.live { outline: 1px dashed var(--m-accent); }
.trh-round .win { font-weight: 700; }
.trh-score { font-variant-numeric: tabular-nums; opacity: .85; white-space: nowrap; }
.trh-how { grid-column: 1 / -1; font-size: 12px; }
.trh-how:empty { display: none; }
</style>
