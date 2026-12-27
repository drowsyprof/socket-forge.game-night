<script setup>
import { computed } from 'vue';
import { store } from '../store.js';
import { cardImage, portraitUrl } from '../cards/images.js';
import { buildDrafted } from '../drafts/draftEnd.js';
import { artOf, deckNamed, pipsOf } from '../decks/decks.js';
import { openLobbyGallery } from '../decks/gallery.js';
import { placeOf } from './games.js';
import { archenemySide, avatarChoices } from './variants.js';
import { changeSeat, changeSetup, leads, seatFor, sitDown, watchInstead } from './lobbies.js';
import { attempt } from '../connection.js';
import { saveProfile } from '../app/actions.js';
import { MAX_NAME, cleanName, profileOf } from '../app/profile.js';
import PortraitPicker from '../app/PortraitPicker.vue';

// One seat of the lobby: who has it, their deck, and for the leader who may have it. Each person
// chooses their own deck, name and portrait (their profile). The leader chooses for Forge's AI.
const props = defineProps({ seat: { type: Object, required: true }, game: { type: Object, required: true }, closable: Boolean });
const lobby = computed(() => store.lobby);
const leader = computed(() => leads() && lobby.value.state === 'setup');
const player = computed(() => lobby.value.players.find(p => p.id === props.seat.player) ?? null);
const mine = computed(() => !!player.value && player.value.id === store.player);
const ai = computed(() => props.seat.for === 'ai');
/** In a saved tournament: whose place it was, with the deck that stays in it. */
const place = computed(() => placeOf(lobby.value, props.seat.seat));
const deck = computed(() => (place.value ?? (ai.value ? props.seat : player.value))?.deck ?? null);
const art = computed(() => { const card = artOf(deckNamed(deck.value)); return card && cardImage(card, 'art_crop'); });
const number = computed(() => props.seat.seat + 1);
const noDeck = computed(() => props.game.dealt || lobby.value.setup.kind === 'draft' || props.game.added?.seats?.[props.seat.seat]?.deck === 'none');
const choosesDeck = computed(() => lobby.value.state === 'setup' && !place.value && !noDeck.value && (mine.value || (ai.value && leader.value && !props.game.drafted)));
// After a draft each player's deck is made of what they drafted, and Forge's AIs keep theirs.
const chooseDeck = () => (props.game.drafted ? buildDrafted() : openLobbyGallery(mine.value ? null : props.seat.seat));
const label = computed(() => (ai.value ? 'Forge AI' : player.value ? (mine.value ? 'You' : player.value.name) : 'Free seat'));
const status = computed(() => {
  const p = player.value;
  if (!p) return ai.value ? null : place.value ? `${place.value.name}'s place` : 'Waiting for someone to join';
  if (!p.here) return 'Connection lost';
  if (!noDeck.value && !place.value && !p.deck) return 'Choosing a deck…';
  const from = place.value && place.value.name !== p.name ? ` · plays on for ${place.value.name}` : '';
  return (p.id === lobby.value.leader ? 'Leads the lobby' : p.ready ? 'Ready' : 'Not ready yet') + from;
});
const variants = computed(() => lobby.value.setup.variants ?? []);
const side = computed(() => archenemySide(variants.value, lobby.value.setup.archenemy, props.seat.seat));
const team = computed(() => (lobby.value.setup.twoHeadedGiant ? Math.floor(props.seat.seat / 2) : props.seat.team ?? null));
const avatars = computed(() => (mine.value && variants.value.includes('vanguard') ? avatarChoices(store.welcome.vanguards, false) : []));
const canSit = computed(() => lobby.value.state === 'setup' && !props.seat.player && (props.seat.for === 'player' ? !mine.value : leader.value && !lobby.value.seats.some(s => s.player === store.player)));

function who(event) {
  const to = event.target.value;
  if (mine.value && to === 'ai') watchInstead();
  else seatFor(props.seat.seat, to);
}
const portrait = computed({ get: () => player.value?.portrait ?? -1, set: p => saveProfile({ ...profileOf(store.settings.profile), portrait: p }) });
function rename(event) {
  const name = cleanName(event.target.value);
  if (name) saveProfile({ ...profileOf(store.settings.profile), name });
  event.target.value = name || player.value.name;
}
function avatar(event) {
  if (store.myDeck) attempt('chooseDeck', { deck: store.myDeck, vanguard: event.target.value || null });
}
</script>

