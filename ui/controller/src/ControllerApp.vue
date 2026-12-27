<script setup>
// Game Night on a television or a handheld, played with a controller. It has every screen the main UI has
// (MenuScreens.vue), drawn larger; the match is its own (ControllerMatch.vue). focus.js moves over all
// of them alike, and PadBar.vue says what the buttons do.
import { computed, ref } from 'vue';
import { store } from '../../shared/src/store.js';
import { skinOf } from '../../shared/src/menus/menu.js';
import { screenFor } from '../../shared/src/adventure/adventure.js';
import MenuScreens from '../../shared/src/menus/MenuScreens.vue';
import AskDialog from '../../shared/src/game/AskDialog.vue';
import SideboardDialog from '../../shared/src/game/SideboardDialog.vue';
import ConfirmDialog from '../../shared/src/app/ConfirmDialog.vue';
import ModeQuestion from '../../shared/src/modes/ModeQuestion.vue';
import QuestShown from '../../shared/src/quest/QuestShown.vue';
import PadSetup from '../../shared/src/pads/PadSetup.vue';
import ControllerMatch from './ControllerMatch.vue';
import PadBar from './PadBar.vue';

const skin = computed(() => `skin-${skinOf(store.settings.menuSkin)}`);
const screen = computed(() => screenFor(store.welcome, store.screen));
const press = ref(null);
</script>

<template>
  <div class="pad-screen">
    <ControllerMatch v-if="screen === 'match'" @press="words => { press = words; }" />
    <div v-else class="mui" :class="skin"><MenuScreens /></div>
    <AskDialog />
    <ModeQuestion />
    <ConfirmDialog />
    <SideboardDialog />
    <QuestShown />
    <PadSetup />
    <div class="toasts page"><div v-for="t in store.toasts" :key="t.id" class="toast" :class="t.kind">{{ t.title ? t.title + ': ' : '' }}{{ t.message }}</div></div>
  </div>
  <PadBar :press="screen === 'match' ? press : null" />
</template>
