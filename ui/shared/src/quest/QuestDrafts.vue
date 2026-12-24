<script setup>
import { computed } from 'vue';
import { store } from '../store.js';
import { attempt } from '../connection.js';
import { playQuest, joinQuestDraft } from './actions.js';
import { bracketRounds, placeLabel } from './quest.js';
import { confirmed } from '../app/confirm.js';

// Quest Draft tournaments (QuestTournamentsScreen): join one of Forge's tournaments for its fee,
// draft it against seven AI drafters, build the deck, then play the bracket. Matches between two AI
// players are decided by Forge's simulation, as on Forge's mobile client.
const q = store.quest;
const d = computed(() => q.drafts);
const rounds = computed(() => bracketRounds(d.value?.current?.standings));
async function join(e) { if (await confirmed(`Enter ${e.title} for ${e.fee} credits?`)) joinQuestDraft(e.i); }
function build() { store.limited.event = null; attempt('getLimited', { kind: 'questDraft', name: 'Tournament Deck' }); store.screen = 'limitedBuild'; }
function next() { playQuest({ kind: 'draftNext' }); }
async function leave() {
  const c = d.value.current;
  if (c.started && c.matchesLeft && !await confirmed('Leave the tournament? You keep the cards you drafted.')) return;
  attempt('questDraftLeave');
}
</script>

<template>
  <section>
    <div v-if="!d" class="mempty">Asking Forge for its tournaments…</div>
    <template v-else>
      <p class="msub">{{ d.credits }} credits · draft tokens {{ d.tokens }} · placings: first {{ d.places[0] }}, second {{ d.places[1] }}, third {{ d.places[2] }}, fourth {{ d.places[3] }}</p>
      <template v-if="d.mode === 'select' || d.mode === 'empty'">
        <div v-for="e in d.events" :key="e.i" class="lim-event">
          <div class="lim-name"><b>{{ e.title }}</b><span class="msub">{{ e.boosters }} · entry {{ e.fee }} credits</span></div>
          <button class="primary" :disabled="!e.canAfford || !store.connected" @click="join(e)">{{ e.canAfford ? 'Enter' : 'Not enough credits' }}</button>
        </div>
        <div v-if="!d.events.length" class="mempty">Forge offers no tournaments now. They come with more wins.</div>
        <button v-if="d.tokens > 0" @click="attempt('questSpendToken')">Spend a draft token</button>
      </template>
      <template v-else-if="d.current">
        <h2 class="lim-h">{{ d.current.title }}</h2>
        <div v-if="d.current.problem && d.mode === 'prepare'" class="lim-problem">{{ d.current.problem }}</div>
        <div class="quest-bracket">
          <div v-for="r in rounds" :key="r.title" class="quest-round">
            <h3 class="lim-kind">{{ r.title }}</h3>
            <div v-for="(p, k) in r.pairs" :key="k" class="quest-pair">
              <div v-for="(x, j) in p" :key="j" :class="{ you: x.you }">{{ x.name }}</div>
            </div>
          </div>
        </div>
        <p v-if="d.current.placement" class="msub">You finished in {{ placeLabel(d.current.placement).toLowerCase() }}.</p>
        <div style="display: flex; gap: 10px; flex-wrap: wrap; margin-top: 12px">
          <template v-if="d.mode === 'prepare'">
            <button @click="build">Build the deck{{ d.current.deck != null ? ` (${d.current.deck} cards)` : '' }}</button>
            <button class="primary" :disabled="!!d.current.problem" @click="attempt('questDraftStart')">Start the tournament</button>
          </template>
          <template v-else>
            <button @click="build">Deck</button>
            <button v-if="d.current.matchesLeft" class="primary" :disabled="!store.connected" @click="next">Play the next match</button>
          </template>
          <button @click="leave">{{ d.current.started && !d.current.matchesLeft ? 'Collect the prizes' : 'Leave the tournament' }}</button>
        </div>
      </template>
    </template>
  </section>
</template>
