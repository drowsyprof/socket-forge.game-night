<script setup>
// What a game's end says and offers, on the desktop's match screen and the mobile one alike: who won, the match's score, a gauntlet's, tournament's,
// quest's, Planar Conquest's, limited event's or puzzle's result, and what comes next. The match
// screen draws the panel around it; this emits `done` after it acts.
import { computed } from 'vue';
import { store } from '../store.js';
import { cardImage } from '../cards/images.js';
import { attempt } from '../connection.js';
import { leaveTable, playSeat } from './match.js';
import { startPuzzle, openPuzzles } from '../puzzles/actions.js';
import { me, leads, nextGame } from '../lobby/lobbies.js';
import { nextRound as nextLimitedRound, quitRun } from '../drafts/actions.js';
import { continueQuest, quitQuestMatch } from '../quest/actions.js';
import { matchResult, myMatch, progress } from '../tournament/tournament.js';
import { conquestEnd } from '../conquest/actions.js';
import { game } from './game.js';
import { bangOf, ROLES, roleName, sideWords, revealed } from '../modes/bang.js';
import { puzzleEndButtons } from '../puzzles/puzzles.js';
import { isAdventure } from '../adventure/adventure.js';
import { watching, endTitle } from './seats.js';
import { matchLine } from './matchLine.js';
import { runLine, hasNextRound } from '../drafts/limited.js';
import { resultTitle } from '../quest/quest.js';
import { resultButtons } from '../conquest/conquest.js';
import GauntletEnd from '../gauntlet/GauntletEnd.vue';

/** endKind: 'win', 'lose' or 'draw', for this seat. */
defineProps({ endKind: { type: String, required: true } });
const emit = defineEmits(['done']);

const watchingSeat = computed(() => watching(store.table, playSeat()));
const bang = computed(() => { const b = bangOf(store.mode.notes); return b?.side ? b : null; });
const puzzle = computed(() => game.value?.puzzle ?? null);
// Adventure takes its duel's result itself, once the whole match is over.
const ends = computed(() => (!isAdventure(store.welcome) ? puzzleEndButtons(['home', 'newGame'], puzzle.value)
  : store.gameOver.match && !store.gameOver.match.over ? ['nextGame'] : ['done']));

function leave() { emit('done'); leaveTable(); store.screen = 'menu'; }
// A lobby's game: its match goes on once everyone is ready, and the leader starts the next one. In a
// tournament each match goes on by itself once its two players are ready.
const lobby = computed(() => store.lobby);
const tournament = computed(() => lobby.value?.tournament ?? null);
const between = computed(() => (tournament.value ? myMatch(tournament.value, store.player)?.state === 'between' : lobby.value?.state === 'between'));
const mine = computed(() => me());
const starts = computed(() => leads() && !tournament.value);
const waitingOn = computed(() => (starts.value ? lobby.value.seats.map(s => lobby.value.players.find(p => p.id === s.player && p.id !== store.player && !p.ready)?.name).filter(Boolean) : []));
function goOn() { if (starts.value) nextGame(); else attempt('ready', { ready: true }); }
function toLobby() { emit('done'); leaveTable(); if (tournament.value) store.screen = 'tournament'; }
// A limited event's run of rounds (limited.js): the next round, or back to the events.
function nextRound() { emit('done'); nextLimitedRound(); }
function limitedDone() { emit('done'); quitRun(); }
// A quest match (quest.js): the rewards Forge gave, the match's next game, quitting it, or back to the quest.
const questResult = computed(() => (store.quest.result?.game === store.game ? store.quest.result : null));
function questNext() { emit('done'); continueQuest(); }
function questBack(quit) {
  emit('done');
  if (questResult.value?.draft) store.quest.tab = 'drafts';
  if (quit) quitQuestMatch(); else continueQuest();
}
// A Planar Conquest battle (conquest.js): Forge's win/lose buttons, by the server's codes.
const conquestButtons = computed(() => resultButtons(store.conquest.result));
function conquestAction(code) { emit('done'); conquestEnd(code); }
// Adventure waits for the go-ahead between the games of a match.
function nextInAdventure() { emit('done'); attempt('nextSoloGame'); }
// One of Forge's puzzles: again, or another.
function retryPuzzle() { const id = puzzle.value?.id; emit('done'); if (id) startPuzzle(id); }
function morePuzzles() { emit('done'); store.gameOver = null; openPuzzles(); }
</script>

