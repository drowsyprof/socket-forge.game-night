<script setup>
import { computed, nextTick, ref, watch } from 'vue';
import { filterChoices, groupsOf, byYear, iconUrl, enterChoice } from './draftChoices.js';
import SetArt from '../cards/SetArt.vue';

// Chooses a draft's set, block, cube or chaos theme (draftChoices.js choiceItems): the choice as a
// tile, and on Change a search, the recent ones, groups by kind of set and the sets by year, newest
// first, each with its set symbol.
const props = defineProps({
  items: { type: Array, required: true },
  recent: { type: Array, default: () => [] },
  chosen: { type: String, default: '' },
  what: { type: String, default: 'set' },   // what the items are, for the labels: set, cube, theme
  loading: { type: Boolean, default: false },
});
const emit = defineEmits(['choose']);
const current = computed(() => props.items.find(i => i.id === props.chosen) ?? null);
const open = ref(!props.chosen);
const query = ref('');
const groups = computed(() => groupsOf(props.items));
const group = ref('');
watch(groups, g => { if (g.length && !g.some(x => x.id === group.value)) group.value = g[0].id; }, { immediate: true });
const shown = computed(() => filterChoices(props.items, { query: query.value, group: group.value }));
const runs = computed(() => groups.value.length ? byYear(shown.value) : [{ year: '', items: shown.value }]);
const search = ref(null);
function change() { open.value = true; query.value = ''; nextTick(() => search.value?.focus()); }
function choose(i) { emit('choose', i.id); open.value = false; }
watch(() => props.chosen, c => { if (!c) open.value = true; });
function onKey(e) {
  const hit = e.key === 'Enter' ? enterChoice(shown.value, query.value) : null;
  if (hit) choose(hit);
  if (e.key === 'Escape' && current.value) open.value = false;
}
const icon = i => i.icon ? { '--icon': `url(${iconUrl(i.icon)})` } : null;
</script>

<template>
  <div class="dp">
    <div v-if="current && !open" class="dp-chosen">
      <span v-if="current.pack" class="dp-pack big"><SetArt :pack="current.pack" :icon="current.icon" :name="current.name" /></span>
      <span v-else class="dp-icon big" :class="{ none: !current.icon }" :style="icon(current)" aria-hidden="true">{{ current.icon ? '' : current.name.slice(0, 1) }}</span>
      <span class="dp-what"><b>{{ current.name }}</b><span class="msub">{{ [current.year, current.sub].filter(Boolean).join(' · ') }}</span></span>
      <button @click="change">Change…</button>
    </div>
    <div v-else class="dp-panel">
      <div class="dp-top">
        <input ref="search" v-model="query" type="search" :placeholder="`Search for a ${what} by name${groups.length ? ' or code' : ''}`" :aria-label="`Search for a ${what}`" @keydown="onKey">
        <button v-if="current" @click="open = false">Keep {{ current.name }}</button>
      </div>
      <p v-if="loading" class="msub">Asking the server what Forge offers…</p>
      <p v-else-if="!items.length" class="msub">Forge has no {{ what }}s to draft here.</p>
      <template v-else>
        <div v-if="recent.length && !query" class="dp-recent">
          <span class="msub">Recent</span>
          <button v-for="i in recent" :key="i.id" class="dp-chip" :class="{ on: i.id === chosen }" @click="choose(i)">
            <span v-if="i.icon" class="dp-icon" :style="icon(i)" aria-hidden="true"></span>{{ i.name }}
          </button>
        </div>
        <div v-if="groups.length && !query" class="dp-groups" role="tablist" :aria-label="`Kinds of ${what}`">
          <button v-for="g in groups" :key="g.id" role="tab" class="dp-chip" :class="{ on: group === g.id }" :aria-selected="group === g.id" @click="group = g.id">{{ g.name }} <span class="msub">{{ g.count }}</span></button>
        </div>
        <div class="dp-list">
          <p v-if="!shown.length" class="msub">No {{ what }} matches “{{ query }}”.</p>
          <template v-for="r in runs" :key="r.year">
            <h3 v-if="r.year" class="dp-year">{{ r.year }}</h3>
            <div class="dp-grid" :class="{ wide: !groups.length }">
              <button v-for="i in r.items" :key="i.id" class="dp-item" :class="{ on: i.id === chosen }" :title="i.name" @click="choose(i)">
                <span v-if="i.pack" class="dp-pack"><SetArt :pack="i.pack" :icon="i.icon" :name="i.name" /></span>
                <span v-else class="dp-icon" :class="{ none: !i.icon }" :style="icon(i)" aria-hidden="true">{{ i.icon ? '' : i.name.slice(0, 1) }}</span>
                <span class="dp-what"><b>{{ i.name }}</b><span v-if="i.sub" class="msub">{{ i.sub }}</span></span>
              </button>
            </div>
          </template>
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.dp { display: flex; flex-direction: column; gap: 8px; }
.dp-chosen { display: flex; align-items: center; gap: 14px; padding: 10px 14px; border: 1px solid var(--m-line); border-radius: 8px; background: var(--m-panel); }
.dp-chosen .dp-what { flex: 1; }
.dp-panel { display: flex; flex-direction: column; gap: 10px; padding: 12px; border: 1px solid var(--m-line); border-radius: 8px; background: var(--m-panel); }
.dp-top { display: flex; gap: 10px; align-items: center; }
.dp-top input { flex: 1; min-width: 0; }
.dp-recent, .dp-groups { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.dp-chip { display: inline-flex; align-items: center; gap: 6px; height: auto; padding: 4px 10px; border-radius: 999px; }
.dp-chip.on { border-color: var(--m-accent); box-shadow: inset 0 0 0 1px var(--m-accent); }
.dp-list { max-height: 340px; overflow-y: auto; display: flex; flex-direction: column; gap: 6px; padding-right: 4px; }
.dp-year { margin: 6px 0 0; font-size: 12px; color: var(--m-faint); letter-spacing: .06em; }
.dp-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 6px; }
/* Cubes and themes have long names and no symbols: wider tiles, names wrapped. */
.dp-grid.wide { grid-template-columns: repeat(auto-fill, minmax(340px, 1fr)); }
.dp-grid.wide .dp-what b { white-space: normal; }
.dp-item { display: flex; align-items: center; gap: 10px; height: auto; padding: 6px 10px; text-align: left; }
.dp-item.on { border-color: var(--m-accent); box-shadow: inset 0 0 0 1px var(--m-accent); }
.dp-what { display: flex; flex-direction: column; min-width: 0; }
.dp-what b, .dp-what .msub { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
/* A set symbol (Scryfall's SVG) drawn in the text colour, so it suits either theme. */
.dp-icon { flex: 0 0 auto; width: 22px; height: 22px; background: currentColor; -webkit-mask: var(--icon) center / contain no-repeat; mask: var(--icon) center / contain no-repeat; }
.dp-icon.big { width: 38px; height: 38px; }
.dp-pack { flex: 0 0 auto; width: 30px; height: 52px; }
.dp-pack.big { width: 46px; height: 80px; }
.dp-icon.none { background: none; -webkit-mask: none; mask: none; display: grid; place-items: center; border: 1px solid var(--m-line); border-radius: 50%; font-family: var(--m-display); color: var(--m-dim); }
</style>
