<script setup>
import { ref, reactive, computed, watch, onBeforeUnmount } from 'vue';
import { toast } from '../store.js';
import { fileUrl } from '../connection.js';
import CardArt from '../cards/CardArt.vue';
import { formatName, toggled, FAMILIES, familyOf, compatible, kindForFormats } from './deckFormats.js';
import { kindOf, sectionsOf, grouped, columns, curve, mainSize, sizeLabel, savedLayout, saveLayout, savedSearchMode, saveSearchMode, savedAlchemy, saveAlchemy, typeOptions as typeOptionsFor, count, copies, add, remove, move, snapshot, checksFor, creatureLine, targetOf, targetPool, formatsAfterKind, setFormats, primaryCheck, costSymbols, keyOf, setPrinting, exportFileName, canTake, owned, isBasic, tokenRows, chooseTokenArt, priceOf, dollars as money, keyCardOf, setKeyCard, keyCardChoices } from './deckEdit.js';
import { editor, unsaved, save, recheck, search, printings, tokenPrintings, loadTokens, importText, exportText, closeAdventureAndSave, useDeck, leaveEditor, keepsHere } from './deckScreens.js';
import { defaultDeckRules, deckRulesLines } from '../modes/horde.js';
import { creditLine } from './deckList.js';
import HordeDeckRules from '../modes/HordeDeckRules.vue';
import HordeTokens from './HordeTokens.vue';
import { hordeTokenRows, setToken, tokenCount } from './hordeTokens.js';

// The deck editor, laid out as Arena's: Forge's cards above the deck, the deck in columns by mana
// value (columns), or the cards beside the deck as a list (list). The card under the pointer shows
// large beside it, and Forge's verdict on the deck for its kind (deckCheck) opens from the header.
// Click a card to add it to the main deck, right-click to the sideboard; click a deck card to take
// one out, right-click to move one between the main deck and the sideboard.
// Opened from the deck gallery (editor.gallery), it goes back there, and "Use this deck" saves the
// deck and gives it to whatever opened the gallery.
const deck = computed(() => editor.deck);
const kind = computed(() => kindOf(deck.value.kind));
const sections = computed(() => sectionsOf(deck.value.kind));
// A Horde deck's own rules (horde.js): the defaults once a deck becomes one, edited in their dialog.
const hordeOpen = ref(false);
watch(() => deck.value?.kind, k => { if (k === 'hordedeck' && !deck.value.horde) deck.value.horde = defaultDeckRules(); }, { immediate: true });
const isHorde = computed(() => deck.value.kind === 'hordedeck');
watch(isHorde, yes => { if (yes) loadTokens().catch(e => toast(e.message, 'error')); }, { immediate: true });

// ---------- Search ----------
const COLORS = [['W', 'White'], ['U', 'Blue'], ['B', 'Black'], ['R', 'Red'], ['G', 'Green'], ['C', 'Colourless']];
const GROUP_CHOICES = [['creature', 'Creature'], ['planeswalker', 'Planeswalker'], ['instant', 'Instant'], ['sorcery', 'Sorcery'],
  ['artifact', 'Artifact'], ['enchantment', 'Enchantment'], ['battle', 'Battle'], ['land', 'Land']];
const RARITIES = [['Common', 'Common'], ['Uncommon', 'Uncommon'], ['Rare', 'Rare'], ['MythicRare', 'Mythic rare'], ['Special', 'Special'], ['BasicLand', 'Basic land']];
const MV = ['0', '1', '2', '3', '4', '5', '6', '7+'];
const fields = reactive({ mode: savedSearchMode(), query: '', text: '', type: '', colors: [], colorMatch: 'within', multicolor: false, groups: [], rarities: [], mv: '', format: '', commanders: false, fitsCommander: false, minOwned: 0, alchemy: savedAlchemy() });
watch(() => fields.mode, v => saveSearchMode(v));
watch(() => fields.alchemy, v => saveAlchemy(v));
// Query mode: what the server couldn't read in the query, shown under it rather than as a toast.
const queryError = ref('');
const QUERY_HELP = 'Scryfall\'s syntax, read against Forge\'s cards: t:elf, o:"draw a card", c:gu, c<=rw, c:m, id:rg, mv<=3, pow>=4, tou, loy, '
  + 'r:rare, set:dom, is:legendary, is:permanent, kw:flying, name:, a part of a name; -t:legendary leaves out; "or" and ( ) group.';
const toggle = (list, v) => list.includes(v) ? list.filter(x => x !== v) : [...list, v];
const filtersOpen = ref(false);
// How many of the advanced filters are on, for the Filters button.
// In query mode only the format, commander and collection filters apply.
const filtersOn = computed(() => (fields.format ? 1 : 0) + (fields.commanders ? 1 : 0) + (fields.fitsCommander ? 1 : 0) + (fields.minOwned ? 1 : 0)
  + (fields.mode === 'query' ? 0 : fields.groups.length + fields.rarities.length + (fields.colorMatch === 'all' ? 1 : 0)));
function resetFilters() {
  Object.assign(fields, { colors: [], colorMatch: 'within', multicolor: false, groups: [], rarities: [], mv: '', format: '', commanders: false, fitsCommander: false, minOwned: 0 });
}
const results = ref([]);
const total = ref(0);
// Forge's type words that finish the one being typed in the type field (the search's typeSuggestions, cardSearch.js).
const typeSuggestions = ref([]);
// A suggestion replaces the last word typed (deckEdit.typeOptions).
const typeOptions = computed(() => typeOptionsFor(fields.type, typeSuggestions.value));
const searching = ref(false);
function toggleColor(c) { fields.colors = toggle(fields.colors, c); }
const query = () => ({ ...fields });
async function runSearch(more = false) {
  searching.value = true;
  try {
    const m = await search(query(), more ? results.value.length : 0);
    if (!m) return;
    results.value = more ? [...results.value, ...m.cards] : m.cards;
    total.value = m.total;
    if (!more) typeSuggestions.value = m.typeSuggestions ?? [];
    queryError.value = '';
  } catch (e) {
    results.value = []; total.value = 0;
    if (fields.mode === 'query') queryError.value = e.message;
    else toast(e.message, 'error');
  }
  finally { searching.value = false; }
}
let searchTimer;
watch(() => [JSON.stringify(fields), deck.value?.kind, editor.check?.identity], () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => runSearch(), 250);
}, { immediate: true });
// The formats a search can keep to: the kind's own deck rules, then Forge's sanctioned formats.
const formats = computed(() => {
  const pools = (editor.check?.checks ?? []).filter(c => c.rules === 'cards').map(c => [c.format, c.name]);
  // Constructed allows every card; the other kinds have their own card pools (Commander's ban list...).
  const commons = deck.value.kind === 'commander' ? [['Duel Commander', 'Duel Commander'], ['PreDH', 'PreDH'], ['paupercommander', 'Pauper Commander'], ['pendragon', 'Pendragon']] : [];
  return [['', 'Any format'], ...(kind.value.commander ? [[deck.value.kind, kind.value.name], ...commons] : pools)];
});
watch(() => deck.value?.kind, () => { if (!formats.value.some(f => f[0] === fields.format)) fields.format = ''; });
// The formats the deck is for (deckFormats.js): the formats its kind offers, chosen in the header.
watch(() => deck.value?.kind, () => {
  const kept = formatsAfterKind(deck.value);
  if (kept.length !== (deck.value.formats ?? []).length) setFormats(deck.value, kept);
});
const formatsOpen = ref(false);
// Credits: the deck's authors and sources, free text, one per line (deckEdit.js creditsMessage cleans them).
const creditsOpen = ref(false);
const lines = key => computed({ get: () => (deck.value[key] ?? []).join('\n'), set: v => { deck.value[key] = v.split('\n'); } });
const authorsText = lines('authors');
const sourcesText = lines('sources');
// The For menu: the format families (deckFormats.FAMILIES), each opening to its formats to tick.
// The deck's kind follows its formats (kindForFormats); a format whose decks are another kind is
// greyed out while the deck is for one that isn't.
const family = ref(null);
watch(formatsOpen, o => { if (o) family.value = familyOf((deck.value.formats ?? [])[0])?.id ?? FAMILIES[0].id; });
const familyCodes = computed(() => FAMILIES.find(f => f.id === family.value)?.codes ?? []);
const tickedIn = f => (deck.value.formats ?? []).filter(c => f.codes.includes(c)).length;
const canTick = code => (deck.value.formats ?? []).includes(code) || compatible(code, deck.value.formats ?? []);
const blocker = code => formatName((deck.value.formats ?? []).find(c => !compatible(code, [c])));
function toggleFormat(code) {
  const next = toggled(deck.value.formats ?? [], code);
  const kind = kindForFormats(next, deck.value.kind);
  // The kind first, so its watch keeps the formats the new kind can be for.
  if (kind !== deck.value.kind) deck.value.kind = kind;
  setFormats(deck.value, next);
}
const formatsLabel = computed(() => (deck.value.formats ?? []).map(formatName).join(', ') || 'None yet');
// Each format the deck is for, with the server's check of it (deckCheck's targets).
const formatChecks = computed(() => editor.check?.targets ?? []);
// The format the deck is built for sets the search's card pool to that format's (deckEdit.targetPool).
watch(() => deck.value && targetOf(deck.value), t => { fields.format = targetPool(t) || (kind.value.commander ? deck.value.kind : ''); }, { immediate: true });

