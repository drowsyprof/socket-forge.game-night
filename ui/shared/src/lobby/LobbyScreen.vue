<script setup>
import { computed, ref } from 'vue';
import { store } from '../store.js';
import { attempt } from '../connection.js';
import ChatPanel from '../chat/ChatPanel.vue';
import { unread } from '../chat/chat.js';
import { rulesLine } from '../app/forgePrefs.js';
import { SYSTEMS } from '../tournament/tournament.js';
import { availableVariants, toggleVariant } from './variants.js';
import { LENGTHS, missing as whatIsMissing, tableLine, tournamentFormats, twinsOf } from './games.js';
import { addSeat, allowAnyDeck, changeFormat, changeSetup, leads, leaveLobby, lobbyGame, me, mySeat, nextGame, startLobby } from './lobbies.js';
import SceneChoice from './SceneChoice.vue';
import DraftSetup from '../drafts/DraftSetup.vue';
import { EVENT_LENGTH } from '../drafts/limited.js';
import DraftEnd from '../drafts/DraftEnd.vue';
import { asksLeader, buildDrafted, building, draftEnd, leaderChooses, saveAis, savesAis } from '../drafts/draftEnd.js';
import InvitePanel from './InvitePanel.vue';
import LobbyRules from './LobbyRules.vue';
import LobbySeat from './LobbySeat.vue';
import ModeOptions from './ModeOptions.vue';
import SavedTournaments from '../tournament/SavedTournaments.vue';
import ModeNotes from '../modes/ModeNotes.vue';

// The lobby: one column for each seat, then what the game itself lets the leader choose, and the
// match along the bottom. Everyone in it sees the same. The leader changes the game and its seats,
// and each player chooses their own deck.
const lobby = computed(() => store.lobby);
const game = computed(() => lobbyGame());
const setup = computed(() => lobby.value.setup);
const leader = computed(() => leads());
const inSetup = computed(() => lobby.value.state === 'setup');
const mayChange = computed(() => leader.value && inSetup.value && !lobby.value.resumes);
const seats = computed(() => lobby.value.seats.filter(s => s.for !== 'closed'));
const watchers = computed(() => lobby.value.players.filter(p => !lobby.value.seats.some(s => s.player === p.id)));
const kind = computed(() => setup.value.kind ?? 'game');

const variants = computed(() => (kind.value === 'game' ? availableVariants(game.value, setup.value) : []));
const twins = computed(() => twinsOf(game.value, setup.value));
const formats = computed(() => tournamentFormats(game.value, setup.value, store.welcome?.modes));
const missing = computed(() => whatIsMissing(lobby.value, game.value, store.player));
const mine = computed(() => me());
const START = { game: 'Start game', draft: 'Start the draft', tournament: 'Start the event' };

const inviting = ref(false), savedOpen = ref(false), rulesOpen = ref(false), chatOpen = ref(false);
const savingAis = ref(false);
async function keepAis() { savingAis.value = true; await saveAis(); savingAis.value = false; }
const chatUnread = computed(() => (chatOpen.value ? 0 : unread(store.chat, store.chatSeenId, store.player)));
</script>

