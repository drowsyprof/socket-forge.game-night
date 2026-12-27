<script setup>
import { computed, ref, watch } from 'vue';
import { store } from '../store.js';
import { attempt } from '../connection.js';
import { changeSetup, leads } from '../lobby/lobbies.js';
import { NEW_EVENTS, POOLS } from './limited.js';
import DraftProductPicker from './DraftProductPicker.vue';
import { choiceItems, recentItems, listed, hasPackChoice, defaultPacks, setName as packSetName, setupFor, remember, savedOptions, saveOptions, PICK_RULES, setRuleText, iconUrl } from './draftChoices.js';

// What the lobby drafts: a set, a cube or another pool, its packs, how many cards from each and the
// timers. The leader chooses, from what the server says Forge offers (draftChoices.js), and each
// complete choice goes into the lobby's setup. Everyone else sees what it will be.
const leader = computed(() => leads());
const draft = computed(() => store.lobby.setup.draft ?? {});
if (!store.draftChoices) attempt('draftChoices');
const pools = NEW_EVENTS.booster.pools;
const pool = ref(draft.value.pool ?? 'Block');
// The leader's last choices, kept in this browser.
const options = ref(savedOptions());
if (draft.value.product) options.value.products[pool.value] = draft.value.product;
watch(options, v => saveOptions(v), { deep: true });
watch(pool, p => { options.value.pool = p; });
const items = computed(() => choiceItems(store.draftChoices, pool.value));
const recent = computed(() => recentItems(items.value, options.value, pool.value));
const product = computed(() => options.value.products[pool.value] ?? '');
const chosen = computed(() => items.value.find(i => i.id === product.value) ?? null);
function choose(id) { options.value.products[pool.value] = id; options.value = remember(options.value, pool.value, id); }
const what = computed(() => ({ Custom: 'cube', Chaos: 'theme' })[pool.value] ?? 'set');
watch(() => store.draftChoices, c => { if (c?.lastCube && !options.value.products.Import) options.value.products.Import = c.lastCube; }, { immediate: true });
const block = computed(() => chosen.value?.block ?? null);
const packs = computed(() => (block.value ? options.value.packs[block.value.name] ?? defaultPacks(block.value) : []));
function setPack(k, code) { const p = [...packs.value]; p[k] = code; options.value.packs[block.value.name] = p; }
const setIcon = code => { const ic = block.value?.sets?.find(x => x.code === code)?.icon; return ic ? { '--icon': `url(${iconUrl(ic)})` } : null; };
const setRule = computed(() => setRuleText(block.value?.setPicks));
const setup = computed(() => (listed(pool.value) && !chosen.value ? null : setupFor(pool.value, options.value, { block: block.value })));
watch(() => JSON.stringify(setup.value), json => { if (leader.value && setup.value && store.lobby.state === 'setup') changeSetup({ draft: { pool: pool.value, ...JSON.parse(json) } }); }, { immediate: true });
const missing = computed(() => {
  if (setup.value) return '';
  if (listed(pool.value)) return store.draftChoices ? `Choose a ${what.value} to draft.` : 'Loading what Forge offers…';
  return pool.value === 'Import' ? "Type the CubeCobra cube's id." : "Forge doesn't offer these packs for this block.";
});
</script>

