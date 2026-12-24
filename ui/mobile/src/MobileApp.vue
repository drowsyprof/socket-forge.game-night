<script setup>
// Game Night on a phone held upright. It has every screen the main UI has (MenuScreens.vue), which
// mobile.css fits to the phone; the match is its own (MobileMatch.vue).
import { computed, ref, watch, nextTick } from 'vue';
import { store } from '../../shared/src/store.js';
import { skinOf } from '../../shared/src/menus/menu.js';
import { screenFor } from '../../shared/src/adventure/adventure.js';
import { switchUi } from '../../shared/src/app/uiMode.js';
import MenuScreens from '../../shared/src/menus/MenuScreens.vue';
import AskDialog from '../../shared/src/game/AskDialog.vue';
import SideboardDialog from '../../shared/src/game/SideboardDialog.vue';
import ConfirmDialog from '../../shared/src/app/ConfirmDialog.vue';
import ModeQuestion from '../../shared/src/modes/ModeQuestion.vue';
import QuestShown from '../../shared/src/quest/QuestShown.vue';
import MobileMatch from './MobileMatch.vue';
import MobileXSheet from './MobileXSheet.vue';

const skin = computed(() => `skin-${skinOf(store.settings.menuSkin)}`);
const screen = computed(() => screenFor(store.welcome, store.screen));
// The page scrolls as a whole (mobile/menus.css), so each screen opens at its top.
const shell = ref(null);
watch(() => [screen.value, store.menu], () => nextTick(() => shell.value?.scrollTo(0, 0)));
// The main menu has the switch to the main UI. The other screens have headers of their own.
const showsSwitch = computed(() => !store.welcome || screen.value === 'menu');
</script>

<template>
  <MobileMatch v-if="screen === 'match'" />
  <div v-else ref="shell" class="mui mob-shell" :class="skin">
    <header v-if="showsSwitch" class="mob-top">
      <b>Game Night</b>
      <button class="mob-switch" @click="switchUi('main')">Desktop view</button>
    </header>
    <MenuScreens />
  </div>
  <AskDialog hide-x />
  <ModeQuestion />
  <ConfirmDialog />
  <MobileXSheet />
  <SideboardDialog />
  <QuestShown />
  <div v-if="screen !== 'match'" class="toasts page"><div v-for="t in store.toasts" :key="t.id" class="toast" :class="t.kind">{{ t.title ? t.title + ': ' : '' }}{{ t.message }}</div></div>
</template>
