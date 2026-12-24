<script setup>
import { ref, reactive, computed, watch } from 'vue';
import { store, toast } from '../store.js';
import { attempt } from '../connection.js';
import { cardImage } from '../cards/images.js';
import { SORTS, familyGroups, formatsLabel, actionsFor, creditLine } from './deckList.js';
import { openDeck, newDeck, deleteDeck, deckText, keepsHere } from './deckScreens.js';

// Manage Decks, laid out as Arena's deck screen: every deck the server lists in collapsible groups,
// nested as the main menu nests them: family (Constructed, Commander, Challenges), then format, then
// a section for each source (deckList.js); and the chosen deck's actions along the bottom. A deck for several formats is under each.
// Your own decks open to edit or delete; campaign decks edit in their save; any other deck opens
// as a copy to edit. New deck starts an empty one of a kind; Import starts one from a decklist.
watch(() => store.connected, c => { if (c) attempt('listDecks'); }, { immediate: true });
const COLORS = [['W', 'White'], ['U', 'Blue'], ['B', 'Black'], ['R', 'Red'], ['G', 'Green']];
const query = ref('');
const colors = ref([]);
const sort = ref('modified');
const toggleColor = c => { colors.value = colors.value.includes(c) ? colors.value.filter(x => x !== c) : [...colors.value, c]; };
const families = computed(() => familyGroups(store.decks, { query: query.value, colors: colors.value, sort: sort.value }));
// Families open to begin with, their formats closed; while searching or filtering, any with a match
// opens. In an open format, the player's own decks and ours are open, Forge's precons closed until
// clicked. A flat family (Campaign) shows its one format's sources directly.
const open = reactive({});
const filtering = computed(() => !!query.value.trim() || colors.value.length > 0);
const famKey = f => `family:${f.id}`;
const famOpen = f => filtering.value ? f.count > 0 && open[famKey(f)] !== false : open[famKey(f)] !== false;
const isOpen = (f, g) => f.flat || (filtering.value ? g.count > 0 && open[g.id] !== false : !!open[g.id]);
const formatsOf = f => f.formats.filter(g => !filtering.value || g.count);
const subKey = (g, s) => `${g.id}/${s.source}`;
const subOpen = (g, s) => open[subKey(g, s)] ?? (filtering.value ? s.decks.length > 0 : !s.source.startsWith('Forge'));
const LIMIT = 200;
const mineCount = computed(() => store.decks.filter(d => d.editable).length);
const shownCount = computed(() => new Set(families.value.flatMap(f => f.formats.flatMap(g => g.sources.flatMap(s => s.decks.map(d => d.id))))).size);

const chosenId = ref(null);
const chosen = computed(() => store.decks.find(d => d.id === chosenId.value));
const can = computed(() => actionsFor(chosen.value));
watch(chosenId, () => { confirmDelete.value = false; });
const art = d => d?.keyCard ? cardImage({ name: d.keyCard.name, set: d.keyCard.set }, 'art_crop') : null;
const pips = d => (d?.colors || 'C').split('');
const confirmDelete = ref(false);
async function remove() {
  if (await deleteDeck(chosen.value.id)) { chosenId.value = null; confirmDelete.value = false; }
}
function edit(d) { openDeck(d.id, { copy: !actionsFor(d).edit }); }
// Export: the chosen deck's decklist, by Forge, to copy or download.
const exported = ref(null);  // { name, text, file }
async function openExport() { exported.value = await deckText(chosen.value.id); }
async function copyExport() {
  try { await navigator.clipboard.writeText(exported.value.text); toast('Decklist copied.'); }
  catch { toast("Couldn't copy here. Select the text and copy it instead.", 'error'); }
}
function downloadExport() {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([exported.value.text], { type: 'text/plain' }));
  a.download = exported.value.file;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const kindName = d => d.campaign ? `${d.campaign.character} · ${d.campaign.label}` : formatsLabel(d);
</script>