<template>
  <div class="endtitle">{{ bang && watchingSeat ? sideWords(bang.side) : endTitle(endKind, store.gameOver, watchingSeat) }}</div>
  <div v-if="bang" class="endsub"><b>{{ sideWords(bang.side) }}</b> · Turn {{ store.gameOver.turn }}</div>
  <div v-else class="endsub">{{ store.gameOver.winner && endKind === 'lose' && !watchingSeat ? `${store.gameOver.winner} wins · ` : '' }}Turn {{ store.gameOver.turn }}</div>
  <!-- BANG! Magic: every role, revealed at the end. -->
  <div v-if="bang" class="bangend"><span v-for="r in revealed(bang, store.state?.board?.players)" :key="r.name" class="rolebadge" :class="r.role" style="position: static; transform: none">{{ ROLES[r.role].badge }} {{ r.name }}: {{ roleName(r.role) }}</span></div>
  <div v-if="ends.includes('done')" class="endsub">Adventure has the result. Carry on in the Adventure window.</div>
  <div v-if="store.conquest.result" class="endsub">{{ store.conquest.result.event }}{{ store.conquest.result.matchOver ? '' : ' · the match goes on' }}</div>
  <template v-if="lobby">
    <div v-if="tournament" class="endsub"><b>{{ matchResult(tournament, store.player) ?? matchLine(store.gameOver.match) }}</b> · {{ progress(tournament) }}</div>
    <div v-else-if="lobby.status?.text ?? matchLine(store.gameOver.match)" class="endsub"><b>{{ lobby.status?.text ?? matchLine(store.gameOver.match) }}</b></div>
    <div class="endbtns">
      <button v-if="between && !watchingSeat" @click="toLobby">{{ tournament ? 'The tournament' : 'The lobby' }}</button>
      <button v-if="between && mine" class="primary" :disabled="(!starts && mine.ready) || !!waitingOn.length" @click="goOn">{{ !starts && mine.ready ? 'Waiting for the others' : waitingOn.length ? `Waiting for ${waitingOn.join(', ')}` : 'Next game' }}</button>
      <button v-else class="primary" @click="toLobby">{{ tournament ? 'Back to the tournament' : 'Back to the lobby' }}</button>
    </div>
  </template>
  <div v-if="store.limited.run?.played" class="endsub">{{ store.limited.run.event }} · {{ runLine(store.limited.run) }}</div>
  <!-- A gauntlet's game: its progress, and the next game or round. -->
  <GauntletEnd v-if="store.gauntlet?.outcome" />
  <div v-if="questResult" class="quest-result">
    <div class="endsub"><b>{{ resultTitle(questResult) }}</b> · {{ questResult.title }}{{ questResult.credits != null ? ` · ${questResult.credits} credits` : '' }}</div>
    <div v-for="(r, i) in questResult.messages" :key="'m' + i" class="quest-reward"><b v-if="r.title">{{ r.title }}</b><span style="white-space: pre-line">{{ r.text }}</span></div>
    <div v-for="(r, i) in questResult.cards" :key="'c' + i" class="quest-reward"><b>{{ r.title }}</b>
      <div class="quest-won"><img v-for="c in r.cards" :key="c.name + c.set" :src="cardImage(c)" :alt="c.name" :title="c.name"></div></div>
  </div>
  <div v-if="!lobby && !store.gauntlet?.outcome" class="endbtns">
    <button v-if="ends.includes('home')" @click="leave">Home</button>
    <button v-if="ends.includes('puzzles')" @click="morePuzzles">Puzzles</button>
    <button v-if="ends.includes('retry')" class="primary" @click="retryPuzzle">Try again</button>
    <template v-if="conquestButtons.length">
      <button v-for="b in conquestButtons" :key="b.code" :class="{ primary: b.primary }" @click="conquestAction(b.code)">{{ b.label }}</button>
    </template>
    <template v-else-if="questResult">
      <template v-if="questResult.canContinue">
        <button @click="questBack(true)">{{ questResult.draft ? 'Forfeit the match' : 'Quit the match (counts as a loss)' }}</button>
        <button class="primary" @click="questNext">Next game</button>
      </template>
      <button v-else class="primary" @click="questBack(false)">{{ questResult.draft ? 'Back to the tournament' : 'Back to the quest' }}</button>
    </template>
    <template v-else-if="store.limited.run?.played">
      <button @click="limitedDone">Limited events</button>
      <button v-if="hasNextRound(store.limited.run)" class="primary" @click="nextRound">Next round</button>
    </template>
    <template v-else-if="ends.includes('newGame')">
      <button class="primary" @click="toLobby">{{ store.after?.label ?? 'Done' }}</button>
    </template>
    <button v-if="ends.includes('done')" class="primary" @click="leave">Done</button>
    <button v-if="ends.includes('nextGame')" class="primary" @click="nextInAdventure">Next game</button>
  </div>
</template>
