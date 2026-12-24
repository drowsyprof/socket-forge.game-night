<script setup>
import { computed, ref } from 'vue';
import { store } from '../store.js';
import { attempt } from '../connection.js';
import { leads } from './lobbies.js';
import { invitation, newJoinCode, startHosting, stopHosting } from './peer.js';
import AddLlm from '../llm/AddLlm.vue';

// Inviting people to the lobby. On the same server, the lobby's code is enough, or its place in the
// list when it is open. Someone with a server of their own reaches this one through a join code,
// when the admin turns peer to peer on.
const emit = defineEmits(['close']);
const lobby = computed(() => store.lobby);
const link = computed(() => `${location.origin}/?lobby=${lobby.value.code}`);
const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
// Only the admin's own page can carry guests.
const mayHost = computed(() => store.welcome?.admin && !store.joined);
const STATES = {
  starting: 'Getting ready…',
  open: 'Ready. Keep this window open while people play: it carries their connections.',
  failed: "It isn't working yet, and tries again by itself.",
  elsewhere: 'Another of your windows carries the connections.',
};
const online = computed(() => store.hosting && invitation(store.hosting.code, lobby.value.code));
const copied = ref(null);
async function copy(what, text) {
  try {
    await navigator.clipboard.writeText(text);
    copied.value = what;
    setTimeout(() => { copied.value = null; }, 1500);
  } catch { /* the field can still be selected and copied by hand */ }
}
</script>

<template>
  <div class="modal settings invite-panel" role="dialog" aria-label="Invite others"><h2>Invite others</h2>
    <label>Lobby code
      <span class="invite-copy"><input :value="lobby.code" readonly aria-label="Lobby code" @focus="e => e.target.select()">
        <button @click="copy('code', lobby.code)">{{ copied === 'code' ? 'Copied' : 'Copy' }}</button></span></label>
    <label v-if="!local">Link
      <span class="invite-copy"><input :value="link" readonly aria-label="Link to the lobby" @focus="e => e.target.select()">
        <button @click="copy('link', link)">{{ copied === 'link' ? 'Copied' : 'Copy' }}</button></span></label>
    <div class="sub">Someone on this server types the code in Join a game.</div>
    <label>Open to everyone on this server
      <input type="checkbox" :checked="lobby.open" :disabled="!leads()" @change="e => attempt('changeLobby', { open: e.target.checked })"></label>
    <div class="sub">An open lobby is in everyone's list, and needs no code.</div>
    <template v-if="mayHost">
      <label>Let people join over the internet
        <input type="checkbox" :checked="!!store.hosting" @change="e => (e.target.checked ? startHosting() : stopHosting())"></label>
      <template v-if="store.hosting">
        <label>Invitation
          <span class="invite-copy"><input :value="online" readonly aria-label="Invitation" @focus="e => e.target.select()">
            <button @click="copy('online', online)">{{ copied === 'online' ? 'Copied' : 'Copy' }}</button></span></label>
        <div class="sub">Someone with Game Night on their own computer types it in Join a game. {{ STATES[store.hosting.state] }}
          <b v-if="store.hosting.problem">{{ store.hosting.problem }}</b></div>
        <div class="sub">{{ store.hosting.guests }} connected.
          <button @click="newJoinCode" title="The old code stops working. Whoever is here stays.">New code</button></div>
      </template>
    </template>
    <AddLlm v-if="!store.joined" />
    <div class="foot"><button class="primary" @click="emit('close')">Done</button></div>
  </div>
</template>

<style scoped>
.invite-copy { display: flex; gap: 6px; }
.invite-copy input { min-width: 0; font-family: ui-monospace, monospace; letter-spacing: .04em; }
</style>
