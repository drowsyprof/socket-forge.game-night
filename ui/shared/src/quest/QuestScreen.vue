<script setup>
import { computed, watch } from 'vue';
import { store } from '../store.js';
import { attempt } from '../connection.js';
import { playQuest } from './actions.js';
import { DIFFICULTIES, difficultyLabel, challengeLine } from './quest.js';
import SceneChoice from '../lobby/SceneChoice.vue';
import QuestShop from './QuestShop.vue';
import QuestDrafts from './QuestDrafts.vue';
import { confirmed } from '../app/confirm.js';

// The quest's hub, as Forge's quest screens divide it: duels, challenges, decks, the spell shop,
// the bazaar, Quest Draft tournaments and the player's stats. Forge decides what each offers.
const q = store.quest;
const h = computed(() => q.hub);
const fantasy = computed(() => h.value?.mode === 'fantasy');
const tabs = computed(() => [
  ['duels', 'Duels'], ...(fantasy.value ? [['challenges', 'Challenges']] : []), ['decks', 'Decks'], ['shop', 'Spell shop'],
  ...(fantasy.value ? [['bazaar', 'Bazaar']] : []), ['drafts', 'Tournaments'], ['stats', 'Stats'],
]);
function tab(id) {
  q.tab = id;
  if (id === 'shop') attempt('questShop');
  if (id === 'bazaar') attempt('questBazaar');
  if (id === 'drafts') attempt('questDrafts');
}
// Coming back to the hub (from a game, the deck editor, a draft): Forge's latest, and the open tab's.
watch(() => store.screen, s => { if (s === 'quest') { attempt('quest'); tab(q.tab); } }, { immediate: true });
function duel(d) { playQuest({ kind: 'duel', i: d.i, title: d.title }); }
function challenge(c) { playQuest({ kind: 'challenge', id: c.id }); }
function anyway() { const m = q.illegal?.msg; if (m) playQuest({ ...m, allowIllegal: true }); }
function editDeck(name) { q.deck = null; attempt('questDeck', { name: name || undefined }); store.screen = 'questDeck'; }
async function removeDeck(name) { if (await confirmed(`Delete the quest deck ${name}? Its cards stay in your collection.`)) attempt('questDeleteDeck', { name }); }
function loadout(change) { attempt('questLoadout', change); }
function buyBazaar(stall, it) { attempt('questBazaarBuy', { stall: stall.name, i: it.i, name: it.name }); }
</script>