<template>
  <header class="mhead">
    <button class="mback" @click="store.screen = 'menu'"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>Back</button>
    <h1>Manage Decks</h1>
    <span class="msub">{{ keepsHere() ? 'Your decks are kept in this browser.' : "Your decks are Forge's: they show in Forge's deck editor too." }}</span>
    <div class="mright">
      <button @click="newDeck('constructed', { importing: true })">Import…</button>
      <button title="A deck the Horde plays, with its own Horde rules" @click="newDeck('hordedeck', { formats: ['hordedeck'] })">New Horde deck</button>
      <button class="primary" @click="newDeck('constructed')">New deck</button>
    </div>
  </header>
  <div class="dm-bar">
    <select v-model="sort" aria-label="Sort decks"><option v-for="[v, n] in SORTS" :key="v" :value="v">{{ n }}</option></select>
    <input v-model="query" type="search" placeholder="Search decks or commanders" aria-label="Search decks">
    <div class="dm-pips" role="group" aria-label="Colours">
      <button v-for="[c, name] in COLORS" :key="c" class="cpip" :class="colors.includes(c) ? ['mpip', c] : ''" :title="name" :aria-label="name" :aria-pressed="colors.includes(c)" @click="toggleColor(c)">{{ c }}</button>
    </div>
    <span class="dm-count">{{ filtering ? `${shownCount} of ${store.decks.length}` : store.decks.length }} decks</span>
  </div>
  <div class="dm-body">
    <div v-if="!store.decks.length" class="mempty">Loading decks…</div>
    <template v-else>
      <div v-if="!mineCount && !filtering" class="dm-none">No decks of your own yet. Start one with New deck, or pick any deck and copy it to edit.</div>
      <div v-if="filtering && !shownCount" class="dm-none">No deck matches.</div>
      <section v-for="f in families.filter(x => !filtering || x.count)" :key="f.id" class="dm-family" :aria-label="f.name">
        <button class="dm-fhead" :aria-expanded="famOpen(f)" @click="open[famKey(f)] = !famOpen(f)">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="famOpen(f) ? 'M6 9l6 6 6-6' : 'M9 6l6 6-6 6'" /></svg>
          <span>{{ f.name }}</span><span class="msub">{{ filtering ? `${f.count} of ${f.total}` : f.total }}</span>
          <span v-if="!f.flat" class="dm-gsources msub">{{ formatsOf(f).length }} {{ formatsOf(f).length === 1 ? 'format' : 'formats' }}</span>
        </button>
        <div v-if="famOpen(f)" :class="{ 'dm-formats': !f.flat }">
          <section v-for="g in formatsOf(f)" :key="g.id" class="dm-group" :aria-label="g.name">
            <button v-if="!f.flat" class="dm-ghead" :aria-expanded="isOpen(f, g)" @click="open[g.id] = !isOpen(f, g)">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="isOpen(f, g) ? 'M6 9l6 6 6-6' : 'M9 6l6 6-6 6'" /></svg>
              <span>{{ g.name }}</span><span class="msub">{{ filtering ? `${g.count} of ${g.total}` : g.total }}</span>
              <span class="dm-gsources msub">{{ g.sources.map(s => `${s.source} ${filtering ? s.decks.length : s.total}`).join(' · ') }}</span>
            </button>
            <template v-if="isOpen(f, g)">
              <section v-for="s in g.sources.filter(x => !filtering || x.decks.length)" :key="s.source" class="dm-sub" :aria-label="`${g.name}: ${s.source}`">
                <button class="dm-shead" :aria-expanded="subOpen(g, s)" @click="open[subKey(g, s)] = !subOpen(g, s)">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="subOpen(g, s) ? 'M6 9l6 6 6-6' : 'M9 6l6 6-6 6'" /></svg>
                  <span>{{ s.source }}</span><span class="msub">{{ filtering ? `${s.decks.length} of ${s.total}` : s.total }}</span>
                </button>
                <template v-if="subOpen(g, s)">
                  <div v-if="!s.decks.length" class="dm-none">No deck matches.</div>
                  <div v-else class="dm-grid">
                    <button v-for="d in s.decks.slice(0, LIMIT)" :key="d.id" class="dm-box" :class="{ on: d.id === chosenId }" :aria-pressed="d.id === chosenId"
                      @click="chosenId = d.id" @dblclick="edit(d)">
                      <span class="mart dm-art"><img v-if="art(d)" :src="art(d)" alt="" loading="lazy" draggable="false" @error="e => e.target.remove()"></span>
                      <span class="pips dm-boxpips"><span v-for="c in pips(d)" :key="c" class="mpip" :class="c">{{ c }}</span></span>
                      <span class="dm-name">{{ d.name }}<span v-if="creditLine(d)" class="dm-credit">{{ creditLine(d) }}</span></span>
                    </button>
                  </div>
                  <div v-if="s.decks.length > LIMIT" class="dm-none">Showing {{ LIMIT }} of {{ s.decks.length }}. Search to narrow.</div>
                </template>
              </section>
            </template>
          </section>
        </div>
      </section>
    </template>
  </div>
  <footer class="dm-foot" aria-label="Chosen deck">
    <template v-if="chosen">
      <div class="dm-chosen">
        <div class="mtag">{{ chosen.source }} · {{ kindName(chosen) }}</div>
        <div class="dm-title">{{ chosen.name }}</div>
        <div v-if="creditLine(chosen)" class="msub">{{ creditLine(chosen) }}</div>
        <div class="msub">{{ chosen.cards }} cards<template v-if="chosen.commanders"> · Commander: {{ chosen.commanders.join(' + ') }}</template></div>
      </div>
      <div v-if="confirmDelete" class="dm-confirm">
        <span>Delete {{ chosen.name }}? This can't be undone.</span>
        <button class="danger" @click="remove">Delete</button><button @click="confirmDelete = false">Keep it</button>
      </div>
      <div v-else class="dm-actions">
        <button v-if="can.copy" @click="openDeck(chosen.id, { copy: true })">{{ chosen.campaign ? 'Copy to My decks' : 'Copy' }}</button>
        <button @click="openExport">Export…</button>
        <button v-if="can.remove" @click="confirmDelete = true">Delete…</button>
        <button v-if="can.edit" class="primary" @click="openDeck(chosen.id)">{{ chosen.campaign ? 'Edit in the campaign' : 'Edit deck' }}</button>
        <button v-else class="primary" @click="openDeck(chosen.id, { copy: true })">Copy to edit</button>
      </div>
    </template>
    <div v-else class="msub">Pick a deck. Double-click opens it.</div>
  </footer>
  <div v-if="exported" class="dm-overlay" @click.self="exported = null" @keydown.esc="exported = null">
    <div class="mpanel dm-dialog" role="dialog" :aria-label="`Export ${exported.name}`">
      <div class="dm-dhead"><span>{{ exported.name }}</span><button @click="exported = null">Close</button></div>
      <textarea :value="exported.text" rows="16" readonly aria-label="Decklist" @focus="e => e.target.select()"></textarea>
      <div class="dm-dbuttons"><button @click="downloadExport">Download .txt</button><button class="primary" @click="copyExport">Copy</button></div>
    </div>
  </div>
