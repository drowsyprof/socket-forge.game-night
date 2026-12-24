<script setup>
import { ref, reactive, computed, watch, onMounted, onUnmounted } from 'vue';
import { mainMenu, menuTree } from '../menus/menu.js';
import { tileKey, formatAt, dragAt, trimTileArt, searchIdeas } from '../menus/tileArt.js';
import { resolveArts, known, search, remember } from './scryfall.js';
import { forgeHas, checkForge } from './forge.js';

// The tile art editor (tile-art.html, dev server only). A gallery of every menu tile; a click opens
// one tile: drag its art in either frame to choose what stays in view, or search Scryfall for other
// art. The menus get a tile's art from the server, and from Scryfall for a card Forge doesn't have
// (TileArt.vue). Save writes src/menus/tile-art.json through the dev server (tileArtPlugin.js).

// menu.js's own art (no overrides), every branch, every tile unlocked so all show.
const menus = [
  { path: 'main', title: 'Main menu', entries: mainMenu({}) },
  ...Object.entries(menuTree({ desktop: true, updates: true, tileArt: {} })).map(([path, n]) => ({ path, title: n.title, entries: n.entries })),
];
const tiles = menus.flatMap(m => m.entries.map(e => ({ key: tileKey(m.path, e.id), path: m.path, menu: m.title, label: e.label, art: e.art })));
const defaults = Object.fromEntries(tiles.map(t => [t.key, t.art]));
const byKey = Object.fromEntries(tiles.map(t => [t.key, t]));

const saved = ref({});
const draft = reactive({});
const status = ref('Loading…');
const ready = ref(0); // bumps when Scryfall lookups land, so art re-renders
const dirty = computed(() => JSON.stringify(trimTileArt(draft, defaults)) !== JSON.stringify(trimTileArt(saved.value, defaults)));

const artFor = key => draft[key]?.art ?? defaults[key];
const atFor = key => draft[key]?.at ?? null;
const lookup = art => (ready.value, art ? known(art) : null);
const inForge = art => (ready.value, art ? forgeHas(art) : undefined);
const FORGE_SAYS = {
  printing: 'Forge has this printing',
  other: "Forge has the card but not this printing: the tile shows another printing's art.",
  none: "Forge doesn't have this card: the tile gets its art from Scryfall.",
};
const urlFor = key => lookup(artFor(key))?.url ?? '';
const changed = key => JSON.stringify(trimTileArt({ [key]: draft[key] ?? {} }, defaults)) !== JSON.stringify(trimTileArt({ [key]: saved.value[key] ?? {} }, defaults));
const uses = computed(() => { const n = {}; for (const t of tiles) { const a = artFor(t.key); n[a] = (n[a] ?? 0) + 1; } return n; });
function setOverride(key, patch) {
  const next = { ...(draft[key] ?? {}), ...patch };
  for (const k of Object.keys(next)) if (next[k] == null) delete next[k];
  if (Object.keys(next).length) draft[key] = next; else delete draft[key];
}

const copy = o => JSON.parse(JSON.stringify(o));
function undo(key) {
  if (saved.value[key]) draft[key] = copy(saved.value[key]); else delete draft[key];
}

