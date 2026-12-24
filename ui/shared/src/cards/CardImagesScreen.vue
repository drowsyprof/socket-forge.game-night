<script setup>
import { ref, reactive, computed, watch, onMounted } from 'vue';
import { store } from '../store.js';
import { attempt } from '../connection.js';
import { scopeOf, running, fraction, filterSets, SET_KINDS } from './cardImages.js';

// Options → Card Images: Forge's Download Card Images (forge-gui-mobile CardImageBrowserScreen),
// run by the server (ImageDownloads). Choose every set, one of Forge's formats or some sets; the
// host counts the printings with and without a picture, and downloads the missing ones into
// Forge's own image cache. The run carries on if this screen is left, and shows again here.
const images = computed(() => store.cardImages);
const scope = images.value.scope;
const choice = reactive({ kind: scope.kind, format: scope.format ?? '', sets: [...(scope.sets ?? [])] });
const setQuery = ref('');
const setKind = ref('');
const shownSets = computed(() => filterSets(images.value.sets, { query: setQuery.value, kind: setKind.value }));
const kindsPresent = computed(() => SET_KINDS.filter(([k]) => images.value.sets.some(s => s.kind === k)));
const run = computed(() => images.value.run);
const busy = computed(() => running(run.value));
const wanted = computed(() => scopeOf(choice));

// Ask for the counts whenever the choice changes (a quarter second after the last change).
let timer = null;
watch(wanted, w => {
  clearTimeout(timer);
  if (!w) { store.cardImages = { ...store.cardImages, counts: null, scope: { kind: choice.kind } }; return; }
  store.cardImages = { ...store.cardImages, counts: null, scope: w };
  timer = setTimeout(() => attempt('cardImages', { scope: w }), 250);
}, { deep: true });
// A run that ends changes the counts: ask again.
watch(() => run.value?.state, (now, before) => {
  if (before && running({ state: before }) && !running({ state: now }) && wanted.value) attempt('cardImages', { scope: wanted.value });
});
watch(() => store.connected, c => { if (c) { attempt('cardImages', { scope: wanted.value ?? { kind: 'all' } }); attempt('forgePrefs'); } });
onMounted(() => attempt('forgePrefs'));

// The language Forge downloads pictures in (Forge's UI_CARD_DOWNLOAD_LANG, the server's forgePrefs).
const language = computed(() => store.forgePrefs?.imageLanguage);
function setLanguage(code) {
  if (store.forgePrefs?.imageLanguage) store.forgePrefs.imageLanguage = { ...store.forgePrefs.imageLanguage, value: code };
  attempt('setForgePrefs', { imageLanguage: code });
}

const toggleSet = code => { choice.sets = choice.sets.includes(code) ? choice.sets.filter(c => c !== code) : [...choice.sets, code]; };
const setName = code => images.value.sets.find(s => s.code === code)?.name ?? code;
const download = () => { if (wanted.value) attempt('downloadCardImages', { scope: wanted.value }); };
const cancel = () => attempt('cancelCardImages');
const fmt = n => (n ?? 0).toLocaleString();
const runScope = computed(() => {
  const s = run.value?.scope;
  if (!s) return '';
  if (s.kind === 'format') return s.format;
  if (s.kind === 'sets') return s.sets.length === 1 ? setName(s.sets[0]) : `${s.sets.length} sets`;
  return 'every set';
});
const STATES = { preparing: 'Looking for missing pictures', downloading: 'Downloading', done: 'Finished', cancelled: 'Stopped', failed: 'Failed' };
</script>