</template>

<style scoped>
.dm-credit { display: block; font: 400 11px/1.3 system-ui, -apple-system, "Segoe UI", sans-serif; font-variant: normal; text-transform: none; letter-spacing: 0; opacity: .75; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dm-bar { display: flex; flex-wrap: wrap; gap: 10px 14px; align-items: center; padding: 14px 40px 0; }
.dm-bar input { flex: 0 1 300px; }
.dm-pips { display: flex; gap: 5px; }
.mui .dm-pips .cpip { width: 34px; height: 34px; min-height: 34px; font-size: 13px; }
.dm-count { margin-left: auto; font-family: var(--m-display); font-size: 20px; color: var(--m-soft); }
.dm-body { flex: 1; min-height: 0; overflow-y: auto; padding: 10px 40px 16px; display: flex; flex-direction: column; gap: 4px; }
.mui .dm-fhead { width: 100%; display: flex; align-items: center; gap: 10px; border: none; border-bottom: 1px solid var(--m-line2); border-radius: 0; padding: 8px 4px; min-height: 60px; font-family: var(--m-display); font-weight: 700; font-size: 28px; text-align: left; }
.dm-fhead .msub { font-family: system-ui, sans-serif; font-size: 14px; font-weight: 400; }
.dm-formats { padding-left: 22px; }
.mui .dm-ghead { width: 100%; display: flex; align-items: center; gap: 10px; border: none; border-bottom: 1px solid var(--m-line); border-radius: 0; padding: 4px; min-height: 50px; font-family: var(--m-display); font-weight: 700; font-size: 21px; text-align: left; background: none; }
.dm-ghead .msub { font-family: system-ui, sans-serif; font-size: 14px; font-weight: 400; }
.dm-gsources { margin-left: auto; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dm-sub { padding-left: 22px; }
.mui .dm-shead { width: 100%; display: flex; align-items: center; gap: 8px; border: none; border-radius: 0; padding: 4px; min-height: 44px; font-family: var(--m-display); font-weight: 700; font-size: 18px; text-align: left; background: none; }
.dm-shead .msub { font-family: system-ui, sans-serif; font-size: 13px; font-weight: 400; }
.dm-none { color: var(--m-dim); font-size: 14px; padding: 12px 6px; }
.dm-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 16px; padding: 14px 4px 18px; }
.mui .dm-box { position: relative; display: flex; flex-direction: column; padding: 0; border: 2px solid var(--m-line2); border-radius: 10px; overflow: hidden; background: var(--m-panel); color: var(--m-text); text-align: left; min-height: 0; }
.mui .dm-box.on { border-color: var(--m-accent); box-shadow: 0 0 0 2px var(--m-accent), 0 6px 22px rgba(0, 0, 0, .45); transform: translateY(-2px); }
.dm-art { display: block; aspect-ratio: 4/3; border-radius: 0; }
.dm-art img { width: 100%; height: 100%; object-fit: cover; display: block; }
.dm-boxpips { position: absolute; left: 50%; transform: translateX(-50%); top: calc((100% - 46px) - 14px); display: flex; gap: 3px; }
.dm-name { display: block; padding: 10px 10px 12px; font-family: var(--m-display); font-weight: 700; font-size: 15px; line-height: 1.25; text-align: center; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dm-foot { display: flex; align-items: center; gap: 18px; padding: 12px 40px 20px; border-top: 1px solid var(--m-line); min-height: 76px; }
.dm-chosen { min-width: 0; }
.dm-title { font-family: var(--m-display); font-weight: 700; font-size: 20px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dm-actions, .dm-confirm { margin-left: auto; display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
.dm-confirm span { font-size: 14px; color: var(--m-soft); max-width: 420px; }
.dm-overlay { position: fixed; inset: 0; background: rgba(0, 0, 0, .6); display: grid; place-items: center; z-index: 50; padding: 16px; }
.dm-dialog { width: min(640px, 100%); display: flex; flex-direction: column; gap: 12px; padding: 18px; }
.dm-dhead { display: flex; justify-content: space-between; align-items: center; font-family: var(--m-display); font-weight: 700; font-size: 18px; }
.dm-dialog textarea { width: 100%; box-sizing: border-box; font-family: ui-monospace, Menlo, monospace; font-size: 13px; resize: vertical; }
.dm-dbuttons { display: flex; justify-content: flex-end; gap: 8px; }
.danger { border-color: #d0573f; color: #f0a090; }
.dm-precon { align-self: center; }
</style>
