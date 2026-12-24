<script setup>
import { computed } from 'vue';
import { store } from '../store.js';
import { saveSettings } from '../app/actions.js';
import { goHome } from '../lobby/peer.js';
import { forgeReady, openMenu } from './navigation.js';
import { mainMenu, SKINS, skinOf } from './menu.js';
import FanMenu from './FanMenu.vue';
import MinimalMenu from './MinimalMenu.vue';

const skin = computed(() => skinOf(store.settings.menuSkin));
// The descriptions leave LLMs out while Experimental LLM Content is off (llmContent.js).
const entries = computed(() => mainMenu());
function setSkin(id) { store.settings.menuSkin = id; saveSettings(); }
// A game is running if the server has sent a board and no result for it.
const inGame = computed(() => !!store.state && !store.gameOver && !store.state.board?.gameOver);
</script>

<template>
  <header class="mhead">
    <span class="mwordmark">{{ skin === 'minimal' ? 'Forge Game Night' : 'FORGE GAME NIGHT' }}</span>
    <span class="mstatus"><span class="mdot" :class="{ on: forgeReady() }"></span>{{ forgeReady() ? `Connected to Forge ${store.welcome?.forge ?? ''}` : store.connected ? 'Forge is loading…' : store.joined ? 'Connecting to the other server…' : 'Waiting for the server…' }}</span>
    <button v-if="store.joined" @click="goHome">Back to my own server</button>
    <button v-if="inGame" class="primary mreturn" @click="store.screen = 'match'">Return to game</button>
    <button v-else-if="store.lobby" class="primary mreturn" @click="store.screen = 'lobby'">Return to the lobby</button>
    <div class="mright">
      <span class="msub">Skin</span>
      <div class="mseg" role="group" aria-label="Menu skin">
        <button v-for="s in SKINS" :key="s.id" :class="{ on: s.id === skin }" :aria-pressed="s.id === skin" @click="setSkin(s.id)">{{ s.name }}</button>
      </div>
    </div>
  </header>
  <FanMenu v-if="skin === 'fan'" :entries="entries" @open="e => openMenu(e.go)" />
  <MinimalMenu v-else :entries="entries" @open="e => openMenu(e.go)" />
</template>
