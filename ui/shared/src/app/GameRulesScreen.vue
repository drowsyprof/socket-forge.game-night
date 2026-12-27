<script setup>
import { computed, onMounted } from 'vue';
import { store } from '../store.js';
import { attempt } from '../connection.js';
import { RULE_WORDS, defaultRules, seconds } from './forgePrefs.js';

// Options → Game Rules: Forge's own settings, which the server keeps in Forge's preferences file. The
// rules are the defaults: every game with no lobby plays by them, and a lobby starts from them. They
// are the admin's to change.
const admin = computed(() => !!store.welcome?.admin);
const prefs = computed(() => store.forgePrefs);
const rules = computed(() => defaultRules(prefs.value));
const choices = computed(() => prefs.value?.ruleChoices ?? { mulligan: Object.keys(RULE_WORDS.mulligan), undo: Object.keys(RULE_WORDS.undo), aiSideboarding: Object.keys(RULE_WORDS.aiSideboarding), aiTimeout: [5, 10, 60, 120, 240, 300, 600] });

onMounted(() => { if (admin.value) attempt('forgePrefs'); });

/** Sends a change; the server answers with every setting (`forgePrefs`), which the screen then shows. */
function change(m) {
  if (store.forgePrefs) {
    // Show it at once; the server's answer replaces it.
    const p = store.forgePrefs;
    if (m.rules) p.rules = { ...p.rules, ...m.rules };
    if (m.ante) p.ante = { ...p.ante, ...m.ante };
    if (m.art) p.art = { ...p.art, ...m.art };
    if ('autoAiDecks' in m) p.autoAiDecks = m.autoAiDecks;
  }
  attempt('setForgePrefs', m);
}
const rule = (k, v) => change({ rules: { [k]: v } });
function back() { store.screen = 'tiles'; }
</script>

<template>
  <header class="mhead">
    <button class="mback" @click="back"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>Back</button>
    <h1>Game Rules</h1>
    <span class="msub">Forge's settings for the games on this computer, kept with Forge's own, so Forge's other screens use them too.</span>
  </header>
  <div v-if="!admin" class="mbody"><div class="mempty">The server's admin sets these.</div></div>
  <div v-else-if="!prefs" class="mbody"><div class="mempty">Asking the server…</div></div>
  <div v-else class="mbody access rules" style="flex-direction: column; gap: 16px; overflow-y: auto">
    <section class="mpanel">
      <strong>Rules for every game</strong>
      <span class="msub">Games with no lobby play by these: Adventure, Quest, gauntlets, Planar Conquest, puzzles, Sealed pools and Quest's tournaments. A lobby starts from them and can change them for its own game.</span>
      <label class="rrow">Mulligan
        <select :value="rules.mulligan" @change="rule('mulligan', $event.target.value)">
          <option v-for="m in choices.mulligan" :key="m" :value="m">{{ RULE_WORDS.mulligan[m] ?? m }}</option>
        </select></label>
      <label class="rrow">Undo
        <select :value="rules.undo" @change="rule('undo', $event.target.value)">
          <option v-for="m in choices.undo" :key="m" :value="m">{{ RULE_WORDS.undo[m] ?? m }}</option>
        </select></label>
      <label class="atoggle sub"><input type="checkbox" :checked="rules.filteredHands" @change="rule('filteredHands', $event.target.checked)">
        <strong>Filtered opening hands</strong></label>
      <span class="msub">Forge deals every player, the AI too, two opening hands and keeps the one whose number of lands is nearer the deck's average.</span>
    </section>
    <section class="mpanel">
      <strong>Forge's AI</strong>
      <label class="rrow">Between games
        <select :value="rules.aiSideboarding" @change="rule('aiSideboarding', $event.target.value)">
          <option v-for="m in choices.aiSideboarding" :key="m" :value="m">{{ RULE_WORDS.aiSideboarding[m] ?? m }}</option>
        </select></label>
      <label class="rrow">Thinking time
        <select :value="rules.aiTimeout" @change="rule('aiTimeout', Number($event.target.value))">
          <option v-for="n in choices.aiTimeout" :key="n" :value="n">Up to {{ seconds(n) }} a decision</option>
        </select></label>
      <span class="msub">Most decisions take the AI well under a second. In a complicated spot, more time can mean better play and a longer wait.</span>
      <label class="atoggle sub"><input type="checkbox" :checked="rules.aiCheats" @change="rule('aiCheats', $event.target.checked)">
        <strong>Let the AI cheat</strong></label>
      <span class="msub">An AI whose profile cheats rigs its shuffles for a good mix of lands and spells. Adventure never lets it.</span>
      <label class="atoggle sub"><input type="checkbox" :checked="prefs.autoAiDecks" @change="change({ autoAiDecks: $event.target.checked })">
        <strong>Random decks the AI plays well</strong></label>
      <span class="msub">A random deck for an AI seat skips decks with cards Forge marks as ones the AI plays badly, where there are enough others.</span>
    </section>
    <section class="mpanel">
      <label class="atoggle"><input type="checkbox" :checked="prefs.ante?.on" @change="change({ ante: { on: $event.target.checked } })">
        <strong>Play for ante</strong></label>
      <span class="msub">In Quest and Adventure, each player puts a random card from their deck at stake, and the winner keeps both: you can win or lose cards from your collection. Cards that only work with ante, such as Contract from Below, can then be played. A new quest asks again for itself. Off, Adventure leaves ante cards out of its rewards.</span>
      <label class="atoggle sub"><input type="checkbox" :checked="prefs.ante?.matchRarity" :disabled="!prefs.ante?.on" @change="change({ ante: { matchRarity: $event.target.checked } })">
        Both anted cards are of the same rarity</label>
      <label class="atoggle sub"><input type="checkbox" :checked="prefs.ante?.basicLands" :disabled="!prefs.ante?.on" @change="change({ ante: { basicLands: $event.target.checked } })">
        Basic lands can be anted</label>
    </section>
    <section class="mpanel">
      <strong>Card art</strong>
      <span class="msub">The printing Forge uses for a card whose printing nobody chose: a deck pasted as a plain list, a deck Forge builds, a card made by name. A deck that names a printing keeps it.</span>
      <label class="rrow">Printing
        <select :value="prefs.art?.preferred" @change="change({ art: { preferred: $event.target.value } })">
          <option v-for="c in prefs.art?.choices ?? []" :key="c.value" :value="c.value">{{ c.label }}</option>
        </select></label>
      <label class="atoggle sub"><input type="checkbox" :checked="prefs.art?.smart" @change="change({ art: { smart: $event.target.checked } })">
        <strong>Match the deck's era</strong></label>
      <span class="msub">Forge's smart card art: a printing from the same sets as the deck's other cards, where it can.</span>
    </section>
  </div>
</template>

<style>
.rules .rrow { display: flex; align-items: center; gap: 12px; font-size: 16px; }
.rules .rrow select { font-size: 16px; padding: 6px 10px; max-width: 100%; }
</style>
