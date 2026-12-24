<script setup>
import { computed } from 'vue';
import { store } from '../store.js';
import { request } from '../connection.js';
import { changeSetup, leads } from './lobbies.js';
import { FORGE_RULES, RULE_WORDS, seconds } from '../app/forgePrefs.js';

// The rules of the lobby's games, for everyone in it and Forge's AI. They start as the server has
// them (Options → Game Rules), and the leader can change them here.
const emit = defineEmits(['close']);
const rules = computed(() => ({ ...FORGE_RULES, ...store.lobby.setup.rules }));
const mayChange = computed(() => leads() && store.lobby.state === 'setup');
const set = (k, v) => changeSetup({ rules: { ...rules.value, [k]: v } });
async function reset() { changeSetup({ rules: (await request('lobbyRules')).rules }); }
// People's time limits aren't among the server's rules: each lobby sets its own.
const TIMERS = { decision: { label: 'Time for one decision', choices: [15, 30, 60, 120, 300] }, turn: { label: "Time for a player's decisions in a turn", choices: [60, 120, 180, 300, 600] } };
function setTimer(k, value) {
  const { [k]: _, ...others } = store.lobby.setup.timers ?? {};
  changeSetup({ timers: value ? { ...others, [k]: value } : others });
}
const TIMEOUTS = [5, 10, 60, 120, 240, 300, 600];
</script>

<template>
  <div class="mpanel lobby-rules access rules" role="dialog" aria-label="This game's rules">
    <strong>This game's rules</strong>
    <span class="msub">For everyone in the lobby, and Forge's AI.</span>
    <fieldset :disabled="!mayChange">
      <label v-for="[k, name] in [['mulligan', 'Mulligan'], ['undo', 'Undo'], ['aiSideboarding', 'AI between games']]" :key="k" class="rrow">{{ name }}
        <select :value="rules[k]" @change="e => set(k, e.target.value)"><option v-for="(words, v) in RULE_WORDS[k]" :key="v" :value="v">{{ words }}</option></select></label>
      <label class="atoggle sub" title="Forge deals each player two opening hands and keeps the one with nearer the deck's average number of lands."><input type="checkbox" :checked="rules.filteredHands" @change="e => set('filteredHands', e.target.checked)">
        Filtered opening hands</label>
      <label class="rrow">AI thinking time
        <select :value="rules.aiTimeout" @change="e => set('aiTimeout', Number(e.target.value))">
          <option v-for="n in TIMEOUTS" :key="n" :value="n">Up to {{ seconds(n) }}{{ n === FORGE_RULES.aiTimeout ? " (Forge's default)" : '' }}</option></select></label>
      <label class="atoggle sub" title="An AI whose profile cheats rigs its shuffles for a good mix of lands and spells."><input type="checkbox" :checked="rules.aiCheats" @change="e => set('aiCheats', e.target.checked)">
        Let the AI cheat</label>
      <label v-for="(t, k) in TIMERS" :key="k" class="rrow" title="When the time is up, the smallest move is made for them.">{{ t.label }}
        <select :value="store.lobby.setup.timers?.[k] ?? 0" @change="e => setTimer(k, Number(e.target.value))">
          <option :value="0">No limit</option><option v-for="n in t.choices" :key="n" :value="n">{{ seconds(n) }}</option></select></label>
    </fieldset>
    <div class="lobby-rules-foot">
      <button v-if="mayChange" @click="reset">Back to the server's rules</button>
      <button class="primary" @click="emit('close')">Done</button>
    </div>
  </div>
</template>

<style>
.lobby-rules { display: flex; flex-direction: column; gap: 10px; width: min(640px, 92vw); max-height: 86vh; overflow-y: auto; }
.lobby-rules fieldset { border: 0; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
.lobby-rules-foot { display: flex; gap: 8px; justify-content: flex-end; margin-top: 8px; }
</style>