<template>
  <header class="mhead">
    <button class="mback" @click="store.screen = 'tiles'"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>Back</button>
    <h1>Card Images</h1>
    <span class="msub">Forge's Download Card Images. Pictures go to Forge's image cache, shared with every Forge on this computer.</span>
  </header>
  <div class="mbody ci">
    <section class="mpanel ci-panel" aria-label="Which cards">
      <div class="ci-kinds" role="radiogroup" aria-label="Which cards">
        <label class="de-check"><input v-model="choice.kind" type="radio" value="all"> Every set</label>
        <label class="de-check"><input v-model="choice.kind" type="radio" value="format"> A format</label>
        <label class="de-check"><input v-model="choice.kind" type="radio" value="sets"> Chosen sets</label>
      </div>

      <div v-if="choice.kind === 'format'" class="gal-bar" role="group" aria-label="Format">
        <button v-for="f in images.formats" :key="f" class="chip" :class="{ on: choice.format === f }" :aria-pressed="choice.format === f" @click="choice.format = f">{{ f }}</button>
        <span v-if="!images.formats.length" class="msub">Loading Forge's formats…</span>
      </div>

      <template v-if="choice.kind === 'sets'">
        <div class="gal-bar">
          <input v-model="setQuery" type="search" placeholder="Search sets by name or code" aria-label="Search sets">
          <select v-model="setKind" aria-label="Kind of set">
            <option value="">All kinds</option>
            <option v-for="[k, n] in kindsPresent" :key="k" :value="k">{{ n }}</option>
          </select>
          <span class="msub">{{ choice.sets.length }} chosen</span>
          <button v-if="choice.sets.length" class="chip" @click="choice.sets = []">Clear</button>
        </div>
        <div v-if="choice.sets.length" class="ci-chosen">
          <button v-for="c in choice.sets" :key="c" class="chip on" :title="`Remove ${setName(c)}`" @click="toggleSet(c)">{{ setName(c) }} ×</button>
        </div>
        <div class="ci-sets" role="group" aria-label="Sets">
          <label v-for="s in shownSets" :key="s.code" class="de-check ci-set">
            <input type="checkbox" :checked="choice.sets.includes(s.code)" @change="toggleSet(s.code)">
            <span class="ci-code">{{ s.code }}</span> {{ s.name }} <span v-if="s.year" class="msub">{{ s.year }}</span>
          </label>
          <div v-if="!shownSets.length" class="mempty">{{ images.sets.length ? 'No set matches.' : "Loading Forge's sets…" }}</div>
        </div>
      </template>
    </section>

    <section class="mpanel ci-panel" aria-label="Pictures">
      <div class="ci-counts">
        <template v-if="!wanted"><span class="msub">{{ choice.kind === 'format' ? 'Choose a format.' : 'Choose at least one set.' }}</span></template>
        <template v-else-if="!images.counts"><span class="msub">Counting pictures…</span></template>
        <template v-else>
          <div><b>{{ fmt(images.counts.total) }}</b><span class="msub">printings</span></div>
          <div><b>{{ fmt(images.counts.downloaded) }}</b><span class="msub">with a picture</span></div>
          <div><b>{{ fmt(images.counts.missing) }}</b><span class="msub">missing</span></div>
        </template>
      </div>

      <div v-if="run" class="ci-run" aria-live="polite">
        <div class="ci-runhead">
          <span><b>{{ STATES[run.state] ?? run.state }}</b> · {{ runScope }}</span>
          <span v-if="run.total" class="msub">{{ fmt(run.done) }} / {{ fmt(run.total) }}</span>
        </div>
        <div class="ci-meter" :class="{ indeterminate: run.state === 'preparing' }"><span :style="{ width: `${100 * fraction(run)}%` }" /></div>
        <div v-if="run.status && run.state !== 'done'" class="msub ci-status">{{ run.status }}</div>
      </div>

      <label v-if="language" class="ci-lang">Language
        <select :value="language.value" :disabled="busy" @change="setLanguage($event.target.value)">
          <option v-for="l in language.choices" :key="l.code" :value="l.code">{{ l.name }}</option>
        </select></label>
      <span v-if="language && language.value !== 'en'" class="msub">Where Scryfall has a printing in this language, Forge downloads that picture; otherwise the English one. Pictures already here stay as they are.</span>
      <div class="ci-actions">
        <button v-if="busy" @click="cancel">Stop</button>
        <button v-else class="primary" :disabled="!store.connected || !wanted || !images.counts || !images.counts.missing" @click="download">
          {{ images.counts && wanted ? (images.counts.missing ? `Download ${fmt(images.counts.missing)} missing` : 'Every picture is here') : 'Download missing' }}
        </button>
      </div>
      <p class="msub">Pictures come from Scryfall, as in Forge. A run can take a long time: each picture is about 100 KB, and every set is tens of thousands of printings. Pictures not downloaded here are downloaded the first time a card is shown.</p>
    </section>
  </div>
</template>

<style scoped>
.ci { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(280px, 1fr); gap: 16px; align-items: start; }
.ci-panel { display: flex; flex-direction: column; gap: 12px; padding: 16px; min-height: 0; }
.ci-lang { display: flex; align-items: center; gap: 10px; }
.ci-kinds { display: flex; gap: 18px; flex-wrap: wrap; }
.ci-chosen { display: flex; flex-wrap: wrap; gap: 6px; }
.ci-sets { max-height: 52vh; overflow-y: auto; display: flex; flex-direction: column; gap: 2px; }
.ci-set { padding: 3px 4px; display: flex; align-items: center; gap: 8px; }
.ci-set input { margin: 0; }
.ci-code { font-variant: small-caps; opacity: .75; min-width: 4.5em; display: inline-block; }
.ci-counts { display: flex; gap: 24px; flex-wrap: wrap; min-height: 48px; align-items: center; }
.ci-counts > div { display: flex; flex-direction: column; }
.ci-counts b { font-size: 1.5em; }
.ci-run { display: flex; flex-direction: column; gap: 6px; }
.ci-runhead { display: flex; justify-content: space-between; gap: 12px; }
.ci-meter { height: 8px; border-radius: 4px; background: rgba(255, 255, 255, .12); overflow: hidden; }
.ci-meter > span { display: block; height: 100%; background: var(--gold, #d4a640); transition: width .3s; }
.ci-meter.indeterminate > span { width: 30% !important; animation: ci-slide 1.2s linear infinite; }
@keyframes ci-slide { from { transform: translateX(-100%); } to { transform: translateX(340%); } }
@media (prefers-reduced-motion: reduce) { .ci-meter.indeterminate > span { animation: none; width: 100% !important; opacity: .4; } }
.ci-status { overflow-wrap: anywhere; }
.ci-actions { display: flex; gap: 8px; }
@media (max-width: 760px) { .ci { grid-template-columns: 1fr; } }
</style>