async function load() {
  const r = await fetch('/__tile-art');
  if (!r.ok) { status.value = 'The dev server has no tile art save (tileArtPlugin.js). Open this page from npm run dev.'; return; }
  saved.value = await r.json();
  for (const k of Object.keys(draft)) delete draft[k];
  Object.assign(draft, copy(saved.value));
  status.value = 'Looking up art on Scryfall…';
  try {
    await resolveArts([...tiles.map(t => t.art), ...Object.values(saved.value).map(o => o.art)]);
    status.value = '';
  } catch (e) { status.value = `Scryfall: ${e.message}`; }
  try { await checkForge([...tiles.map(t => t.art), ...Object.values(saved.value).map(o => o.art)]); }
  catch (e) { status.value = `Can't tell which cards Forge has: ${e.message}`; }
  ready.value++;
}
async function saveAll() {
  status.value = 'Saving…';
  const body = trimTileArt(draft, defaults);
  const r = await fetch('/__tile-art', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json();
  if (!r.ok) { status.value = `Not saved: ${j.error}`; return; }
  saved.value = j.tileArt;
  const n = Object.keys(j.tileArt).length;
  status.value = `Saved ${n} tile override${n === 1 ? '' : 's'} to src/menus/tile-art.json.`;
}

// The tile being edited lives in the address (#play/commander/brawl), so a reload comes back to it.
const current = ref(null);
const readHash = () => { const k = decodeURIComponent(location.hash.slice(1)); current.value = byKey[k] ? k : null; };
watch(current, k => { const h = k ? `#${k}` : ''; if (location.hash !== h) history.replaceState(null, '', h || location.pathname); });
const tile = computed(() => current.value && byKey[current.value]);
const index = computed(() => tiles.findIndex(t => t.key === current.value));
const go = d => { current.value = tiles[(index.value + d + tiles.length) % tiles.length].key; };

// Dragging either frame moves the art in both.
let drag = null;
function down(ev) {
  const img = ev.currentTarget.querySelector('img');
  if (!img?.naturalWidth) return;
  const r = ev.currentTarget.getBoundingClientRect();
  drag = { x: ev.clientX, y: ev.clientY, at: atFor(current.value), frame: { w: r.width, h: r.height }, image: { w: img.naturalWidth, h: img.naturalHeight }, el: ev.currentTarget };
  ev.currentTarget.setPointerCapture(ev.pointerId);
  ev.currentTarget.classList.add('grabbing');
}
function move(ev) {
  if (!drag) return;
  setOverride(current.value, { at: formatAt(dragAt(drag.at, ev.clientX - drag.x, ev.clientY - drag.y, drag.frame, drag.image)) });
}
function up() { if (drag) drag.el.classList.remove('grabbing'); drag = null; }

// Searching for other art.
const query = ref('');
const results = ref([]);
const more = ref(null);
const searching = ref('');

const ideas = computed(() => tile.value ? searchIdeas(tile.value.label, artFor(current.value)) : []);
async function find(q = query.value) {
  if (!q.trim()) return;
  query.value = q;
  searching.value = 'Searching…';
  results.value = [];
  await show(await search(q.trim()));
}
async function loadMore() { searching.value = 'Searching…'; await show(await more.value()); }
// Adds a page of Scryfall's results, and asks which of them Forge has.
async function show(r) {
  more.value = r.next;
  if (r.error) { searching.value = r.error; return; }
  results.value = [...results.value, ...r.cards];
  searching.value = `${r.total} art${r.total === 1 ? '' : 's'}`;
  try { await checkForge(r.cards.map(p => p.art)); ready.value++; }
  catch (e) { searching.value += ` · can't tell which Forge has: ${e.message}`; }
}
function choose(p) {
  remember(p);
  ready.value++;
  setOverride(current.value, { art: p.art === defaults[current.value] ? null : p.art, at: null });
}
watch(current, () => { results.value = []; more.value = null; searching.value = ''; query.value = ''; });


function onKey(ev) {
  if (!current.value || ev.target instanceof HTMLInputElement) return;
  if (ev.key === 'Escape') current.value = null;
  else if (ev.key === 'ArrowLeft') go(-1);
  else if (ev.key === 'ArrowRight') go(1);
}
const beforeUnload = ev => { if (dirty.value) ev.preventDefault(); };
onMounted(() => { readHash(); window.addEventListener('hashchange', readHash); window.addEventListener('keydown', onKey); window.addEventListener('beforeunload', beforeUnload); load(); });
onUnmounted(() => { window.removeEventListener('hashchange', readHash); window.removeEventListener('keydown', onKey); window.removeEventListener('beforeunload', beforeUnload); });
</script>

<template>
  <header class="bar">
    <h1>Tile art</h1>
    <span class="status">{{ status }}</span>
    <button class="primary" :disabled="!dirty" @click="saveAll">{{ dirty ? 'Save to src/menus/tile-art.json' : 'Saved' }}</button>
  </header>

  <main v-if="!tile" class="gallery">
    <section v-for="m in menus" :key="m.path">
      <h2>{{ m.title }} <small>{{ m.path }}</small></h2>
      <div class="row">
        <button v-for="e in m.entries" :key="e.id" class="thumb" :class="{ changed: changed(tileKey(m.path, e.id)) }" @click="current = tileKey(m.path, e.id)">
          <div class="frame">
            <img v-if="urlFor(tileKey(m.path, e.id))" :src="urlFor(tileKey(m.path, e.id))" :style="{ objectPosition: atFor(tileKey(m.path, e.id)) ?? undefined }" alt="" draggable="false">
          </div>
          <span class="label">{{ e.label }}</span>
          <span class="flags">
            <span v-if="draft[tileKey(m.path, e.id)]" class="flag set">Set</span>
            <span v-if="lookup(artFor(tileKey(m.path, e.id)))?.exact === false" class="flag bad">No such printing</span>
            <span v-else-if="inForge(artFor(tileKey(m.path, e.id))) === 'none'" class="flag dup">From Scryfall</span>
            <span v-else-if="inForge(artFor(tileKey(m.path, e.id))) === 'other'" class="flag bad">Not in Forge</span>
            <span v-if="uses[artFor(tileKey(m.path, e.id))] > 1" class="flag dup">Used {{ uses[artFor(tileKey(m.path, e.id))] }}×</span>
          </span>
        </button>
      </div>
    </section>
  </main>

  <main v-else class="edit">
    <nav class="crumbs">
      <button @click="current = null">← All tiles</button>
      <button @click="go(-1)">‹ Previous</button>
      <button @click="go(1)">Next ›</button>
      <span>{{ tile.menu }} › <b>{{ tile.label }}</b> <small>{{ tile.key }}</small></span>
    </nav>

    <div class="stage">
      <div class="frames">
        <figure>
          <div class="frame drag tall" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up">
            <img v-if="urlFor(current)" :src="urlFor(current)" :style="{ objectPosition: atFor(current) ?? undefined }" alt="" draggable="false">
          </div>
          <figcaption>Narrow tile, card fan</figcaption>
        </figure>
        <figure>
          <div class="frame drag wide" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up">
            <img v-if="urlFor(current)" :src="urlFor(current)" :style="{ objectPosition: atFor(current) ?? undefined }" alt="" draggable="false">
          </div>
          <figcaption>Wide tile</figcaption>
        </figure>
      </div>
      <dl class="facts">
        <dt>Card</dt>
        <dd>{{ artFor(current) }}<span v-if="draft[current]?.art" class="was"> (menu.js: {{ tile.art }})</span></dd>
        <dt>Focus</dt>
        <dd>{{ atFor(current) ?? 'centre' }} <span class="hint">drag the art to move it</span></dd>
        <template v-if="lookup(artFor(current))?.exact === false">
          <dt>Printing</dt>
          <dd class="bad">Scryfall has no {{ artFor(current) }}; showing its {{ lookup(artFor(current)).set }} printing. Choose a printing below.</dd>
        </template>
        <dt>Forge</dt>
        <dd>{{ FORGE_SAYS[inForge(artFor(current))] ?? 'Unknown' }}</dd>
        <dt>Used</dt>
        <dd>{{ uses[artFor(current)] }} tile{{ uses[artFor(current)] === 1 ? '' : 's' }}</dd>
      </dl>
      <div class="actions">
        <button :disabled="!atFor(current)" @click="setOverride(current, { at: null })">Centre</button>
        <button :disabled="!draft[current]?.art" @click="setOverride(current, { art: null, at: null })">Use menu.js's card</button>
        <button :disabled="!changed(current)" @click="undo(current)">Undo changes</button>
      </div>
    </div>

    <section class="search">
      <h2>Other art</h2>
      <form @submit.prevent="find()">
        <input v-model="query" placeholder="Scryfall search: art:wolf, t:dragon, name:tower, !&quot;Command Tower&quot;…">
        <button class="primary">Search</button>
      </form>
      <div class="ideas">
        <button v-for="i in ideas" :key="i.q" @click="find(i.q)">{{ i.label }}</button>
      </div>
      <p class="hint">{{ searching }}</p>
      <div class="results">
        <button v-for="p in results" :key="p.url" class="result" :class="{ on: p.art === artFor(current) }" :title="`${p.name} · ${p.setName} · ${p.artist}`" @click="choose(p)">
          <div class="frame"><img :src="p.url" alt="" loading="lazy" draggable="false"></div>
          <span class="label">{{ p.name }}</span>
          <span class="hint">{{ p.set }} · {{ p.artist }}<template v-if="uses[p.art]"> · used {{ uses[p.art] }}×</template><template v-if="inForge(p.art) === 'none'"> · from Scryfall</template><template v-if="inForge(p.art) === 'other'"> · not in Forge</template></span>
        </button>
      </div>
      <button v-if="more" @click="loadMore">More</button>
    </section>
  </main>
</template>

<style>
:root { color-scheme: dark; }
body { margin: 0; background: #16130f; color: #eee4d4; font: 14px/1.4 system-ui, sans-serif; }
button { background: #3a3126; color: inherit; border: 1px solid #6b5a43; border-radius: 6px; padding: 6px 12px; font: inherit; cursor: pointer; }
button:hover:not(:disabled) { background: #4a3f31; }
button:disabled { opacity: .45; cursor: default; }
button.primary { background: #8a5a1c; border-color: #e8b35a; }
.bar { position: sticky; top: 0; z-index: 2; display: flex; align-items: center; gap: 16px; padding: 10px 20px; background: #201b15; border-bottom: 1px solid #4a3f31; }
.bar h1 { margin: 0; font-size: 18px; }
.status { flex: 1; color: #b9a98f; }
h2 { font-size: 15px; color: #e8b35a; margin: 20px 0 10px; }
h2 small, .crumbs small { color: #8a7a62; font-weight: 400; margin-left: 6px; }
.gallery { padding: 0 20px 40px; }
.row { display: flex; flex-wrap: wrap; gap: 12px; }
.thumb { width: 136px; padding: 6px; display: flex; flex-direction: column; gap: 4px; text-align: left; background: #221d17; border: 2px solid #3d3428; border-radius: 10px; }
.thumb.changed { border-color: #e8b35a; }
.frame { position: relative; overflow: hidden; border-radius: 6px; background: #000; }
.frame img { width: 100%; height: 100%; object-fit: cover; display: block; pointer-events: none; user-select: none; }
.thumb .frame { width: 120px; height: 180px; }
.label { font-weight: 600; }
.flags { display: flex; flex-wrap: wrap; gap: 4px; }
.flag { font-size: 11px; padding: 0 6px; border-radius: 999px; border: 1px solid; }
.flag.set { color: #e8b35a; }
.flag.bad, .bad { color: #e0775f; }
.flag.dup { color: #c9a0e0; }
.edit { padding: 12px 20px 40px; }
.crumbs { display: flex; align-items: center; gap: 8px; }
.crumbs span { margin-left: 8px; }
.stage { display: flex; flex-wrap: wrap; gap: 28px; align-items: flex-start; margin-top: 16px; }
.frames { display: flex; gap: 20px; align-items: flex-end; }
figure { margin: 0; }
figcaption { color: #8a7a62; font-size: 12px; margin-top: 4px; }
.drag { cursor: grab; touch-action: none; }
.drag.grabbing { cursor: grabbing; }
.tall { width: 260px; height: 390px; }
.wide { width: 448px; height: 252px; }
.facts { display: grid; grid-template-columns: auto 1fr; gap: 6px 14px; margin: 0; max-width: 420px; }
.facts dt { color: #8a7a62; }
.facts dd { margin: 0; }
.was, .hint { color: #8a7a62; font-size: 12px; }
.actions { display: flex; flex-direction: column; gap: 8px; }
.search form { display: flex; gap: 8px; }
.search input { flex: 1; max-width: 640px; padding: 7px 10px; font: inherit; background: #16130f; color: inherit; border: 1px solid #6b5a43; border-radius: 6px; }
.ideas { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
.ideas button { font-size: 12px; padding: 3px 10px; border-radius: 999px; }
.results { display: flex; flex-wrap: wrap; gap: 12px; margin: 8px 0 12px; }
.result { width: 176px; padding: 6px; display: flex; flex-direction: column; gap: 2px; text-align: left; background: #221d17; border: 2px solid #3d3428; border-radius: 10px; }
.result.on { border-color: #e8b35a; }
.result .frame { width: 160px; height: 240px; }
</style>
