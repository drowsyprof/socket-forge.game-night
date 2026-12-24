<script setup>
import { computed, ref } from 'vue';
import { store } from '../store.js';
import { attempt } from '../connection.js';
import { joinLobby } from './lobbies.js';
import { goHome, goTo, readCode } from './peer.js';

// Join a game: the open lobbies of this server, a lobby's code for one that isn't open, and a join
// code for someone else's server.
const code = ref('');
attempt('listLobbies');
const STATE = { setup: '', playing: 'Playing', between: 'Between games' };
const modeName = l => store.welcome?.modes?.find(m => m.id === l.mode)?.name ?? l.mode ?? '';
const lobbies = computed(() => store.lobbies ?? []);
function join() {
  const { server, lobby } = readCode(code.value);
  if (server) goTo({ server, lobby }); else if (lobby) joinLobby({ code: lobby });
}
</script>

<template>
  <header class="mhead">
    <button class="mback" @click="store.screen = 'menu'">Back</button>
    <h1>Join a game</h1>
    <span class="msub">On {{ store.joined ? "someone else's server" : 'this server' }}.</span>
    <button v-if="store.joined" @click="goHome">Back to my own server</button>
  </header>
  <div class="mbody join">
    <form class="join-code" @submit.prevent="join">
      <label for="join-code">Code</label>
      <input id="join-code" v-model="code" class="join-input" autocomplete="off" placeholder="The code you were given" autofocus>
      <button class="primary" :disabled="!code.trim() || !store.connected">Join</button>
    </form>
    <span class="msub">A lobby's code, or the longer one of someone who plays on a server of their own.</span>
    <h2 class="lim-h">Open lobbies</h2>
    <div v-if="!lobbies.length" class="mempty">No open lobbies right now.</div>
    <div v-for="l in lobbies" :key="l.id" class="join-lobby">
      <b>{{ l.name }}</b>
      <span class="msub">{{ modeName(l) }} · {{ l.players + l.ais }} of {{ l.seats }} {{ STATE[l.state] }}</span>
      <button @click="joinLobby({ lobby: l.id })">Join</button>
    </div>
  </div>
</template>

<style scoped>
.join { flex-direction: column; gap: 12px; max-width: 640px; }
.join-code { display: flex; gap: 8px; align-items: center; }
.join-code input { flex: 1; min-width: 0; }
.join-lobby { display: flex; gap: 12px; align-items: center; padding: 10px 12px; border: 1px solid var(--m-line); border-radius: 10px; }
.join-lobby .msub { flex: 1; }
</style>