// ---------- The deck ----------
let checkTimer;
watch(() => deck.value && snapshot(deck.value), () => {
  clearTimeout(checkTimer);
  checkTimer = setTimeout(recheck, 350);
}, { immediate: true });
// Escape closes the panel or dialog on top.
function onKey(e) {
  if (e.key !== 'Escape') return;
  if (picking.value) picking.value = null;
  else if (pickingToken.value) pickingToken.value = null;
  else if (tokensOpen.value) tokensOpen.value = false;
  else if (textDialog.value) textDialog.value = null;
  else if (filtersOpen.value) filtersOpen.value = false;
  else if (legalOpen.value) legalOpen.value = false;
  else if (formatsOpen.value) formatsOpen.value = false;
  else if (creditsOpen.value) creditsOpen.value = false;
  else return;
  e.preventDefault();
}
window.addEventListener('keydown', onKey);
onBeforeUnmount(() => { clearTimeout(checkTimer); clearTimeout(searchTimer); window.removeEventListener('keydown', onKey); });
const checks = computed(() => checksFor(deck.value.kind, editor.check?.checks));
const deckRules = computed(() => checks.value.filter(c => c.rules === 'deck'));
const ours = computed(() => checks.value.filter(c => c.rules === 'format'));
// A Constructed deck's Creature Feature count (deckEdit.creatureLine).
const creatures = computed(() => targetOf(deck.value) === 'creaturefeature' ? creatureLine(editor.check?.creatureFeature) : null);
const pools = computed(() => checks.value.filter(c => c.rules === 'cards'));
const failing = computed(() => checks.value.filter(c => !c.legal));
// Forge's problem text: its first line, and the rest (a list of cards) folded away.
const firstLine = p => (p ?? '').split('\n')[0];
const rest = p => (p ?? '').split('\n').slice(1).join('\n').trim();
const SECTION_NAMES = { Commander: 'Commander', Main: 'Main deck', Sideboard: 'Sideboard' };
// A campaign deck takes only the cards its character owns (deckEdit.canTake).
const campaign = computed(() => deck.value.campaign ?? null);
// The key card its tile shows (Forge's KeyCards=): chosen from its own cards, or left to the server.
const keyChoices = computed(() => keyCardChoices(deck.value));
const keyCard = computed(() => keyCardOf(deck.value));
const isKey = c => keyCard.value != null && keyCard.value.toLowerCase() === c.name.toLowerCase();
function addTo(section, card) {
  if (!canTake(deck.value, card)) { toast(`${campaign.value.character} owns ${owned(deck.value, card.name)} ${card.name}.`, 'error'); return; }
  add(deck.value, section, card);
}
const others = s => sections.value.filter(x => x !== s);
// Right-click on a deck card moves one between the main deck and the sideboard (a commander to the main deck).
function swap(section, c) { move(deck.value, section, section === 'Main' ? 'Sideboard' : 'Main', keyOf(c)); }

// ---------- Layout ----------
const layout = ref(savedLayout());
watch(layout, v => saveLayout(v));
const deckOpen = ref(false);   // columns: the deck fills the screen, as Arena's deck toggle does
const mainCount = computed(() => count(deck.value, 'Main') + tokenCount(deck.value));
const size = computed(() => mainSize(deck.value.kind, editor.check?.checks, primaryCheck(deck.value, editor.check)));
const curveOf = computed(() => curve([...deck.value.sections.Main, ...(kind.value.commander ? deck.value.sections.Commander : [])]));
const curveTop = computed(() => Math.max(1, ...curveOf.value));
const deckColumns = computed(() => columns(deck.value.sections.Main));
const legalOpen = ref(false);
// The legality the deck bar shows: the format the deck is built for, else its kind's deck rules.
const ownCheck = computed(() => primaryCheck(deck.value, editor.check) ?? deckRules.value[0] ?? null);

// ---------- Preview, saving and leaving ----------
// The card under the pointer, shown large beside what it is over.
const preview = ref(null);
const previewAt = ref(null);  // { left, top }
const PW = 300, PH = 420;
function hover(c, e) {
  preview.value = c;
  const r = e.currentTarget.getBoundingClientRect();
  const left = r.right + 12 + PW <= window.innerWidth ? r.right + 12 : Math.max(8, r.left - 12 - PW);
  const top = Math.min(Math.max(8, r.top + r.height / 2 - PH / 2), window.innerHeight - PH - 8);
  previewAt.value = { left, top };
}
function unhover() { previewAt.value = null; }
const leaving = ref(false);
function back() {
  if (unsaved() && !leaving.value) { leaving.value = true; return; }
  leaveEditor();
}
const canSave = computed(() => !editor.busy && deck.value.name.trim() && unsaved());
const fromGallery = computed(() => !!editor.gallery);
const savedWhere = computed(() => keepsHere() ? 'Saved in this browser' : 'Saved');

// ---------- Printings ----------
// A deck row's set code opens every printing Forge has of the card; choosing one changes the row.
const picking = ref(null);  // { section, key, name, cards: null while loading }
async function pickPrinting(section, c) {
  picking.value = { section, key: keyOf(c), name: c.name, cards: null };
  const m = await printings(c.name);
  if (picking.value?.key === keyOf(c)) picking.value.cards = m ?? [];
}
function choosePrinting(p) {
  setPrinting(deck.value, picking.value.section, picking.value.key, p);
  picking.value = null;
}

// ---------- Token art ----------
// The tokens the deck's cards make (the server's deckCheck): one printing of each for the deck, shown
// for its tokens in games (deckEdit.tokenRows, the deck's tags on the server).
// A Horde deck also has tokens of its own, with a count of each (hordeTokens.js).
const tokens = computed(() => isHorde.value ? hordeTokenRows(deck.value, editor.allTokens, editor.check?.tokens) : tokenRows(editor.check?.tokens, deck.value));
const hordeRows = computed(() => isHorde.value ? tokens.value.filter(t => t.count) : []);
const tokenCard = t => ({ name: t.name, img: t.img, type: t.type ?? 'Token', text: t.text });
const tokensOpen = ref(false);
const pickingToken = ref(null);  // { script, name, printings: null while loading }
async function pickToken(t) {
  pickingToken.value = { script: t.script, name: t.name, printings: null };
  const m = await tokenPrintings(t.script);
  if (pickingToken.value?.script === t.script) pickingToken.value.printings = m?.printings ?? [];
}
function chooseToken(p) {
  chooseTokenArt(deck.value, pickingToken.value.script, p);
  pickingToken.value = null;
}

