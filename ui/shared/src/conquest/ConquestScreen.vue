<script setup>
import { computed, nextTick, ref, watch } from 'vue';
import { store } from '../store.js';
import { attempt } from '../connection.js';
import { cardImage } from '../cards/images.js';
import { conquestBattle, conquestEnd } from './actions.js';
import { TABS, TIERS, mapRows, hereEvent, isHere, canTravel, variantNames, selectedCommander, stepText, exchangeTotal, cardRef, toggleColor, resultButtons } from './conquest.js';
import SceneChoice from '../lobby/SceneChoice.vue';

// The open conquest, as Forge's conquest screens show it (conquest.js): the plane's map, where the
// planeswalker stands and what to battle there, and the Aether, commanders, planeswalkers,
// collection, planeswalking and statistics. Everything it changes, the server changes in Forge's save.
const c = store.conquest;
const s = computed(() => c.state);
const rows = computed(() => mapRows(s.value));
const here = computed(() => hereEvent(s.value));
const commander = computed(() => selectedCommander(s.value));
const looked = ref(null); // a square looked at, not stood on
const shown = computed(() => looked.value ?? here.value);
function tap(e) {
  if (!e) return;
  if (isHere(s.value, e)) { looked.value = null; return; }
  looked.value = e;
}
function travel(e) { looked.value = null; attempt('conquestMove', { region: e.region, row: e.row, col: e.col }); }
const fight = () => conquestBattle(false);
const fightChaos = () => conquestBattle(true);
const resultActions = computed(() => resultButtons(c.result));
function act(code) { conquestEnd(code); }

function tab(id) {
  c.tab = id;
  if (id === 'aether' && !c.aether) attempt('conquestAether');
  if (id === 'collection') attempt('conquestCollection');
  if (id === 'planeswalk') attempt('conquestPlanes');
  if (id === 'stats') attempt('conquestStats');
}
watch(() => s.value?.name, () => { c.aether = null; c.collection = null; looked.value = null; });
// Keep the planeswalker in sight, as Forge's map scrolls to it.
const mapEl = ref(null);
watch(() => [s.value?.plane?.name, s.value?.location?.region, s.value?.location?.row, c.tab], () => nextTick(() => {
  mapEl.value?.querySelector('.cq-cell.here')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
}), { immediate: true });

// The Aether: filters, and a pull.
const af = computed(() => c.aether?.filters);
function aether(change) { attempt('conquestAether', { filters: { ...af.value, ...change } }); }
function pull() { attempt('conquestPull', { filters: af.value }); }

// Commanders and planeswalkers.
function useCommander(cm) { attempt('conquestCommander', { name: cm.card.name, set: cm.card.set }); }
function editDeck(cm) { c.deck = null; attempt('conquestDeck', { commander: cm.card.name, set: cm.card.set }); store.screen = 'conquestDeck'; }
function usePlaneswalker(pw) { attempt('conquestPlaneswalker', { name: pw.name, set: pw.set }); }

// The collection: exile cards for shards, retrieve them for shards.
const exileTab = ref(false);
const chosen = ref([]);
const shownCards = computed(() => (c.collection?.cards ?? []).filter(x => !!x.exiled === exileTab.value));
const key = x => `${x.name}|${x.set}|${x.art}`;
function toggle(x) { const k = key(x); chosen.value = chosen.value.includes(k) ? chosen.value.filter(y => y !== k) : [...chosen.value, k]; }
const chosenCards = computed(() => shownCards.value.filter(x => chosen.value.includes(key(x))));
const exchange = computed(() => exchangeTotal(chosenCards.value, !exileTab.value));
function doExchange() {
  const cards = chosenCards.value.map(cardRef);
  exileTab.value ? attempt('conquestRetrieve', { cards }) : attempt('conquestExile', { cards });
  chosen.value = [];
}
watch(exileTab, () => { chosen.value = []; });

// Planeswalking.
const planes = computed(() => (c.planes?.planes ?? []).filter(p => !p.current));
function planeswalk(p) { attempt('conquestPlaneswalk', { plane: p.name }); }