<template>
  <header class="mhead">
    <button class="mback" @click="leaveLobby('menu')">Leave</button>
    <h1>{{ game.title }}</h1>
    <span class="msub">{{ lobby.name }}<template v-if="!leader"> · {{ lobby.players.find(p => p.id === lobby.leader)?.name }} leads</template></span>
    <div v-if="twins.length" class="mright mseg" role="group" aria-label="Kind of deck">
      <button v-for="t in twins" :key="t.mode" :class="{ on: t.mode === game.mode }" :aria-pressed="t.mode === game.mode" :disabled="!mayChange" @click="changeSetup({ mode: t.mode })">{{ t.label }}</button>
    </div>
    <label v-else-if="formats.length" class="mright lb-match">Format
      <select :value="game.mode" :disabled="!mayChange" aria-label="The event's format" @change="e => changeFormat(e.target.value)">
        <option v-for="f in formats" :key="f.mode" :value="f.mode">{{ f.name }}</option>
      </select>
    </label>
    <div v-else-if="game.drafted" class="mright lobby-drafted">
      <button v-if="savesAis()" :disabled="savingAis || draftEnd.aiSaved || !store.connected" title="Keeps the decks that Forge's AIs drafted here among your own" @click="keepAis">{{ draftEnd.aiSaved ? 'AI decks saved' : 'Save the AI decks' }}</button>
      <div class="mseg" role="group" aria-label="What to play with the drafted decks">
      <button :class="{ on: kind === 'game' }" :disabled="!mayChange" @click="changeSetup({ kind: 'game' })">One table</button>
      <button :class="{ on: kind === 'tournament' }" :disabled="!mayChange" @click="changeSetup({ kind: 'tournament', games: EVENT_LENGTH })">Event</button>
      </div>
    </div>
  </header>
  <div v-if="store.lobbyProblem" class="millegal" role="alert">
    <span>{{ store.lobbyProblem.message }}</span>
    <button @click="store.lobbyProblem = null">Choose another deck</button>
    <button v-if="store.lobbyProblem.again" class="primary" @click="allowAnyDeck">Allow it</button>
  </div>
  <div v-if="variants.length && (mayChange || setup.variants?.length)" class="mvariants" role="group" aria-label="Variants">
    <span class="mvlabel">Variants</span>
    <button v-for="v in variants" :key="v.id" :class="{ on: setup.variants?.includes(v.id) }" :aria-pressed="!!setup.variants?.includes(v.id)" :title="v.sub" :disabled="!mayChange"
      @click="changeSetup({ variants: toggleVariant(setup.variants, v.id) })">{{ v.name }}</button>
  </div>
  <div class="mbody lobby">
    <div class="lobby-seats">
      <LobbySeat v-for="s in seats" :key="s.seat" :seat="s" :game="game" :closable="!lobby.resumes && seats.length > game.min" />
      <section v-if="mayChange && !game.drafted && seats.length < game.max" class="seat open" aria-label="Another seat">
        <div class="seat-who"><span class="mdot"></span>Another seat</div>
        <div class="mart"></div>
        <button @click="addSeat">Add a seat</button>
      </section>
    </div>
    <DraftSetup v-if="kind === 'draft'" />
    <ModeOptions v-else-if="game.added?.options?.length" :added="game.added" />
    <ModeNotes v-if="!inSetup" />
  </div>
  <div v-if="watchers.length" class="msub lobby-watchers">Without a seat: {{ watchers.map(p => p.name).join(', ') }}</div>
  <footer class="mfoot">
    <span class="grow">{{ lobby.status?.text ?? (leaderChooses() || tableLine(lobby)) }}<template v-if="inSetup && lobby.resumes"> · Goes on with round {{ lobby.tournament.round }} of {{ lobby.tournament.rounds }}</template><template v-if="inSetup && leader && missing"> · {{ missing }}</template></span>
    <button v-if="kind === 'tournament' && mayChange && store.welcome.admin" @click="savedOpen = true">Saved events…</button>
    <label v-if="kind === 'tournament'" class="lb-match">Kind
      <select :value="setup.tournament?.system ?? 'swiss'" :disabled="!mayChange" aria-label="Kind of event" @change="e => changeSetup({ tournament: { system: e.target.value } })">
        <option v-for="s in SYSTEMS" :key="s.id" :value="s.id" :title="s.sub">{{ s.label }}</option>
      </select>
    </label>
    <template v-if="kind !== 'draft' && !game.one">
      <label class="lb-match">Match
        <select :value="setup.games ?? 1" :disabled="!mayChange" aria-label="How many games a match has" @change="e => changeSetup({ games: Number(e.target.value) })">
          <option v-for="[n, label] in LENGTHS" :key="n" :value="n">{{ label }}</option>
        </select>
      </label>
      <label v-if="(setup.games ?? 1) > 1 && !game.dealt" class="lb-match" title="Between games, each person may swap cards between their main deck and sideboard, where Forge's rules allow it.">
        <input type="checkbox" :checked="setup.sideboarding !== false" :disabled="!mayChange" @change="e => changeSetup({ sideboarding: e.target.checked })"> Sideboard between games</label>
    </template>
    <SceneChoice />
    <button :aria-label="chatUnread ? `Chat, ${chatUnread} new` : 'Chat'" @click="chatOpen = true">Chat<span v-if="chatUnread" class="chatcount">{{ chatUnread }}</span></button>
    <button v-if="kind !== 'draft'" :title="rulesLine(setup.rules)" @click="rulesOpen = true">Rules…</button>
    <button @click="inviting = true">Invite…</button>
    <button v-if="lobby.tournament" @click="store.screen = 'tournament'">Standings</button>
    <button v-if="lobby.state === 'playing' && store.state" class="primary" @click="store.screen = 'match'">Back to the game</button>
    <button v-if="leader && lobby.state === 'between'" class="primary" @click="nextGame">{{ lobby.tournament ? 'Next round' : 'Next game' }}</button>
    <button v-else-if="building()" class="primary" @click="buildDrafted">Finish your deck</button>
    <button v-else-if="leader && inSetup" class="primary" :disabled="!store.connected || !!missing" :title="missing" @click="startLobby">{{ lobby.resumes ? 'Go on with the event' : START[kind] }}</button>
    <button v-else-if="mySeat() && lobby.state !== 'playing'" :class="{ primary: !mine?.ready }" :disabled="!mine?.deck && !game.dealt && !lobby.resumes && kind !== 'draft'" @click="attempt('ready', { ready: !mine.ready })">{{ mine?.ready ? 'Not ready after all' : 'Ready' }}</button>
  </footer>
  <div v-if="asksLeader()" class="veil"><DraftEnd /></div>
  <div v-if="inviting" class="veil" @click.self="inviting = false"><InvitePanel @close="inviting = false" /></div>
  <div v-if="savedOpen" class="veil" @click.self="savedOpen = false"><SavedTournaments @close="savedOpen = false" /></div>
  <div v-if="rulesOpen" class="veil" @click.self="rulesOpen = false"><LobbyRules @close="rulesOpen = false" /></div>
  <div v-if="chatOpen" class="veil" @click.self="chatOpen = false"><ChatPanel class="lobbychat" title="Chat" @close="chatOpen = false" /></div>
</template>

<style scoped>
/* The seats share the row while they fit, then wrap; what the lobby plays has its own column. */
.lobby-seats { flex: 1; min-width: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); grid-auto-rows: minmax(max-content, 1fr); gap: 16px; overflow-y: auto; }
.lobby > :not(.lobby-seats) { flex: 0 0 min(420px, 45%); max-width: none; overflow-y: auto; }
@media (max-width: 760px) { .lobby { flex-direction: column; overflow-y: auto; } .lobby-seats, .lobby > :not(.lobby-seats) { flex: none; overflow: visible; } }
.lobby-drafted { display: flex; align-items: center; gap: 12px; }
.lobby-watchers { padding: 0 24px 8px; }
</style>
