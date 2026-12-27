<script setup>
import { computed } from 'vue';
import { store } from '../../shared/src/store.js';
import { skinOf } from '../../shared/src/menus/menu.js';
import { screenFor } from '../../shared/src/adventure/adventure.js';
import MenuScreens from '../../shared/src/menus/MenuScreens.vue';
import AnnotationBar from '../../shared/src/annotations/AnnotationBar.vue';
import ControllerOffer from '../../shared/src/pads/ControllerOffer.vue';
import MatchScreen from './MatchScreen.vue';
import AskDialog from '../../shared/src/game/AskDialog.vue';
import SideboardDialog from '../../shared/src/game/SideboardDialog.vue';
import ConfirmDialog from '../../shared/src/app/ConfirmDialog.vue';
import ModeQuestion from '../../shared/src/modes/ModeQuestion.vue';
import QuestShown from '../../shared/src/quest/QuestShown.vue';

// Every screen outside a game wears the menu skin; the match screen has its own look.
const skin = computed(() => `skin-${skinOf(store.settings.menuSkin)}`);
const screen = computed(() => screenFor(store.welcome, store.screen));
</script>

<template>
  <MatchScreen v-if="screen === 'match'" />
  <div v-else class="mui" :class="skin"><MenuScreens /></div>
  <!-- Forge's questions, during setup and in games. -->
  <AskDialog />
  <!-- What an extension's mode asks the player. -->
  <ModeQuestion />
  <ConfirmDialog />
  <ControllerOffer />
  <!-- Sideboarding between a match's games. -->
  <SideboardDialog />
  <!-- AI annotations (Options → Accessibility): the AI's advice on this player's decisions, under the table. -->
  <AnnotationBar v-if="screen === 'match' && store.settings.aiAnnotations && store.settings.llmContent" />
  <!-- Cards Forge shows in Quest mode: a booster's, a prize. -->
  <QuestShown />
  <!-- Messages on the screens outside a game; the match screen shows its own. -->
  <div v-if="store.screen !== 'match'" class="toasts page"><div v-for="t in store.toasts" :key="t.id" class="toast" :class="t.kind">{{ t.title ? t.title + ': ' : '' }}{{ t.message }}</div></div>
</template>