<template>
  <section class="seat" :class="{ you: mine }" :aria-label="mine ? 'Your seat' : `Seat ${number}`">
    <div class="seat-who"><span class="mdot" :class="{ on: ai || player?.here }"></span>
      <select v-if="leader && game.added?.forgeAi !== false" :value="seat.for" :aria-label="`Who has seat ${number}`" @change="who">
        <option value="player">{{ mine ? 'You' : 'A person' }}</option>
        <option value="ai">{{ mine ? 'Forge AI (you watch)' : 'Forge AI' }}</option>
      </select>
      <span v-else>{{ ai ? 'Forge AI' : `Seat ${number}` }}</span>
    </div>
    <PortraitPicker v-if="mine && store.welcome.portraits?.length" v-model="portrait" :portraits="store.welcome.portraits" label="Your portrait" />
    <img v-else-if="player && portraitUrl(player.portrait)" class="seat-portrait" :src="portraitUrl(player.portrait)" alt="" draggable="false">
    <input v-if="ai && leader" class="seat-name" maxlength="40" :value="seat.name ?? ''" :placeholder="label" :aria-label="`Seat ${number}'s name`" @change="e => changeSeat(seat.seat, { name: e.target.value.trim() || null })">
    <input v-else-if="mine" class="seat-name" :maxlength="MAX_NAME" :value="player.name" aria-label="Your name" title="Your name, here and in every lobby" @change="rename">
    <div v-else class="seat-name seat-named">{{ seat.name ?? label }}<span v-if="player?.llm" class="seat-kind">LLM</span><span v-else-if="player?.bot" class="seat-kind">Bot</span></div>
    <select v-if="ai && leader && store.welcome.aiProfiles?.length" class="seat-offer" :value="seat.aiProfile ?? ''" :aria-label="`How Forge's AI plays seat ${number}`"
      title="How Forge's AI plays: Hard and Hardest think longer about each decision; Cautious and Reckless change its style" @change="e => changeSeat(seat.seat, { aiProfile: e.target.value || null })">
      <option value="">AI: Forge's setting</option>
      <option v-for="p in store.welcome.aiProfiles" :key="p" :value="p">AI: {{ p }}</option>
      <option value="random">AI: Random</option>
    </select>
    <div v-if="team !== null" class="seat-team" :class="`t${team}`">Team {{ team + 1 }}</div>
    <button v-if="side && leader" class="seat-side" :class="{ arch: side === 'Archenemy' }" :disabled="side === 'Archenemy'" @click="changeSetup({ archenemy: seat.seat })">{{ side === 'Archenemy' ? 'Archenemy' : 'Make archenemy' }}</button>
    <div v-else-if="side === 'Archenemy'" class="seat-side arch">Archenemy</div>
    <select v-if="avatars.length" class="seat-offer" aria-label="Your Vanguard avatar" :disabled="!store.myDeck" @change="avatar">
      <option value="">Avatar: random</option>
      <option v-for="a in avatars" :key="a" :value="a">{{ a }}</option>
    </select>
    <div v-if="status" class="seat-status" :class="{ ready: player?.ready }">{{ status }}</div>
    <template v-if="noDeck">
      <div class="mart"></div>
      <div v-if="game.dealt" class="seat-deck"><span>Dealt by the game</span></div>
    </template>
    <template v-else>
      <component :is="choosesDeck ? 'button' : 'div'" class="mart" :class="{ 'seat-art': choosesDeck }" :aria-label="choosesDeck ? `Choose ${mine ? 'your' : `seat ${number}'s`} deck` : undefined" @click="choosesDeck && chooseDeck()">
        <img v-if="art" :key="art" :src="art" alt="" draggable="false" @error="e => e.target.remove()">
      </component>
      <div class="seat-deck">
        <span v-if="deck?.colors !== undefined" class="pips"><span v-for="c in pipsOf(deck)" :key="c" class="mpip big" :class="c">{{ c }}</span></span>
        <span>{{ deck?.name ?? (ai ? 'Random precon' : player ? 'No deck chosen' : '') }}</span>
      </div>
      <div v-if="deck?.unchecked" class="msub">This deck may break the game's rules.</div>
      <button v-if="choosesDeck" :class="{ primary: mine && !deck }" @click="chooseDeck">{{ mine && deck ? (game.drafted ? 'Edit deck' : 'Change deck') : 'Choose deck' }}</button>
    </template>
    <button v-if="canSit" @click="sitDown(seat.seat)">Sit here</button>
    <button v-if="leader && closable && !mine" @click="seatFor(seat.seat, 'closed')">Close seat</button>
    <button v-if="leads() && player && !mine" @click="attempt('removePlayer', { player: player.id })">Remove from the lobby</button>
  </section>
</template>

<style scoped>
.seat-kind { margin-left: 6px; padding: 1px 6px; border: 1px solid var(--m-line); border-radius: 999px; font-size: 11px; color: var(--m-dim); }
</style>
