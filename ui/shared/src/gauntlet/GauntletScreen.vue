<script setup>
import { ref, computed } from 'vue';
import { store } from '../store.js';
import { attempt } from '../connection.js';
import { cardImage } from '../cards/images.js';
import { openGallery } from '../decks/gallery.js';
import { sendGauntlet } from './actions.js';
import { KINDS, deckTypeLabel, savedOf, progressText, newGauntlet, playOf, renameOf, eventName, modesOf, moveOpponent, acceptsFor } from './gauntlet.js';

// Forge's Gauntlet or Commander Gauntlet (store.gauntletSetup.kind): the saved gauntlets of that
// kind to go on with, rename or delete, and a new one: quick (opponents Forge picks from the
// ticked kinds of deck), custom (a deck you choose for each opponent) or, for Gauntlet, one of
// Forge's contests. The deck gallery chooses your deck and a custom gauntlet's opponents'.
const setup = computed(() => store.gauntletSetup);
const kind = computed(() => KINDS[setup.value.kind] ?? KINDS.gauntlet);
const list = computed(() => store.gauntlets);
const saved = computed(() => savedOf(list.value, setup.value.kind));
const contests = computed(() => setup.value.kind === 'gauntlet' ? list.value?.contests ?? [] : []);
const types = computed(() => list.value?.deckTypes?.[setup.value.kind] ?? []);
const deckOf = id => store.decks.find(d => d.id === id);
const deck = computed(() => deckOf(setup.value.deckId));
const art = d => d?.keyCard ? cardImage({ name: d.keyCard.name, set: d.keyCard.set }, 'art_crop') : null;
const start = computed(() => newGauntlet(setup.value, list.value ?? {}));
const contest = computed(() => contests.value.find(c => c.name === setup.value.contest));
function toggleType(t) { const s = setup.value; s.deckTypes = s.deckTypes.includes(t) ? s.deckTypes.filter(x => x !== t) : [...s.deckTypes, t]; }
const GAMES = [1, 3, 5];
const games = computed(() => setup.value.gamesPerMatch ?? list.value?.gamesPerMatch ?? 3);
function setGames(n) { setup.value.gamesPerMatch = n === list.value?.gamesPerMatch ? null : n; }
const confirmDelete = ref(null);
function remove(g) { attempt('deleteGauntlet', { name: g.name }); confirmDelete.value = null; }
const renaming = ref(null), newName = ref(''), renameError = ref('');
function startRename(g) { renaming.value = g.name; newName.value = g.name; renameError.value = ''; confirmDelete.value = null; }
function rename(g) {
  const r = renameOf(g, newName.value);
  if (r?.error) { renameError.value = r.error; return; }
  if (r) attempt('renameGauntlet', { name: r.name, to: r.to });
  renaming.value = null;
}
const modes = computed(() => modesOf(setup.value.kind));
const opponentName = id => deckOf(id)?.name ?? id;
// The deck gallery, for a deck of a kind that the gauntlet takes.
function pickDeck(title, sub, chosen, choose) {
  const { format, source } = kind.value;
  openGallery({ title, sub, chosen, choose, back: 'gauntlet', source, kind: format, accepts: acceptsFor(setup.value.kind),
    takes: (d, accept) => d.format === format && (!accept || d.formats.some(c => accept.includes(c))) });
}
const chooseMine = () => pickDeck('Your deck', 'You play it every round.', setup.value.deckId, id => { setup.value.deckId = id; });
const chooseSaved = g => pickDeck('Your deck', `You play it for the rest of ${g.title}.`, null, id => { setup.value.savedDecks[g.name] = id; });
function chooseOpponent(i) {
  pickDeck(`Opponent ${i + 1}'s deck`, "Forge's AI plays it.", setup.value.opponentDecks[i] ?? null, id => { setup.value.opponentDecks = Object.assign([...setup.value.opponentDecks], { [i]: id }); });
}
function addOpponent() { chooseOpponent(setup.value.opponentDecks.length); }
function move(i, step) { setup.value.opponentDecks = moveOpponent(setup.value.opponentDecks, i, step); }
const savedDeck = g => g.deck ?? deckOf(setup.value.savedDecks[g.name])?.name ?? null;
function play(g) {
  if (!g.deck && !setup.value.savedDecks[g.name]) { chooseSaved(g); return; }
  sendGauntlet({ play: playOf(g, setup.value.savedDecks[g.name], setup.value.gamesPerMatch) });
}
function begin() { if (!start.value.error) sendGauntlet({ start: start.value }); }
</script>

