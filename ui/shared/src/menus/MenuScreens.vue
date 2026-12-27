<script setup>
// Every screen outside a game, by `store.screen`, for each of our UIs. The app around it wraps it in
// .mui with the menu skin's class, and shows the match, Forge's questions and the toasts itself.
import { computed, ref } from 'vue';
import { store } from '../store.js';
import { connectHome } from '../connection.js';
import { goHome } from '../lobby/peer.js';
import { cancelSetup } from '../drafts/actions.js';
import { editor } from '../decks/deckScreens.js';
import { screenFor, showsScreen } from '../adventure/adventure.js';
import AdventureScreen from '../adventure/AdventureScreen.vue';
import ForgeLoading from './ForgeLoading.vue';
import MainMenu from './MainMenu.vue';
import MenuTiles from './MenuTiles.vue';
import JoinScreen from '../lobby/JoinScreen.vue';
import DeckPicker from '../decks/DeckPicker.vue';
import LobbyScreen from '../lobby/LobbyScreen.vue';
import ProfileScreen from '../app/ProfileScreen.vue';
import AccessibilityScreen from '../app/AccessibilityScreen.vue';
import LlmContentScreen from '../app/LlmContentScreen.vue';
import GameRulesScreen from '../app/GameRulesScreen.vue';
import PromptsScreen from '../app/PromptsScreen.vue';
import SoundScreen from '../app/SoundScreen.vue';
import SealedSetup from '../drafts/SealedSetup.vue';
import LimitedScreen from '../drafts/LimitedScreen.vue';
import DraftScreen from '../drafts/DraftScreen.vue';
import LimitedBuilder from '../drafts/LimitedBuilder.vue';
import ControllersScreen from '../pads/ControllersScreen.vue';
import PuzzleList from '../puzzles/PuzzleList.vue';
import CardImagesScreen from '../cards/CardImagesScreen.vue';
import ForgeEngineScreen from '../app/ForgeEngineScreen.vue';
import GauntletScreen from '../gauntlet/GauntletScreen.vue';
import TournamentScreen from '../tournament/TournamentScreen.vue';
import ConquestStart from '../conquest/ConquestStart.vue';
import ConquestScreen from '../conquest/ConquestScreen.vue';
import SavedGames from '../saved/SavedGames.vue';
import GameReview from '../saved/GameReview.vue';
import DeckManager from '../decks/DeckManager.vue';
import DeckEditor from '../decks/DeckEditor.vue';
import QuestStart from '../quest/QuestStart.vue';
import QuestScreen from '../quest/QuestScreen.vue';
import QuestDeckEditor from '../quest/QuestDeckEditor.vue';

const screen = computed(() => screenFor(store.welcome, store.screen));
// A server with a password asks for it here.
const password = ref('');
const wantsPassword = computed(() => store.refused?.code === 'notAllowed');
// A lobby's screens need the lobby: a page that lost it goes back to the menu.
const lost = computed(() => !store.lobby && ['lobby', 'tournament'].includes(screen.value));
</script>

<template>
  <AdventureScreen v-if="screen === 'adventure' && showsScreen(store.welcome)" />
  <div v-else-if="screen === 'adventure'" class="mempty" style="margin: 40px">
    <div><strong>Adventure</strong><p>Waiting for a fight. Walk into an enemy in the Adventure window and the duel opens here.</p></div>
  </div>
  <div v-else-if="store.refused" class="mempty" style="margin: 40px">
    <div><strong>{{ wantsPassword ? 'This server has a password' : "The server didn't let you in" }}</strong><p>{{ store.refused.message }}</p>
      <form v-if="store.joined" @submit.prevent="goHome"><button class="primary">Back to my own server</button></form>
      <form v-else @submit.prevent="connectHome(password ? { password } : {})">
        <input v-if="wantsPassword" v-model="password" type="password" autocomplete="current-password" aria-label="The server's password">
        <button class="primary">{{ wantsPassword ? 'Enter' : 'Try again' }}</button>
      </form></div>
  </div>
  <MainMenu v-else-if="screen === 'menu' || lost" />
  <MenuTiles v-else-if="screen === 'tiles'" />
  <ForgeLoading v-else-if="screen === 'forgeLoading'" />
  <JoinScreen v-else-if="screen === 'join'" />
  <DeckPicker v-else-if="screen === 'picker'" />
  <LobbyScreen v-else-if="screen === 'lobby'" />
  <ProfileScreen v-else-if="screen === 'profile'" />
  <AccessibilityScreen v-else-if="screen === 'accessibility'" />
  <LlmContentScreen v-else-if="screen === 'llmContent'" />
  <GameRulesScreen v-else-if="screen === 'gameRules'" />
  <PromptsScreen v-else-if="screen === 'prompts'" />
  <SoundScreen v-else-if="screen === 'sound'" />
  <ControllersScreen v-else-if="screen === 'controllers'" />
  <SealedSetup v-else-if="screen === 'sealed'" />
  <LimitedScreen v-else-if="screen === 'limited'" />
  <DraftScreen v-else-if="screen === 'draft'" />
  <LimitedBuilder v-else-if="screen === 'limitedBuild'" />
  <PuzzleList v-else-if="screen === 'puzzles'" />
  <CardImagesScreen v-else-if="screen === 'cardImages'" />
  <ForgeEngineScreen v-else-if="screen === 'forgeEngine'" />
  <GauntletScreen v-else-if="screen === 'gauntlet'" />
  <TournamentScreen v-else-if="screen === 'tournament'" />
  <ConquestStart v-else-if="screen === 'conquestStart'" />
  <ConquestScreen v-else-if="screen === 'conquest'" />
  <LimitedBuilder v-else-if="screen === 'conquestDeck'" conquest />
  <SavedGames v-else-if="screen === 'games'" />
  <GameReview v-else-if="screen === 'review'" />
  <DeckManager v-else-if="screen === 'decks'" />
  <DeckEditor v-else-if="screen === 'deckEdit' && editor.deck" />
  <QuestStart v-else-if="screen === 'questStart'" />
  <QuestScreen v-else-if="screen === 'quest'" />
  <QuestDeckEditor v-else-if="screen === 'questDeck'" />
  <div v-else-if="screen === 'dealing'" class="mempty" style="margin: 40px; gap: 16px">{{ store.quest.drafting ? 'Forge is opening the tournament\'s packs…' : store.limited.making ? 'Forge is opening the packs…' : 'Forge is dealing packets…' }}<button @click="cancelSetup">Cancel</button></div>
</template>
