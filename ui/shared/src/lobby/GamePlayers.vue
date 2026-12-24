<script setup>
import InvitePanel from './InvitePanel.vue';
import { computed, ref } from 'vue';
import { store } from '../store.js';
import { attempt } from '../connection.js';
import { canTakeOver, changeSeat } from './lobbies.js';

// The players of the game that is being played, for the lobby's leader: Forge's AI can go on for
// someone who had to leave, or anyone in the lobby without a seat, a person or an LLM. A player can
// also be sent away.
defineEmits(['close']);
const inviting = ref(false);
const seats = computed(() => store.lobby?.seats.filter(s => s.gameSeat !== undefined && s.for !== 'closed') ?? []);
const playerOf = s => store.lobby.players.find(p => p.id === s.player) ?? null;
const others = computed(() => canTakeOver());
function hand(seat, event) {
  const player = event.target.value;
  event.target.value = '';
  if (player === 'ai') changeSeat(seat, { for: 'ai' });
  else if (player) changeSeat(seat, { player });
}
const removing = ref(null);
const remove = id => { attempt('removePlayer', { player: id }); removing.value = null; };
</script>

<template>
  <InvitePanel v-if="inviting" @close="inviting = false" />
  <div v-else class="modal gp">
    <h2>Players</h2>
    <div class="sub">Someone else can play on in a seat: Forge's AI, or anyone in the lobby who has no seat. Invite them first, or add an LLM. Forge's AI keeps a seat to the end of the game.</div>
    <div v-for="s in seats" :key="s.seat" class="gp-seat">
      <b>{{ playerOf(s)?.name ?? s.name ?? "Forge's AI" }}</b>
      <span class="sub">{{ s.for === 'ai' ? 'Forge AI' : playerOf(s)?.here ? 'Playing' : 'Away' }}</span>
      <template v-if="s.for !== 'ai' && playerOf(s)">
        <select value="" :aria-label="`Who plays on for ${playerOf(s).name}`" @change="e => hand(s.seat, e)">
          <option value="">Hand the seat to…</option>
          <option v-for="p in others" :key="p.id" :value="p.id">{{ p.name }}{{ p.llm ? ' (LLM)' : '' }}</option>
          <option value="ai">Forge's AI</option>
        </select>
        <button v-if="playerOf(s).id !== store.player && removing !== s.player" @click="removing = s.player">Remove…</button>
        <button v-else-if="playerOf(s).id !== store.player" class="danger" @click="remove(s.player)">Remove from the lobby</button>
      </template>
    </div>
    <div class="foot"><button @click="inviting = true">Invite…</button><button @click="$emit('close')">Close</button></div>
  </div>
</template>

<style scoped>
.gp-seat { display: flex; align-items: center; gap: 10px; padding: 8px 0; border-bottom: 1px solid rgba(255, 255, 255, .1); }
.gp-seat b { flex: 1; }
.gp-seat .sub { margin: 0; }
</style>