<template>
  <section v-if="leader" class="td-start mpanel" aria-label="The draft">
    <h2 class="lim-h">What to draft</h2>
    <div class="td-pools" role="radiogroup" aria-label="What to draft">
      <button v-for="p in pools" :key="p" class="sealed-choice" :class="{ on: pool === p }" role="radio" :aria-checked="pool === p" @click="pool = p">
        <b>{{ POOLS[p].name }}</b><span class="msub">{{ POOLS[p].sub }}</span>
      </button>
    </div>
    <DraftProductPicker v-if="listed(pool)" :key="pool" :items="items" :recent="recent" :chosen="product" :what="what" :loading="!store.draftChoices" @choose="choose" />
    <label v-else-if="pool === 'Import'" class="td-field">
      <span>CubeCobra cube id</span>
      <input v-model.trim.lazy="options.products.Import" maxlength="200" placeholder="The id at the end of the cube's CubeCobra address" aria-label="CubeCobra cube id">
    </label>
    <div v-if="hasPackChoice(block)" class="td-opt">
      <h3 class="td-h3">Packs, in the order they're opened</h3>
      <div v-if="block.combos" class="td-chips" role="radiogroup" aria-label="Packs">
        <button v-for="c in block.combos" :key="c" class="td-chip" :class="{ on: packs.join('/') === c }" role="radio" :aria-checked="packs.join('/') === c" :title="c.split('/').map(x => packSetName(block, x)).join(', then ')" @click="options.packs[block.name] = c.split('/')">
          <span v-for="(code, k) in c.split('/')" :key="k" class="td-pack"><span v-if="setIcon(code)" class="td-icon" :style="setIcon(code)" aria-hidden="true"></span>{{ code }}</span>
        </button>
      </div>
      <div v-else class="td-row">
        <label v-for="(code, k) in packs" :key="k" class="td-field"><span>Pack {{ k + 1 }}</span>
          <select :value="code" @change="e => setPack(k, e.target.value)"><option v-for="st in block.sets" :key="st.code" :value="st.code">{{ st.name }} ({{ st.code }})</option></select>
        </label>
      </div>
    </div>
    <div class="td-opt">
      <h3 class="td-h3">Cards from each pack</h3>
      <div class="td-chips" role="radiogroup" aria-label="Cards from each pack">
        <button v-for="r in PICK_RULES" :key="r.id" class="td-chip" :class="{ on: options.picks === r.id }" role="radio" :aria-checked="options.picks === r.id" @click="options.picks = r.id">{{ r.name }}</button>
      </div>
      <p v-if="options.picks === 'SET' && setRule" class="msub">This set: {{ setRule }}.</p>
    </div>
    <div class="td-row">
      <label class="td-field"><span>Seconds for a pick</span><input v-model.lazy="options.pickSeconds" type="number" min="0" max="3600"></label>
      <label class="td-field"><span>Seconds to come back</span><input v-model.lazy="options.graceSeconds" type="number" min="0" max="3600"></label>
    </div>
    <p class="msub">The timers count with two or more people. 0 is no limit.</p>
    <p v-if="missing" class="lim-problem">{{ missing }}</p>
  </section>
  <section v-else class="td-start mpanel" aria-label="The draft">
    <h2 class="lim-h">{{ POOLS[draft.pool]?.name ?? 'The draft' }}</h2>
    <p>{{ draft.product ?? 'The leader is choosing what to draft.' }}<template v-if="draft.packs">: {{ draft.packs.join(', ') }}</template></p>
  </section>
</template>
<style scoped>
.td { flex-direction: column; gap: 22px; overflow-y: auto; }
.td-seats, .td-start, .td-play { display: flex; flex-direction: column; gap: 8px; max-width: 900px; }
.td-seat { display: flex; align-items: center; gap: 10px; }
.td-seat input { flex: 0 1 220px; }
.td-seat b { min-width: 56px; }
.td-who { flex: 0 0 170px; }
.td-seat { flex-wrap: wrap; }
.td-x { margin-left: auto; }
.td-row { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.td-pools { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 10px; }
.td-pools .sealed-choice { min-height: 0; display: flex; flex-direction: column; align-items: flex-start; gap: 2px; text-align: left; height: auto; padding: 10px 14px; }
.td-pools .sealed-choice.on { border-color: var(--m-accent); box-shadow: inset 0 0 0 1px var(--m-accent); }
.td-opt { display: flex; flex-direction: column; gap: 6px; margin-top: 6px; }
.td-opt.td-row { flex-direction: row; align-items: flex-end; }
.td-h3 { margin: 0; font-size: 13px; font-weight: 600; color: var(--m-soft); }
.td-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.td-chip { display: inline-flex; align-items: center; gap: 8px; height: auto; padding: 5px 12px; border-radius: 999px; }
.td-chip.on { border-color: var(--m-accent); box-shadow: inset 0 0 0 1px var(--m-accent); }
.td-pack { display: inline-flex; align-items: center; gap: 4px; }
.td-icon { width: 16px; height: 16px; background: currentColor; -webkit-mask: var(--icon) center / contain no-repeat; mask: var(--icon) center / contain no-repeat; }
.td-field { display: flex; flex-direction: column; gap: 4px; font-size: 13px; color: var(--m-soft); }
.td-field input:not([type=number]) { min-width: 320px; }
.td-num { display: inline-flex; align-items: center; gap: 6px; color: var(--m-dim); }
.td-num input { width: 80px; }
</style>