// ---------- Decklists as text ----------
// Import reads a pasted list with Forge's importer; Export writes the deck as Forge does.
const textDialog = ref(null);  // 'import' | 'export'
const importTextValue = ref('');
const importReplace = ref(true);
const importing = ref(false);
const importResult = ref(null);  // { cards, problems }
const exportPrintings = ref(false);
const exported = ref('');
function openImport() {
  importResult.value = null;
  importReplace.value = !deck.value.sections.Main.length && !deck.value.sections.Commander.length ? true : importReplace.value;
  textDialog.value = 'import';
}
async function runImport() {
  importing.value = true;
  try {
    importResult.value = await importText(importTextValue.value, { replace: importReplace.value });
    if (!importResult.value.problems.length) { textDialog.value = null; toast(`Imported ${importResult.value.cards} cards.`); importTextValue.value = ''; }
  } catch (e) { toast(e.message, 'error'); }
  finally { importing.value = false; }
}
if (editor.importing) { editor.importing = false; openImport(); }
async function openExport() {
  textDialog.value = 'export';
  await refreshExport();
}
async function refreshExport() {
  exported.value = '';
  try { exported.value = await exportText({ printings: exportPrintings.value }); }
  catch (e) { toast(e.message, 'error'); textDialog.value = null; }
}
async function copyExport() {
  try { await navigator.clipboard.writeText(exported.value); toast('Decklist copied.'); }
  catch { toast("Couldn't copy here. Select the text and copy it instead.", 'error'); }
}
function downloadExport() {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([exported.value], { type: 'text/plain' }));
  a.download = exportFileName(deck.value);
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
</script>

