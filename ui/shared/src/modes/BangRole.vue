<script setup>
import { computed, ref, watch } from 'vue';
import { store } from '../store.js';
import { bangOf, ROLES, roleName } from './bang.js';

// BANG! Magic: this seat's own role and objective (bang.js), shown big once as the game starts, then
// as a small tag that opens it again. Nobody else sees it.
const props = defineProps({ compact: Boolean });
const bang = computed(() => bangOf(store.mode.notes));
const role = computed(() => bang.value?.role ?? null);
const open = ref(false);
// Shown once a game, as the roles are dealt.
let shownFor = null;
watch(() => [role.value, store.game], ([r, g]) => { if (r && shownFor !== g) { shownFor = g; open.value = true; } }, { immediate: true });
</script>

<template>
  <template v-if="role">
    <button class="bangtag" :class="[role, { compact: props.compact }]" :title="`Your role: ${roleName(role)}. ${bang.objective}`" @click="open = true">
      {{ ROLES[role]?.badge }} {{ props.compact ? roleName(role) : `You are the ${roleName(role)}` }}
    </button>
    <div v-if="open" class="veil" @click.self="open = false">
      <div class="modal bangcard" :class="role" role="dialog" aria-label="Your role">
        <div class="bangbadge">{{ ROLES[role]?.badge }}</div>
        <h2>You are the {{ roleName(role) }}</h2>
        <p>{{ bang.objective }}</p>
        <p class="msub">{{ role === 'sheriff' ? 'Everyone knows you are the Sheriff.' : 'Only you know this. Claim whatever you like at the table.' }}</p>
        <div class="foot"><button class="primary" @click="open = false">Play</button></div>
      </div>
    </div>
  </template>
</template>

<style>
.bangtag { position: absolute; left: 10px; top: 40%; z-index: 7; font-weight: 700; border-radius: 14px; padding: 4px 12px; background: rgba(12,17,27,.9); border: 1px solid #b08a3a; }
.bangtag.compact { position: static; font-size: 12px; padding: 2px 8px; }
.bangtag.sheriff, .bangcard.sheriff .bangbadge { color: #ffd27a; }
.bangtag.deputy, .bangcard.deputy .bangbadge { color: #8fd0ff; }
.bangtag.outlaw, .bangcard.outlaw .bangbadge { color: #ff8a6a; }
.bangtag.renegade, .bangcard.renegade .bangbadge { color: #c79bff; }
.bangcard { text-align: center; max-width: 420px; }
.bangcard .bangbadge { font-size: 56px; line-height: 1; }
.rolebadge { position: absolute; left: 50%; bottom: -6px; transform: translateX(-50%); z-index: 3; white-space: nowrap; font-size: 11px; font-weight: 700; padding: 1px 7px; border-radius: 9px; background: rgba(12,17,27,.92); border: 1px solid #b08a3a; pointer-events: none; }
.rolebadge.sheriff { color: #ffd27a; } .rolebadge.deputy { color: #8fd0ff; } .rolebadge.outlaw { color: #ff8a6a; } .rolebadge.renegade { color: #c79bff; }
.bangend { margin: 8px auto; display: flex; flex-wrap: wrap; justify-content: center; gap: 6px 14px; font-size: 14px; }
</style>