<template>
  <header class="mhead">
    <button class="mback" @click="store.menu = 'campaign'; store.screen = 'tiles'"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>Back</button>
    <h1>{{ h?.name ?? 'Quest' }}</h1>
    <span v-if="h?.active" class="msub">{{ h.rank }} · {{ h.credits }} credits{{ fantasy ? ` · ${h.life} life` : '' }} · {{ h.wins }}–{{ h.losses }} · {{ h.deck ? `Deck: ${h.deck}` : 'No deck chosen' }}</span>
    <span class="grow"></span>
    <button @click="attempt('quests'); store.screen = 'questStart'">Quests</button>
  </header>
  <div v-if="q.illegal" class="millegal">
    <span>{{ q.illegal.message }}</span>
    <button @click="q.illegal = null; q.tab = 'decks'">Fix the deck</button>
    <button class="primary" @click="anyway">Play anyway</button>
  </div>
  <div v-if="!h" class="mempty" style="margin: 40px">Loading the quest…</div>
  <div v-else-if="!h.active" class="mempty" style="margin: 40px"><div><strong>No quest loaded</strong><p><button @click="attempt('quests'); store.screen = 'questStart'">Start or load a quest</button></p></div></div>
  <template v-else>
    <nav class="mseg quest-tabs" role="tablist" aria-label="Quest">
      <button v-for="[id, label] in tabs" :key="id" role="tab" :aria-selected="q.tab === id" :class="{ on: q.tab === id }" @click="tab(id)">{{ label }}</button>
    </nav>
    <div class="mbody" style="flex-direction: column; gap: 12px; overflow-y: auto">
      <!-- Duels: QuestDuelsScreen -->
      <section v-if="q.tab === 'duels'">
        <p class="msub">{{ fantasy ? challengeLine(h.challengeIn) : '' }} Win duels for credits and cards. A match is best of {{ h.matchLength }}.</p>
        <div v-if="!h.deck" class="lim-problem">Build and choose a quest deck first (Decks).</div>
        <div v-for="d in h.duels" :key="d.i" class="lim-event">
          <div class="lim-name"><span class="lim-kind">{{ difficultyLabel(d.difficulty) }}{{ d.random ? ' · random opponent, double credits' : '' }}</span><b>{{ d.title }}</b>
            <span v-if="d.description" class="msub">{{ d.description }}</span></div>
          <button class="primary" :disabled="!store.connected || !h.deck" @click="duel(d)">Play</button>
        </div>
        <div v-if="!h.duels.length" class="mempty">Forge offers no duels in this world.</div>
      </section>
      <!-- Challenges: QuestChallengesScreen -->
      <section v-if="q.tab === 'challenges'">
        <p class="msub">{{ challengeLine(h.challengeIn) }}</p>
        <div v-for="c in h.challenges" :key="c.id" class="lim-event">
          <div class="lim-name"><span class="lim-kind">{{ difficultyLabel(c.difficulty) }} · {{ c.credits }} credits{{ c.repeatable ? ' · repeatable' : '' }}</span><b>{{ c.title }}</b>
            <span v-if="c.description" class="msub">{{ c.description }}</span>
            <span class="msub">Opponent life {{ c.aiLife }}{{ c.humanLife != null ? ` · your life ${c.humanLife}` : '' }}{{ c.ownDeck ? ` · you play ${c.ownDeck}` : '' }}{{ c.rewards ? ' · prizes: ' + c.rewards.join(', ') : '' }}</span></div>
          <button class="primary" :disabled="!store.connected || (!h.deck && !c.ownDeck)" @click="challenge(c)">Play</button>
        </div>
        <div v-if="!h.challenges.length" class="mempty">No challenges yet.</div>
        <button v-if="h.loadout?.zeppelin === 1" @click="attempt('questZeppelin')">Launch the zeppelin (new challenges)</button>
      </section>
      <!-- Decks: QuestDecksScreen -->
      <section v-if="q.tab === 'decks'">
        <div style="display: flex; gap: 10px; margin-bottom: 10px"><span class="grow msub">Quest decks are built from the cards you own.</span><button class="primary" @click="editDeck(null)">New deck</button></div>
        <div v-for="d in h.decks" :key="d.name" class="lim-event">
          <div class="lim-name"><b>{{ d.name }}</b><span class="msub">{{ d.cards }} cards{{ d.commander ? ' · ' + d.commander : '' }}</span>
            <span v-if="d.problem" class="lim-problem">{{ d.problem }}</span></div>
          <span v-if="d.name === h.deck" class="lim-kind">Playing</span>
          <button v-else @click="attempt('questSelectDeck', { name: d.name })">Play this deck</button>
          <button @click="editDeck(d.name)">Edit</button>
          <button @click="removeDeck(d.name)">Delete</button>
        </div>
        <div v-if="!h.decks.length" class="mempty">No quest decks yet.</div>
      </section>
      <QuestShop v-if="q.tab === 'shop'" />
      <!-- Bazaar: QuestBazaarScreen -->
      <section v-if="q.tab === 'bazaar'">
        <div v-if="!q.bazaar" class="mempty">Visiting the bazaar…</div>
        <template v-else>
          <p class="msub">{{ q.bazaar.credits }} credits · {{ q.bazaar.life }} life</p>
          <div v-for="st in q.bazaar.stalls" :key="st.name" style="margin-bottom: 16px">
            <h2 class="lim-h">{{ st.title }}</h2>
            <p class="msub">{{ st.fluff }}</p>
            <div v-for="it in st.items" :key="it.i" class="lim-event">
              <div class="lim-name"><b>{{ it.name }}</b><span class="msub" style="white-space: pre-line">{{ it.description }}</span></div>
              <span>{{ it.price }} credits</span>
              <button class="primary" :disabled="it.price > q.bazaar.credits" @click="buyBazaar(st, it)">Buy</button>
            </div>
            <div v-if="!st.items.length" class="msub">Nothing for sale here now.</div>
          </div>
        </template>
      </section>
      <QuestDrafts v-if="q.tab === 'drafts'" />
      <!-- Stats: QuestStatsScreen -->
      <section v-if="q.tab === 'stats'" class="quest-form">
        <div><b>{{ h.rank }}</b></div>
        <div>{{ DIFFICULTIES[h.difficulty] }} · {{ fantasy ? 'Fantasy' : 'Classic' }}{{ h.commander ? ' · Commander' : '' }}{{ h.world ? ' · ' + h.world : '' }}{{ h.format ? ' · ' + h.format : '' }}</div>
        <div>Credits {{ h.credits }}{{ fantasy ? ` · life ${h.life}` : '' }}</div>
        <div>Wins {{ h.wins }} · losses {{ h.losses }} · win streak {{ h.streak }} (best {{ h.bestStreak }})</div>
        <div>Tournaments: first {{ h.places[0] }}, second {{ h.places[1] }}, third {{ h.places[2] }}, fourth {{ h.places[3] }} · draft tokens {{ h.draftTokens }}</div>
        <template v-if="h.loadout">
          <h3 class="lim-h">Before a match</h3>
          <label v-if="h.loadout.plantOwned" class="quest-check"><input type="checkbox" :checked="h.loadout.plant" @change="loadout({ plant: $event.target.checked })"> Summon the plant</label>
          <label v-if="h.loadout.pets.length">Pet
            <select :value="h.loadout.pet ?? ''" @change="loadout({ pet: $event.target.value || null })"><option value="">No pet</option><option v-for="p in h.loadout.pets" :key="p" :value="p">{{ p }}</option></select>
          </label>
          <label v-if="h.loadout.matchLengths.length > 1">Match
            <select :value="h.matchLength" @change="loadout({ matchLength: Number($event.target.value) })"><option v-for="n in h.loadout.matchLengths" :key="n" :value="n">Best of {{ n }}</option></select>
          </label>
        </template>
        <div style="display: flex; gap: 10px; flex-wrap: wrap">
          <button v-if="h.canUnlock" @click="attempt('questUnlock')">Unlock a set ({{ h.unlockTokens }})</button>
          <button @click="attempt('questTravel')">Travel to another world</button>
        </div>
      </section>
    </div>
    <footer class="mfoot"><span class="grow"></span><SceneChoice /></footer>
  </template>
</template>