<template>
  <header class="mhead de-head">
    <button class="mback" @click="back"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>Decks</button>
    <input v-model="deck.name" class="de-name" placeholder="Deck name" aria-label="Deck name" maxlength="100">
    <span v-if="campaign" class="de-campaign"><img :src="fileUrl(campaign.portrait)" alt="" class="de-portrait" draggable="false" @error="e => e.target.remove()">{{ campaign.character }} · {{ campaign.label }}</span>
    <div v-if="!campaign" class="de-target">
      <button class="chip" :aria-expanded="formatsOpen" title="The formats this deck is for. The lobbies that take them list it, legal yet or not." @click="formatsOpen = !formatsOpen">
        For: {{ formatsLabel }}{{ deck.formatsSet ? '' : (deck.formats ?? []).length ? ' (by default)' : '' }}</button>
      <div v-if="formatsOpen" class="mpanel de-formatspop" role="group" aria-label="Formats this deck is for">
        <div class="msub">The formats this deck is for. It can be saved before it is legal in them.</div>
        <div class="de-fmenu">
          <div class="de-families" role="tablist" aria-label="Format families">
            <button v-for="f in FAMILIES" :key="f.id" role="tab" class="de-family" :class="{ on: family === f.id }" :aria-selected="family === f.id" @click="family = f.id">
              <span>{{ f.name }}</span><span v-if="tickedIn(f)" class="de-fcount">{{ tickedIn(f) }}</span>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
            </button>
          </div>
          <div class="de-fcodes" role="tabpanel" :aria-label="FAMILIES.find(f => f.id === family)?.name">
            <label v-for="code in familyCodes" :key="code" class="de-formatrow" :class="{ off: !canTick(code) }">
              <input type="checkbox" :checked="(deck.formats ?? []).includes(code)" :disabled="!canTick(code)" @change="toggleFormat(code)">
              <span>{{ formatName(code) }}</span>
              <span v-if="!canTick(code)" class="msub">not with {{ blocker(code) }}</span>
              <span v-else-if="formatChecks.find(c => c.format === code)" class="msub" :class="formatChecks.find(c => c.format === code).legal ? 'de-ok' : 'de-bad'">
                {{ formatChecks.find(c => c.format === code).legal ? '✓ legal' : '✗ not yet' }}</span>
            </label>
          </div>
        </div>
        <div v-if="!deck.formatsSet" class="msub">With none chosen, a deck is for the formats it is legal in, or its kind's while it is legal in none.</div>
        <div class="msub">A {{ kind.name }} deck. Untick its formats to make it another kind.</div>
        <button @click="formatsOpen = false">Done</button>
      </div>
    </div>
    <div v-if="!campaign" class="de-target">
      <button class="chip" :aria-expanded="creditsOpen" title="Who made this deck and where it comes from" @click="creditsOpen = !creditsOpen">{{ creditLine(deck) || 'Credits' }}</button>
      <div v-if="creditsOpen" class="mpanel de-formatspop de-creditspop" role="group" aria-label="Credits">
        <div class="msub">Shown under the deck's name. Write each however you like: a name, a handle, a site, an article, a link.</div>
        <label>Authors, one per line
          <textarea v-model="authorsText" rows="3" aria-label="Authors, one per line" placeholder="@wobbles"></textarea></label>
        <label>Sources, one per line
          <textarea v-model="sourcesText" rows="3" aria-label="Sources, one per line" placeholder="Horde Magic: An Open Source Project"></textarea></label>
        <button @click="creditsOpen = false">Done</button>
      </div>
    </div>
    <div class="mright">
      <span v-if="leaving" class="de-warn">Unsaved changes. <button @click="back">Leave anyway</button><button @click="leaving = false">Stay</button></span>
      <span v-else-if="editor.exists" class="de-warn">You already have a deck named {{ deck.name.trim() }}. <button @click="save({ replace: true })">Replace it</button><button @click="editor.exists = false">Rename</button></span>
      <span v-else-if="editor.closing" class="msub">Adventure is saving and closing…</span>
      <span v-else-if="campaign?.adventureOpen" class="de-warn">Adventure is open: its next save would undo a change made here.
        <button class="primary" :disabled="editor.busy" @click="closeAdventureAndSave">Save and close Adventure, then save</button></span>
      <span v-else class="msub">{{ editor.busy ? 'Saving…' : unsaved() ? (deck.id ? 'Unsaved changes' : 'Not saved yet') : savedWhere }}</span>
      <div class="mseg" role="group" aria-label="Layout">
        <button :class="{ on: layout === 'columns' }" :aria-pressed="layout === 'columns'" title="Cards above, the deck in columns" @click="layout = 'columns'">Columns</button>
        <button :class="{ on: layout === 'list' }" :aria-pressed="layout === 'list'" title="Cards beside the deck as a list" @click="layout = 'list'">List</button>
      </div>
      <button v-if="!campaign" @click="openImport">Import…</button>
      <button @click="openExport">Export…</button>
      <button v-if="!campaign" :disabled="!tokens.length && !isHorde" :title="isHorde ? 'The tokens in this Horde deck: how many of each, and their art' : tokens.length ? 'The art of the tokens this deck makes' : 'This deck makes no tokens'" @click="tokensOpen = true">Tokens{{ tokens.length ? ` (${tokens.length})` : '' }}…</button>
      <button v-if="!campaign?.adventureOpen" :class="{ primary: !fromGallery }" :disabled="!canSave" @click="save()">Save</button>
      <button v-if="fromGallery && !campaign?.adventureOpen" class="primary" :disabled="editor.busy || !deck.name.trim()" title="Save the deck and choose it" @click="useDeck()">Use this deck</button>
    </div>
  </header>

  <div class="de-filters" aria-label="Find cards">
    <div class="mseg" role="group" aria-label="Search by">
      <button :class="{ on: fields.mode === 'fields' }" :aria-pressed="fields.mode === 'fields'" title="Search with the fields and buttons" @click="fields.mode = 'fields'">Fields</button>
      <button :class="{ on: fields.mode === 'query' }" :aria-pressed="fields.mode === 'query'" title="Type a search in Scryfall's syntax" @click="fields.mode = 'query'">Query</button>
    </div>
    <template v-if="fields.mode === 'query'">
      <input v-model="fields.query" type="search" class="de-query" :class="{ bad: queryError }" placeholder='t:elf c:g mv<=3 o:"draw a card" -t:legendary' aria-label="Search query" autocomplete="off" spellcheck="false" :title="QUERY_HELP">
    </template>
    <template v-else>
    <input v-model="fields.text" type="search" class="de-text-search" placeholder="Name, type or rules text" aria-label="Search cards">
    <input v-model="fields.type" type="search" class="de-type-search" placeholder="Type: Elf, Human Wizard, !Shapeshifter…" aria-label="Card type or subtype" list="de-type-options" autocomplete="off"
      title="Whole words of the type line, as printed. A word after ! leaves cards of that type out: Elf !Warrior.">
    <datalist id="de-type-options"><option v-for="o in typeOptions" :key="o" :value="o" /></datalist>
    <div class="de-pips" role="group" aria-label="Colours">
      <button v-for="[c, name] in COLORS" :key="c" class="cpip" :class="fields.colors.includes(c) ? ['mpip', c] : ''" :title="name" :aria-label="name" :aria-pressed="fields.colors.includes(c)" @click="toggleColor(c)">{{ c }}</button>
      <button class="cpip de-multi" :class="{ on: fields.multicolor }" title="Multicoloured" aria-label="Multicoloured" :aria-pressed="fields.multicolor" @click="fields.multicolor = !fields.multicolor">M</button>
    </div>
    <div class="de-pips" role="group" aria-label="Mana value">
      <button v-for="v in MV" :key="v" class="cpip de-mv" :class="{ on: fields.mv === v }" :title="`Mana value ${v}`" :aria-pressed="fields.mv === v" @click="fields.mv = fields.mv === v ? '' : v">{{ v }}</button>
    </div>
    </template>
    <button class="de-fbtn" :class="{ on: filtersOn }" :aria-expanded="filtersOpen" @click="filtersOpen = true">Filters<template v-if="filtersOn"> · {{ filtersOn }}</template></button>
    <span v-if="fields.mode === 'query' && queryError" class="de-qerror" role="alert">{{ queryError }}</span>
    <span v-else class="msub">{{ searching ? 'Searching…' : campaign ? (fields.minOwned ? `${total} ${campaign.character} owns ${fields.minOwned} or more of` : `${total} in ${campaign.character}'s collection, and basic lands`) : `${total} cards` }}</span>
  </div>

  <div class="mbody de-body" :class="layout">
    <section v-show="layout === 'list' || !deckOpen" class="de-search" aria-label="Cards">
      <div v-if="!results.length && !searching" class="mempty">No card matches.</div>
      <div v-else class="de-results">
        <div v-for="c in results" :key="c.name" class="de-card">
          <button class="de-img" :title="c.name" @click="addTo('Main', c)" @contextmenu.prevent="addTo('Sideboard', c)" @mouseenter="hover(c, $event)" @mouseleave="unhover">
            <CardArt :card="c" lazy />
            <span v-if="campaign" class="de-owned" :class="{ out: !canTake(deck, c) }">{{ isBasic(c) ? `${copies(deck, c.name)} · free` : `${copies(deck, c.name)}/${owned(deck, c.name)}` }}</span>
            <span v-else-if="copies(deck, c.name)" class="de-have">{{ copies(deck, c.name) }}</span>
          </button>
          <button v-if="kind.commander" class="de-cmd" @click="addTo('Commander', c)">Commander</button>
        </div>
        <button v-if="results.length < total" class="de-more" :disabled="searching" @click="runSearch(true)">More ({{ total - results.length }} left)</button>
      </div>
      <div class="msub de-hint">Click a card to add it, right-click to add it to the sideboard.</div>
    </section>

    <section class="mpanel de-deck" aria-label="The deck">
      <div class="de-deckbar">
        <button v-if="layout === 'columns'" class="de-expand" :aria-pressed="deckOpen" :title="deckOpen ? 'Show the cards' : 'Show the deck full-screen'" @click="deckOpen = !deckOpen">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="deckOpen ? 'M6 9l6 6 6-6' : 'M6 15l6-6 6 6'" /></svg>
        </button>
        <div class="de-count">
          <strong>{{ sizeLabel(mainCount, size) }}</strong>
          <span class="msub">{{ kind.commander ? 'main deck' : 'cards' }}<template v-if="kind.commander"> · {{ count(deck, 'Commander') }} commander</template><template v-if="count(deck, 'Sideboard')"> · {{ count(deck, 'Sideboard') }} sideboard</template></span>
        </div>
        <div v-if="creatures" class="de-count de-cf" :class="{ ok: creatures.ok }" title="Creature Feature: at least half creature cards, two thirds of those sharing a creature type">
          <strong>{{ creatures.creatures }}</strong>
          <span class="msub">{{ creatures.shared }}</span>
        </div>
        <button v-if="deck.kind === 'hordedeck' && deck.horde" class="de-count de-hordebtn" :title="deckRulesLines(deck.horde).join(' · ')" @click="hordeOpen = true">
          <strong>Horde rules</strong>
          <span class="msub">{{ deckRulesLines(deck.horde)[0] }}</span>
        </button>
        <div v-if="!campaign" class="de-count de-value" :title="editor.check?.pricesProblem ? `Prices: ${editor.check.pricesProblem}` : 'What the deck is worth, by Scryfall\'s prices for its printings (US dollars)'">
          <strong>{{ editor.check?.value != null ? money(editor.check.value) : '—' }}</strong>
          <span class="msub">value</span>
        </div>
        <label v-if="!campaign" class="de-count de-key" title="The card its tile shows. Automatic: the commander, else its costliest creature.">
          <select :value="keyCard ?? ''" aria-label="Key card" @change="setKeyCard(deck, $event.target.value || null)">
            <option value="">Automatic</option>
            <option v-for="c in keyChoices" :key="c.name" :value="c.name">{{ c.name }}</option>
          </select>
          <span class="msub">key card</span>
        </label>
        <div class="de-curve" :title="`Mana curve: ${curveOf.map((n, i) => `${i === 7 ? '7+' : i}: ${n}`).join(', ')}`" aria-hidden="true">
          <span v-for="(n, i) in curveOf" :key="i" class="de-bar"><span :style="{ height: `${(n / curveTop) * 100}%` }"></span><small>{{ i === 7 ? '7+' : i }}</small></span>
        </div>
        <div class="de-legalwrap">
          <button class="chip de-legal" :class="!editor.check ? '' : ownCheck?.legal ? 'ok' : 'bad'" :aria-expanded="legalOpen" @click="legalOpen = !legalOpen">
            <template v-if="!editor.check">Checking…</template>
            <template v-else-if="ownCheck">{{ ownCheck.legal ? '✓' : '✗' }} {{ ownCheck.legal ? `Legal in ${ownCheck.name}` : `Not legal in ${ownCheck.name}` }}</template>
            <template v-else>Legality</template>
          </button>
          <div v-if="legalOpen" class="mpanel de-legalpop" aria-label="Legality">
            <div class="de-sechead"><span>Legality</span><span class="msub">by Forge{{ formatChecks.some(t => ['paupercommander', 'pendragon', 'creaturefeature'].includes(t.format)) ? ', and our checks for our formats' : '' }}</span></div>
            <details v-for="t in formatChecks" :key="t.format" class="de-problem" :open="!t.legal">
              <summary><strong>For {{ t.name }}:</strong> {{ t.legal ? 'legal' : firstLine(t.problem) }}</summary>
              <div v-if="!t.legal && rest(t.problem)">{{ rest(t.problem) }}</div>
            </details>
            <div class="de-checks" aria-label="Deck rules">
              <span v-for="c in deckRules" :key="c.format" class="chip de-legal" :class="c.legal ? 'ok' : 'bad'" :title="c.problem ?? 'Legal'">{{ c.legal ? '✓' : '✗' }} {{ c.name }}</span>
            </div>
            <template v-if="ours.length">
              <div class="msub">Our formats</div>
              <div class="de-checks" aria-label="Our formats">
                <span v-for="c in ours" :key="c.format" class="chip de-legal" :class="c.legal ? 'ok' : 'bad'" :title="c.problem ?? 'Legal'">{{ c.legal ? '✓' : '✗' }} {{ c.name }}</span>
              </div>
            </template>
            <template v-if="pools.length">
              <div class="msub">Cards allowed in</div>
              <div class="de-checks" aria-label="Card pools">
                <span v-for="c in pools" :key="c.format" class="chip de-legal" :class="c.legal ? 'ok' : 'bad'" :title="c.problem ?? 'Every card is allowed'">{{ c.legal ? '✓' : '✗' }} {{ c.name }}</span>
              </div>
            </template>
            <details v-for="c in failing" :key="c.format" class="de-problem" open>
              <summary><strong>{{ c.name }}:</strong> {{ firstLine(c.problem) }}</summary>
              <div v-if="rest(c.problem)">{{ rest(c.problem) }}</div>
            </details>
          </div>
        </div>
      </div>

      <!-- Columns: the commander, or a Horde's tokens, then the main deck by mana value, lands, and the sideboard. -->
      <div v-if="layout === 'columns'" class="de-cols">
        <div v-if="kind.commander" class="de-col de-cmdcol">
          <div class="de-colhead">Commander</div>
          <div v-if="!deck.sections.Commander.length" class="de-none">Press Commander under a card.</div>
          <button v-for="c in deck.sections.Commander" :key="keyOf(c)" class="de-cmdcard" :title="`${c.name}: click to take out`"
            @click="remove(deck, 'Commander', keyOf(c))" @contextmenu.prevent="swap('Commander', c)" @mouseenter="hover(c, $event)" @mouseleave="unhover">
            <CardArt :card="c" />
          </button>
        </div>
        <div v-if="hordeRows.length" class="de-col">
          <div class="de-colhead">Tokens <span>{{ tokenCount(deck) }}</span></div>
          <div v-for="t in hordeRows" :key="t.script" class="de-strip" :class="t.colors?.length > 1 ? 'multi' : t.colors || 'C'" @mouseenter="hover(tokenCard(t), $event)" @mouseleave="unhover">
            <button class="de-stripname" :title="`${t.name} token: click to take one out`" @click="setToken(deck, t.script, t.count - 1)">
              <span v-if="t.count > 1" class="de-n">{{ t.count }}</span><span class="de-cname">{{ t.name }}</span><span class="msub">{{ t.pt }}</span>
            </button>
            <span class="de-tools">
              <button :aria-label="`One more ${t.name} token`" @click="setToken(deck, t.script, t.count + 1)">+</button>
              <button :title="`${t.name} token: choose a printing`" @click="pickToken(t)">{{ t.set || '—' }}</button>
            </span>
          </div>
        </div>
        <div v-if="!deckColumns.length" class="de-col de-none">Click a card above to add it.<template v-if="isHorde"> The Horde's tokens are under Tokens….</template></div>
        <div v-for="col in deckColumns" :key="col.id" class="de-col">
          <div class="de-colhead">{{ col.label }} <span>{{ col.count }}</span></div>
          <div v-for="c in col.cards" :key="keyOf(c)" class="de-strip" :class="c.colors?.length > 1 ? 'multi' : c.colors || 'C'"
            @mouseenter="hover(c, $event)" @mouseleave="unhover">
            <button class="de-stripname" :title="`${c.name}${priceOf(editor.check, c) != null ? ` · ${money(priceOf(editor.check, c))} each` : ''}: click to take one out, right-click to move one to the sideboard`" @click="remove(deck, 'Main', keyOf(c))" @contextmenu.prevent="swap('Main', c)">
              <span v-if="c.count > 1" class="de-n">{{ c.count }}</span><span class="de-cname">{{ c.name }}<span v-if="isKey(c)" class="de-keystar" title="Key card"> ★</span></span>
              <span class="de-cost"><span v-for="(sym, i) in costSymbols(c.cost)" :key="i" class="mpip de-sym" :class="'WUBRG'.includes(sym) && sym.length === 1 ? sym : 'plain'">{{ sym }}</span></span>
            </button>
            <span class="de-tools">
              <button :aria-label="`One more ${c.name}`" :disabled="!canTake(deck, c)" @click="addTo('Main', c)">+</button>
              <button :title="`${c.name}: choose a printing`" @click="pickPrinting('Main', c)">{{ c.set || '—' }}</button>
            </span>
          </div>
        </div>
        <div v-if="deck.sections.Sideboard.length" class="de-col de-sidecol">
          <div class="de-colhead">Sideboard <span>{{ count(deck, 'Sideboard') }}</span></div>
          <div v-for="c in [...deck.sections.Sideboard].sort((a, b) => (a.mv ?? 0) - (b.mv ?? 0) || a.name.localeCompare(b.name))" :key="keyOf(c)" class="de-strip" :class="c.colors?.length > 1 ? 'multi' : c.colors || 'C'"
            @mouseenter="hover(c, $event)" @mouseleave="unhover">
            <button class="de-stripname" :title="`${c.name}${priceOf(editor.check, c) != null ? ` · ${money(priceOf(editor.check, c))} each` : ''}: click to take one out, right-click to move one to the main deck`" @click="remove(deck, 'Sideboard', keyOf(c))" @contextmenu.prevent="swap('Sideboard', c)">
              <span v-if="c.count > 1" class="de-n">{{ c.count }}</span><span class="de-cname">{{ c.name }}<span v-if="isKey(c)" class="de-keystar" title="Key card"> ★</span></span>
              <span class="de-cost"><span v-for="(sym, i) in costSymbols(c.cost)" :key="i" class="mpip de-sym" :class="'WUBRG'.includes(sym) && sym.length === 1 ? sym : 'plain'">{{ sym }}</span></span>
            </button>
            <span class="de-tools">
              <button :aria-label="`One more ${c.name}`" :disabled="!canTake(deck, c)" @click="addTo('Sideboard', c)">+</button>
              <button :title="`${c.name}: choose a printing`" @click="pickPrinting('Sideboard', c)">{{ c.set || '—' }}</button>
            </span>
          </div>
        </div>
      </div>

      <!-- List: each section by card group, with counts. -->
      <div v-else class="de-list">
        <div v-if="hordeRows.length" class="de-section">
          <div class="de-sechead"><span>Tokens</span><span>{{ tokenCount(deck) }}</span></div>
          <div v-for="t in hordeRows" :key="t.script" class="de-row" @mouseenter="hover(tokenCard(t), $event)" @mouseleave="unhover">
            <button class="de-step" :aria-label="`One fewer ${t.name} token`" @click="setToken(deck, t.script, t.count - 1)">−</button>
            <span class="de-rcount">{{ t.count }}</span>
            <button class="de-step" :aria-label="`One more ${t.name} token`" @click="setToken(deck, t.script, t.count + 1)">+</button>
            <span class="de-cname">{{ t.name }} <span class="msub">{{ t.pt }}</span></span>
            <button class="de-set" :title="`${t.name} token: choose a printing`" @click="pickToken(t)">{{ t.set || '—' }}</button>
          </div>
        </div>
        <div v-for="s in sections" :key="s" class="de-section">
          <div class="de-sechead"><span>{{ SECTION_NAMES[s] }}</span><span>{{ count(deck, s) }}</span></div>
          <div v-if="!deck.sections[s].length" class="de-none">{{ s === 'Commander' ? 'Press Commander under a card.' : s === 'Main' ? 'Click a card on the left to add it.' : 'Right-click a card to add it here.' }}</div>
          <div v-for="g in grouped(deck.sections[s])" :key="g.group" class="de-group">
            <div class="de-grouphead">{{ g.label }} · {{ g.count }}</div>
            <div v-for="c in g.cards" :key="keyOf(c)" class="de-row" @mouseenter="hover(c, $event)" @mouseleave="unhover">
              <button class="de-step" :aria-label="`One fewer ${c.name}`" @click="remove(deck, s, keyOf(c))">−</button>
              <span class="de-rcount">{{ c.count }}</span>
              <button class="de-step" :aria-label="`One more ${c.name}`" :disabled="!canTake(deck, c)" @click="addTo(s, c)">+</button>
              <span class="de-cname">{{ c.name }}<span v-if="isKey(c)" class="de-keystar" title="Key card"> ★</span></span>
              <button class="de-set" :title="`${c.name}: choose a printing`" @click="pickPrinting(s, c)">{{ c.set || '—' }}</button>
              <span class="de-price" :title="'One copy, by Scryfall\'s price for this printing'">{{ priceOf(editor.check, c) != null ? money(priceOf(editor.check, c)) : '' }}</span>
              <span class="de-cost"><span v-for="(sym, i) in costSymbols(c.cost)" :key="i" class="mpip de-sym" :class="'WUBRG'.includes(sym) && sym.length === 1 ? sym : 'plain'">{{ sym }}</span></span>
              <span class="de-moves">
                <button v-for="o in others(s)" :key="o" class="de-move" :title="`Move one to ${SECTION_NAMES[o]}`" @click="move(deck, s, o, keyOf(c))">{{ o === 'Main' ? 'Main' : o === 'Sideboard' ? 'Side' : 'Cmdr' }}</button>
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  </div>

  <div v-if="preview && previewAt" class="de-float" :style="{ left: `${previewAt.left}px`, top: `${previewAt.top}px` }" aria-hidden="true">
    <CardArt :key="keyOf(preview)" :card="preview" />
  </div>

  <div v-if="filtersOpen" class="de-overlay" @click.self="filtersOpen = false">
    <div class="mpanel de-dialog de-adv" role="dialog" aria-label="Filters">
      <div class="de-sechead"><span>Filters</span><span><button @click="resetFilters">Reset</button> <button class="primary" @click="filtersOpen = false">Done</button></span></div>
      <div class="de-advgrid">
        <fieldset v-if="fields.mode === 'query' && kind.commander">
          <legend>Commander</legend>
          <label v-if="editor.check?.identity != null" class="de-check"><input v-model="fields.fitsCommander" type="checkbox"> Fits the commander's colour identity</label>
          <label class="de-check"><input v-model="fields.commanders" type="checkbox"> Commanders only</label>
        </fieldset>
        <fieldset v-if="fields.mode !== 'query'">
          <legend>Colours</legend>
          <div class="de-pips">
            <button v-for="[c, name] in COLORS" :key="c" class="cpip" :class="fields.colors.includes(c) ? ['mpip', c] : ''" :aria-label="name" :aria-pressed="fields.colors.includes(c)" @click="toggleColor(c)">{{ c }}</button>
            <button class="cpip de-multi" :class="{ on: fields.multicolor }" aria-label="Multicoloured" :aria-pressed="fields.multicolor" @click="fields.multicolor = !fields.multicolor">M</button>
          </div>
          <label class="de-check"><input v-model="fields.colorMatch" type="radio" value="within"> Cards of the chosen colours only</label>
          <label class="de-check"><input v-model="fields.colorMatch" type="radio" value="all"> Cards with every chosen colour</label>
          <label v-if="kind.commander && editor.check?.identity != null" class="de-check"><input v-model="fields.fitsCommander" type="checkbox"> Fits the commander's colour identity</label>
        </fieldset>
        <fieldset v-if="fields.mode !== 'query'">
          <legend>Mana value</legend>
          <div class="de-pips">
            <button v-for="v in MV" :key="v" class="cpip de-mv" :class="{ on: fields.mv === v }" :aria-pressed="fields.mv === v" @click="fields.mv = fields.mv === v ? '' : v">{{ v }}</button>
          </div>
        </fieldset>
        <fieldset v-if="campaign">
          <legend>Collected</legend>
          <div class="de-chips">
            <button v-for="n in [0, 1, 2, 3, 4]" :key="n" class="chip" :class="{ on: fields.minOwned === n }" :aria-pressed="fields.minOwned === n" @click="fields.minOwned = n">{{ n ? `${n}+ owned` : 'Any' }}</button>
          </div>
        </fieldset>
        <fieldset v-if="fields.mode !== 'query'">
          <legend>Rarity</legend>
          <div class="de-chips">
            <button v-for="[v, n] in RARITIES" :key="v" class="chip" :class="{ on: fields.rarities.includes(v) }" :aria-pressed="fields.rarities.includes(v)" @click="fields.rarities = toggle(fields.rarities, v)">{{ n }}</button>
          </div>
        </fieldset>
        <fieldset v-if="fields.mode !== 'query'">
          <legend>Type</legend>
          <div class="de-chips">
            <button v-for="[v, n] in GROUP_CHOICES" :key="v" class="chip" :class="{ on: fields.groups.includes(v) }" :aria-pressed="fields.groups.includes(v)" @click="fields.groups = toggle(fields.groups, v)">{{ n }}</button>
          </div>
          <label v-if="kind.commander" class="de-check"><input v-model="fields.commanders" type="checkbox"> Commanders only</label>
        </fieldset>
        <fieldset>
          <legend>Alchemy</legend>
          <label class="de-check"><input v-model="fields.alchemy" type="checkbox"> Include Alchemy's rebalanced cards (A-), listed after the others</label>
        </fieldset>
        <fieldset>
          <legend>Format</legend>
          <div class="de-chips">
            <button v-for="[v, n] in formats" :key="v" class="chip" :class="{ on: fields.format === v }" :aria-pressed="fields.format === v" @click="fields.format = v">{{ v === '' ? n : `Legal in ${n}` }}</button>
          </div>
        </fieldset>
      </div>
      <div class="msub">{{ searching ? 'Searching…' : `${total} cards` }}</div>
    </div>
  </div>

  <div v-if="tokensOpen && !pickingToken" class="de-overlay" @click.self="tokensOpen = false">
    <HordeTokens v-if="isHorde" :deck="deck" :rows="tokens" :all="editor.allTokens" @art="pickToken" @close="tokensOpen = false" />
    <div v-else class="mpanel de-dialog" role="dialog" aria-label="Token art">
      <div class="de-sechead"><span>Tokens</span><button @click="tokensOpen = false">Close</button></div>
      <div class="msub">The tokens this deck's cards make. Choose the art each is shown with in your games.</div>
      <div class="de-printings">
        <button v-for="t in tokens" :key="t.script" class="de-printing" @click="pickToken(t)">
          <CardArt :card="{ name: t.name, img: t.img, type: 'Token' }" :alt="t.name" lazy />
          <span>{{ t.name }}</span>
          <span class="msub">{{ t.set ? `${t.set} · ${t.number}` : "Forge's choice" }}</span>
        </button>
      </div>
    </div>
  </div>

  <div v-if="pickingToken" class="de-overlay" @click.self="pickingToken = null">
    <div class="mpanel de-dialog" role="dialog" :aria-label="`Printings of the ${pickingToken.name} token`">
      <div class="de-sechead"><span>{{ pickingToken.name }} token</span><span><button @click="chooseToken(null)">Forge's choice</button> <button @click="pickingToken = null">Back</button></span></div>
      <div v-if="!pickingToken.printings" class="msub">Loading printings…</div>
      <div v-else class="msub">{{ pickingToken.printings.length }} printings in Forge. Click one to use it for this deck's {{ pickingToken.name }} tokens.</div>
      <div class="de-printings">
        <button v-for="p in pickingToken.printings ?? []" :key="`${p.set}|${p.number}`" class="de-printing" :class="{ on: deck.tokenArt?.[pickingToken.script]?.set === p.set && deck.tokenArt?.[pickingToken.script]?.number === p.number }" @click="chooseToken(p)">
          <CardArt :card="{ name: pickingToken.name, img: p.img, type: 'Token' }" :alt="`${pickingToken.name}, ${p.setName ?? p.set}`" lazy />
          <span>{{ p.setName ?? p.set }}</span>
          <span class="msub">{{ p.set }} · {{ p.number }}<template v-if="p.released"> · {{ p.released.slice(0, 4) }}</template></span>
        </button>
      </div>
    </div>
  </div>

  <div v-if="picking" class="de-overlay" @click.self="picking = null">
    <div class="mpanel de-dialog" role="dialog" :aria-label="`Printings of ${picking.name}`">
      <div class="de-sechead"><span>{{ picking.name }}</span><button @click="picking = null">Close</button></div>
      <div v-if="!picking.cards" class="msub">Loading printings…</div>
      <div v-else class="msub">{{ picking.cards.length }} printings in Forge. Click one to use it for these copies.</div>
      <div class="de-printings">
        <button v-for="p in picking.cards ?? []" :key="keyOf(p)" class="de-printing" :class="{ on: keyOf(p) === picking.key }" @click="choosePrinting(p)" @mouseenter="hover(p, $event)" @mouseleave="unhover">
          <CardArt :card="p" :alt="`${p.flavorName ?? p.name}, ${p.setName ?? p.set}`" lazy />
          <span>{{ p.setName ?? p.set }}<template v-if="p.flavorName">: {{ p.flavorName }}</template></span>
          <span class="msub">{{ p.set }}<template v-if="p.number"> · {{ p.number }}</template><template v-if="p.released"> · {{ p.released.slice(0, 4) }}</template></span>
        </button>
      </div>
    </div>
  </div>

  <div v-if="textDialog" class="de-overlay" @click.self="textDialog = null">
    <div class="mpanel de-dialog de-text" role="dialog" :aria-label="textDialog === 'import' ? 'Import a decklist' : 'Export the deck'">
      <template v-if="textDialog === 'import'">
        <div class="de-sechead"><span>Import a decklist</span><button @click="textDialog = null">Close</button></div>
        <div class="msub">Paste a list from Forge, MTG Arena, MTGO, Moxfield, MTGGoldfish or most other sites. Forge reads it.</div>
        <textarea v-model="importTextValue" rows="14" placeholder="4 Lightning Bolt&#10;4 Llanowar Elves (M19) 314&#10;&#10;Sideboard&#10;2 Naturalize" aria-label="Decklist"></textarea>
        <div class="de-choice">
          <label class="de-check"><input v-model="importReplace" type="radio" :value="true"> Replace the deck's cards</label>
          <label class="de-check"><input v-model="importReplace" type="radio" :value="false"> Add to the deck</label>
        </div>
        <div v-if="importResult" class="de-import">
          <div>Imported {{ importResult.cards }} cards. Forge didn't use these lines as written:</div>
          <ul><li v-for="(p, i) in importResult.problems" :key="i"><strong>{{ p.line }}</strong><template v-if="p.message"> · {{ p.message }}</template></li></ul>
        </div>
        <div class="de-buttons">
          <button v-if="importResult" @click="textDialog = null">Done</button>
          <button class="primary" :disabled="importing || !importTextValue.trim()" @click="runImport">{{ importing ? 'Importing…' : 'Import' }}</button>
        </div>
      </template>
      <template v-else>
        <div class="de-sechead"><span>Export the deck</span><button @click="textDialog = null">Close</button></div>
        <label class="de-check"><input v-model="exportPrintings" type="checkbox" @change="refreshExport"> With each card's printing (Forge reads it back as it is)</label>
        <textarea :value="exported" rows="16" readonly aria-label="Decklist" @focus="e => e.target.select()"></textarea>
        <div class="de-buttons">
          <button :disabled="!exported" @click="downloadExport">Download .txt</button>
          <button class="primary" :disabled="!exported" @click="copyExport">Copy</button>
        </div>
      </template>
    </div>
  </div>
  <div v-if="hordeOpen && deck.horde" class="veil" @click.self="hordeOpen = false"><HordeDeckRules :rules="deck.horde" @close="hordeOpen = false" /></div>
