<script setup>
// A player in a match: their name, life, hand and counters. Choosing it picks the player, where the prompt
// can pick one.
import { computed } from 'vue';
import { store } from '../../shared/src/store.js';
import { commanderDamage, game, targetSet, teammates } from '../../shared/src/game/game.js';
import { programLabel } from '../../shared/src/game/seats.js';
import { badge, chipState, playerCounters } from '../../shared/src/game/oneBoard.js';
import { ROLES, bangOf, roleName, roleOf } from '../../shared/src/modes/bang.js';

const props = defineProps({ player: { type: Object, required: true }, shown: Boolean });
defineEmits(['choose']);

const state = computed(() => chipState(props.player, { focusId: props.shown ? props.player.id : null, targets: targetSet.value, activePlayer: game.value?.activePlayer }));
const life = computed(() => badge(props.player));
const mate = computed(() => teammates.value.some(t => t.id === props.player.id));
const deciding = computed(() => !props.player.lost && !!(props.player.waiting || props.player.priority));
const role = computed(() => roleOf(bangOf(store.mode.notes), props.player.id));
const tags = computed(() => [
  role.value && `${ROLES[role.value].badge} ${roleName(role.value)}`, life.value.tag, props.player.archenemy && 'Archenemy',
  mate.value && 'Teammate', props.player.ai ? 'Forge AI' : programLabel(store.table, props.player),
].filter(Boolean).join(' · '));
const damage = computed(() => commanderDamage(props.player).filter(d => d.n > 0));
</script>

<template>
  <button class="cm-chip" :data-avatar="player.id" :class="{ shown: state.shown, valid: state.target, turn: state.turn, lost: state.lost, deciding }" @click="$emit('choose')">
    <span class="who"><b>{{ player.name }}</b><small v-if="tags">{{ tags }}</small></span>
    <span class="life" :title="life.title">{{ life.kind === 'life' ? '♥' : life.kind === 'horde' ? '📚' : '◈' }} {{ life.n }}</span>
    <span v-for="c in playerCounters(player)" :key="c.name" :class="{ poison: c.poison }">{{ c.poison ? '☠' : c.name }} {{ c.n }}</span>
    <span v-for="d in damage" :key="d.card.id" class="cmd" :class="{ high: d.n >= 15 }">♛ {{ d.n }}</span>
    <span class="cards">✋ {{ player.counts.Hand }}</span>
  </button>
</template>
