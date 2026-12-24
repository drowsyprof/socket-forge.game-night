<script setup>
import { computed } from 'vue';
import { store } from '../store.js';
import { attempt } from '../connection.js';
import { deckById } from '../decks/decks.js';
import { openOptionGallery } from '../decks/gallery.js';
import { changeOption, leads } from './lobbies.js';
import { optionGroups } from './games.js';

// The choices an extension's mode gives the leader. Everyone else sees what was chosen.
const props = defineProps({ added: { type: Object, required: true } });
const groups = computed(() => optionGroups(props.added, store.lobby.setup.options));
const mayChange = computed(() => leads() && store.lobby.state === 'setup');
if (props.added.options?.some(o => o.kind === 'set') && !store.boosterSets) attempt('boosterSets');
const deckName = id => deckById(id)?.name ?? (typeof id === 'string' ? id.replace(/^[^:]*:/, '') : id?.name ?? 'A deck');
const bannedCards = id => store.welcome.banLists?.find(b => b.id === id)?.cards.join('\n');
function whole(option, event) {
  const n = Math.round(Number(event.target.value));
  const value = Math.min(option.max ?? n, Math.max(option.min ?? n, Number.isFinite(n) ? n : option.default));
  event.target.value = value;
  changeOption(option.id, value);
}
</script>

<template>
  <section class="mpanel mode-options" :aria-label="`${added.name}: options`">
    <p v-if="added.description" class="msub">{{ added.description }}</p>
    <fieldset v-for="g in groups" :key="g.name ?? ''" :disabled="!mayChange">
      <legend v-if="g.name">{{ g.name }}</legend>
      <label v-for="o in g.options" :key="o.id">
        <span>{{ o.label }}</span>
        <input v-if="o.kind === 'yesNo'" type="checkbox" :checked="o.value" @change="e => changeOption(o.id, e.target.checked)">
        <input v-else-if="o.kind === 'number'" type="number" :min="o.min" :max="o.max" :value="o.value" @change="e => whole(o, e)">
        <select v-else-if="o.kind === 'choice'" :value="o.value" @change="e => changeOption(o.id, e.target.value)">
          <option v-for="c in o.choices" :key="c.id" :value="c.id">{{ c.label }}</option>
        </select>
        <select v-else-if="o.kind === 'set'" :value="o.value" @change="e => changeOption(o.id, e.target.value)">
          <option v-for="s in store.boosterSets ?? [{ code: o.value, name: o.value }]" :key="s.code" :value="s.code">{{ s.name }} ({{ s.code }})</option>
        </select>
        <select v-else-if="o.kind === 'banList'" :value="o.value" :title="bannedCards(o.value)" @change="e => changeOption(o.id, e.target.value)">
          <option value="">None</option>
          <option v-for="b in store.welcome.banLists" :key="b.id" :value="b.id">{{ b.name }}</option>
        </select>
        <button v-else-if="o.kind === 'deck'" type="button" @click="openOptionGallery(o)">{{ deckName(o.value) }}</button>
        <textarea v-else rows="4" maxlength="10000" :value="o.value" @change="e => changeOption(o.id, e.target.value)"></textarea>
      </label>
    </fieldset>
  </section>
</template>

<style scoped>
.mode-options { flex: 1 1 320px; max-width: 460px; max-height: 100%; overflow-y: auto; display: flex; flex-direction: column; gap: 12px; padding: 16px; text-align: left; }
.mode-options fieldset { border: 0; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
.mode-options legend { padding: 0 0 6px; font-weight: 700; }
.mode-options label { display: grid; grid-template-columns: 1fr minmax(120px, 1.1fr); gap: 10px; align-items: center; }
.mode-options textarea { grid-column: 1 / -1; width: 100%; resize: vertical; }
.mode-options input[type=checkbox] { justify-self: start; }
</style>