</template>

<style scoped>
.de-head { padding-bottom: 4px; }
.de-name { font-size: 20px; min-width: 220px; flex: 0 1 340px; }
.de-creditspop label { display: grid; gap: 4px; }
.de-creditspop textarea { width: 100%; font: inherit; }
.de-target { position: relative; display: flex; align-items: center; gap: 6px; white-space: nowrap; }
.de-formatspop { position: absolute; top: calc(100% + 6px); left: 0; z-index: 30; display: flex; flex-direction: column; gap: 8px; width: 520px; max-width: calc(100vw - 40px); padding: 12px; white-space: normal; }
.de-fmenu { display: grid; grid-template-columns: 180px 1fr; gap: 10px; min-height: 300px; }
.de-families { display: flex; flex-direction: column; gap: 4px; border-right: 1px solid var(--m-line); padding-right: 10px; }
.mui .de-family { display: flex; align-items: center; gap: 8px; justify-content: space-between; text-align: left; min-height: 44px; }
.de-family span:first-child { flex: 1; }
.mui .de-family.on { border-color: var(--m-accent); color: var(--m-accent); }
.de-fcount { min-width: 20px; height: 20px; border-radius: 10px; background: var(--m-accent); color: var(--m-on-accent); font-size: 12px; font-weight: 700; display: grid; place-items: center; }
.de-fcodes { display: flex; flex-direction: column; gap: 2px; }
.de-formatrow.off { opacity: .5; }
.de-formatrow { display: flex; align-items: center; gap: 8px; }
.de-formatrow .msub { margin-left: auto; }
.de-ok { color: var(--ok, #6aa84f); }
.de-bad { color: var(--bad, #c0504d); }
.de-warn { display: inline-flex; gap: 8px; align-items: center; font-size: 14px; color: var(--m-soft); }
.mui .mseg button { min-height: 40px; padding: 0 12px; border: none; border-radius: 0; }
.de-filters { display: flex; flex-wrap: wrap; gap: 10px 16px; align-items: center; padding: 12px 40px 0; }
.de-text-search { flex: 0 1 280px; }
.de-type-search { flex: 0 1 220px; }
.de-query { flex: 1 1 420px; font-family: var(--mono, ui-monospace, monospace); }
.de-query.bad { outline: 1px solid var(--bad, #c0504d); }
.de-qerror { color: var(--bad, #c0504d); font-size: .85em; flex: 1 1 100%; }
.de-pips { display: flex; gap: 5px; flex-wrap: wrap; }
.mui .de-pips .cpip { width: 34px; height: 34px; min-height: 34px; font-size: 13px; }
.mui .de-pips .cpip.on { background: var(--m-accent); border-color: var(--m-accent); color: var(--m-on-accent); }
.mui .de-multi { background: transparent; }
.mui .de-multi.on { background: linear-gradient(135deg, #e9e2c8, #4a8fd6, #6b6075, #d0573f, #4f9a5a) !important; color: #12100e !important; }
.mui .de-fbtn { min-height: 38px; }
.mui .de-fbtn.on { border-color: var(--m-accent); }
.de-check { display: inline-flex; gap: 6px; align-items: center; font-size: 14px; color: var(--m-soft); }

.de-body { gap: 14px; padding-top: 12px; flex-direction: column; }
.de-body.list { flex-direction: row; }
.de-search { flex: 1 1 50%; min-height: 0; min-width: 0; display: flex; flex-direction: column; gap: 6px; }
.de-results { flex: 1; min-height: 0; overflow-y: auto; display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 10px; align-content: start; padding: 2px; }
.de-body.list .de-results { grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); }
.de-hint { font-size: 12px; }
.de-card { display: flex; flex-direction: column; gap: 4px; }
.de-img { position: relative; padding: 0; border: none; background: var(--m-panel); border-radius: 8px; aspect-ratio: 5/7; overflow: hidden; cursor: pointer; }
.mui .de-img { padding: 0; min-height: 0; border: none; }
.de-img .cart { height: 100%; }
.de-have { position: absolute; top: 6px; right: 6px; min-width: 24px; height: 24px; border-radius: 12px; background: var(--m-accent); color: #111; font-weight: 700; font-size: 13px; display: grid; place-items: center; padding: 0 6px; }
.mui .de-cmd { font-size: 12px; padding: 3px 6px; min-height: 28px; }
.de-owned { position: absolute; left: 50%; transform: translateX(-50%); bottom: 6px; padding: 1px 9px; border-radius: 10px; background: rgba(10, 10, 14, .85); color: #f0e3c2; font-size: 12px; font-weight: 700; }
.de-owned.out { color: #f0a090; }
.de-campaign { display: inline-flex; align-items: center; gap: 8px; color: var(--m-soft); font-size: 14px; }
.de-portrait { width: 32px; height: 32px; image-rendering: pixelated; border-radius: 6px; background: var(--m-panel2); }
.de-more { grid-column: 1 / -1; }

.de-deck { flex: 1 1 50%; min-height: 0; min-width: 0; display: flex; flex-direction: column; padding: 10px 12px; gap: 8px; }
.de-body.list .de-deck { flex: 0 0 clamp(300px, 30vw, 420px); }
.de-deckbar { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; }
.mui .de-expand { min-height: 34px; width: 40px; padding: 0; display: grid; place-items: center; }
.de-count strong { font-family: var(--m-display); font-size: 20px; margin-right: 6px; }
.de-curve { display: flex; align-items: flex-end; gap: 3px; height: 36px; }
.de-bar { width: 12px; height: 100%; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; }
.de-bar span { width: 100%; background: var(--m-accent); border-radius: 2px 2px 0 0; min-height: 1px; }
.de-bar small { font-size: 9px; color: var(--m-dim); line-height: 1.2; }
.de-legalwrap { position: relative; margin-left: auto; }
.mui .de-legal { min-height: 34px; font-size: 13px; }
.de-legal.ok { border-color: #4f9a5a; }
.de-legal.bad { border-color: #d0573f; }
.de-legalpop { position: absolute; right: 0; top: calc(100% + 6px); width: min(420px, 80vw); max-height: 60vh; overflow-y: auto; padding: 14px; display: flex; flex-direction: column; gap: 10px; z-index: 30; box-shadow: 0 10px 30px rgba(0, 0, 0, .5); }
.de-checks { display: flex; flex-wrap: wrap; gap: 6px; }
.de-price { flex: none; text-align: right; font-size: 12px; color: var(--m-soft); font-variant-numeric: tabular-nums; }
.de-limits ul { margin: 4px 0; padding-left: 18px; font-size: 13px; color: var(--m-soft); }
.de-exception { color: var(--m-accent); }
.de-key select { max-width: 170px; font: inherit; font-weight: 700; font-size: 13px; color: inherit; background: transparent; border: 0; padding: 0; cursor: pointer; }
.de-keystar { color: var(--accent); }
.de-cf strong { font-size: 14px; }
.de-cf.ok strong { color: var(--good); }
.de-problem { font-size: 13px; color: var(--m-soft); white-space: pre-line; }
.de-problem summary { cursor: pointer; white-space: normal; }

.de-cols { flex: 1; min-height: 0; overflow: auto; display: flex; gap: 10px; align-items: flex-start; padding-bottom: 4px; }
.de-col { flex: 0 0 190px; display: flex; flex-direction: column; gap: 3px; }
.de-cmdcol { flex-basis: 170px; }
.de-colhead { display: flex; justify-content: space-between; font-size: 12px; letter-spacing: .08em; text-transform: uppercase; color: var(--m-dim); padding: 0 4px 2px; }
.mui .de-cmdcard { padding: 0; min-height: 0; border: 2px solid var(--m-accent); border-radius: 8px; overflow: hidden; }

.de-strip { position: relative; display: flex; border-radius: 5px; border-left: 4px solid #b9b2a8; background: var(--m-panel2); }
.de-strip.W { border-left-color: #e9e2c8; } .de-strip.U { border-left-color: #4a8fd6; } .de-strip.B { border-left-color: #6b6075; }
.de-strip.R { border-left-color: #d0573f; } .de-strip.G { border-left-color: #4f9a5a; } .de-strip.multi { border-left-color: #d4b24c; }
.mui .de-stripname { flex: 1; min-width: 0; min-height: 30px; padding: 0 6px; border: none; border-radius: 0 5px 5px 0; display: flex; align-items: center; gap: 5px; font-size: 13px; text-align: left; }
.de-n { font-weight: 700; color: var(--m-accent); }
.de-cname { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.de-cost { display: inline-flex; gap: 2px; flex: none; }
.de-sym { width: 15px; height: 15px; font-size: 9px; }
.de-sym.plain { background: #b9b2a8; color: #12100e; }
.de-tools { position: absolute; right: 2px; top: 2px; bottom: 2px; display: none; gap: 2px; background: var(--m-panel2); }
.de-strip:hover .de-tools, .de-strip:focus-within .de-tools { display: inline-flex; }
.mui .de-tools button { min-height: 0; padding: 0 6px; font-size: 11px; }
.de-none { color: var(--m-dim); font-size: 13px; padding: 4px; }

.de-list { flex: 1; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 14px; }
.de-sechead { display: flex; justify-content: space-between; align-items: center; gap: 8px; font-family: var(--m-display); font-weight: 700; font-size: 17px; }
.de-grouphead { color: var(--m-dim); font-size: 12px; letter-spacing: .08em; text-transform: uppercase; margin: 8px 0 2px; }
.de-row { display: flex; align-items: center; gap: 6px; font-size: 14px; padding: 2px 0; }
.de-row:hover { background: var(--m-panel2); }
.mui .de-step { width: 24px; height: 24px; min-height: 0; padding: 0; line-height: 1; }
.de-rcount { width: 22px; text-align: center; font-weight: 700; }
.de-moves { display: none; gap: 3px; }
.de-row:hover .de-moves, .de-row:focus-within .de-moves { display: inline-flex; }
.mui .de-move, .mui .de-set { font-size: 11px; padding: 1px 5px; min-height: 0; }
.de-set { letter-spacing: .04em; color: var(--m-dim); }

.de-float { position: fixed; width: 300px; height: 420px; z-index: 60; pointer-events: none; border-radius: 14px; overflow: hidden; box-shadow: 0 12px 40px rgba(0, 0, 0, .6); }
.de-float .cart { height: 100%; }

.de-overlay { position: fixed; inset: 0; background: rgba(0, 0, 0, .6); display: grid; place-items: center; z-index: 50; padding: 16px; }
.de-dialog { width: min(920px, 100%); max-height: min(86vh, 900px); display: flex; flex-direction: column; gap: 12px; padding: 18px; }
.de-adv { overflow-y: auto; }
.de-advgrid { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 14px; }
.de-advgrid fieldset { border: 1px solid var(--m-line); border-radius: 8px; padding: 10px 12px 12px; display: flex; flex-direction: column; gap: 8px; margin: 0; }
.de-advgrid legend { font-family: var(--m-display); font-weight: 700; padding: 0 6px; }
.de-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.mui .de-chips .chip { min-height: 34px; padding: 0 12px; }
.de-text { width: min(640px, 100%); }
.de-text textarea { width: 100%; font-family: ui-monospace, Menlo, monospace; font-size: 13px; resize: vertical; box-sizing: border-box; }
.de-printings { flex: 1; min-height: 0; overflow-y: auto; display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 12px; align-content: start; grid-auto-rows: max-content; padding: 2px; }
.de-printing { display: flex; flex-direction: column; gap: 4px; padding: 6px; text-align: left; font-size: 13px; height: auto; }
.de-printing.on { border-color: var(--m-accent); }
.de-printing .cart { flex: none; border-radius: 6px; }
.de-choice { display: flex; gap: 16px; flex-wrap: wrap; }
.de-import { font-size: 14px; color: var(--m-soft); overflow-y: auto; max-height: 30vh; }
.de-import ul { margin: 6px 0 0; padding-left: 18px; }
.de-buttons { display: flex; justify-content: flex-end; gap: 8px; }
</style>