<template>
  <header class="mhead">
    <button class="mback" @click="store.screen = 'tiles'"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>Back</button>
    <h1>{{ kind.title }}</h1>
    <span class="msub">{{ kind.sub }} Lose a round and the gauntlet ends.</span>
  </header>
  <div class="mbody gnt">
    <section class="gnt-col" aria-label="Saved gauntlets">
      <h2>Go on with a gauntlet</h2>
      <div v-if="!list" class="mempty">Loading Forge's gauntlets…</div>
      <div v-else-if="!saved.length" class="mempty">No saved {{ kind.title }} yet. Forge saves each gauntlet you start, and again after each round you win.</div>
      <ul v-else class="gnt-list">
        <li v-for="g in saved" :key="g.name" class="mpanel gnt-saved">
          <div class="gnt-line"><b>{{ g.title }}</b><span class="msub">{{ progressText(g) }} rounds won</span></div>
          <div class="msub">{{ savedDeck(g) ?? 'No deck chosen yet' }}<template v-if="g.timestamp"> · {{ g.timestamp }}</template></div>
          <div class="msub">Next: {{ eventName(g.events[g.completed], g.completed) }}</div>
          <form v-if="renaming === g.name" class="gnt-line" @submit.prevent="rename(g)">
            <input v-model="newName" class="grow" aria-label="New name" maxlength="100" @keydown.esc="renaming = null">
            <button class="primary" type="submit" :disabled="!store.connected">Rename</button>
            <button type="button" @click="renaming = null">Cancel</button>
            <span v-if="renameError" class="msub">{{ renameError }}</span>
          </form>
          <div v-else class="gnt-line">
            <button class="primary" :disabled="!store.connected" @click="play(g)">{{ savedDeck(g) ? `Play round ${g.completed + 1}` : 'Choose a deck' }}</button>
            <button :disabled="!store.connected" @click="startRename(g)">Rename</button>
            <button v-if="confirmDelete !== g.name" @click="confirmDelete = g.name">Delete</button>
            <template v-else><span class="msub">Delete it from Forge?</span><button @click="remove(g)">Delete</button><button @click="confirmDelete = null">Keep</button></template>
          </div>
        </li>
      </ul>
    </section>
    <section class="gnt-col mpanel gnt-new" aria-label="New gauntlet">
      <h2>New gauntlet</h2>
      <div class="mseg" role="group" aria-label="Kind of gauntlet">
        <button v-for="md in modes" :key="md.id" :class="{ on: setup.mode === md.id }" :aria-pressed="setup.mode === md.id" @click="setup.mode = md.id">{{ md.label }}</button>
      </div>
      <template v-if="setup.mode === 'custom'">
        <div class="msub">Choose each opponent's deck, in the order you face them: {{ list?.minOpponents ?? 3 }} to {{ list?.maxOpponents ?? 50 }} opponents.</div>
        <ol v-if="setup.opponentDecks.length" class="gnt-opps" aria-label="Opponents">
          <li v-for="(id, i) in setup.opponentDecks" :key="i + ':' + id" class="gnt-line">
            <span class="gnt-n">{{ i + 1 }}</span>
            <b class="grow">{{ opponentName(id) }}</b>
            <button :disabled="i === 0" :aria-label="`Move ${opponentName(id)} earlier`" @click="move(i, -1)">↑</button>
            <button :disabled="i === setup.opponentDecks.length - 1" :aria-label="`Move ${opponentName(id)} later`" @click="move(i, 1)">↓</button>
            <button @click="chooseOpponent(i)">Change</button>
            <button @click="move(i, null)">Remove</button>
          </li>
        </ol>
        <div class="gnt-line">
          <button :disabled="setup.opponentDecks.length >= (list?.maxOpponents ?? 50)" @click="addOpponent">Add an opponent</button>
          <span class="msub">{{ setup.opponentDecks.length }} chosen</span>
        </div>
      </template>
      <template v-else-if="setup.mode === 'quick' || setup.kind !== 'gauntlet'">
        <label class="gnt-line">Opponents
          <input v-model.number="setup.opponents" type="number" :min="list?.minOpponents ?? 3" :max="list?.maxOpponents ?? 50" style="width: 80px">
        </label>
        <div class="msub">Forge picks each opponent's deck from the kinds ticked here.</div>
        <div class="gnt-types" role="group" aria-label="Opponent decks">
          <label v-for="t in types" :key="t"><input type="checkbox" :checked="setup.deckTypes.includes(t)" @change="toggleType(t)"> {{ deckTypeLabel(t) }}</label>
        </div>
      </template>
      <template v-else>
        <div v-if="!contests.length" class="mempty">Forge lists no contests.</div>
        <div v-else class="gnt-contests" role="group" aria-label="Contests">
          <button v-for="c in contests" :key="c.name" class="sealed-choice" :class="{ on: c.name === setup.contest }" :aria-pressed="c.name === setup.contest" @click="setup.contest = c.name">
            <b>{{ c.title }}</b><span>{{ c.rounds }} opponents</span>
          </button>
        </div>
        <div v-if="contest" class="msub">{{ contest.events.map(e => e.name).join(' · ') }}</div>
      </template>
      <div class="gnt-line">
        <span>Games a round</span>
        <div class="mseg" role="group" aria-label="Games a round"><button v-for="n in GAMES" :key="n" :class="{ on: n === games }" :aria-pressed="n === games" @click="setGames(n)">{{ n === 1 ? '1 game' : `Best of ${n}` }}</button></div>
      </div>
      <div class="gnt-line gnt-deck">
        <div class="mart"><img v-if="art(deck)" :src="art(deck)" alt="" draggable="false" @error="e => e.target.remove()"></div>
        <div class="grow"><div class="mtag">Your deck</div><b>{{ deck?.name ?? 'None chosen' }}</b></div>
        <button @click="chooseMine">{{ deck ? 'Change' : 'Choose deck' }}</button>
      </div>
      <div class="gnt-line">
        <span class="msub grow">{{ start.error ?? '' }}</span>
        <button class="primary" :disabled="!!start.error || !store.connected" @click="begin">Start the gauntlet</button>
      </div>
    </section>
  </div>
</template>

<style scoped>
.gnt { align-items: stretch; overflow: auto; }
.gnt-col { flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; gap: 12px; }
.gnt-col h2 { margin: 0; font-size: 18px; }
.gnt-new { padding: 18px; overflow-y: auto; }
.gnt-new > * { flex: none; }
.gnt-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; overflow-y: auto; }
.gnt-saved { padding: 12px 14px; display: flex; flex-direction: column; gap: 6px; }
.gnt-line { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.gnt-line .grow, .grow { flex: 1; }
.gnt-types { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 6px 14px; }
.gnt-types label { display: flex; align-items: center; gap: 8px; }
.gnt-types input { margin: 0; flex: none; width: auto; }
.gnt-opps { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; max-height: 320px; overflow-y: auto; }
.gnt-n { width: 24px; text-align: right; opacity: .7; }
.gnt-contests { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 10px; }
.gnt-deck .mart { width: 96px; height: 70px; flex: none; }
.gnt-deck .mart img { width: 100%; height: 100%; object-fit: cover; }
@media (max-width: 800px) { .gnt { flex-direction: column; } }
</style>