const rewards = computed(() => c.rewards?.steps ?? []);
function closeRewards() { c.rewards = null; }
</script>

<template>
  <header class="mhead">
    <button class="mback" @click="attempt('conquests'); store.screen = 'conquestStart'"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>Conquests</button>
    <h1>{{ s?.name ?? 'Planar Conquest' }}</h1>
    <span v-if="s" class="msub">{{ s.plane.label }} · {{ s.shards }} shards · {{ s.emblems }} planeswalk emblems · {{ s.progress }} of the multiverse conquered</span>
  </header>
  <nav v-if="s" class="mseg cq-tabs" role="tablist">
    <button v-for="t in TABS" :key="t.id" role="tab" :class="{ on: c.tab === t.id }" @click="tab(t.id)">{{ t.label }}</button>
  </nav>
  <div v-if="!s" class="mempty" style="margin: 40px">Loading the conquest…</div>

  <div v-else-if="c.tab === 'map'" class="mbody cq-mapview">
    <div ref="mapEl" class="cq-map" :style="{ '--cols': s.plane.cols }">
      <template v-for="r in rows" :key="r.region + '-' + r.row">
        <div v-if="r.first" class="cq-region">
          <img v-if="s.plane.regions[r.region]?.art" :src="cardImage(s.plane.regions[r.region].art, 'art_crop')" alt="">
          <span>{{ r.regionName }} <i>{{ s.plane.regions[r.region]?.colors }}</i></span>
        </div>
        <button v-for="e in r.cells" :key="e.col" class="cq-cell" :class="[e.status, { here: isHere(s, e), looked: shown === e }]" :title="e.name" @click="tap(e)">
          <img v-if="e.status !== 'fog' && e.avatar" :src="cardImage(e.avatar, 'art_crop')" alt="">
          <span class="cq-name">{{ e.status === 'fog' ? '' : e.name }}</span>
          <span v-if="e.tier >= 0" class="cq-badge" :class="'t' + e.tier" :title="TIERS[e.tier] + ' badge'">★</span>
          <img v-if="isHere(s, e)" class="cq-token" :src="cardImage(s.planeswalker, 'art_crop')" alt="" :title="s.planeswalker.name">
        </button>
      </template>
    </div>
    <aside class="cq-side">
      <div v-if="c.result" class="cq-note">
        <b>{{ c.result.won ? 'Battle won' : 'Battle lost' }}: {{ c.result.event }}</b>
        <div class="cq-row"><button v-for="b in resultActions" :key="b.code" :class="{ primary: b.primary }" @click="act(b.code)">{{ b.label }}</button></div>
      </div>
      <div v-else-if="s.battle && !s.battle.over" class="cq-note"><b>A battle is being played: {{ s.battle.event }}</b>
        <button class="primary" @click="store.screen = 'match'">Back to the battle</button></div>
      <div v-if="s.chaos.pending" class="cq-note"><b>Chaos approaches</b><span>A chaos battle waits: the best of three.</span>
        <button class="primary" :disabled="!!s.battle" @click="fightChaos">Face it</button></div>
      <template v-if="shown">
        <span class="lim-kind">{{ s.plane.regions[shown.region]?.name }}{{ isHere(s, shown) ? ' · you are here' : '' }}</span>
        <h2 class="cq-event">{{ shown.status === 'fog' ? 'Unexplored' : shown.name }}</h2>
        <template v-if="shown.status !== 'fog'">
          <img v-if="shown.avatar" class="cq-avatar" :src="cardImage(shown.avatar)" :alt="shown.avatar.name">
          <p class="msub">Against {{ shown.opponent }}{{ shown.variants.length ? ' · ' + variantNames(shown.variants).join(', ') : '' }}</p>
          <p v-if="shown.description" class="msub">{{ shown.description }}</p>
          <p class="msub">{{ shown.tier >= 0 ? `Conquered · ${TIERS[shown.tier]} badge · ` : '' }}{{ shown.wins }} won, {{ shown.losses }} lost</p>
        </template>
        <button v-if="isHere(s, shown)" class="primary cq-battle" :disabled="!!s.battle || !store.connected" @click="fight">Battle</button>
        <button v-else-if="canTravel(s, shown)" class="primary" @click="travel(shown)">Travel here</button>
        <p v-else class="msub">Conquer a square next to it to reach it.</p>
      </template>
      <div v-if="commander" class="cq-you">
        <img :src="cardImage(commander.card, 'art_crop')" :alt="commander.card.name">
        <div><b>{{ commander.card.name }}</b><span class="msub">{{ commander.wins }}–{{ commander.losses }} · deck {{ commander.deck }}</span>
          <span v-if="commander.problem" class="lim-problem">{{ commander.problem }}</span></div>
      </div>
    </aside>
  </div>

  <div v-else-if="c.tab === 'aether'" class="mbody" style="flex-direction: column; gap: 14px">
    <div v-if="!c.aether" class="mempty">Looking into the Aether…</div>
    <template v-else>
      <p class="msub">Spend shards to pull a card from {{ s.plane.label }} that you haven't unlocked. The filters narrow what can come; a higher rarity can come too, by Forge's odds.</p>
      <div class="cq-filters">
        <div class="mseg" role="group" aria-label="Colour identity">
          <button v-for="l in 'WUBRG'" :key="l" :class="{ on: af.colors.includes(l) }" @click="aether({ colors: toggleColor(af.colors, l) })">{{ l }}</button>
        </div>
        <select :value="af.type" aria-label="Type" @change="aether({ type: $event.target.value })"><option v-for="o in c.aether.options.type" :key="o.code" :value="o.code">{{ o.label }}</option></select>
        <select :value="af.rarity" aria-label="Rarity" @change="aether({ rarity: $event.target.value })"><option v-for="o in c.aether.options.rarity" :key="o.code" :value="o.code">{{ o.label }}</option></select>
        <select :value="af.cmc" aria-label="Mana value" @change="aether({ cmc: $event.target.value })"><option v-for="o in c.aether.options.cmc" :key="o.code" :value="o.code">{{ o.label }}</option></select>
      </div>
      <p>{{ c.aether.strict }} of the chosen rarity, {{ c.aether.filtered }} that fit, {{ c.aether.pool }} left in the Aether. You have {{ c.aether.shards }} shards.</p>
      <div><button class="primary" :disabled="!c.aether.cost || !c.aether.strict || c.aether.shards < c.aether.cost" @click="pull">Pull for {{ c.aether.cost || '—' }} shards</button></div>
      <div v-if="c.aether.pulled" class="cq-pulled"><img :src="cardImage(c.aether.pulled)" :alt="c.aether.pulled.name"><span>{{ c.aether.pulled.name }} is yours.</span></div>
    </template>
  </div>

  <div v-else-if="c.tab === 'commanders'" class="mbody" style="flex-direction: column">
    <div class="cq-cards">
      <div v-for="cm in s.commanders" :key="cm.card.name + cm.card.set" class="cq-cardbox" :class="{ on: cm.selected }">
        <img :src="cardImage(cm.card)" :alt="cm.card.name">
        <b>{{ cm.card.name }}</b>
        <span class="msub">{{ cm.origin || 'Elsewhere' }} · {{ cm.wins }}–{{ cm.losses }} · deck {{ cm.deck }}</span>
        <span v-if="cm.problem" class="lim-problem">{{ cm.problem }}</span>
        <div class="cq-row">
          <button v-if="!cm.selected" :disabled="!!cm.problem" @click="useCommander(cm)">Battle with</button><span v-else class="lim-kind">Battling</span>
          <button @click="editDeck(cm)">Edit deck</button>
        </div>
      </div>
    </div>
  </div>

  <div v-else-if="c.tab === 'planeswalkers'" class="mbody" style="flex-direction: column">
    <div class="cq-cards">
      <div v-for="pw in s.planeswalkers" :key="pw.name + pw.set" class="cq-cardbox" :class="{ on: pw.selected }">
        <img :src="cardImage(pw)" :alt="pw.name">
        <button v-if="!pw.selected" @click="usePlaneswalker(pw)">Travel as {{ pw.name }}</button><span v-else class="lim-kind">Your planeswalker</span>
      </div>
    </div>
  </div>

  <div v-else-if="c.tab === 'collection'" class="mbody" style="flex-direction: column; gap: 12px">
    <div v-if="!c.collection" class="mempty">Loading the collection…</div>
    <template v-else>
      <div class="cq-filters">
        <div class="mseg" role="group">
          <button :class="{ on: !exileTab }" @click="exileTab = false">Collection ({{ c.collection.cards.filter(x => !x.exiled).length }})</button>
          <button :class="{ on: exileTab }" @click="exileTab = true">Exile ({{ c.collection.cards.filter(x => x.exiled).length }})</button>
        </div>
        <span class="msub">{{ c.collection.info }}</span>
        <span class="grow"></span>
        <button class="primary" :disabled="!chosenCards.length" @click="doExchange">{{ chosenCards.length ? exchange.label : exileTab ? 'Choose cards to retrieve' : 'Choose cards to exile' }}</button>
      </div>
      <div class="draft-cards">
        <div v-for="x in shownCards" :key="key(x)" class="lim-card cq-pick" :class="{ on: chosen.includes(key(x)) }">
          <button class="draft-card" :title="x.name" @click="toggle(x)"><img :src="cardImage(x)" :alt="x.name" draggable="false"></button>
          <span class="lim-count">{{ exileTab ? x.cost : x.value }}</span>
        </div>
      </div>
    </template>
  </div>

  <div v-else-if="c.tab === 'planeswalk'" class="mbody" style="flex-direction: column; gap: 12px">
    <p v-if="c.planes" class="msub">You have {{ c.planes.emblems }} planeswalk emblems. Unlocking a plane costs {{ c.planes.unlockCost }}.</p>
    <div class="sealed-grid">
      <div v-if="!c.planes" class="mempty">Loading the planes…</div>
      <div v-for="p in planes" :key="p.name" class="sealed-choice cq-plane">
        <img v-if="p.art?.[0]" :src="cardImage(p.art[0], 'art_crop')" alt="">
        <b>{{ p.label }}</b><span>{{ p.description }}</span>
        <button v-if="p.unlocked" class="primary" :disabled="!!s.battle" @click="planeswalk(p)">Planeswalk</button>
        <button v-else :disabled="!!s.battle || c.planes.emblems < c.planes.unlockCost" @click="planeswalk(p)">Unlock for {{ c.planes.unlockCost }} emblems</button>
      </div>
    </div>
  </div>

  <div v-else-if="c.tab === 'stats'" class="mbody cq-stats">
    <section><h2 class="lim-h">{{ s.plane.label }}</h2><p v-for="l in (c.stats?.plane ?? s.stats)" :key="l">{{ l }}</p></section>
    <section v-if="c.stats"><h2 class="lim-h">Every plane</h2><p v-for="l in c.stats.all" :key="l">{{ l }}</p>
      <p>Chaos battles: {{ s.chaos.wins }} won, {{ s.chaos.losses }} lost</p></section>
  </div>

  <footer class="mfoot"><span class="grow"></span><SceneChoice /></footer>

  <div v-if="rewards.length" class="veil">
    <div class="modal cq-rewards">
      <h2>{{ c.rewards.event }}</h2>
      <div v-for="(st, i) in rewards" :key="i" class="cq-step">
        <b>{{ stepText(st).title }}</b><span>{{ stepText(st).line }}</span>
        <div v-if="st.card" class="cq-reward-cards"><img :src="cardImage(st.card)" :alt="st.card.name"></div>
        <div v-if="st.cards" class="cq-reward-cards">
          <div v-for="(cd, j) in st.cards" :key="j" class="lim-card"><img :src="cardImage(cd)" :alt="cd.name" :title="cd.name">
            <span v-if="cd.shards" class="lim-count">{{ cd.shards }} shards</span></div>
        </div>
      </div>
      <div class="foot"><button class="primary" @click="closeRewards">Done</button></div>
    </div>
  </div>
</template>
